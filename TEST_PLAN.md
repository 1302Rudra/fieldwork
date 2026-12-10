# Test plan

| Area | Checks |
| --- | --- |
| Accounts | Signup, duplicate accounts, separate Admin login, role enforcement, session rotation and logout, invalid origin, saved addresses |
| Catalog | Prefix lookup, matching the same SKU, pricing and stock filters, sorting and pagination, archived visibility, photo loading and fallback |
| Cart and wishlist | Guest persistence, merge, quantity conflicts, removal, account wishlist, product options |
| Checkout | Unsupported PINs, quote changes, last-unit races, same-attempt retry, signature and ownership checks, failed or captured payment, webhook replay, expiry and late capture |
| Administration | Product creation and edit, image validation, archive, customer lookup, status transitions and captured sales |
| UI | Desktop and mobile browser flows, keyboard interaction, automated accessibility checks, manual screen-reader pass |

Run the API suite on the isolated test database and the browser suite on the seeded local demo. The live gateway smoke test separately exercises the configured Razorpay Test Mode account.
