export type Items = Record<string, number>;
export type Address = { name: string; phone: string; line: string; city: string; state: string; pin: string };
export const blankAddress: Address = { name: '', phone: '', line: '', city: '', state: '', pin: '' };
export type User = { _id: string; name: string; email: string; role: 'shopper' | 'admin'; cart: Items; wishlist: string[]; addresses: Address[] };
export type Variant = { sku: string; options: Record<string, string>; price: number; original: number; stock: number };
export type Product = {
  _id: string; slug: string; name: string; brand: string; category: string; subcategory: string;
  description: string; images: string[]; specs: Record<string, string>; keywords: string[];
  featured: boolean; active: boolean; available: boolean; variant: Variant; variants: Variant[];
};
export type Results = { products: Product[]; pages: number; total: number };
export type CartRow = { sku: string; quantity: number; variant?: Variant; product?: Product };
export type Line = { sku: string; name: string; label: string; price: number; quantity: number };
export type Quote = { lines: Line[]; total: number; subtotal: number; shipping: number; fingerprint: string };
export type Order = Quote & {
  _id: string; state: string; createdAt: string; holdUntil?: string; exception?: string;
  shippingAddress: Address; billingAddress: Address; history: { state: string; at: string }[];
  user?: { name: string; email: string };
};
export const money = (paise: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: paise % 100 ? 2 : 0,
}).format(paise / 100);
export const date = (value: string) => new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
