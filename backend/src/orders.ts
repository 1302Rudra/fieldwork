import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import mongoose from 'mongoose';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { addressSchema, requireUser } from './accounts.ts';
import { config } from './config.ts';
import { HttpError } from './http.ts';
import { Order, Product, Variant } from './models.ts';

const quantity = z.number().int().min(1).max(99);
const checkout = z.object({
  items: z.record(z.string().regex(/^[\w-]{1,70}$/), quantity),
  shippingAddress: addressSchema,
  billingAddress: addressSchema,
});
export const holdDuration = 15 * 60_000;
export const orderRoutes = Router();

export function validSignature(message: string | Buffer, signature: string, secret: string) {
  if (!secret || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  return timingSafeEqual(Buffer.from(signature, 'hex'), createHmac('sha256', secret).update(message).digest());
}

async function gateway<T>(path: string, body?: object): Promise<T> {
  if (!config.key.startsWith('rzp_test_') || !config.secret) {
    throw new HttpError(503, 'Configure Razorpay Test Mode credentials in backend/.env.');
  }
  const authorization = Buffer.from(config.key + ':' + config.secret).toString('base64');
  try {
    const result = await fetch('https://api.razorpay.com/v1/' + path, {
      method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(10_000),
      headers: { authorization: 'Basic ' + authorization, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (result.status === 401 || result.status === 403) {
      throw new HttpError(503, 'Razorpay rejected the Test Mode credentials. Check backend/.env.');
    }
    if (!result.ok) throw new Error('Razorpay returned ' + result.status);
    return await result.json() as T;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.warn(error instanceof Error ? error.message : 'Razorpay request failed.');
    throw new HttpError(502, 'Payment service is temporarily unavailable.');
  }
}

async function quote(input: z.infer<typeof checkout>, session?: mongoose.ClientSession) {
  const entries = Object.entries(input.items).sort(([a], [b]) => a.localeCompare(b));
  if (!entries.length || entries.length > 50) throw new HttpError(400, 'Cart must contain 1 to 50 different items.');
  if (!config.pins.includes(input.shippingAddress.pin)) throw new HttpError(400, 'This shipping PIN code is outside the demo delivery area.');
  const variants = await Variant.find({ sku: { $in: entries.map(([sku]) => sku) }, active: true }).session(session || null);
  const products = await Product.find({ _id: { $in: variants.map(item => item.product) }, active: true }).session(session || null);
  const lines = entries.map(([sku, requested]) => {
    const variant = variants.find(item => item.sku === sku);
    const product = products.find(item => item.id === String(variant?.product));
    if (!variant || !product || variant.stock < requested) throw new HttpError(409, 'Stock changed. Review your cart and try again.');
    return { sku, product: product.id, name: product.name, label: [...(variant.options?.values() || [])].join(' / '),
      quantity: requested, price: variant.price };
  });
  const subtotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const summary = { lines, subtotal, shipping: config.shipping, total: subtotal + config.shipping,
    shippingAddress: input.shippingAddress, billingAddress: input.billingAddress };
  const fingerprint = createHash('sha256').update(JSON.stringify(summary)).digest('hex');
  return { ...summary, fingerprint };
}

orderRoutes.use(requireUser);
orderRoutes.post('/quote', async (request, response) => response.json(await quote(checkout.parse(request.body))));
orderRoutes.post('/', async (request, response) => {
  const { attempt, fingerprint, ...input } = checkout.extend({
    attempt: z.uuid(), fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  }).parse(request.body);
  if (!config.key.startsWith('rzp_test_') || !config.secret) throw new HttpError(503, 'Set Razorpay Test Mode credentials before payment.');
  const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
  if (!hello.setName) throw new HttpError(503, 'Checkout requires a local MongoDB replica set.');
  const user = response.locals.user.id;
  let order = await Order.findOne({ user, attempt });
  let created = false;
  if (!order) {
    try {
      const result = await mongoose.connection.transaction(async session => {
        const existing = await Order.findOne({ user, attempt }).session(session);
        if (existing) return { order: existing, created: false };
        const summary = await quote(input, session);
        if (summary.fingerprint !== fingerprint) throw new HttpError(409, 'Checkout changed. Review a new summary.');
        for (const line of summary.lines) {
          const reserved = await Variant.updateOne({ sku: line.sku, active: true, stock: { $gte: line.quantity } },
            { $inc: { stock: -line.quantity } }, { session });
          if (reserved.modifiedCount !== 1) throw new HttpError(409, 'Stock changed. Review your cart.');
        }
        const now = new Date();
        const [pending] = await Order.create([{ ...summary, user, attempt, holdUntil: new Date(+now + holdDuration),
          history: [{ state: 'Pending Payment', at: now }] }], { session });
        return { order: pending, created: true };
      });
      ({ order, created } = result);
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      order = await Order.findOne({ user, attempt });
      created = false;
    }
  }
  if (!order || order.fingerprint !== fingerprint) throw new HttpError(409, 'Start a fresh checkout to make changes.');
  if (order.state !== 'Pending Payment' || !order.holdUntil || +order.holdUntil <= Date.now()) {
    throw new HttpError(409, 'This checkout is no longer payable.');
  }
  if (created) {
    try {
      const remote = await gateway<{ id: string }>('orders', { amount: order.total, currency: 'INR', receipt: order.id });
      order.gatewayOrder = remote.id;
      await order.save();
    } catch (error) {
      const rejected = error instanceof HttpError && error.status === 503;
      await order.updateOne({
        exception: 'Could not create the Razorpay order. Start a fresh checkout after the hold ends.',
        ...(rejected && { holdUntil: new Date() }),
      });
      throw error;
    }
  }
  if (!order.gatewayOrder) throw new HttpError(409, order.exception || 'Payment setup is pending. Try again shortly.');
  response.json({ id: order.id, gatewayOrder: order.gatewayOrder, key: config.key, total: order.total, holdUntil: order.holdUntil });
});

type GatewayPayment = { id: string; order_id: string; amount: number; currency: string; status: string };
async function applyPayment(payment: GatewayPayment) {
  if (payment.status !== 'captured') return;
  const order = await Order.findOne({ gatewayOrder: payment.order_id });
  if (!order) return;
  const now = new Date();
  if (order.total !== payment.amount || payment.currency !== 'INR') {
    await order.updateOne({ exception: 'Captured amount or currency mismatch. Review in Razorpay.' });
    return;
  }
  const changed = await Order.updateOne({ _id: order.id, state: 'Pending Payment', holdUntil: { $gt: now } },
    { $set: { payment: payment.id, state: 'Confirmed' }, $push: { history: { state: 'Confirmed', at: now } } });
  if (!changed.modifiedCount) {
    await Order.updateOne({ _id: order.id, payment: { $ne: payment.id } },
      { exception: 'Unmatched or late capture ' + payment.id + '. Reconcile manually in Razorpay Test Mode.' });
  }
}

orderRoutes.post('/:id/verify', async (request, response) => {
  const input = z.object({
    razorpay_order_id: z.string().regex(/^order_\w+$/), razorpay_payment_id: z.string().regex(/^pay_\w+$/),
    razorpay_signature: z.string().length(64),
  }).parse(request.body);
  const order = await Order.findOne({ _id: request.params.id, user: response.locals.user.id });
  if (!order) throw new HttpError(404, 'Order not found.');
  if (order.gatewayOrder !== input.razorpay_order_id ||
    !validSignature(order.gatewayOrder + '|' + input.razorpay_payment_id, input.razorpay_signature, config.secret)) {
    throw new HttpError(400, 'Payment signature could not be verified.');
  }
  const payment = await gateway<GatewayPayment>('payments/' + input.razorpay_payment_id);
  if (payment.order_id !== order.gatewayOrder) throw new HttpError(400, 'Payment does not belong to this order.');
  await applyPayment(payment);
  response.json(await Order.findById(order.id));
});

orderRoutes.get('/', async (_request, response) => {
  response.json(await Order.find({ user: response.locals.user.id }).sort({ createdAt: -1 }).limit(100));
});
orderRoutes.get('/:id/payment', async (request, response) => {
  const order = await Order.findOne({ _id: request.params.id, user: response.locals.user.id,
    state: 'Pending Payment', holdUntil: { $gt: new Date() }, gatewayOrder: { $exists: true } });
  if (!order) throw new HttpError(409, 'This checkout is no longer payable.');
  response.json({ id: order.id, gatewayOrder: order.gatewayOrder, key: config.key, total: order.total, holdUntil: order.holdUntil });
});
orderRoutes.get('/:id', async (request, response) => {
  const order = await Order.findOne({ _id: request.params.id, user: response.locals.user.id });
  if (!order) throw new HttpError(404, 'Order not found.');
  response.json(order);
});

export async function webhook(request: Request, response: Response) {
  if (!validSignature(request.body as Buffer, request.get('x-razorpay-signature') || '', config.webhook)) {
    throw new HttpError(400, 'Invalid webhook signature.');
  }
  let payload;
  try { payload = JSON.parse((request.body as Buffer).toString()); }
  catch { throw new HttpError(400, 'Invalid webhook JSON.'); }
  if (payload.event === 'payment.captured') {
    const payment = z.object({ id: z.string(), order_id: z.string(), amount: z.number().int(),
      currency: z.string(), status: z.string() }).parse(payload.payload?.payment?.entity);
    await applyPayment(payment);
  }
  response.json({ ok: true });
}

export async function expireOrders(now = new Date()) {
  const orders = await Order.find({ state: 'Pending Payment', holdUntil: { $lte: now } }).limit(50);
  for (const order of orders) {
    await mongoose.connection.transaction(async session => {
      const expired = await Order.updateOne({ _id: order.id, state: 'Pending Payment', holdUntil: { $lte: now } },
        { $set: { state: 'Expired' }, $push: { history: { state: 'Expired', at: now } } }, { session });
      if (!expired.modifiedCount) return;
      for (const line of order.lines) {
        await Variant.updateOne({ sku: line.sku }, { $inc: { stock: line.quantity } }, { session });
      }
    });
  }
}

export async function reconcileOrders() {
  if (!config.key.startsWith('rzp_test_') || !config.secret) return;
  const orders = await Order.find({ state: { $in: ['Pending Payment', 'Expired'] },
    gatewayOrder: { $exists: true }, holdUntil: { $gte: new Date(Date.now() - 86_400_000) },
    exception: { $exists: false },
  }).sort({ checkedAt: 1, holdUntil: -1 }).limit(12);
  for (const order of orders) {
    try {
      const payments = await gateway<{ items: GatewayPayment[] }>('orders/' + order.gatewayOrder + '/payments');
      for (const payment of payments.items) await applyPayment(payment);
    } catch {
      // A failed lookup is retried on the next scheduled pass.
    } finally {
      await Order.updateOne({ _id: order.id }, { checkedAt: new Date() });
    }
  }
}
