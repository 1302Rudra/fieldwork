# Test report

Run on 10 December 2026 using Windows, Node.js 26, local MongoDB 9, and Chrome.

| Check | Result |
| --- | --- |
| TypeScript and production build | Passed for both workspaces |
| Local setup | Isolated MongoDB replica set initialized, Admin account created, and 48 listings seeded. All 32 distinct catalog image URLs returned an image from the local server |
| Backend test suite | Six tests passed against a disposable local MongoDB database. Covered authentication, permissions, catalog filtering, persistent saved data, concurrent checkout, duplicate attempts, payment and webhook verification, expiration, late capture, tracking and Admin management |
| Browser suite | Three tests passed in Chrome. Covered desktop search, gallery and cart, mobile filters, signup, wishlist, checkout review and the Admin dashboard |
| Automated accessibility | The Chrome storefront axe scan found zero violations for its configured WCAG A/AA rules. Keyboard interactions were exercised for search suggestions and gallery dismissal |
| Razorpay Test Mode credentials | External, read-only authorization check returned HTTP 401. Gateway checkout was exercised through controlled API fixtures. A real Test Mode capture and delivery from a public Razorpay webhook remain unverified |
| Manual screen-reader walkthrough | Pending. Browser keyboard checks and the automated scan cover a subset of accessibility behavior |

For a gateway smoke test with valid credentials, follow the [viva walkthrough](README.md), pay in Test Mode, confirm the stored order status, and advance it from the Admin dashboard. For a live webhook smoke test, configure the optional HTTPS tunnel and the signing secret.

## Public deployment preparation

- The production build passed. The compiled API started with `NODE_ENV=production` on an overridden port using the local replica set. Health, access to all 48 listings, Secure and HttpOnly login cookies, authenticated Admin access, and rejection of foreign-origin mutations passed.
- Seven backend tests passed, including exact-origin CORS preflight and upload retrieval through MongoDB. Three local Chrome browser tests passed after the configuration changes.
- Re-running the local catalog seed preserved 48 listings. Re-running Admin setup preserved the existing account and credentials. The Vercel route definitions were checked locally for nested React URLs, proxy paths and static assets.
- Provider-side builds, Atlas bootstrap, public URLs and Razorpay delivery require the connected accounts and valid Test Mode credentials. The [deployment guide](DEPLOYMENT.md) includes the hosted smoke checks.
