import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { connect } from './config.ts';
import { User } from './models.ts';

try {
  const email = z.email().parse(process.env.ADMIN_EMAIL).toLowerCase();
  const password = z.string().min(10).refine(value => Buffer.byteLength(value) <= 72).parse(process.env.ADMIN_PASSWORD);
  await connect();
  await User.init();
  let account = await User.findOne({ email }, 'role');
  if (!account) {
    try {
      await User.create({ name: 'Store Admin', email, password: await bcrypt.hash(password, 12), role: 'admin' });
      console.log('Admin account created.');
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      account = await User.findOne({ email }, 'role');
      if (!account) throw error;
    }
  }
  if (account?.role === 'admin') console.log('Admin account already exists. Its credentials were preserved.');
  else if (account) {
    console.error('An existing shopper uses this email. Choose a separate Admin email.');
    process.exitCode = 1;
  }
} catch (error) {
  console.error((error as { code?: number }).code === 11000
    ? 'An account already uses this email.'
    : 'Could not create admin. Check the Admin email, password and MongoDB configuration.');
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
