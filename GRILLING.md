# Grilling decisions

## Confirmed decisions

### Q1. First-release business model

The first release is a single-merchant store for physical products. One business owns the catalog and inventory, receives payments, fulfills orders, and handles returns and refunds.

### Q2. Launch market

The first release ships only to Indian addresses. All prices and charges use Indian rupees (INR).

### Q3. First-release launch target

The first release is a deployed demo that exercises the full order lifecycle with Razorpay test payments and simulated shipments. Live payments and real fulfillment are planned for a separate launch.

### Q4. Checkout payment options

Razorpay test payments are the only checkout payment option in the first release.

### Q5. Checkout account requirement

Guests can browse and build a cart. Shoppers must sign in with a verified email address before placing an order. Guest cart items carry over through sign-in and email verification.

### Q6. Cart merge at sign-in

Merge the guest and saved account carts at sign-in. For an identical product variant, keep the larger quantity from the two carts. Flag quantities that exceed current stock so shoppers can adjust them before checkout.

### Q7. Inventory reservations

Reserve all order items together when the shopper starts payment. Release the reservation if the payment attempt ends without a charge.

### Q8. Stock reservation window

The stock reservation expires 15 minutes after the shopper starts payment.

### Q9. Payment still pending at expiry

If a verified payment has already secured the reservation at expiry, the order proceeds. If payment is still processing or its outcome is unknown, release the stock at expiry. Automatically issue a full refund for any charge verified after the reservation was released.

### Q10. Payment retries

Shoppers can retry payment on the same pending order while its original 15-minute stock hold is active. Retries do not extend the hold. After expiry, a fresh checkout revalidates prices, coupons, and stock.

### Q11. MongoDB transactions

Checkout requires a transaction-capable MongoDB replica set in local development and the deployed demo. Use an isolated local replica set for the project if the existing local instance is standalone.

### Q12. Order confirmation

Confirm an order only after the server verifies that Razorpay captured the expected amount and currency for that order and commits the still-active stock reservation. Apply the agreed full-refund rule to a capture verified after expiry.

### Q13. Order and refund statuses

Track fulfillment, payment, and refunds separately. Cancelling or returning an order changes its fulfillment status. Refund progress is tracked and displayed independently.

### Q14. Customer cancellation cutoff

Shoppers can cancel an entire order while it is Confirmed or Processing. Self-service cancellation closes at Shipped. If shipping and cancellation compete, the server accepts only the first valid state transition.

### Q15. Stock and refunds after cancellation

When a paid order is cancelled before shipment, restore all units to sellable stock and automatically request a full refund, including any shipping and tax paid. Track the refund independently and ensure retries cannot duplicate restocking or refunds.

### Q16. Return request window

For the demo, shoppers have seven calendar days after delivery to submit a return request for eligible items. Staff may review a request after the deadline if the shopper submitted it within the window.

### Q17. Item eligibility for returns

Each product has a Returnable setting that defaults to yes. Show eligibility on the product page and snapshot it on each order line at purchase.

### Q18. Partial returns

Shoppers can request returns for specific eligible items and quantities. Track requested quantities across return requests to prevent returns exceeding the purchased quantity, and retain order-line discount and tax allocations for refund calculations.

### Q19. Return refund trigger

Staff review each return request, then record simulated receipt and inspection. Staff can accept part of the return and record reasons for rejecting units. Once inspection is complete, automatically request a refund for the accepted quantities.

### Q20. Return refund amount

For post-delivery returns in the demo, refund the amount paid for accepted units, including allocated tax and after allocated discounts. Exclude the original shipping charge. Allocate amounts in paise so refunds across separate requests reconcile exactly to the amount paid for the returned units. The full-refund rule for pre-shipment cancellations still includes shipping.

### Q21. Restocking returned items

Staff classify returned units as sellable or unsellable during inspection. Add only sellable units back to available stock, once per inspected return. Refund eligibility is independent of whether a unit can be resold.

### Q22. Partial returns in order history

Keep partially returned orders in Delivered and show Partially returned alongside that status when some purchased units have been accepted for return. Move to Returned only when all purchased units have been accepted. Show returned quantities and refund statuses in order details.

### Q23. Simulated shipment tracking

Staff manually advance confirmed orders through Processing, Shipped, Out for Delivery, and Delivered in sequence. Timestamp each update and show it to the shopper. The Delivered timestamp starts the return window.

### Q24. Delivery serviceability

The demo accepts orders only for a configurable list of Indian PIN codes. Check serviceability before reserving stock or starting payment.

### Q25. Shipping fees

Charge a configurable flat shipping fee for serviceable PIN codes. Waive the fee when the merchandise subtotal after discounts and before tax reaches the configured threshold.

### Q26. Tax display

Show tax-inclusive product prices throughout the storefront. Use configurable sample tax rates and itemize included demo tax at checkout and on the downloadable invoice. Label the invoice as a demo document. Free-shipping eligibility continues to use the discounted merchandise subtotal before tax.

### Q27. Coupon stacking

Allow one coupon code per order. Apply it on top of the advertised sale prices of eligible products.

### Q28. Coupon types and eligible items

Staff can create fixed-rupee or percentage-off coupons that apply to all merchandise or selected categories. Exclude shipping from the discount. Cap fixed discounts at the eligible merchandise subtotal.

### Q29. Coupon redemption limits

Staff can set optional total and per-customer redemption limits. Reserve one use alongside the stock hold and count it as redeemed only when the order is confirmed. Payment retries share the same reserved use. Release it if the hold expires or is released before confirmation.

### Q30. Coupon reuse after cancellation

Restore the redeemed coupon use after a full refund succeeds for a cancelled, unshipped order. A restored use remains subject to current coupon validity. Post-delivery returns leave the original redemption in place.

### Q31. Coupon expiry during checkout

Staff can schedule coupon start and end times. Honor a valid coupon through the existing 15-minute payment hold, including retries, even if the promotion ends during the hold. New checkouts must meet the current promotion schedule.

### Q32. Coupons that reduce the total to ₹0

Reject a coupon if applying it brings the final payable total to ₹0. Show the error before reserving stock so the shopper can remove the code or change their cart.

### Q33. Changes to the checkout summary

If price, available quantity, discount, tax, or shipping fees change after the shopper reviews checkout, show the changes and require acceptance of the updated summary before starting payment. Once stock is reserved, lock the accepted amount for the 15-minute payment window.

### Q34. Addresses on an order

Default billing to the shipping address and let shoppers choose a different billing address. Save copies of both on the order when payment starts, so later profile edits or deletions do not change the order addresses.

### Q35. Duplicate checkout submissions

Give each checkout attempt a unique ID and enforce it on the server. Repeated submissions reuse the existing pending order, stock reservation, and payment session. After expiry, shoppers can start a fresh attempt with a new ID.

### Q36. Duplicate and out-of-order payment updates

Route browser payment callbacks and Razorpay webhooks through shared server-side verification and reconciliation logic. Apply each valid state change once. Repeated or out-of-order updates cannot reconfirm orders or reverse verified payments.

### Q37. Missing payment and refund updates

Run a background job that checks Razorpay for unresolved payments and refunds, retries temporary lookup failures, and flags cases for staff review when automated checks cannot resolve them. Show staff the gateway reference and last known status.

### Q38. Refund request timeouts

If a refund request times out, keep it pending verification and check whether Razorpay accepted it before resending. Escalate persistent uncertainty to staff with the original request and payment reference.

### Q39. Staff permissions

Admin has full store management access, including staff access management and manual refund actions. Operations can update shipments, review returns, and record inspections that trigger eligible automatic refunds. Enforce these permissions on the server.

### Q40. Staff account provisioning

Create the first Admin with a one-time setup command. An existing Admin invites each subsequent staff member by email. Staff set their own passwords when accepting invitations. Record who granted each staff member access.

### Q41. Staff multifactor authentication

Require both Admin and Operations users to enroll an authenticator app before accessing the dashboard and enter its one-time code at each sign-in.

### Q42. Staff MFA recovery

Issue single-use recovery codes during staff MFA setup. Provide an audited server-side recovery command if staff lose access to both their authenticator and recovery codes. Recovery revokes existing sessions and requires new authenticator enrollment before dashboard access resumes.

### Q43. Shopper sign-in

Shoppers sign in with email and password. Guests can browse and build a cart, and shoppers must verify their email before checkout. Mandatory authenticator MFA applies to staff accounts.

### Q44. Browser sessions

Use a short-lived JWT access token and a rotating refresh token in Secure, HttpOnly cookies. Protect state-changing requests against CSRF and maintain server-side session revocation for logout, password resets, and staff access changes.

### Q45. Sessions after a password reset

A successful password reset revokes sessions on every device and requires a fresh sign-in. Staff must complete the authenticator check at sign-in.

### Q46. Email delivery

The deployed demo sends real transactional emails for account verification, password resets, staff invitations, and order confirmations. Local development captures these messages in a test inbox.

### Q47. Public demo access

Anyone can browse the deployed storefront and create a shopper account. Clearly mark checkout as test-only and prompt shoppers to use sample shipping and billing details. Staff access remains invitation-only.

### Q48. Launch catalog

Launch the demo as a general merchandise store with four categories: Electronics & Accessories, Fashion, Home & Living, and Sports & Outdoors.

### Q49. Stock and pricing by variant

Each purchasable variant has its own SKU, price, stock quantity, and availability. Products without selectable options use one default SKU.

### Q50. Out-of-stock and discontinued listings

Keep out-of-stock products visible with purchasing disabled. Staff can archive discontinued products to remove them from active browsing and search while preserving their details in past orders.

### Q51. Category-specific filters

Each category defines its own filterable attributes alongside shared filters. Manage attribute definitions and values centrally to keep catalog entries and filters consistent.

### Q52. Filters must match the same variant

Include a product only if at least one SKU satisfies all selected variant filters together, including price and stock when selected. Show the lowest price among matching SKUs on the product card.

### Q53. Search matching for the demo

Use MongoDB-backed keyword search with prefix autocomplete across product names, brands, categories, and curated keywords. Defer automatic typo correction. Let shoppers revise the query or clear filters from the no-results state.

### Q54. Paginated and shareable search results

Use numbered pages for catalog and search results. Store the query, filters, sort order, and page in the URL. Reset to page one when the query, filters, or sort order changes.

### Q55. Popularity ranking

Rank products by units delivered in the past 30 days, subtracting accepted returns from those deliveries. Break ties by showing newer products first.

### Q56. Who can review a product

Shoppers can leave one editable review per product after an order containing it is marked Delivered. A later return does not remove review eligibility.

### Q57. Review moderation

New reviews and edits require staff approval before publication or inclusion in the product rating. Apply the same moderation criteria regardless of rating. Show authors whether their submissions are pending, approved, or rejected.

### Q58. Sample reviews

Start the public demo without seeded reviews or star ratings. Publish ratings from approved reviews submitted through the demo checkout and delivery flow. Use isolated review fixtures for automated tests. Show No reviews yet for products without approved reviews.

### Q59. Seed catalog size

Seed 48 products, 12 per launch category, across subcategories, brands, and price points. Include single-SKU, multi-variant, discounted, and out-of-stock listings.

### Q60. Product image sourcing

Source seed photos from online collections that permit the intended use. Record each source and license, retain required attribution, and serve optimized copies from controlled storage where permitted. Provide a local fallback.

### Q61. Admin image uploads

Accept JPEG, PNG, and WebP uploads through the dashboard. Validate type and size, verify that each file decodes as an image, strip metadata, and generate optimized storefront copies.

### Q62. Homepage merchandising

Admins manage promotional banners and featured products. Trending uses the agreed popularity ranking. New Arrivals uses the date a product first became available, so routine edits do not make an old product appear new.

### Q63. Storefront visual direction

Use a light, photo-led storefront with warm neutral backgrounds, charcoal text, and deep indigo for primary actions.

### Q64. Accessibility acceptance criteria

Target WCAG 2.2 Level AA for the storefront and staff dashboard. Run automated accessibility tests and manual keyboard and screen-reader checks for critical flows.

### Q65. Storefront rendering and search indexing

Build the storefront as a client-rendered React application with Vite. Mark the public demo `noindex`. Revisit pre-rendering for a live launch if organic search matters.

### Q66. Frontend state management

Use Redux Toolkit for shared client state, RTK Query for API data and cache invalidation, React component state for local UI, and the URL for shareable search, filters, sorting, and pagination.

### Q67. TypeScript across the stack

Use TypeScript in strict mode for the React frontend and Express backend. Validate untrusted data at runtime at API boundaries.

### Q68. Backend structure

Use one Express backend organized into accounts, catalog, checkout, payments, fulfillment, and administration modules. Run background jobs in a separate worker process from the same codebase.

### Q69. Repository layout

Use one npm workspaces repository for the React app, Express API, and worker. Share browser-safe API types and validation schemas in a small package. Keep database access and secrets server-side.

### Q70. Browser and API deployment

Serve the storefront, staff dashboard, and API from the same HTTPS origin. Browser requests use `/api/v1`, with a Vite proxy during local development. Razorpay sends signed webhooks to a dedicated public endpoint.

### Q71. Durable background jobs

Approved before the academic scope clarification: store durable jobs in MongoDB for stock hold expiry, payment reconciliation, refunds, and emails. Review whether the separate worker and full job coverage are needed under the revised scope.

## Academic scope clarification

The project is for an MCA submission and demonstration. Prioritize a polished, fully functional MERN storefront and admin dashboard, local MongoDB, Razorpay Test Mode with server-side verification, basic tracking and analytics, and code the student can explain in a viva. Preserve earlier decisions that support this scope. Review optional workflows and infrastructure before final approval. Use sensible defaults for minor implementation decisions, ask only essential unresolved questions one at a time, and wait for approval of the final requirements and phased plan before implementation.

### Q72. Simplified order lifecycle

The required order lifecycle ends at Delivered. Post-payment customer cancellations, returns, partial refunds, and their admin workflows are outside the submission scope. Retain server-verified Test Mode payments, stock holds, duplicate-order protections, and handling for failed or abandoned payments. Flag verified late charges after stock release for manual reconciliation in Razorpay Test Mode, superseding the earlier automatic late-refund rule.

### Q73. Accounts for the college demo

Use Shopper and Admin roles, public shopper signup, a separate Admin login, and a setup command for the Admin account. Require shopper sign-in at checkout. Defer email verification, password-reset emails, staff invitations, MFA, and email infrastructure. Retain password hashing, secure sessions, and server-enforced authorization.

### Q74. Checkout pricing and delivery

Use displayed final item prices in INR and one configurable flat shipping fee for accepted Indian PIN codes. The server calculates and verifies the full payable amount. Defer coupons, free-shipping thresholds, separate tax calculations, and PDF invoices. Use order details as the demo receipt.

### Q75. Local-first demo setup

Run the viva demo with one React app, one Express server, and local MongoDB. Public hosting is optional. Verify Razorpay Test Mode payments server-side from the browser callback. Test the signed webhook endpoint locally and allow an optional HTTPS tunnel for a live webhook demonstration. Razorpay Test Mode requires internet access.

### Q76. Catalog and dashboard scope

Keep 48 seeded products across four categories, realistic licensed images, variants, and advanced search. Admin tools cover product and stock management, customer lookup, order status updates, and basic sales and stock summaries. Seed homepage banners and featured products. Defer reviews and moderation, a homepage editor, and report exports.

### Q77. Final approval

Approved the consolidated requirements in PRD.md and the phased plan in TASKS.md. Proceed with implementation and testing locally.
