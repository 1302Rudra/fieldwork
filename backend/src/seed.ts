import mongoose from 'mongoose';
import { connect } from './config.ts';
import { Product, Variant } from './models.ts';

const groups = [
  ['Electronics & Accessories', [
    ['Studio Wireless Headphones', 'Northline Audio', 'Audio', 'headphones', 4499, 'Bluetooth 5.3', 'Soft ear cushions and a folding frame for work, travel and everyday listening.'],
    ['Arc Mechanical Keyboard', 'Keyform', 'Keyboards', 'keyboard', 3499, 'USB-C', 'Compact layout with tactile switches and a detachable cable.'],
    ['Pocket Wireless Earbuds', 'Northline Audio', 'Audio', 'earbuds', 2499, 'Bluetooth 5.2', 'A pocket-sized charging case and three sizes of soft ear tips.'],
    ['Vista Instant Camera', 'Stillworks', 'Cameras', 'camera', 5999, 'Instant film', 'Point-and-shoot controls and an optical viewfinder for everyday prints.'],
  ]],
  ['Fashion', [
    ['Everyday Cotton Tee', 'Common Thread', 'Tops', 'tee', 799, 'Cotton jersey', 'A midweight crew neck with a straight hem and a relaxed fit.'],
    ['Crosstown Sneakers', 'Pacecraft', 'Footwear', 'sneakers', 2299, 'Rubber outsole', 'Cushioned lace-up sneakers with a breathable lining.'],
    ['Transit Backpack', 'Northline', 'Bags', 'backpack', 1699, '18 litres', 'A compact daily backpack with a padded laptop sleeve and side pockets.'],
    ['Weekender Denim Jacket', 'Common Thread', 'Outerwear', 'jacket', 2799, 'Cotton denim', 'A structured button-front jacket with chest pockets and adjustable cuffs.'],
  ]],
  ['Home & Living', [
    ['Form Lounge Chair', 'Stillhouse', 'Furniture', 'chair', 8499, 'Solid wood', 'A low lounge chair with a supportive back, suited to a reading corner.'],
    ['Dune Ceramic Mug', 'Clay & Co', 'Kitchen', 'mug', 449, '350 ml', 'A glazed ceramic mug with a rounded handle and a sturdy base.'],
    ['Afterglow Table Lamp', 'Stillhouse', 'Lighting', 'lamp', 1999, 'LED compatible', 'A compact table lamp that casts a soft pool of light on a bedside or desk.'],
    ['Quiet Hour Candle', 'Clay & Co', 'Decor', 'candle', 599, 'Soy wax', 'A poured candle in a reusable glass vessel with a cotton wick.'],
  ]],
  ['Sports & Outdoors', [
    ['Trail Insulated Bottle', 'Pacecraft', 'Hydration', 'bottle', 899, '750 ml', 'Double-wall steel bottle with a leak-resistant lid for hikes and gym days.'],
    ['Practice Yoga Mat', 'Movefield', 'Fitness', 'yoga', 1299, '6 mm', 'A grippy mat with cushioned support for stretches and floor exercises.'],
    ['Summit Daypack', 'Northline', 'Hiking', 'hiking', 1999, '24 litres', 'A lightweight pack with adjustable shoulder straps and space for layers.'],
    ['Baseline Training Shoes', 'Pacecraft', 'Footwear', 'running', 2999, 'Mesh upper', 'Lightweight trainers with a flexible forefoot and a cushioned heel.'],
  ]],
] as const;

try {
  await connect();
  await Promise.all([Product.init(), Variant.init()]);
  let count = 0;
  for (const [category, entries] of groups) {
    for (const [name, brand, subcategory, photo, price, feature, description] of entries) {
      for (const edition of ['Classic', 'Select', 'Plus']) {
        const index = count++;
        const slug = photo + '-' + edition.toLowerCase();
        const editionDescription = edition === 'Classic' ? 'The original edition.' : edition === 'Select'
          ? 'A select edition with an alternate finish.' : 'The plus edition in our demo collection.';
        const product = await Product.findOneAndUpdate({ slug }, { $setOnInsert: {
          slug, name: name + ' ' + edition, brand, subcategory, category,
          description: description + ' ' + editionDescription + ' Representative photography.',
          keywords: [photo, subcategory, feature, ...(photo === 'earbuds' ? ['in ear headphones', 'wireless'] : [])],
          specs: { Feature: feature, Edition: edition },
          images: ['/products/' + photo + '.webp', '/products/' + photo + '-detail.webp'],
          featured: edition === 'Classic' && ['headphones', 'sneakers', 'chair', 'bottle'].includes(photo),
          published: new Date(Date.now() - (48 - index) * 3_600_000),
        } }, { upsert: true, returnDocument: 'after' });
        const sizes = photo === 'tee' || photo === 'jacket' ? ['S', 'M', 'L', 'XL']
          : photo === 'running' || photo === 'sneakers' ? ['UK 7', 'UK 8', 'UK 9', 'UK 10'] : ['Standard'];
        for (const [position, size] of sizes.entries()) {
          const sku = slug + '-' + (position + 1);
          const current = (price + (edition === 'Select' ? 150 : edition === 'Plus' ? 350 : 0)) * 100;
          await Variant.updateOne({ sku }, { $setOnInsert: {
            sku, product: product.id, options: { ...(size === 'Standard' ? {} : { Size: size }), Feature: feature },
            price: current, original: current + (index % 3 === 0 ? 50000 : 0),
            stock: index % 11 === 9 ? 0 : (index + position * 3) % 20 + 1,
          } }, { upsert: true });
        }
      }
    }
  }
  console.log('Seed catalog ready:', count, 'listings.');
} catch {
  console.error('Catalog seeding failed. Check MongoDB network access, credentials and database permissions.');
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
