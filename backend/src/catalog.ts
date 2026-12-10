import { Router } from 'express';
import { z } from 'zod';
import { Product, Variant, Order } from './models.ts';
import { HttpError } from './http.ts';

export const catalogRoutes = Router();
const filters = z.object({
  q: z.string().trim().max(100).default(''),
  category: z.string().max(80).optional(), brand: z.string().max(80).optional(),
  attribute: z.string().max(60).optional(),
  min: z.coerce.number().int().min(0).optional(), max: z.coerce.number().int().min(0).optional(),
  discount: z.coerce.number().int().min(0).max(100).optional(),
  stock: z.enum(['in', 'out']).optional(), featured: z.literal('true').optional(),
  sort: z.enum(['relevance', 'price-asc', 'price-desc', 'popular', 'new']).default('relevance'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});
const pageSize = 12;
const words = (value: string) => value.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];

catalogRoutes.get('/products', async (request, response) => {
  const filter = filters.parse(request.query);
  const criteria = { active: true, ...(filter.category && { category: filter.category }),
    ...(filter.brand && { brand: filter.brand }), ...(filter.featured && { featured: true }) };
  const products = await Product.find(criteria).lean();
  const variants = await Variant.find({ active: true, product: { $in: products.map(product => product._id) } }).lean();
  const byProduct = new Map<string, typeof variants>();
  for (const variant of variants) {
    const key = String(variant.product);
    const list = byProduct.get(key) || [];
    list.push(variant);
    byProduct.set(key, list);
  }

  const counts = new Map<string, number>();
  if (filter.sort === 'popular') {
    const since = new Date(Date.now() - 30 * 86_400_000);
    const totals = await Order.aggregate<{ _id: string; count: number }>([
      { $match: { state: 'Delivered', history: { $elemMatch: { state: 'Delivered', at: { $gte: since } } } } },
      { $unwind: '$lines' },
      { $group: { _id: '$lines.product', count: { $sum: '$lines.quantity' } } },
    ]);
    for (const row of totals) counts.set(row._id, row.count);
  }
  const terms = words(filter.q);
  const rows = products.flatMap(product => {
    const tokens = words([product.name, product.brand, product.category, product.subcategory, ...product.keywords].join(' '));
    if (!terms.every(term => tokens.some(token => token.startsWith(term)))) return [];
    const items = (byProduct.get(String(product._id)) || []).filter(item =>
      (filter.min === undefined || item.price >= filter.min) &&
      (filter.max === undefined || item.price <= filter.max) &&
      (filter.stock === undefined || (filter.stock === 'in' ? item.stock > 0 : item.stock === 0)) &&
      (filter.discount === undefined || 100 * (item.original - item.price) / item.original >= filter.discount) &&
      (!filter.attribute || Object.values(item.options || {}).some(value => value === filter.attribute)),
    ).sort((a, b) => a.price - b.price || a.sku.localeCompare(b.sku));
    const variant = items[0];
    if (!variant) return [];
    const score = terms.filter(term => words(product.name).some(token => token.startsWith(term))).length;
    return [{ ...product, variant, score, popularity: counts.get(String(product._id)) || 0,
      available: items.some(item => item.stock > 0) }];
  });
  rows.sort((a, b) => {
    const sort = filter.sort;
    const comparison = sort === 'price-asc' ? a.variant.price - b.variant.price
      : sort === 'price-desc' ? b.variant.price - a.variant.price
      : sort === 'popular' ? b.popularity - a.popularity
      : sort === 'relevance' ? b.score - a.score : 0;
    return comparison || Number(b.published) - Number(a.published) || a.slug.localeCompare(b.slug);
  });
  const offset = (filter.page - 1) * pageSize;
  response.json({ products: rows.slice(offset, offset + pageSize), total: rows.length, pages: Math.ceil(rows.length / pageSize) });
});

catalogRoutes.get('/facets', async (request, response) => {
  const category = z.string().max(80).optional().parse(request.query.category);
  const products = await Product.find({ active: true }, 'category brand').lean();
  const scoped = products.filter(product => !category || product.category === category);
  const variants = category ? await Variant.find({ active: true, product: { $in: scoped.map(product => product._id) } }, 'options').lean() : [];
  const distinct = (items: (string | null | undefined)[]) => [...new Set(items.filter(Boolean))].sort();
  response.json({
    categories: distinct(products.map(product => product.category)),
    brands: distinct(scoped.map(product => product.brand)),
    attributes: distinct(variants.flatMap(variant => Object.values(variant.options || {}))),
  });
});

catalogRoutes.get('/products/:slug', async (request, response) => {
  const product = await Product.findOne({ slug: request.params.slug, active: true }).lean();
  if (!product) throw new HttpError(404, 'Product not found.');
  const variants = await Variant.find({ product: product._id, active: true }).sort({ price: 1 }).lean();
  response.json({ ...product, variants });
});

catalogRoutes.post('/cart-preview', async (request, response) => {
  const items = z.record(z.string().regex(/^[\w-]{1,70}$/), z.number().int().min(1).max(99)).parse(request.body);
  if (Object.keys(items).length > 50) throw new HttpError(400, 'Cart limit reached.');
  const variants = await Variant.find({ sku: { $in: Object.keys(items) }, active: true }).lean();
  const products = await Product.find({ _id: { $in: variants.map(item => item.product) }, active: true }).lean();
  response.json(Object.entries(items).map(([sku, quantity]) => {
    const variant = variants.find(item => item.sku === sku);
    const product = products.find(item => String(item._id) === String(variant?.product));
    return { sku, quantity, variant, product };
  }));
});
