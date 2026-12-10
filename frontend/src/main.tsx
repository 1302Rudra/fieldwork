import { lazy, StrictMode, Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Provider } from 'react-redux';
import { ArrowUpRight, Heart, LogOut, ShoppingBag, UserRound } from 'lucide-react';
import { store, message } from './api';
import { Profile, SignIn, Wishlist, signOut } from './account';
import { Catalog, Home, ProductPage, SearchBox } from './catalog';
import { Cart, Checkout, Orders } from './checkout';
import { Empty, Loading, ShopProvider, useShop } from './shop';
import './styles.css';

const Admin = lazy(() => import('./admin').then(module => ({ default: module.Admin })));

function Layout() {
  const { user, items, notice } = useShop();
  const location = useLocation();
  const navigate = useNavigate();
  const count = Object.values(items).reduce((sum, qty) => sum + qty, 0);
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);
  const links = ['Electronics & Accessories', 'Fashion', 'Home & Living', 'Sports & Outdoors'];
  return <>
    <a href="#content" className="skip">Skip to content</a>
    <div className="demo-band">Fieldwork shopping demo <span>·</span> Razorpay Test Mode</div>
    <header className="site-header">
      <div className="layout nav-main"><Link className="wordmark" to="/">fieldwork<span>.</span></Link>
        <SearchBox />
        <nav aria-label="Account and shopping" className="nav-actions">
          <Link className="icon" to="/wishlist" aria-label="Wishlist"><Heart size={21} /></Link>
          <Link className="icon" to={user ? '/account' : '/login'} aria-label={user ? 'Your profile' : 'Sign in'}><UserRound size={20} /></Link>
          <Link className="icon bag-link" to="/cart" aria-label={'Shopping bag, ' + count + ' items'}><ShoppingBag size={21} />{count > 0 && <span>{count}</span>}</Link>
          {user && <button className="icon" aria-label="Sign out" onClick={async () => {
            try { await signOut(); navigate('/'); notice('Signed out'); } catch (error) { notice(message(error)); }
          }}><LogOut size={19} /></button>}
        </nav>
      </div>
      <nav className="layout category-nav" aria-label="Categories">
        <NavLink to="/catalog" end>Shop all</NavLink>
        {links.map(name => <Link key={name} to={'/catalog?' + new URLSearchParams({ category: name })}>{name}</Link>)}
      </nav>
    </header>
    <main id="content" tabIndex={-1}><Routes>
      <Route path="/" element={<Home />} /><Route path="/catalog" element={<Catalog />} />
      <Route path="/products/:slug" element={<ProductPage />} /><Route path="/cart" element={<Cart />} />
      <Route path="/wishlist" element={<Wishlist />} /><Route path="/checkout" element={<Checkout />} />
      <Route path="/login" element={<SignIn key="login" />} /><Route path="/signup" element={<SignIn key="signup" signup />} />
      <Route path="/account" element={<Profile />} /><Route path="/orders" element={<Orders />} /><Route path="/orders/:id" element={<Orders />} />
      <Route path="/admin/login" element={<SignIn key="admin" admin />} /><Route path="/admin" element={<Suspense fallback={<div className="layout page"><Loading /></div>}><Admin /></Suspense>} />
      <Route path="*" element={<div className="layout page"><Empty title="Page unavailable" to="/" label="Go to storefront" /></div>} />
    </Routes></main>
    <footer><div className="layout footer-content"><div><Link className="wordmark" to="/">fieldwork<span>.</span></Link>
      <p>Everyday essentials. MCA project demonstration.</p></div>
      <div><Link to="/catalog">Shop all <ArrowUpRight size={16} /></Link><Link to={user?.role === 'admin' ? '/admin' : '/admin/login'}>Admin portal <ArrowUpRight size={16} /></Link></div>
    </div></footer>
  </>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><Provider store={store}><BrowserRouter><ShopProvider><Layout /></ShopProvider></BrowserRouter></Provider></StrictMode>,
);
