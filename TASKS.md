# Implementation plan

Status: approved. See TEST_REPORT.md for execution results and external verification.

1. **Foundation and accounts** Set up the npm workspaces and dependencies, environment configuration, local MongoDB connection, shopper authentication and Admin setup. Verify startup, validation, session revocation, protected routes, Admin permissions and ownership checks.
2. **Catalog and shopping** Seed the catalog and licensed images, then build the responsive homepage, search, product pages, cart, wishlist and address forms. Verify filters, sorting, pagination, variant matches, stock handling, cart merging and keyboard access.
3. **Checkout and tracking** Implement transactional stock holds, Razorpay Test Mode checkout, signed webhook verification, expiry handling and customer order history. Test success, failure, retry, duplicates, concurrent last-unit purchases and late capture. Exercise a real Test Mode payment when local test credentials are configured, and record any unavailable external verification explicitly.
4. **Admin dashboard** Add product and stock management, image uploads, customer lookup, fulfillment transitions, payment exceptions and summaries. Verify access restrictions, archive behavior, invalid transitions and dashboard totals.
5. **Submission handoff** Run unit, integration, API and browser tests on the core flows, including responsive and accessibility checks. Complete the requested glossary, architecture, database, API, security, testing and setup documentation. Include `.env.example`, `.gitignore`, and a reproducible viva walkthrough in the README.
