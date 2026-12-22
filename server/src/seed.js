// Creates (or resets) the demo account with five typical Indian debts.
// Safe to run again and again: it always ends in the same state.
// Run with: npm run seed
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { User } from './models/User.js';
import { Debt } from './models/Debt.js';
import { SavedPlan } from './models/SavedPlan.js';
import { DEMO_DEBTS } from './demoDebts.js';

export const DEMO_USER = { name: 'Demo User', email: 'demo@payoffpilot.app', password: 'demo1234' };

try {
  await connectDB(env.mongoUri);
  // Build indexes first, so the unique rules exist even on a brand new database
  await Promise.all([User.init(), Debt.init(), SavedPlan.init()]);

  let user = await User.findOne({ email: DEMO_USER.email });
  if (user) {
    // Reset: everyone shares the demo account, so undo whatever the last visitor changed
    await Promise.all([Debt.deleteMany({ user: user._id }), SavedPlan.deleteMany({ user: user._id })]);
    user.name = DEMO_USER.name;
    user.password = DEMO_USER.password;
    await user.save();
  } else {
    user = await User.create(DEMO_USER);
  }

  await Debt.insertMany(DEMO_DEBTS.map((debt) => ({ ...debt, user: user._id })));
  console.log(`Demo data ready. Log in with ${DEMO_USER.email} / ${DEMO_USER.password}`);
} catch (err) {
  console.error('Seeding failed:', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
