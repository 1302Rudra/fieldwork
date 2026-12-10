import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createHmac, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { app } from './app.ts';
import { config } from './config.ts';
import { Order, Product, Session, User, Variant } from './models.ts';
import { expireOrders, validSignature } from './orders.ts';
import { uploadPath } from './management.ts';
import sharp from 'sharp';

const database = 'mca_shop_test_' + randomUUID().replaceAll('-', '');
const address = { name: 'Demo Shopper', phone: '9876543210', line: '12 Sample Road', city: 'New Delhi', state: 'Delhi', pin: '110001' };
const clients = { shopper: new Map<string, string>(), other: new Map<string, string>(), admin: new Map<string, string>() };
const realFetch = globalThis.fetch;
const remoteOrders = new Map<string, number>();
const payments = new Map<string, object>();
let url = '';
let server: ReturnType<typeof app.listen>;
let productId = '';

function sign(value: string, secret: string) {
  return createHmac('sha256', secret).update(value).digest('hex');
}
async function request(path: string, method = 'GET', body?: unknown, client?: keyof typeof clients, extra?: Record<string, string>) {
  const jar = client ? clients[client] : undefined;
  const response = await realFetch(url + '/api/v1' + path, {
    method, headers: { origin: config.origin, 'content-type': 'application/json',
      ...(jar && { cookie: [...jar.values()].join('; ') }), ...extra },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  for (const cookie of response.headers.getSetCookie()) {
    const value = cookie.split(';')[0];
    jar?.set(value.split('=')[0], value);
  }
  return { status: response.status, data: await response.json() };
}

before(async () => {
  config.key = 'rzp_test_fixture';
  config.secret = 'fixture-payment-key';
  config.webhook = 'fixture-webhook-key';
  config.pins = ['110001'];
  config.shipping = 4900;
  await mongoose.connect(process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27018/?replicaSet=mca',
    { dbName: database, serverSelectionTimeoutMS: 5000 });
  await Promise.all([Order.init(), Product.init(), Session.init(), User.init(), Variant.init()]);
  await User.create({ name: 'Demo Admin', email: 'test-admin@example.com', password: await bcrypt.hash('college-password', 4), role: 'admin' });
  const product = await Product.create({
    slug: 'demo-tee', name: 'Cotton Tee', brand: 'Fieldwork', category: 'Fashion', subcategory: 'Tops',
    keywords: ['crew neck'], description: 'A soft cotton crew neck.',
  });
  productId = product.id;
  await Variant.create({ sku: 'tee-m', product: product.id, price: 79000, original: 99000, stock: 1, options: { Size: 'M' } },
    { sku: 'tee-l', product: product.id, price: 99000, original: 99000, stock: 3, options: { Size: 'L' } });
  globalThis.fetch = async (input, options) => {
    const endpoint = String(input);
    if (!endpoint.startsWith('https://api.razorpay.com/v1/')) return realFetch(input, options);
    if (endpoint.endsWith('/orders')) {
      const body = JSON.parse(String(options?.body));
      assert.equal(body.currency, 'INR');
      const id = 'order_' + body.receipt;
      remoteOrders.set(id, body.amount);
      return Response.json({ id });
    }
    if (endpoint.includes('/payments/')) return Response.json(payments.get(endpoint.split('/').at(-1)!) || {}, { status: payments.has(endpoint.split('/').at(-1)!) ? 200 : 404 });
    return Response.json({ items: [] });
  };
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const listener = server.address();
  assert(listener && typeof listener !== 'string');
  url = 'http://127.0.0.1:' + listener.port;
});

after(async () => {
  globalThis.fetch = realFetch;
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  if (mongoose.connection.db?.databaseName === database) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('payment signatures are compared against the exact signed payload', () => {
  assert(validSignature('order_demo|pay_demo', sign('order_demo|pay_demo', 'secret'), 'secret'));
  assert(!validSignature('different', sign('order_demo|pay_demo', 'secret'), 'secret'));
  assert(!validSignature('message', 'junk', 'secret'));
});

test('CORS permits only the configured storefront and disables API caching', async () => {
  const headers = { origin: config.origin, 'access-control-request-method': 'POST',
    'access-control-request-headers': 'content-type' };
  const allowed = await realFetch(url + '/api/v1/account/login', { method: 'OPTIONS', headers });
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get('access-control-allow-origin'), config.origin);
  assert.equal(allowed.headers.get('access-control-allow-credentials'), 'true');
  assert.equal(allowed.headers.get('cache-control'), 'no-store');
  const denied = await realFetch(url + '/api/v1/account/login',
    { method: 'OPTIONS', headers: { ...headers, origin: 'https://other.example' } });
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
});

test('accounts enforce origin, unique emails, Admin roles, refresh and logout', async () => {
  const input = { email: 'test-shopper@example.com', password: 'college-password', name: 'Demo Shopper', role: 'admin' };
  assert.equal((await request('/account/signup', 'POST', input, undefined, { origin: 'http://example.com' })).status, 403);
  assert.equal((await request('/account/signup', 'POST', input)).status, 201);
  assert.equal((await request('/account/signup', 'POST', input)).status, 409);
  assert.equal((await request('/account/admin-login', 'POST', input)).status, 401);
  assert.equal((await request('/account/login', 'POST', input, 'shopper')).status, 200);
  assert.equal((await request('/account/me', 'GET', undefined, 'shopper')).data.role, 'shopper');
  assert.equal((await request('/admin/stats', 'GET', undefined, 'shopper')).status, 403);
  const old = clients.shopper.get('refresh');
  assert.equal((await request('/account/refresh', 'POST', undefined, 'shopper')).status, 200);
  assert.notEqual(old, clients.shopper.get('refresh'));
  const access = clients.shopper.get('access')!;
  await request('/account/logout', 'POST', undefined, 'shopper');
  assert.equal((await request('/account/me', 'GET', undefined, undefined, { cookie: access })).status, 401);
  await request('/account/login', 'POST', input, 'shopper');
  const other = { ...input, email: 'other@example.com' };
  await request('/account/signup', 'POST', other);
  await request('/account/login', 'POST', other, 'other');
  assert.equal((await request('/account/admin-login', 'POST', { ...input, email: 'test-admin@example.com' }, 'admin')).status, 200);
});

test('catalog matches the same SKU and persists cart, profile and wishlist', async () => {
  assert.equal((await request('/catalog/products?q=cot&category=Fashion&attribute=M&max=80000')).data.total, 1);
  assert.equal((await request('/catalog/products?category=Fashion&attribute=L&max=80000')).data.total, 0);
  assert.deepEqual((await request('/catalog/facets?category=Fashion')).data.attributes, ['L', 'M']);
  assert.equal((await request('/catalog/products/demo-tee')).data.variants.length, 2);
  await request('/account/cart', 'PUT', { items: { 'tee-m': 1 } }, 'shopper');
  assert.deepEqual((await request('/account/cart', 'PUT', { items: { 'tee-m': 2, 'tee-l': 1 }, merge: true }, 'shopper')).data, { 'tee-m': 2, 'tee-l': 1 });
  assert.equal((await request('/account/wishlist/demo-tee', 'PUT', { saved: true }, 'shopper')).data[0], 'demo-tee');
  assert.equal((await request('/account/me', 'PUT', { name: 'Demo Shopper', addresses: [address] }, 'shopper')).data.addresses[0].pin, '110001');
  assert.equal((await request('/catalog/cart-preview', 'POST', { 'tee-m': 2 })).data[0].variant.stock, 1);
});

test('last unit, retries, verified payment, webhook replay, order ownership and tracking', async () => {
  const input = { items: { 'tee-m': 1 }, shippingAddress: address, billingAddress: address };
  assert.equal((await request('/orders/quote', 'POST', { ...input, shippingAddress: { ...address, pin: '999999' } }, 'shopper')).status, 400);
  const { data: quote } = await request('/orders/quote', 'POST', input, 'shopper');
  assert.equal(quote.total, 83900);
  const invalid = { ...input, attempt: randomUUID(), fingerprint: '0'.repeat(64) };
  assert.equal((await request('/orders', 'POST', invalid, 'shopper')).status, 409);
  const attempts = [{ ...input, attempt: randomUUID(), fingerprint: quote.fingerprint }, { ...input, attempt: randomUUID(), fingerprint: quote.fingerprint }];
  const results = await Promise.all(attempts.map((attempt, i) => request('/orders', 'POST', attempt, i ? 'other' : 'shopper')));
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  const index = results.findIndex(result => result.status === 200);
  const owner = index ? 'other' : 'shopper';
  const stranger = index ? 'shopper' : 'other';
  const payment = results[index].data;
  assert.equal((await request('/orders', 'POST', attempts[index], owner)).data.id, payment.id);
  assert.equal(remoteOrders.size, 1);
  assert.equal((await request('/orders/' + payment.id, 'GET', undefined, stranger)).status, 404);
  assert.equal((await request('/orders/' + payment.id + '/payment', 'GET', undefined, owner)).status, 200);
  const result = { razorpay_order_id: payment.gatewayOrder, razorpay_payment_id: 'pay_demo',
    razorpay_signature: sign(payment.gatewayOrder + '|pay_demo', config.secret) };
  const captured = { id: 'pay_demo', order_id: payment.gatewayOrder, amount: payment.total, currency: 'INR', status: 'captured' };
  payments.set('pay_demo', { ...captured, status: 'failed' });
  const verify = '/orders/' + payment.id + '/verify';
  assert.equal((await request(verify, 'POST', { ...result, razorpay_signature: '0'.repeat(64) }, owner)).status, 400);
  assert.equal((await request(verify, 'POST', result, owner)).data.state, 'Pending Payment');
  payments.set('pay_demo', captured);
  assert.equal((await request(verify, 'POST', result, owner)).data.state, 'Confirmed');
  const hook = { event: 'payment.captured', payload: { payment: { entity: captured } } };
  assert.equal((await request('/webhooks/razorpay', 'POST', hook, undefined, { 'x-razorpay-signature': sign(JSON.stringify(hook), config.webhook) })).status, 200);
  assert.equal((await Order.findById(payment.id))?.history.length, 2);
  assert.equal((await request('/admin/orders/' + payment.id, 'PATCH', { state: 'Shipped' }, 'admin')).status, 409);
  for (const state of ['Processing', 'Shipped', 'Out for Delivery', 'Delivered']) {
    assert.equal((await request('/admin/orders/' + payment.id, 'PATCH', { state }, 'admin')).data.state, state);
  }
  assert.equal((await request('/orders/' + payment.id, 'GET', undefined, owner)).data.state, 'Delivered');
  assert.equal((await request('/admin/stats', 'GET', undefined, 'admin')).data.revenue, 83900);
});

test('expired reservations release stock once and late capture raises an admin exception', async () => {
  const input = { items: { 'tee-l': 1 }, shippingAddress: address, billingAddress: address };
  const { data: quote } = await request('/orders/quote', 'POST', input, 'shopper');
  const { data: payment } = await request('/orders', 'POST', { ...input, attempt: randomUUID(), fingerprint: quote.fingerprint }, 'shopper');
  await Order.updateOne({ _id: payment.id }, { holdUntil: new Date(0) });
  await Promise.all([expireOrders(), expireOrders()]);
  assert.equal((await Variant.findOne({ sku: 'tee-l' }))?.stock, 3);
  const entity = { id: 'pay_late', order_id: payment.gatewayOrder, amount: payment.total, currency: 'INR', status: 'captured' };
  const hook = { event: 'payment.captured', payload: { payment: { entity } } };
  assert.equal((await request('/webhooks/razorpay', 'POST', hook, undefined, { 'x-razorpay-signature': 'x' })).status, 400);
  assert.equal((await request('/webhooks/razorpay', 'POST', hook, undefined, { 'x-razorpay-signature': sign(JSON.stringify(hook), config.webhook) })).status, 200);
  const saved = await Order.findById(payment.id);
  assert.equal(saved?.state, 'Expired');
  assert.match(saved?.exception || '', /late capture/);
});

test('admin creates and archives listings and can look up customers', async () => {
  const input = { name: 'Desk mat', brand: 'Fieldwork', category: 'Home', subcategory: 'Office',
    description: 'A felt desk mat.', specs: { Material: 'Felt' }, keywords: [], images: [],
    variants: [{ sku: 'felt-mat', price: 40000, original: 50000, stock: 3 }] };
  const created = await request('/admin/products', 'POST', input, 'admin');
  assert.equal(created.status, 201);
  assert.equal((await request('/admin/products/' + created.data._id, 'PUT', { ...input, variants: [{ ...input.variants[0], stock: 8 }] }, 'admin')).status, 200);
  assert.equal((await Variant.findOne({ sku: 'felt-mat' }))?.stock, 8);
  assert.equal((await request('/admin/products/' + productId + '/archive', 'PATCH', { active: false }, 'admin')).status, 200);
  assert.equal((await request('/catalog/products/demo-tee')).status, 404);
  assert.equal((await request('/admin/customers', 'GET', undefined, 'admin')).data.length, 2);
  const image = await sharp({ create: { width: 80, height: 80, channels: 3, background: 'white' } }).png().toBuffer();
  const upload = async (blob: Blob) => {
    const body = new FormData();
    body.set('image', blob, 'fixture.png');
    return realFetch(url + '/api/v1/admin/images', { method: 'POST', body, headers: {
      origin: config.origin, cookie: [...clients.admin.values()].join('; '),
    } });
  };
  const invalid = await upload(new Blob(['invalid PNG'], { type: 'image/png' }));
  assert.equal(invalid.status, 400);
  const valid = await upload(new Blob([new Uint8Array(image)], { type: 'image/png' }));
  assert.equal(valid.status, 201);
  const { path } = await valid.json();
  assert.match(path, /^\/uploads\/[0-9a-f-]+\.webp$/);
  await unlink(resolve(uploadPath, path.split('/').at(-1)!));
  const production = config.production;
  config.production = true;
  try {
    const cloud = await upload(new Blob([new Uint8Array(image)], { type: 'image/png' }));
    assert.equal(cloud.status, 201);
    const { path: cloudPath } = await cloud.json();
    const fetched = await realFetch(url + cloudPath);
    assert.equal(fetched.status, 200);
    assert.equal(fetched.headers.get('content-type'), 'image/webp');
    assert.deepEqual(await sharp(Buffer.from(await fetched.arrayBuffer())).metadata().then(info => info.width), 80);
  } finally {
    config.production = production;
  }
});
