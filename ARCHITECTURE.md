# Architecture

The root npm workspace starts the Vite frontend and Express API together. The Vite proxy keeps browser API requests same-origin during development. The local API binds to localhost. Public hosting uses Vercel rewrites to Render for API calls and uploaded images, with MongoDB Atlas as the persistent database.

```text
Browser → React Router and RTK Query → Express routes → Mongoose → local MongoDB
                                            ↓
                                      Razorpay Test Mode
```

- `frontend/src` contains storefront, checkout, account and Admin views. RTK Query handles server data, URL parameters handle catalog navigation, and component state handles forms. Browser storage holds guest SKU counts.
- `backend/src/accounts.ts`, `catalog.ts`, `orders.ts`, and `management.ts` group routes by domain. The shared HTTP handler maps validation, permission and application errors to responses.
- Checkout quotes canonical SKU data, revalidates the quote during reservation, and writes the stock hold and pending order in one MongoDB transaction. The payment gateway call follows the transaction. A unique shopper/attempt pair makes repeats reuse the local order.
- Browser payment callbacks are signed and checked against Razorpay's payment API. Signed capture webhooks enter the same state update. The reservation deadline and conditional update keep expiry and capture from both winning.
- The Express interval expires holds and checks unresolved gateway orders. The database records the reservation and the gateway order, so routine checks resume on restart. An indeterminate gateway-order creation is flagged and its reservation expires. Late captures require Admin reconciliation in the Razorpay dashboard.
- Admin screens use the same React app and API. Server role checks protect every admin route. The chart is loaded with the Admin page to keep the storefront bundle smaller.
