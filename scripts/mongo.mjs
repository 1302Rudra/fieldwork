import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import mongoose from 'mongoose';

const data = resolve('.mongo');
const port = 27018;
const uri = 'mongodb://127.0.0.1:' + port + '/?directConnection=true';
mkdirSync(data, { recursive: true });

function binary() {
  if (process.env.MONGOD_BIN) return process.env.MONGOD_BIN;
  const parent = 'C:/Program Files/MongoDB/Server';
  if (process.platform === 'win32' && existsSync(parent)) {
    for (const version of readdirSync(parent).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))) {
      const candidate = resolve(parent, version, 'bin/mongod.exe');
      if (existsSync(candidate)) return candidate;
    }
  }
  return 'mongod';
}

async function open() {
  return mongoose.createConnection(uri, { serverSelectionTimeoutMS: 700 }).asPromise();
}
let database = await open().catch(() => undefined);
if (!database) {
  const child = spawn(binary(), ['--dbpath', data, '--replSet', 'mca', '--port', String(port), '--bind_ip', '127.0.0.1',
    '--logpath', resolve(data, 'mongod.log'), '--logappend'], { detached: true, stdio: 'ignore', windowsHide: true });
  await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
  child.unref();
  for (let attempt = 0; attempt < 35 && !database; attempt++) {
    database = await open().catch(() => undefined);
    if (!database) await new Promise(resolve => setTimeout(resolve, 300));
  }
}
if (!database) throw new Error('MongoDB did not start. Check .mongo/mongod.log.');
try {
  const admin = database.db.admin();
  const hello = await admin.command({ hello: 1 });
  if (!hello.setName && hello.isreplicaset) {
    await admin.command({ replSetInitiate: { _id: 'mca', members: [{ _id: 0, host: '127.0.0.1:' + port }] } });
  } else if (hello.setName !== 'mca') {
    throw new Error('Port 27018 is occupied by another MongoDB instance.');
  }
  for (let attempt = 0; attempt < 35; attempt++) {
    if ((await admin.command({ hello: 1 })).isWritablePrimary) {
      console.log('Project MongoDB is ready at mongodb://127.0.0.1:27018/mca_shop?replicaSet=mca');
      process.exitCode = 0;
      break;
    }
    process.exitCode = 1;
    await new Promise(resolve => setTimeout(resolve, 400));
  }
} finally {
  await database.close();
}
