import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const photos = {
  headphones: '1505740420928-5e560c06d30e',
  keyboard: 'pexels:33456959',
  earbuds: '1606220945770-b5b6c2c55bf1',
  camera: 'pexels:20853227',
  tee: '1521572163474-6864f9cf17ab',
  sneakers: '1549298916-b41d501d3772',
  backpack: '1553062407-98eeb64c6a62',
  jacket: '1543076447-215ad9ba6923',
  chair: 'pexels:29917912',
  mug: '1514228742587-6b1558fcca3d',
  lamp: '1507473885765-e6ed057f782c',
  candle: 'pexels:8101908',
  bottle: '1602143407151-7111542de6e8',
  yoga: '1601925260368-ae2f83cf8b7f',
  hiking: '1622260614153-03223fb72052',
  running: '1608231387042-66d1773070a5',
  hero: 'pexels:4992477',
};

const directory = new URL('../frontend/public/products/', import.meta.url);
await mkdir(directory, { recursive: true });
const manifest = new URL('sources.json', directory);
const previous = JSON.parse(await readFile(manifest, 'utf8').catch(() => '[]'));
const results = [];
for (const [name, id] of Object.entries(photos)) {
  const pexels = id.startsWith('pexels:');
  const pexelsId = id.slice(7);
  const source = pexels ? 'https://images.pexels.com/photos/' + pexelsId + '/pexels-photo-' + pexelsId + '.jpeg'
    : 'https://images.unsplash.com/photo-' + id;
  const existing = previous.find(entry => entry.name === name && entry.source === source);
  if (existing && await readFile(new URL(name + '.webp', directory)).catch(() => undefined)) {
    results.push({ status: 'fulfilled', value: existing });
    continue;
  }
  try {
  const response = await fetch(source + (pexels ? '?auto=compress&w=1200' : '?auto=format&fit=max&w=1200&q=80'), { signal: AbortSignal.timeout(25_000) });
  if (!response.ok) throw new Error(name + ': HTTP ' + response.status);
  const buffer = Buffer.from(await response.arrayBuffer());
  const image = sharp(buffer).rotate();
  await image.clone().resize({ width: name === 'hero' ? 1440 : 850, withoutEnlargement: true }).webp({ quality: 82 }).toFile(fileURLToPath(new URL(name + '.webp', directory)));
  if (name !== 'hero') {
    const detail = await image.clone().resize(850, 850, { fit: 'cover', position: 'attention' }).webp({ quality: 80 }).toBuffer();
    await writeFile(new URL(name + '-detail.webp', directory), detail);
  }
  results.push({ status: 'fulfilled', value: { name, source, license: pexels ? 'https://www.pexels.com/license/' : 'https://unsplash.com/license' } });
  } catch (reason) {
    results.push({ status: 'rejected', reason: name + ': ' + String(reason) });
  }
}
const available = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
await writeFile(manifest, JSON.stringify(available, null, 2) + '\n');
for (const result of results) if (result.status === 'rejected') console.error(result.reason);
console.log(available.length + ' photo sources saved.');
if (available.length !== Object.keys(photos).length) process.exitCode = 1;
