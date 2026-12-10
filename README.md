# Fieldwork

Fieldwork is a local MCA project that demonstrates a complete storefront and staff dashboard for a single merchant. It uses React, Express, Node.js, and MongoDB, with Razorpay Test Mode payments and simulated fulfillment.

For public hosting through GitHub, Vercel, Render and MongoDB Atlas, follow [DEPLOYMENT.md](DEPLOYMENT.md). The local replica set and commands below still work.

## Run the project

Use Node.js 24+ and an installed MongoDB server. This project was developed on Windows with Node.js 26 and MongoDB 9.

```powershell
npm ci
npm run mongo:local
```

The existing MongoDB service at `mongodb://localhost:27017/` was a standalone instance. The project setup runs the installed MongoDB binary as a single-node replica set on port **27018**, using **.mongo/** for project data. MongoDB transactions are required for checkout and multi-SKU admin edits. The setup command can be rerun after a restart. Set `MONGOD_BIN` if the installed binary cannot be found automatically.

On this workspace, `backend/.env` was prepared and the seed and Admin setup were run. On a fresh checkout, copy `.env.example` to `backend/.env`, then use these local values and choose your own Admin credentials and JWT secret.

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27018/mca_shop?replicaSet=mca
APP_ORIGIN=http://localhost:5173
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD="replace-with-a-strong-password"
```

Generate a JWT secret locally with `node -p "require('node:crypto').randomBytes(48).toString('hex')"`. Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `backend/.env` to the credentials for your Razorpay Test Mode account. For webhook demonstrations, set `RAZORPAY_WEBHOOK_SECRET` to the same signing secret configured on Razorpay and forward the event to `/api/v1/webhooks/razorpay` through an HTTPS tunnel. Subscribe to `payment.captured`. Restart the API after changing the local environment.

```powershell
npm run seed
npm run admin
npm run dev
```

- Storefront at [localhost:5173](http://localhost:5173/)
- Admin sign-in at [localhost:5173/admin/login](http://localhost:5173/admin/login)
- Local API health at [localhost:4000/api/v1/health](http://localhost:4000/api/v1/health)

For Admin access in this workspace, use `admin@fieldwork.local` and read the generated `ADMIN_PASSWORD` from `backend/.env`. On another machine, use the credentials configured when running `npm run admin`. That command creates the account once. If you need to change the password later, change the stored hash as part of a deliberate account reset. The seed command adds missing sample listings and SKUs and preserves edits and inventory on existing records.

## Viva walkthrough

1. Open the storefront and show a prefix search, a category filter, and sorting. Open a listing, zoom an image, and select a SKU.
2. Add the SKU to your bag as a guest, register a shopper, and confirm that the bag carries over. Save an item to your wishlist.
3. Open checkout, use a sample Indian mobile number and a serviceable PIN such as `110001`, then review the total. Pay using Razorpay Test Mode. Refresh order details to show the stored status and tracking.
4. Sign in as an Admin in a separate browser session. Show the verified sale, advance the order through its shipping statuses, and check the customer timeline. Show an inventory edit and the low-stock list.
5. Explain the three server checks that matter most: the server quotes the price, MongoDB reserves stock atomically, and the order is confirmed from verified gateway capture.

## Validate

```powershell
npm run build
npm test
npm run test:browser
```

`npm test` uses the local replica set and an isolated database with Razorpay responses simulated at the gateway boundary. For the browser suite, start the seeded app with `npm run dev` and have Chrome installed. The runs and their limits are documented in [TEST_REPORT.md](TEST_REPORT.md).

Product photography is served from local optimized copies. See [image sources](frontend/public/products/sources.json). Photos are representative of the fictional demo catalog.

Vite forwards `/api` and `/uploads` to the local backend. If you change the backend port, copy `frontend/.env.local.example` to `frontend/.env.local` and update `VITE_DEV_API_ORIGIN` to match. The hosted API uses `npm run build -w backend` followed by `npm start`.
