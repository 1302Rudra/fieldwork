import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { api, store, useRead, write } from './api';
import { AddressFields } from './checkout';
import { Card, Empty, Loading, Photo, Problem, useShop } from './shop';
import { blankAddress, type Address, type Items, type Product } from './types';

export function SignIn({ signup = false, admin = false }: { signup?: boolean; admin?: boolean }) {
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const { merge } = useShop();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as { next?: string; items?: Items } | null;
  const title = admin ? 'Staff sign in' : signup ? 'Create your account' : 'Welcome back';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(undefined);
    const input = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (signup) await write('/account/signup', input);
      await write('/account/' + (admin ? 'admin-login' : 'login'), input);
      if (!admin) await merge();
      navigate(admin ? '/admin' : state?.next || '/account', { replace: true, state: { items: state?.items } });
    } catch (error) { setError(error); } finally { setBusy(false); }
  }
  return <div className="layout page auth-layout"><section className="auth-image">
    <Photo src={admin ? '/products/keyboard.webp' : '/products/hero.webp'} alt="" eager />
    <div><span>Fieldwork.</span><p>{admin ? 'Store management' : 'Good things for real life.'}</p></div>
  </section><section className="auth-form panel"><p className="eyebrow">{admin ? <><LockKeyhole size={14} /> Administration</> : 'Your Fieldwork account'}</p>
    <h1>{title}</h1>
    <form key={title} onSubmit={submit}>
      {signup && <label>Name<input name="name" autoComplete="name" required minLength={2} maxLength={90} /></label>}
      <label>Email<input name="email" type="email" autoComplete="email" required /></label>
      <label>Password<span className="password"><input name="password" type={visible ? 'text' : 'password'} required minLength={10}
        maxLength={72} autoComplete={signup ? 'new-password' : 'current-password'} />
        <button className="icon" type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
      {signup && <small>Use at least 10 characters.</small>}<Problem error={error} />
      <button className="button primary" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'} <ArrowRight size={17} /></button>
    </form>
    {!admin && <p>{signup ? 'Already have an account?' : 'New to Fieldwork?'} <Link to={signup ? '/login' : '/signup'} state={state}>{signup ? 'Sign in' : 'Create an account'}</Link></p>}
  </section></div>;
}

export async function signOut() {
  await write('/account/logout', undefined, 'POST', true);
  store.dispatch(api.util.resetApiState());
}

export function Profile() {
  const { user, loading, notice } = useShop();
  const [name, setName] = useState('');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (user) { setName(user.name); setAddresses(user.addresses || []); }
  }, [user?._id]);
  if (loading) return <div className="layout page"><Loading /></div>;
  if (!user) return <Navigate to="/login" replace />;
  async function save(event: FormEvent) {
    event.preventDefault(); setError(undefined); setBusy(true);
    try { await write('/account/me', { name, addresses }, 'PUT'); notice('Profile saved'); }
    catch (error) { setError(error); } finally { setBusy(false); }
  }
  return <div className="layout page"><p className="eyebrow">Your account</p><h1>Profile</h1>
    <div className="two-column"><form className="panel" onSubmit={save}>
      <h2>Account details</h2><label>Name<input value={name} minLength={2} maxLength={90} required onChange={event => setName(event.target.value)} /></label>
      <p className="muted">{user.email}</p><h2>Saved addresses</h2>
      {addresses.map((address, index) => <fieldset key={index}><legend>Address {index + 1}</legend>
        <AddressFields value={address} onChange={value => setAddresses(previous => previous.map((item, row) => row === index ? value : item))} />
        <button type="button" className="plain" onClick={() => setAddresses(previous => previous.filter((_, row) => row !== index))}>Remove address</button>
      </fieldset>)}
      <div className="button-row"><button type="button" className="button secondary" disabled={addresses.length >= 10} onClick={() => setAddresses([...addresses, blankAddress])}>Add address</button>
        <button className="button primary" disabled={busy}>Save profile</button></div><Problem error={error} />
    </form><aside className="panel order-list"><Link to="/orders">Order history <ArrowRight size={17} /></Link><Link to="/wishlist">Wishlist <ArrowRight size={17} /></Link>
      {user.role === 'admin' && <Link to="/admin">Admin dashboard <ArrowRight size={17} /></Link>}</aside></div>
  </div>;
}

function WishCard({ slug }: { slug: string }) {
  const { data } = useRead<Product>('/catalog/products/' + slug);
  if (!data?.variants.length) return null;
  return <Card product={{ ...data, variant: data.variants[0], available: data.variants.some(item => item.stock > 0) }} />;
}
export function Wishlist() {
  const { user, loading } = useShop();
  if (loading) return <div className="layout page"><Loading /></div>;
  if (!user) return <Navigate to="/login" state={{ next: '/wishlist' }} replace />;
  return <div className="layout page"><p className="eyebrow">Your collection</p><h1>Wishlist</h1>
    {user.wishlist?.length ? <div className="product-grid">{user.wishlist.map(slug => <WishCard slug={slug} key={slug} />)}</div>
      : <Empty title="Nothing saved yet" detail="Save your favorites as you shop." to="/catalog" label="Browse products" />}
  </div>;
}
