import { createHash, randomBytes } from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from './config.ts';
import { HttpError } from './http.ts';
import { Session, User } from './models.ts';

const day = 86400_000;
const cookie = { httpOnly: true, secure: config.production, sameSite: 'lax' as const, path: '/' };
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const credentials = z.object({
  email: z.email().max(254).transform(value => value.toLowerCase()),
  password: z.string().min(10).refine(value => Buffer.byteLength(value) <= 72, 'Password exceeds 72 bytes.'),
});
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,70}$/);
export const addressSchema = z.object({
  name: z.string().trim().min(2).max(90),
  phone: z.string().regex(/^(\+91[ -]?)?[6-9]\d{9}$/, 'Enter a valid Indian mobile number.'),
  line: z.string().trim().min(5).max(200),
  city: z.string().trim().min(2).max(90),
  state: z.string().trim().min(2).max(90),
  pin: z.string().regex(/^[1-9]\d{5}$/, 'Enter a six-digit PIN code.'),
});
const cart = z.record(id, z.number().int().min(1).max(99)).refine(value => Object.keys(value).length <= 50, 'Cart limit reached.');
export const accountRoutes = Router();

function setCookies(response: Response, user: string, session: string, refresh: string) {
  response.cookie('access', jwt.sign({ sid: session }, config.jwt, { subject: user, expiresIn: '15m', algorithm: 'HS256' }), { ...cookie, maxAge: 900_000 });
  response.cookie('refresh', refresh, { ...cookie, maxAge: 7 * day });
}

export async function requireUser(request: Request, response: Response, next: NextFunction) {
  let claims;
  try {
    claims = jwt.verify(request.cookies.access || '', config.jwt, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'Please sign in.');
  }
  if (typeof claims === 'string') throw new HttpError(401, 'Please sign in.');
  const session = await Session.exists({ _id: claims.sid, user: claims.sub, expiresAt: { $gt: new Date() } });
  const user = session && await User.findById(claims.sub);
  if (!user) throw new HttpError(401, 'Please sign in.');
  response.locals.user = user;
  next();
}

export function requireAdmin(_request: Request, response: Response, next: NextFunction) {
  if (response.locals.user.role !== 'admin') throw new HttpError(403, 'Admin access is required.');
  next();
}

accountRoutes.post('/signup', async (request, response) => {
  const input = credentials.extend({ name: z.string().trim().min(2).max(90) }).parse(request.body);
  await User.create({ name: input.name, email: input.email, password: await bcrypt.hash(input.password, 12) });
  response.status(201).json({ ok: true });
});

accountRoutes.post(['/login', '/admin-login'], async (request, response) => {
  const input = credentials.parse(request.body);
  const role = request.path === '/admin-login' ? 'admin' : 'shopper';
  const user = await User.findOne({ email: input.email, role }).select('+password');
  if (!user || !await bcrypt.compare(input.password, user.password)) throw new HttpError(401, 'Invalid email or password.');
  const refresh = randomBytes(32).toString('hex');
  const session = await Session.create({ user: user.id, refreshHash: hash(refresh), expiresAt: new Date(Date.now() + 7 * day) });
  setCookies(response, user.id, session.id, refresh);
  response.json({ name: user.name, role: user.role });
});

accountRoutes.post('/refresh', async (request, response) => {
  const old = request.cookies.refresh;
  if (typeof old !== 'string') throw new HttpError(401, 'Please sign in.');
  const refresh = randomBytes(32).toString('hex');
  const session = await Session.findOneAndUpdate(
    { refreshHash: hash(old), expiresAt: { $gt: new Date() } },
    { refreshHash: hash(refresh), expiresAt: new Date(Date.now() + 7 * day) },
  );
  if (!session) throw new HttpError(401, 'Please sign in.');
  setCookies(response, String(session.user), session.id, refresh);
  response.json({ ok: true });
});

accountRoutes.post('/logout', async (request, response) => {
  if (typeof request.cookies.refresh === 'string') {
    await Session.deleteOne({ refreshHash: hash(request.cookies.refresh) });
  }
  response.clearCookie('access', cookie).clearCookie('refresh', cookie).json({ ok: true });
});
accountRoutes.get('/me', requireUser, (_request, response) => response.json(response.locals.user));
accountRoutes.put('/me', requireUser, async (request, response) => {
  const input = z.object({ name: z.string().trim().min(2).max(90), addresses: z.array(addressSchema).max(10) }).parse(request.body);
  response.json(await User.findByIdAndUpdate(response.locals.user.id, input, { returnDocument: 'after' }));
});
accountRoutes.put('/cart', requireUser, async (request, response) => {
  const input = z.object({ items: cart, merge: z.boolean().optional() }).parse(request.body);
  const user = response.locals.user;
  const items = input.merge ? Object.fromEntries(user.cart || []) : {};
  for (const [sku, quantity] of Object.entries(input.items)) {
    items[sku] = Math.max(Number(items[sku]) || 0, quantity);
  }
  cart.parse(items);
  await User.updateOne({ _id: user.id }, { cart: items });
  response.json(items);
});
accountRoutes.put('/wishlist/:slug', requireUser, async (request, response) => {
  const slug = id.parse(request.params.slug);
  const { saved } = z.object({ saved: z.boolean() }).parse(request.body);
  const update = saved ? { $addToSet: { wishlist: slug } } : { $pull: { wishlist: slug } };
  const user = await User.findByIdAndUpdate(response.locals.user.id, update, { returnDocument: 'after' });
  response.json(user?.wishlist);
});
