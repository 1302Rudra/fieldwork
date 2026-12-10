import dotenv from 'dotenv';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import mongoose from 'mongoose';

dotenv.config({ path: resolve(import.meta.dirname, '../.env'), quiet: true });

export const config = {
  uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/mca_shop',
  port: Number(process.env.PORT || 4000),
  origin: process.env.APP_ORIGIN || 'http://localhost:5173',
  production: process.env.NODE_ENV === 'production',
  jwt: process.env.JWT_SECRET || randomBytes(48).toString('hex'),
  key: process.env.RAZORPAY_KEY_ID || '',
  secret: process.env.RAZORPAY_KEY_SECRET || '',
  webhook: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  shipping: Number(process.env.SHIPPING_PAISE || 4900),
  pins: (process.env.SERVICEABLE_PINS || '110001,400001,560001,700001,600001,411001').split(',').map(pin => pin.trim()),
};

export async function connect() {
  await mongoose.connect(config.uri, { dbName: process.env.MONGODB_DB || 'mca_shop' });
}

export function validateServerConfig() {
  if (!config.production) return;
  if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI for the production server.');
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('Set JWT_SECRET to at least 32 characters.');
  }
  const origin = URL.parse(config.origin);
  if (!origin || origin.protocol !== 'https:' || origin.origin !== config.origin) {
    throw new Error('Set APP_ORIGIN to the exact HTTPS storefront origin, without a trailing slash.');
  }
}
