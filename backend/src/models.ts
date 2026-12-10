import { Schema, model } from 'mongoose';

const timestamps = { timestamps: true };
const reference = Schema.Types.ObjectId;
const address = new Schema({
  name: String, phone: String, line: String, city: String, state: String, pin: String,
}, { _id: false });

export const User = model('User', new Schema({
  name: { type: String, required: true },
  email: { type: String, unique: true, required: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['shopper', 'admin'], default: 'shopper' },
  cart: { type: Map, of: Number, default: {} },
  wishlist: [String],
  addresses: [address],
}, timestamps));

export const Session = model('Session', new Schema({
  user: { type: reference, required: true },
  refreshHash: { type: String, unique: true, required: true },
  expiresAt: { type: Date, expires: 0, required: true },
}));

export const Product = model('Product', new Schema({
  slug: { type: String, unique: true, required: true },
  name: { type: String, required: true },
  brand: String, category: String, subcategory: String, description: String,
  keywords: [String], images: [String], specs: { type: Map, of: String },
  active: { type: Boolean, default: true }, featured: { type: Boolean, default: false },
  published: { type: Date, default: Date.now },
}, timestamps).index({ active: 1, category: 1, brand: 1 }));

export const Variant = model('Variant', new Schema({
  sku: { type: String, unique: true, required: true },
  product: { type: reference, required: true, index: true },
  options: { type: Map, of: String },
  price: { type: Number, required: true, min: 1 },
  original: { type: Number, required: true, min: 1 },
  stock: { type: Number, required: true, min: 0 },
  active: { type: Boolean, default: true },
}, timestamps));

const order = new Schema({
  user: { type: reference, required: true, index: true },
  attempt: { type: String, required: true },
  fingerprint: { type: String, required: true },
  lines: [{ sku: String, product: String, name: String, label: String, quantity: Number, price: Number }],
  shippingAddress: address, billingAddress: address,
  subtotal: Number, shipping: Number, total: Number,
  state: { type: String, default: 'Pending Payment' },
  holdUntil: Date,
  gatewayOrder: String,
  payment: String,
  exception: String,
  checkedAt: Date,
  history: [{ state: String, at: Date }],
}, timestamps);
order.index({ user: 1, attempt: 1 }, { unique: true });
order.index({ gatewayOrder: 1 }, { unique: true, sparse: true });
order.index({ payment: 1 }, { unique: true, sparse: true });
order.index({ state: 1, holdUntil: 1 });
export const Order = model('Order', order);

export const UploadedImage = model('UploadedImage', new Schema({
  _id: { type: String, required: true },
  bytes: { type: Buffer, required: true },
}));
