import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import multer from 'multer';
import sharp from 'sharp';
import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin, requireUser } from './accounts.ts';
import { HttpError } from './http.ts';
import { Order, Product, UploadedImage, User, Variant } from './models.ts';
import { config } from './config.ts';

const text = z.string().trim().min(1).max(120);
const sku = z.string().regex(/^[\w-]{1,70}$/);
const variant = z.object({
  sku, options: z.record(text, text).default({}),
  price: z.number().int().min(100).max(100_000_000),
  original: z.number().int().min(100).max(100_000_000),
  stock: z.number().int().min(0).max(100_000),
}).refine(item => item.original >= item.price, 'Original price must be at least the current price.');
const product = z.object({
  name: text, brand: text, category: text, subcategory: text,
  description: z.string().trim().min(10).max(5000),
  keywords: z.array(text).max(30), specs: z.record(text, text),
  images: z.array(z.string().regex(/^\/(uploads|products)\/[\w.-]+$/)).max(8),
  featured: z.boolean().default(false), variants: z.array(variant).min(1).max(30),
}).refine(item => new Set(item.variants.map(row => row.sku)).size === item.variants.length, 'SKUs must be unique.');
const states = ['Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered'] as const;
export const uploadPath = resolve(import.meta.dirname, '../uploads');
export const managementRoutes = Router();
managementRoutes.use(requireUser, requireAdmin);

managementRoutes.get('/products', async (_request, response) => {
  const products = await Product.find().sort({ name: 1 }).limit(500).lean();
  const variants = await Variant.find({ product: { $in: products.map(item => item._id) }, active: true }).lean();
  response.json(products.map(item => ({ ...item, variants: variants.filter(row => String(row.product) === String(item._id)) })));
});
managementRoutes.post('/images', multer({ storage: multer.memoryStorage(), limits: { fileSize: 5_000_000, files: 1 } }).single('image'),
  async (request, response) => {
    if (!request.file || !['image/jpeg', 'image/png', 'image/webp'].includes(request.file.mimetype)) {
      throw new HttpError(400, 'Upload a JPEG, PNG or WebP image under 5 MB.');
    }
    const name = randomUUID() + '.webp';
    let bytes: Buffer;
    try {
      const image = sharp(request.file.buffer, { limitInputPixels: 24_000_000 });
      const meta = await image.metadata();
      if (!['jpeg', 'png', 'webp'].includes(meta.format || '')) throw new Error();
      bytes = await image.rotate().resize(1200, 1200, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    } catch {
      throw new HttpError(400, 'The image could not be processed.');
    }
    if (config.production) {
      await UploadedImage.create({ _id: name, bytes });
    } else {
      await mkdir(uploadPath, { recursive: true });
      await writeFile(resolve(uploadPath, name), bytes);
    }
    response.status(201).json({ path: '/uploads/' + name });
  });

managementRoutes.post('/products', saveProduct);
managementRoutes.put('/products/:id', saveProduct);
async function saveProduct(request: import('express').Request, response: import('express').Response) {
  const { variants, ...input } = product.parse(request.body);
  const id = request.params.id;
  const result = await mongoose.connection.transaction(async session => {
    const current = id ? await Product.findById(id).session(session) : null;
    if (id && !current) throw new HttpError(404, 'Product not found.');
    const slug = current?.slug || input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + randomUUID().slice(0, 6);
    const saved = current || new Product({ slug });
    saved.set(input);
    await saved.save({ session });
    await Variant.updateMany({ product: saved.id, sku: { $nin: variants.map(item => item.sku) } }, { active: false }, { session });
    for (const entry of variants) {
      await Variant.updateOne({ sku: entry.sku, product: saved.id }, { ...entry, active: true }, { upsert: true, session });
    }
    return saved;
  });
  response.status(id ? 200 : 201).json(result);
}

managementRoutes.patch('/products/:id/archive', async (request, response) => {
  const { active } = z.object({ active: z.boolean() }).parse(request.body);
  const result = await Product.findByIdAndUpdate(request.params.id, { active }, { returnDocument: 'after' });
  if (!result) throw new HttpError(404, 'Product not found.');
  response.json(result);
});
managementRoutes.get('/customers', async (_request, response) => {
  response.json(await User.find({ role: 'shopper' }, 'name email createdAt').sort({ createdAt: -1 }).limit(200));
});
managementRoutes.get('/orders', async (_request, response) => {
  response.json(await Order.find().populate('user', 'name email').sort({ createdAt: -1 }).limit(200));
});
managementRoutes.patch('/orders/:id', async (request, response) => {
  const { state } = z.object({ state: z.enum(states) }).parse(request.body);
  const position = states.indexOf(state);
  if (position === 0) throw new HttpError(409, 'Confirmation requires a verified payment.');
  const order = await Order.findOneAndUpdate({ _id: request.params.id, state: states[position - 1] },
    { $set: { state }, $push: { history: { state, at: new Date() } } }, { returnDocument: 'after' });
  if (!order) throw new HttpError(409, 'This order cannot move to that status.');
  response.json(order);
});
managementRoutes.get('/stats', async (_request, response) => {
  const [customers, products, orders, sales, lowStock] = await Promise.all([
    User.countDocuments({ role: 'shopper' }), Product.countDocuments({ active: true }),
    Order.countDocuments(), Order.aggregate<{ _id: string; total: number }>([
      { $match: { payment: { $exists: true } } }, { $unwind: '$history' },
      { $match: { 'history.state': 'Confirmed' } },
      { $group: { _id: { $dateToString: { date: '$history.at', format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } }, total: { $sum: '$total' } } },
      { $sort: { _id: 1 } },
    ]),
    Variant.aggregate([
      { $match: { active: true, stock: { $lte: 4 } } },
      { $lookup: { from: 'products', localField: 'product', foreignField: '_id', as: 'listing' } },
      { $match: { 'listing.active': true } }, { $sort: { stock: 1, sku: 1 } }, { $limit: 15 },
      { $project: { sku: 1, stock: 1 } },
    ]),
  ]);
  response.json({ customers, products, orders, sales, revenue: sales.reduce((sum, row) => sum + row.total, 0), lowStock });
});
