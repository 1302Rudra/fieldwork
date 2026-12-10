import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, CreditCard, LockKeyhole, Trash2 } from 'lucide-react';
import { message, useRead, write } from './api';
import { Empty, Loading, Photo, Problem, useShop } from './shop';
import { blankAddress, date, money, type Address, type CartRow, type Items, type Order, type Quote } from './types';

export const addressFields: [keyof Address, string][] = [
  ['name', 'Full name'], ['phone', 'Mobile number'], ['line', 'Street address'], ['city', 'City'], ['state', 'State'], ['pin', 'PIN code'],
];
export function AddressFields({ value, onChange }: { value: Address; onChange: (value: Address) => void }) {
  return <div className="field-grid">{addressFields.map(([key, label]) => <label key={key}>{label}
    <input required value={value[key]} maxLength={key === 'pin' ? 6 : key === 'line' ? 200 : 90}
      inputMode={key === 'phone' || key === 'pin' ? 'tel' : undefined}
      onChange={event => onChange({ ...value, [key]: event.target.value })} /></label>)}</div>;
}

export function Cart() {
  const { items, change, notice } = useShop();
  const [rows, setRows] = useState<CartRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const key = JSON.stringify(items);
  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setError(undefined);
    void write<CartRow[]>('/catalog/cart-preview', JSON.parse(key), 'POST', true)
      .then(value => { if (!ignore) setRows(value); })
      .catch(error => { if (!ignore) setError(error); })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [key]);
  async function update(sku: string, quantity: number) {
    setPending(true);
    try { await change(sku, quantity); } catch (error) { notice(message(error)); } finally { setPending(false); }
  }
  const subtotal = rows.reduce((sum, row) => sum + (row.variant?.price || 0) * row.quantity, 0);
  const valid = rows.length > 0 && rows.every(row => row.product && row.variant && row.variant.stock >= row.quantity);
  return <div className="layout page"><p className="eyebrow">Your collection</p><h1>Shopping bag</h1>
    {!Object.keys(items).length ? <Empty title="Your bag is empty" to="/catalog" label="Explore the collection" />
      : loading ? <Loading /> : error ? <Problem error={error} /> :
      <div className="two-column"><section className="panel cart-list">{rows.map(row => <article className="cart-row" key={row.sku}>
        <Photo src={row.product?.images[0]} alt="" /><div><h2>{row.product ? <Link to={'/products/' + row.product.slug}>{row.product.name}</Link> : 'Unavailable item'}</h2>
          <p>{Object.values(row.variant?.options || {}).join(' · ')}</p>
          {(!row.variant || row.variant.stock < row.quantity) && <p className="error">{row.variant?.stock || 0} available. Update or remove this item.</p>}
          <label className="qty-label">Quantity<input type="number" min="1" max={Math.min(99, row.variant?.stock || 0)}
            key={row.sku + row.quantity} defaultValue={row.quantity} disabled={pending || !row.variant?.stock}
            onBlur={event => { const value = Math.max(1, Math.min(row.variant?.stock || 1, 99, Math.floor(Number(event.target.value)) || 1)); event.target.value = String(value); if (value !== row.quantity) void update(row.sku, value); }}
            onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label></div>
        <div className="cart-end">{row.variant && money(row.quantity * row.variant.price)}
          <button className="icon" aria-label={'Remove ' + (row.product?.name || 'item')} disabled={pending} onClick={() => void update(row.sku, 0)}><Trash2 size={18} /></button></div>
      </article>)}</section><aside className="panel summary"><h2>Order summary</h2><p><span>Subtotal</span><strong>{money(subtotal)}</strong></p><p>Shipping is calculated at checkout.</p>
        {valid ? <Link className="button primary" to="/checkout">Continue to checkout <ArrowRight size={18} /></Link>
          : <button className="button primary" disabled>Continue to checkout</button>}</aside></div>}
  </div>;
}
type Payment = { id: string; gatewayOrder: string; key: string; total: number };
type GatewayResult = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayInstance = { open: () => void; on: (event: string, callback: () => void) => void };
declare global { interface Window { Razorpay?: new (options: object) => RazorpayInstance } }
let gatewayScript: Promise<void> | undefined;
async function openPayment(payment: Payment, complete: (result: GatewayResult) => void, dismiss: () => void, failure: () => void) {
  if (!window.Razorpay) {
    gatewayScript ||= new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve();
      script.onerror = () => { script.remove(); gatewayScript = undefined; reject(new Error('Could not load Razorpay Checkout. Check your connection.')); };
      document.head.append(script);
    });
    await gatewayScript;
  }
  if (!window.Razorpay) throw new Error('Razorpay Checkout is unavailable.');
  const dialog = new window.Razorpay({
    key: payment.key, order_id: payment.gatewayOrder, amount: payment.total, currency: 'INR',
    name: 'Fieldwork', description: 'MCA project · Test payment', handler: complete, modal: { ondismiss: dismiss },
    theme: { color: '#302860' },
  });
  dialog.on('payment.failed', failure);
  dialog.open();
}

export function Checkout() {
  const { user, items: cart, loading, notice } = useShop();
  const navigate = useNavigate();
  const location = useLocation();
  const direct = (location.state as { items?: Items } | null)?.items;
  const items = direct || cart;
  const [shippingAddress, setShipping] = useState<Address>(blankAddress);
  const [billingAddress, setBilling] = useState<Address>(blankAddress);
  const [same, setSame] = useState(true);
  const [summary, setSummary] = useState<Quote>();
  const [attempt, setAttempt] = useState('');
  const [pendingOrder, setPendingOrder] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  const payload = { items, shippingAddress, billingAddress: same ? shippingAddress : billingAddress };
  function resetReview() { setSummary(undefined); setAttempt(''); setError(undefined); }
  if (loading) return <div className="layout page"><Loading /></div>;
  if (!user) return <Navigate to="/login" state={{ next: '/checkout', items: direct }} replace />;
  if (!Object.keys(items).length) return <div className="layout page"><Empty title="Your bag is empty" to="/catalog" label="Shop products" /></div>;
  async function review(event: FormEvent) {
    event.preventDefault(); setPending(true); setError(undefined);
    try {
      setSummary(await write<Quote>('/orders/quote', payload, 'POST', true));
      setAttempt(crypto.randomUUID());
    } catch (error) { setError(error); } finally { setPending(false); }
  }
  async function pay() {
    if (!summary) return;
    setError(undefined); setPending(true);
    try {
      const payment = await write<Payment>('/orders', { ...payload, attempt, fingerprint: summary.fingerprint });
      setPendingOrder(payment.id);
      await openPayment(payment, result => {
        void write<Order>('/orders/' + payment.id + '/verify', result).then(async order => {
          if (!direct && order.state === 'Confirmed') {
            const remaining = { ...cart };
            for (const item of order.lines) {
              const left = (remaining[item.sku] || 0) - item.quantity;
              if (left > 0) remaining[item.sku] = left;
              else delete remaining[item.sku];
            }
            await write('/account/cart', { items: remaining }, 'PUT').catch(() => notice('Order confirmed. Review your cart before shopping again.'));
          }
          navigate('/orders/' + order._id);
        }).catch(error => { setError(error); setPending(false); });
      }, () => navigate('/orders/' + payment.id), () => notice('Payment failed. You can retry while the reservation is active.'));
    } catch (error) { setError(error); setPending(false); }
  }
  return <div className="layout page"><p className="eyebrow"><LockKeyhole size={14} /> Razorpay Test Mode</p><h1>Checkout</h1>
    <p className="notice">Demo checkout. Use sample address details and Razorpay test payment information.</p>
    <div className="two-column"><form className="panel" onSubmit={review}><h2>Shipping address</h2>
      {!!user.addresses?.length && <label>Saved address<select defaultValue="" onChange={event => {
        if (event.target.value !== '') setShipping(user.addresses[Number(event.target.value)]);
        resetReview();
      }}><option value="">Enter an address</option>{user.addresses.map((address, index) =>
        <option value={index} key={index}>{address.name} · {address.city} · {address.pin}</option>)}</select></label>}
      <AddressFields value={shippingAddress} onChange={value => { setShipping(value); resetReview(); }} />
      <label className="check"><input type="checkbox" checked={same} onChange={event => { setSame(event.target.checked); resetReview(); }} /> Billing address is the same</label>
      {!same && <><h2>Billing address</h2><AddressFields value={billingAddress} onChange={value => { setBilling(value); resetReview(); }} /></>}
      <button className="button secondary" disabled={pending || !!pendingOrder}>Review order</button>
    </form><aside className="panel summary"><h2>Order summary</h2><Problem error={error} />
      {pendingOrder && <Link to={'/orders/' + pendingOrder} className="text-link">View pending order <ArrowRight size={16} /></Link>}
      {summary ? <><ul className="summary-lines">{summary.lines.map(line => <li key={line.sku}><span>{line.name} × {line.quantity}</span><strong>{money(line.price * line.quantity)}</strong></li>)}</ul>
        <p><span>Subtotal</span><strong>{money(summary.subtotal)}</strong></p><p><span>Shipping</span><strong>{money(summary.shipping)}</strong></p>
        <p className="total"><span>Total</span><strong>{money(summary.total)}</strong></p>
        <button className="button primary" disabled={pending || !!pendingOrder} onClick={() => void pay()}><CreditCard size={18} /> Pay {money(summary.total)}</button>
      </> : <p>Review your address to see delivery charges and your final total.</p>}
    </aside></div>
  </div>;
}

export function Orders() {
  const { user, loading } = useShop();
  const { id } = useParams();
  const result = useRead<Order[]>('/orders', !user || !!id);
  const detail = useRead<Order>('/orders/' + id, !user || !id, 7000);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  if (loading) return <div className="layout page"><Loading /></div>;
  if (!user) return <Navigate to="/login" state={{ next: '/orders' }} replace />;
  const order = detail.data;
  async function retry() {
    setError(undefined); setBusy(true);
    try {
      const payment = await write<Payment>('/orders/' + id + '/payment', undefined, 'GET', true);
      await openPayment(payment, result => {
        void write('/orders/' + id + '/verify', result).catch(setError).finally(() => setBusy(false));
      }, () => setBusy(false), () => setError(new Error('Payment failed. Retry while the hold is active.')));
    } catch (error) { setBusy(false); setError(error); }
  }
  return <div className="layout page"><p className="eyebrow">Your account</p><h1>{id ? 'Order details' : 'Your orders'}</h1>
    <Problem error={id ? detail.error : result.error} />
    {id ? order ? <div className="two-column"><section className="panel">
      <span className="status">{order.state}</span><p>Placed {date(order.createdAt)}</p><p className="muted">Order {order._id}</p>
      <ul className="summary-lines">{order.lines.map(line => <li key={line.sku}><span>{line.name} × {line.quantity}</span><strong>{money(line.price * line.quantity)}</strong></li>)}</ul>
      <p>Shipping {money(order.shipping)}</p><p className="total">Total {money(order.total)}</p>
      <h2>Shipping to</h2><p>{order.shippingAddress.name} · {order.shippingAddress.line}, {order.shippingAddress.city} {order.shippingAddress.pin}</p>
      <p className="muted">Fieldwork demo receipt · Test Mode</p>
    </section><aside className="panel"><h2>Tracking</h2><ol className="timeline">{order.history.map(item =>
      <li key={item.state}><strong>{item.state}</strong><span>{date(item.at)}</span></li>)}</ol>
      {order.state === 'Pending Payment' && !!order.holdUntil && Date.parse(order.holdUntil) > Date.now() && <button className="button primary" disabled={busy} onClick={() => void retry()}>Retry payment</button>}
      {order.exception && <p className="notice">This payment needs administrator review.</p>}<Problem error={error} />
    </aside></div> : detail.isLoading && <Loading /> : result.data?.length ? <div className="panel order-list">{result.data.map(item =>
      <Link to={'/orders/' + item._id} key={item._id}><span><strong>{date(item.createdAt)}</strong><small>{item.state}</small></span><span>{money(item.total)} <ArrowRight size={16} /></span></Link>)}</div>
      : result.isLoading ? <Loading /> : result.data && <Empty title="No orders yet" to="/catalog" label="Start shopping" />}
  </div>;
}
