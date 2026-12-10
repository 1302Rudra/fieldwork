# API

All routes use `/api/v1`. Use JSON unless otherwise noted. Browser mutation requests require the configured same origin. Exceptions use a JSON message and the applicable HTTP status.

| Method and route | Purpose |
| --- | --- |
| GET /health | Check API availability |
| POST /account/signup, /login, /admin-login | Create a shopper or start the appropriate session |
| POST /account/refresh, /logout | Rotate session credentials or revoke the session |
| GET, PUT /account/me | Read or save profile and addresses |
| PUT /account/cart | Save quantities or merge with the existing cart |
| PUT /account/wishlist/:slug | Save or remove a product |
| GET /catalog/products, /products/:slug, /facets | Search and browse listings, view a listing and get filter choices |
| POST /catalog/cart-preview | Resolve SKU quantities to current products and stock |
| POST /orders/quote | Get canonical line totals, shipping and review fingerprint |
| POST /orders | Reserve stock and create a Test Mode gateway order using the review fingerprint and a UUID attempt ID |
| GET /orders, /orders/:id, /orders/:id/payment | List and inspect owned orders or resume an active payment |
| POST /orders/:id/verify | Verify the signed Razorpay result for an owned order |
| POST /webhooks/razorpay | Verify raw-body signature and process captured payments |
| GET, POST /admin/products | List or create listings |
| PUT /admin/products/:id, PATCH /admin/products/:id/archive | Edit listings and SKU stock or change visibility |
| POST /admin/images | Upload an image as multipart form data under the field `image` |
| GET /admin/customers, /orders, /stats | Inspect customer, order and dashboard data |
| PATCH /admin/orders/:id | Advance fulfillment by one valid step |

Catalog queries support `q`, `category`, `brand`, `attribute`, `min`, `max`, `stock`, `discount`, `sort`, `featured`, and `page`. Price bounds use paise. Mutating routes validate input before touching records.
