import mongoose from 'mongoose';
import { app } from './app.ts';
import { config, connect, validateServerConfig } from './config.ts';
import { Order, Product, Session, User, Variant } from './models.ts';
import { expireOrders, reconcileOrders } from './orders.ts';

validateServerConfig();
let transactions = false;
try {
  await connect();
  const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
  transactions = Boolean(hello.setName);
  await Promise.all([Order.init(), Product.init(), Session.init(), User.init(), Variant.init()]);
} catch {
  console.error('MongoDB setup failed. Check the connection settings, network access and database permissions.');
  await mongoose.disconnect();
  process.exit(1);
}
if (!transactions && config.production) {
  console.error('Production checkout requires a MongoDB replica set.');
  await mongoose.disconnect();
  process.exit(1);
}
if (!transactions) console.warn('Standalone MongoDB detected. Catalog and accounts work. Run the project replica set for checkout.');
const server = app.listen(config.port, config.production ? '0.0.0.0' : '127.0.0.1',
  () => console.log('Shop API listening on port', config.port));
let busy = false;
const interval = setInterval(async () => {
  if (busy || !transactions) return;
  busy = true;
  try {
    await expireOrders();
    await reconcileOrders();
  } catch (error) {
    console.error('Order maintenance:', error instanceof Error ? error.message : error);
  } finally {
    busy = false;
  }
}, 30_000);
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    clearInterval(interval);
    server.close(() => void mongoose.disconnect());
  });
}
