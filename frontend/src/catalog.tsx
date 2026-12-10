import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, ChevronRight, Search, SlidersHorizontal, ZoomIn } from 'lucide-react';
import { message, useRead } from './api';
import { Card, Empty, Favorite, Loading, Photo, Problem, useShop } from './shop';
import { money, type Product, type Results } from './types';

const categories = [
  ['Electronics & Accessories', 'headphones'], ['Fashion', 'sneakers'],
  ['Home & Living', 'chair'], ['Sports & Outdoors', 'bottle'],
];
const catalogLink = (category: string) => '/catalog?' + new URLSearchParams({ category });

export function SearchBox() {
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    const timeout = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(timeout);
  }, [query]);
  const matches = useRead<Results>('/catalog/products?q=' + encodeURIComponent(debounced), debounced.length < 2 || !open);
  function submit(event: FormEvent) {
    event.preventDefault();
    setOpen(false);
    navigate('/catalog?' + new URLSearchParams({ q: query.trim() }));
  }
  return <form className="search" role="search" onSubmit={submit} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>
    <input value={query} onFocus={() => setOpen(true)} onChange={event => { setQuery(event.target.value); setOpen(true); }}
      aria-label="Search products" placeholder="Search products…" autoComplete="off" maxLength={100} />
    <button type="submit" aria-label="Submit search"><Search size={19} /></button>
    {open && debounced.length >= 2 && !!matches.data?.products.length && <ul className="suggestions" aria-label="Search suggestions">
      {matches.data.products.slice(0, 5).map(item => <li key={item.slug}><Link to={'/products/' + item.slug} onClick={() => setOpen(false)}>{item.name}<ChevronRight size={16} /></Link></li>)}
    </ul>}
  </form>;
}

function Shelf({ title, subtitle, path }: { title: string; subtitle: string; path: string }) {
  const data = useRead<Results>('/catalog/products?' + path);
  return <section className="section"><div className="section-heading">
    <div><p className="eyebrow">{subtitle}</p><h2>{title}</h2></div>
    <Link className="text-link" to={'/catalog?' + path}>View all <ArrowRight size={17} /></Link>
  </div><Problem error={data.error} />{data.isLoading ? <Loading /> :
    <div className="product-grid">{data.data?.products.slice(0, 4).map(product => <Card key={product.slug} product={product} />)}</div>}</section>;
}
export function Home() {
  return <>
    <section className="hero layout">
      <div className="hero-copy"><p className="eyebrow">The everyday edit</p>
        <h1>Good things<br />for <em>real life.</em></h1>
        <p>From your first coffee to your next adventure. Discover considered essentials for wherever the day takes you.</p>
        <Link className="button primary" to="/catalog">Explore the collection <ArrowRight size={18} /></Link>
      </div>
      <div className="hero-photo"><Photo src="/products/hero.webp" alt="A collection of home and everyday essentials" eager />
        <Link to={catalogLink('Home & Living')} className="hero-caption">Shop Home & Living <ArrowRight size={17} /></Link>
      </div>
    </section>
    <div className="layout"><section className="section"><div className="section-heading"><div><p className="eyebrow">Find your favorites</p><h2>Shop by category</h2></div></div>
      <div className="category-grid">{categories.map(([name, photo]) => <Link key={name} className="category" to={catalogLink(name)}>
        <Photo src={'/products/' + photo + '.webp'} alt="" /><span>{name}<ArrowRight size={16} /></span>
      </Link>)}</div>
    </section>
      <Shelf title="Featured products" subtitle="Selected for you" path="featured=true" />
      <Shelf title="New arrivals" subtitle="Just added" path="sort=new" />
      <Shelf title="Trending products" subtitle="Popular this month" path="sort=popular" />
    </div>
  </>;
}

export function Catalog() {
  const [params, setParams] = useSearchParams();
  const [showFilters, setShowFilters] = useState(false);
  const data = useRead<Results>('/catalog/products?' + params.toString());
  const facet = useRead<{ categories: string[]; brands: string[]; attributes: string[] }>('/catalog/facets?category=' + encodeURIComponent(params.get('category') || ''));
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== 'page') next.delete('page');
    if (key === 'category') { next.delete('brand'); next.delete('attribute'); }
    setParams(next);
  };
  const select = (key: string, label: string, entries: [string, string][]) => <label>{label}
    <select aria-label={label} value={params.get(key) || ''} onChange={event => update(key, event.target.value)}>
      <option value="">Any</option>{entries.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>;
  const options = (values: string[] = []): [string, string][] => values.map(value => [value, value]);
  const price = (key: string, label: string) => <label>{label}<input type="number" min="0"
    key={key + params.get(key)} defaultValue={params.get(key) ? Number(params.get(key)) / 100 : ''}
    onBlur={event => update(key, event.target.value === '' ? '' : String(Math.round(Number(event.target.value) * 100)))}
    onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>;
  return <div className="layout page">
    <p className="eyebrow"><Link to="/">Home</Link> / Shop</p>
    <h1>{params.get('q') ? 'Results for “' + params.get('q') + '”' : params.get('category') || 'Explore the collection'}</h1>
    <div className="catalog-layout">
      <button className="button secondary filter-toggle" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal size={17} /> Filters</button>
      <aside className={'filters ' + (showFilters ? 'open' : '')}>
        <div className="section-heading"><h2>Filters</h2><button type="button" className="plain" onClick={() => setParams(params.get('q') ? { q: params.get('q')! } : {})}>Clear all</button></div>
        {select('category', 'Category', options(facet.data?.categories))}
        {select('brand', 'Brand', options(facet.data?.brands))}
        {!!facet.data?.attributes.length && select('attribute', 'Product option', options(facet.data.attributes))}
        {price('min', 'Min price (₹)')}{price('max', 'Max price (₹)')}
        {select('stock', 'Availability', [['in', 'In stock'], ['out', 'Out of stock']])}
        {select('discount', 'Minimum discount', [['5', '5%'], ['10', '10%'], ['20', '20%']])}
      </aside>
      <section><div className="catalog-toolbar"><span aria-live="polite">{data.data ? data.data.total + ' products' : ''}</span>
        <label>Sort by <select aria-label="Sort by" value={params.get('sort') || 'relevance'} onChange={event => update('sort', event.target.value)}>
          <option value="relevance">Relevance</option><option value="new">Newest</option><option value="popular">Popularity</option>
          <option value="price-asc">Price · Low to high</option><option value="price-desc">Price · High to low</option>
        </select></label></div>
        <Problem error={data.error} />
        {data.isFetching && !data.data ? <Loading /> : data.data && (data.data.total ?
          <><div className="product-grid catalog-grid">{data.data.products.map(item => <Card key={item.slug} product={item} />)}</div>
            <nav className="pagination" aria-label="Results pages">{Array.from({ length: data.data.pages }, (_, i) => String(i + 1)).map(page =>
              <button key={page} aria-current={(params.get('page') || '1') === page ? 'page' : undefined} onClick={() => update('page', page)}>{page}</button>)}</nav></>
          : <Empty title="No products found" detail="Try a different search or clear the filters." />)}
      </section>
    </div>
  </div>;
}

export function ProductPage() {
  const { slug } = useParams();
  const data = useRead<Product>('/catalog/products/' + slug);
  const [selected, setSelected] = useState('');
  const [image, setImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const { change, items, notice } = useShop();
  const navigate = useNavigate();
  const product = data.data;
  const variant = product?.variants.find(item => item.sku === selected) || product?.variants.find(item => item.stock > 0) || product?.variants[0];
  const related = useRead<Results>('/catalog/products?category=' + encodeURIComponent(product?.category || ''), !product);
  useEffect(() => { setSelected(''); setImage(0); setQuantity(1); }, [slug]);
  if (!product || !variant) return <div className="layout page">{data.isLoading ? <Loading /> : <Problem error={data.error} />}</div>;
  const remaining = Math.max(0, variant.stock - (items[variant.sku] || 0));
  async function add(buy: boolean) {
    if (!variant) return;
    try {
      if (buy) { navigate('/checkout', { state: { items: { [variant.sku]: quantity } } }); return; }
      if (quantity > remaining) throw new Error('Your cart already contains the available quantity.');
      await change(variant.sku, (items[variant.sku] || 0) + quantity);
      notice('Added to your bag');
    } catch (error) { notice(message(error)); }
  }
  return <div className="layout page"><p className="eyebrow"><Link to="/">Home</Link> / <Link to={catalogLink(product.category)}>{product.category}</Link></p>
    <div className="product-detail">
      <div><button className="gallery-main" aria-label="Zoom product image" onClick={() => (document.getElementById('photo-zoom') as HTMLDialogElement).showModal()}>
        <Photo src={product.images[image]} alt={product.name} eager /><ZoomIn /></button>
        <div className="thumbnails">{product.images.map((src, index) => <button key={src} aria-pressed={index === image}
          aria-label={'View image ' + (index + 1)} onClick={() => setImage(index)}><Photo src={src} alt="" /></button>)}</div>
        <dialog id="photo-zoom"><form method="dialog"><button className="button secondary">Close image</button></form><Photo src={product.images[image]} alt={product.name} /></dialog>
      </div>
      <div className="detail-copy"><p className="eyebrow">{product.brand}</p><h1>{product.name}</h1>
        <p className="detail-price">{money(variant.price)} {variant.original > variant.price && <del>{money(variant.original)}</del>}</p>
        <p>{product.description}</p>
        {product.variants.length > 1 && <label>Product option<select value={variant.sku} onChange={event => { setSelected(event.target.value); setQuantity(1); }}>
          {product.variants.map(item => <option key={item.sku} value={item.sku}>{Object.values(item.options).join(' · ')}{item.stock ? '' : ' — sold out'}</option>)}</select></label>}
        <p className="stock">{variant.stock ? variant.stock + ' in stock' : 'Out of stock'}</p>
        <label className="qty-label">Quantity <input type="number" min={1} max={Math.min(99, variant.stock)} value={quantity}
          disabled={!variant.stock} onChange={event => setQuantity(Math.max(1, Math.min(variant.stock, 99, Number(event.target.value) || 1)))} /></label>
        <div className="button-row"><button className="button primary" disabled={!remaining} onClick={() => void add(false)}>Add to Cart</button>
          <button className="button secondary" disabled={!variant.stock} onClick={() => void add(true)}>Buy Now</button><Favorite slug={product.slug} /></div>
        <h2>Specifications</h2><dl className="specs">{Object.entries(product.specs || {}).map(([key, value]) =>
          <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
      </div>
    </div>
    <section className="section"><h2>Related products</h2><div className="product-grid">{related.data?.products.filter(item => item.slug !== slug).slice(0, 4).map(item => <Card key={item.slug} product={item} />)}</div></section>
  </div>;
}
