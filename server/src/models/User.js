import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { cleanJSON } from './toJSON.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 50 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    // select: false means the hash is never loaded unless a query asks for it
    password: { type: String, required: true, select: false },
  },
  { timestamps: true },
);

// Hash the password before saving, so the real password is never stored.
userSchema.pre('save', async function () {
  if (this.isModified('password')) {
    this.password = await bcrypt.hash(this.password, 10);
  }
});

userSchema.methods.checkPassword = function (plainPassword) {
  return bcrypt.compare(plainPassword, this.password);
};

userSchema.set('toJSON', cleanJSON);

export const User = mongoose.model('User', userSchema);
