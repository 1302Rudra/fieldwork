# Database

Use `mca_shop` on the local MongoDB replica set. Sets of test records use unique disposable databases on the same local instance.

The hosted demo uses a separate replica-set database in MongoDB Atlas. The isolated Atlas bootstrap adds the same catalog without changing the local development database.

| Collection | Main fields and invariants |
| --- | --- |
| Users | Unique normalized email, bcrypt password hash, role, cart by SKU, wishlist slugs, saved addresses |
| Sessions | User ID, unique hashed refresh token, TTL expiry |
| Products | Unique URL slug, category, brand, copy, image paths, visibility, first publication date |
| Variants | Unique SKU, parent product, option values, final and original prices in paise, available stock |
| Orders | Shopper, unique checkout attempt within that shopper, locked items and addresses, total in paise, deadline, unique gateway references, exception and timestamped timeline |
| Uploaded images | Immutable UUID filename and optimized WebP bytes for hosted uploads |

Checkout decreases available stock in a transaction. Confirmation keeps those units deducted. Expiry restores the units exactly once in a transaction. SKU records remain available for releasing reserved units even after a SKU is retired. Product archiving preserves historical orders.

The catalog indexes active status, category and brand, and uses server-side matching and pagination for the small demo catalog. Variant options and numeric filters apply to the same SKU. The order maintenance index covers state and hold expiry.
