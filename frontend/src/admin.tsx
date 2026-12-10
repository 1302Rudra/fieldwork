import { useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Boxes, ChartColumn, Package, Users } from 'lucide-react';
import { useRead, write } from './api';
import { date, money, type Order, type Product, type Variant } from './types';
import { Empty, Loading, Photo, Problem, useShop } from './shop';

const nextState: Record<string, string> = { Confirmed: 'Processing', Processing: 'Shipped', Shipped: 'Out for Delivery', 'Out for Delivery': 'Delivered' };
const sections = [['overview', 'Overview', ChartColumn], ['products', 'Products', Boxes], ['orders', 'Orders', Package], ['customers', 'Customers', Users]] as const;
type Stats = { customers: number; products: number; orders: number; sales: { _id: string; total: number }[]; revenue: number; lowStock: Variant[] };
type EditorProduct = Pick<Product, 'name' | 'brand' | 'category' | 'subcategory' | 'description' | 'keywords' | 'images' | 'specs' | 'featured' | 'variants'>;
const emptyProduct: EditorProduct = {
  name: '', brand: '', category: '', subcategory: '', description: '', keywords: [], images: [], specs: {}, featured: false,
  variants: [{ sku: '', options: {}, original: 0, price: 0, stock: 0 }],
};

function Editor({ product, onClose }: { product?: Product; onClose: () => void }) {
  const [value, setValue] = useState<EditorProduct>(product || emptyProduct);
  const [specText, setSpecText] = useState(Object.entries(value.specs || {}).map(([key, val]) => key + ': ' + val).join('\n'));
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const facets = useRead<{ categories: string[]; brands: string[] }>('/catalog/facets');
  const fields = [['name', 'Name'], ['brand', 'Brand'], ['category', 'Category'], ['subcategory', 'Subcategory']] as const;
  async function save(event: FormEvent) {
    event.preventDefault(); setError(undefined); setBusy(true);
    try {
      const specs = Object.fromEntries(specText.split('\n').flatMap(line => {
        const colon = line.indexOf(':');
        return colon > 0 ? [[line.slice(0, colon).trim(), line.slice(colon + 1).trim()]] : [];
      }));
      const keywords = value.keywords.map(keyword => keyword.trim()).filter(Boolean);
      await write('/admin/products' + (product ? '/' + product._id : ''), { ...value, specs, keywords }, product ? 'PUT' : 'POST');
      onClose();
    } catch (error) { setError(error); } finally { setBusy(false); }
  }
  async function upload(file: File) {
    const body = new FormData(); body.set('image', file); setBusy(true); setError(undefined);
    try {
      const { path } = await write<{ path: string }>('/admin/images', body);
      setValue(old => ({ ...old, images: [...old.images, path] }));
    } catch (error) { setError(error); } finally { setBusy(false); }
  }
  function updateVariant(index: number, update: Partial<Variant>) {
    setValue({ ...value, variants: value.variants.map((row, i) => i === index ? { ...row, ...update } : row) });
  }
  return <form className="panel admin-editor" onSubmit={save}>
    <div className="section-heading"><h2>{product ? 'Edit product' : 'New product'}</h2><button type="button" className="plain" onClick={onClose}>Close</button></div>
    <div className="field-grid">{fields.map(([key, label]) => <label key={key}>{label}
      <input value={value[key]} required maxLength={120} list={key === 'category' || key === 'brand' ? 'editor-' + key : undefined}
        onChange={event => setValue({ ...value, [key]: event.target.value })} /></label>)}</div>
    <datalist id="editor-category">{facets.data?.categories.map(item => <option key={item} value={item} />)}</datalist>
    <datalist id="editor-brand">{facets.data?.brands.map(item => <option key={item} value={item} />)}</datalist>
    <label>Description<textarea value={value.description} required minLength={10} rows={3} onChange={event => setValue({ ...value, description: event.target.value })} /></label>
    <label>Keywords, comma separated<input value={value.keywords.join(',')} onChange={event => setValue({ ...value, keywords: event.target.value.split(',') })} /></label>
    <label>Specifications (one name and value per line)<textarea value={specText} rows={3} onChange={event => setSpecText(event.target.value)} placeholder="Material: Cotton" /></label>
    <label>Upload image<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || value.images.length >= 8}
      onChange={event => { if (event.target.files?.[0]) void upload(event.target.files[0]); event.target.value = ''; }} /></label>
    <div className="thumbnails">{value.images.map((src, index) => <div key={src + index}><Photo src={src} alt="" />
      <button type="button" className="plain" onClick={() => setValue({ ...value, images: value.images.filter((_, i) => i !== index) })}>Remove</button></div>)}</div>
    <label className="check"><input type="checkbox" checked={value.featured} onChange={event => setValue({ ...value, featured: event.target.checked })} /> Featured</label>
    {value.variants.map((row, index) => <fieldset key={index}><legend>SKU {index + 1}</legend><div className="field-grid">
      <label>SKU<input required pattern={'[A-Za-z0-9_\\-]+'} value={row.sku} onChange={event => updateVariant(index, { sku: event.target.value })} /></label>
      <label>Size<input value={row.options.Size || ''} onChange={event => {
        const options = { ...row.options };
        if (event.target.value) options.Size = event.target.value; else delete options.Size;
        updateVariant(index, { options });
      }} /></label>
      <label>Feature<input value={row.options.Feature || ''} onChange={event => {
        const options = { ...row.options };
        if (event.target.value) options.Feature = event.target.value; else delete options.Feature;
        updateVariant(index, { options });
      }} /></label>
      <label>Current price (₹)<input required type="number" min={1} step="0.01" value={row.price / 100} onChange={event => updateVariant(index, { price: Math.round(Number(event.target.value) * 100) })} /></label>
      <label>Original price (₹)<input required type="number" min={1} step="0.01" value={row.original / 100} onChange={event => updateVariant(index, { original: Math.round(Number(event.target.value) * 100) })} /></label>
      <label>Available stock<input required type="number" min={0} value={row.stock} onChange={event => updateVariant(index, { stock: Number(event.target.value) })} /></label>
    </div>{value.variants.length > 1 && <button type="button" className="plain" onClick={() => setValue({ ...value, variants: value.variants.filter((_, i) => i !== index) })}>Remove SKU</button>}</fieldset>)}
    <div className="button-row"><button type="button" className="button secondary" onClick={() => setValue({ ...value, variants: [...value.variants, { ...emptyProduct.variants[0] }] })}>Add SKU</button>
      <button className="button primary" disabled={busy}>Save product</button></div><Problem error={error} />
  </form>;
}

export function Admin() {
  const { user, loading } = useShop();
  const [params, setParams] = useSearchParams();
  const active = params.get('tab') || 'overview';
  const allowed = user?.role === 'admin';
  const stats = useRead<Stats>('/admin/stats', !allowed || active !== 'overview');
  const products = useRead<Product[]>('/admin/products', !allowed || active !== 'products');
  const orders = useRead<Order[]>('/admin/orders', !allowed || !['overview', 'orders'].includes(active));
  const customers = useRead<{ _id: string; name: string; email: string; createdAt: string }[]>('/admin/customers', !allowed || active !== 'customers');
  const [edit, setEdit] = useState<Product | 'new'>();
  const [query, setQuery] = useState('');
  const [error, setError] = useState<unknown>();
  if (loading) return <div className="layout page"><Loading /></div>;
  if (!allowed) return <Navigate to="/admin/login" replace />;
  async function mutate(url: string, value: unknown) {
    setError(undefined);
    try { await write(url, value, 'PATCH'); } catch (error) { setError(error); }
  }
  const match = (text: string) => text.toLowerCase().includes(query.toLowerCase().trim());
  return <div className="layout page"><p className="eyebrow">Fieldwork administration</p><h1>Store dashboard</h1>
    <div className="admin-layout"><nav className="admin-nav panel" aria-label="Administration sections">{sections.map(([id, label, Icon]) =>
      <button key={id} aria-current={active === id ? 'page' : undefined} onClick={() => { setParams(id === 'overview' ? {} : { tab: id }); setEdit(undefined); setQuery(''); setError(undefined); }}>
        <Icon size={18} />{label}</button>)}</nav>
      <div className="admin-main"><Problem error={error || stats.error || products.error || orders.error || customers.error} />
      {active === 'overview' && (stats.isLoading ? <Loading /> : stats.data && <><div className="metrics">{[
        ['Shoppers', stats.data.customers], ['Products', stats.data.products], ['Orders', stats.data.orders], ['Captured sales', money(stats.data.revenue)],
      ].map(([label, value]) => <article className="panel" key={label}><p>{label}</p><strong>{value}</strong></article>)}</div>
        <div className="two-column dashboard-grid"><section className="panel"><h2>Daily sales</h2>
          {stats.data.sales.length ? <div className="chart" aria-label="Daily captured sales">
            <ResponsiveContainer width="100%" height={220}><BarChart data={stats.data.sales.map(row => ({ date: row._id, rupees: row.total / 100 }))}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" /><YAxis /><Tooltip /><Bar dataKey="rupees" fill="#544794" /></BarChart></ResponsiveContainer></div>
            : <p>No verified sales yet.</p>}</section>
          <section className="panel"><h2>Low stock</h2><ul className="summary-lines">{stats.data.lowStock.map(row => <li key={row.sku}><span>{row.sku}</span><strong>{row.stock}</strong></li>)}</ul></section></div>
        <section className="panel"><h2>Recent orders</h2>{orders.data?.length ? <ul className="summary-lines">{orders.data.slice(0, 5).map(row =>
          <li key={row._id}><span>{row.user?.name} · {row.state}</span><strong>{money(row.total)}</strong></li>)}</ul> : <p>No orders yet.</p>}</section></>)}
      {active === 'products' && <><div className="admin-toolbar"><input aria-label="Find products" placeholder="Find products…" value={query} onChange={event => setQuery(event.target.value)} />
        <button className="button primary" onClick={() => setEdit('new')}>Add product</button></div>
        {edit && <Editor key={edit === 'new' ? 'new' : edit._id} product={edit === 'new' ? undefined : edit} onClose={() => setEdit(undefined)} />}
        {products.isLoading ? <Loading /> : <div className="table-wrap panel"><table><thead><tr><th>Product</th><th>Available stock</th><th>Actions</th></tr></thead><tbody>
          {products.data?.filter(item => match(item.name + ' ' + item.brand)).map(item => <tr key={item._id}>
            <td><strong>{item.name}</strong><small>{item.active ? item.category : 'Archived'}</small></td><td>{item.variants.reduce((sum, row) => sum + row.stock, 0)}</td>
            <td><button className="plain" onClick={() => { setEdit(item); window.scrollTo({ top: 0 }); }}>Edit</button>{' · '}
              <button className="plain" onClick={() => void mutate('/admin/products/' + item._id + '/archive', { active: !item.active })}>{item.active ? 'Archive' : 'Restore'}</button></td></tr>)}
        </tbody></table></div>}</>}
      {active === 'orders' && (orders.isLoading ? <Loading /> : orders.data?.length ? <div className="table-wrap panel"><table>
        <thead><tr><th>Order</th><th>Total</th><th>Status</th><th>Next step</th></tr></thead><tbody>{orders.data.map(order => <tr key={order._id}>
          <td><strong>{order.user?.name || 'Shopper'}</strong><small>{order._id}</small><small>{date(order.createdAt)}</small>
            <details><summary>Items and address</summary>
              <ul className="summary-lines">{order.lines.map(line => <li key={line.sku}>{line.name} × {line.quantity}</li>)}</ul>
              <p>{order.shippingAddress.name} · {order.shippingAddress.line}, {order.shippingAddress.city} {order.shippingAddress.pin}</p>
            </details>{order.exception && <p className="error">{order.exception}</p>}</td>
          <td>{money(order.total)}</td><td><span className="status">{order.state}</span></td>
          <td>{nextState[order.state] && <button className="plain" onClick={() => void mutate('/admin/orders/' + order._id, { state: nextState[order.state] })}>{nextState[order.state]}</button>}</td>
        </tr>)}</tbody></table></div> : <Empty title="No orders yet" />)}
      {active === 'customers' && <><div className="admin-toolbar"><input aria-label="Find customers" placeholder="Find customers…"
        value={query} onChange={event => setQuery(event.target.value)} /></div>
        {customers.isLoading ? <Loading /> : customers.data?.length ? <div className="table-wrap panel"><table><thead><tr><th>Name</th><th>Email</th><th>Joined</th></tr></thead>
          <tbody>{customers.data.filter(item => match(item.name + ' ' + item.email)).map(item => <tr key={item._id}><td>{item.name}</td><td>{item.email}</td><td>{date(item.createdAt)}</td></tr>)}</tbody></table></div>
          : <Empty title="No customers yet" />}</>}
      {!sections.some(([id]) => id === active) && <Empty title="Section unavailable" to="/admin" label="Open dashboard" />}
      </div></div><p className="admin-return"><Link to="/">Return to storefront</Link></p>
  </div>;
}
