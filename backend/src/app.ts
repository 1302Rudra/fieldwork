import cookieParser from 'cookie-parser';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { config } from './config.ts';
import { accountRoutes } from './accounts.ts';
import { catalogRoutes } from './catalog.ts';
import { managementRoutes, uploadPath } from './management.ts';
import { orderRoutes, webhook } from './orders.ts';
import { errors, HttpError } from './http.ts';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { UploadedImage } from './models.ts';

export const app = express();
app.disable('x-powered-by');
if (config.production) app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: { directives: {
  scriptSrc: ["'self'", 'https://checkout.razorpay.com'],
  frameSrc: ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
  connectSrc: ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
  upgradeInsecureRequests: config.production ? [] : null,
} } }));
app.use('/api/v1', (request, response, next) => {
  response.set('Cache-Control', 'no-store').vary('Origin');
  const origin = request.get('origin');
  if (origin === config.origin) {
    response.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
  }
  if (request.method !== 'OPTIONS') return next();
  response.sendStatus(origin === config.origin ? 204 : 403);
});
app.get('/api/v1/health', (_request, response) => response.json({ ok: true }));
app.post('/api/v1/webhooks/razorpay', express.raw({ type: 'application/json', limit: '128kb' }), webhook);
app.use('/api', rateLimit({ windowMs: 60_000, limit: 180 }));
app.use(express.json({ limit: '128kb' }), cookieParser());
app.use('/api/v1', (request, _response, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && request.get('origin') !== config.origin) {
    throw new HttpError(403, 'Request origin is not allowed.');
  }
  next();
});
app.use('/api/v1/account', rateLimit({ windowMs: 60_000, limit: 40 }), accountRoutes);
app.use('/api/v1/catalog', catalogRoutes);
app.use('/api/v1/orders', orderRoutes);
app.use('/api/v1/admin', managementRoutes);
app.use('/api', (_request, _response, next) => next(new HttpError(404, 'Endpoint not found.')));
app.use('/uploads', express.static(uploadPath));
app.get('/uploads/:name', async (request, response) => {
  const { name } = request.params;
  if (!/^[a-f0-9-]{36}\.webp$/.test(name)) throw new HttpError(404, 'Image not found.');
  const image = await UploadedImage.findById(name);
  if (!image?.bytes) throw new HttpError(404, 'Image not found.');
  response.set('Cache-Control', 'public, max-age=31536000, immutable').type('webp').send(image.bytes);
});
const frontend = resolve(import.meta.dirname, '../../frontend/dist');
if (existsSync(resolve(frontend, 'index.html'))) {
  app.use(express.static(frontend));
  app.get('/{*path}', (_request, response) => response.sendFile(resolve(frontend, 'index.html')));
}
app.use(errors);
