# Security

- Shopper and Admin sign-in use bcrypt password hashes, short-lived signed JWT access cookies, and opaque rotating refresh cookies. Refresh tokens are hashed in MongoDB. The API checks session revocation on protected requests.
- Cookies are HttpOnly and SameSite=Lax. Hosted deployments use HTTPS and Secure cookies through the same-origin Vercel proxy. Render allows CORS credentials only for the configured storefront origin. Mutation routes also check this origin. Signed webhooks use their own authentication.
- Admin authorization and order ownership are checked by the API. Signup always creates a shopper. The first Admin is created locally from configured credentials.
- The server validates input with Zod, uses fixed Mongoose predicates and escaped-free token search, rate-limits account and API requests, and emits Helmet headers. The frontend renders untrusted text through React. Uploads are size-checked, decoded, resized and re-encoded without source metadata.
- Razorpay credentials remain in `backend/.env`, which is ignored. The app only accepts Test Mode key IDs. Compare signatures, amount, currency, upstream order ID and reservation state before confirming. Never share a test or live key secret in source files.
- State and order history use conditional updates. Inventory changes for holds and expiry are transactional. Exception flags are used for mismatched or late captures.
