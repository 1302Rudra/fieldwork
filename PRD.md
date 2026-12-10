# MCA online shopping system

Status: approved for the MCA submission.

The submission is a local-first, single-merchant demonstration for physical products in India, priced in INR. This specification takes precedence where it simplifies earlier decisions in [GRILLING.md](GRILLING.md).

## Shopper experience

- Responsive, photo-led storefront, separate shopper signup and login, and a separate Admin login. Use clearly labeled demo checkout and sample address guidance.
- Homepage with seeded banners, categories and featured products, plus new arrivals and trending calculated from delivered sales.
- Seed 48 products across Electronics & Accessories, Fashion, Home & Living, and Sports & Outdoors. Include realistic descriptions, sizes and other variants where applicable, SKU-level stock and prices, discounts, specifications, and out-of-stock scenarios. Use licensed photos with a source record and fallback.
- Search with debounced autocomplete, shareable filters and numbered pages. Support name, brand, category and keywords, plus price, discount, stock and category-specific filters. Sort by relevance, price, popularity or newest. Variant filters match a single SKU. Product details include gallery and zoom, quantity, related products, cart, wishlist and Buy Now.
- Persistent guest cart merged at sign-in using the larger quantity for identical SKUs, with stock conflicts flagged. Provide a persistent account wishlist and saved addresses.
- Require shopper sign-in for checkout. Validate serviceable Indian PIN codes, calculate INR totals in paise using displayed item prices and a configurable flat shipping fee, and save immutable checkout details on the order. Show order details as the demo receipt.
- Use Razorpay Test Mode. Verify checkout and signed webhook events on the server and confirm only an expected captured payment for an active reservation. Use a 15-minute all-or-nothing stock hold, a stable checkout attempt ID and retries within the original hold. Release expired reservations safely. Flag late captures for manual Test Mode reconciliation.
- Give shoppers access to their own order history and a timestamped tracking timeline. Admin advances Confirmed orders through Processing, Shipped, Out for Delivery and Delivered.

## Administration

- Bootstrap Admin through a local setup command. Public signup creates shoppers only.
- Create, edit and archive products, upload and validate images, and manage SKU stock. Allow category and brand selection from the seeded catalog and basic customer lookup.
- View orders, update fulfillment, and see payment exceptions. Show user, product, order and captured-sales totals, a basic sales chart, recent orders and low-stock items.

## Technical defaults proposed for approval

- One npm-workspaces repository with a React/Vite frontend and an Express API in strict TypeScript. Use React Router, Tailwind, Redux Toolkit and RTK Query using its fetch client, Mongoose, Lucide and Recharts. Use server-side validation for inputs and enforce ownership and Admin permissions there.
- Use the installed MongoDB locally with a named project database. Checkout requires a transaction-capable local replica set. Where needed, run an isolated local replica set without altering existing data. Use a small periodic expiry and payment reconciliation task inside Express. Persist its source state on orders in MongoDB so a restart can resume. A separate worker and generic job queue are outside the revised scope.
- Use bcrypt, short-lived JWT sessions with rotating refresh tokens, cookie protections and CSRF checks, Helmet, rate limits, centralized error handling and environment-based secrets. Use the Vite proxy for local same-origin requests and HTTPS for any hosted demo. Keep a signed webhook endpoint available for fixtures and optional tunnel testing.
- Target WCAG 2.2 AA for app-owned screens. Check keyboard and screen-reader use on critical flows and test responsive layouts.

## Deferred from the submission

Public hosting, live payments, Cash on Delivery, real fulfillment, after-payment cancellation, returns and in-app refunds, coupons, separate tax calculations, PDF invoices, reviews and rating filters, homepage editing, report exports, email workflows, MFA and separate staff roles.
