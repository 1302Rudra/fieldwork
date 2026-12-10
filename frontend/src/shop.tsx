import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Heart, ImageOff, PackageOpen } from 'lucide-react';
import { message, useRead, write } from './api';
import { money, type Items, type Product, type User } from './types';

const Shop = createContext<{
  user?: User; loading: boolean; items: Items;
  change: (sku: string, quantity: number) => Promise<void>;
  notice: (value: string) => void;
  merge: () => Promise<void>;
} | null>(null);
export function useShop() { return useContext(Shop)!; }
const storage = 'fieldwork-cart';

export function ShopProvider({ children }: { children: ReactNode }) {
  const session = useRead<User>('/account/me');
  const [guest, setGuest] = useState<Items>(() => {
    try { return JSON.parse(localStorage.getItem(storage) || '{}'); } catch { return {}; }
  });
  const [toast, notice] = useState('');
  useEffect(() => { if (toast) { const timer = setTimeout(() => notice(''), 3500); return () => clearTimeout(timer); } }, [toast]);
  useEffect(() => { localStorage.setItem(storage, JSON.stringify(guest)); }, [guest]);
  const items = session.data ? session.data.cart || {} : guest;
  async function change(sku: string, quantity: number) {
    const next = { ...items };
    if (quantity > 0) next[sku] = quantity;
    else delete next[sku];
    if (session.data) await write('/account/cart', { items: next }, 'PUT');
    else setGuest(next);
  }
  async function merge() {
    if (Object.keys(guest).length) {
      await write('/account/cart', { items: guest, merge: true }, 'PUT');
      setGuest({});
    }
  }
  return <Shop.Provider value={{ user: session.data, loading: session.isLoading, items, change, notice, merge }}>
    {children}<div className="toast-area" aria-live="polite">{toast && <div className="toast">{toast}</div>}</div>
  </Shop.Provider>;
}
export function Photo({ src, alt, className = '', eager = false }: { src?: string; alt: string; className?: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return src && !failed
    ? <img className={className} src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} onError={() => setFailed(true)} />
    : <span className={'image-fallback ' + className} role="img" aria-label={alt + ' — image unavailable'}><ImageOff /></span>;
}
export function Favorite({ slug, className = '' }: { slug: string; className?: string }) {
  const { user, notice } = useShop();
  const navigate = useNavigate();
  const saved = !!user?.wishlist?.includes(slug);
  return <button type="button" className={'icon favorite ' + className} aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
    aria-pressed={saved} onClick={async () => {
      if (!user) { navigate('/login'); return; }
      try { await write('/account/wishlist/' + slug, { saved: !saved }, 'PUT'); notice(saved ? 'Removed from wishlist' : 'Saved to wishlist'); }
      catch (error) { notice(message(error)); }
    }}><Heart fill={saved ? 'currentColor' : 'none'} size={18} /></button>;
}
export function Card({ product }: { product: Product }) {
  const variant = product.variant;
  const discount = Math.round(100 * (variant.original - variant.price) / variant.original);
  return <article className="product-card">
    <div className="product-image"><Link to={'/products/' + product.slug}><Photo src={product.images[0]} alt={product.name} /></Link>
      {discount > 0 && <span className="discount">{discount}% off</span>}<Favorite slug={product.slug} />
    </div>
    <div className="product-meta"><span>{product.brand}</span>{!product.available && <span>Out of stock</span>}</div>
    <Link className="product-title" to={'/products/' + product.slug}>{product.name}<ArrowUpRight size={16} /></Link>
    <div className="price">{money(variant.price)} {discount > 0 && <del>{money(variant.original)}</del>}</div>
  </article>;
}
export function Empty({ title, detail, to, label }: { title: string; detail?: string; to?: string; label?: string }) {
  return <div className="empty"><PackageOpen size={34} strokeWidth={1.4} /><h2>{title}</h2>{detail && <p>{detail}</p>}{to && <Link className="button primary" to={to}>{label}</Link>}</div>;
}
export function Loading() { return <div className="skeleton-grid" aria-label="Loading"><div /><div /><div /><div /></div>; }
export function Problem({ error }: { error: unknown }) { return error ? <p className="error" role="alert">{message(error)}</p> : null; }
