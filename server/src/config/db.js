import mongoose from 'mongoose';

export async function connectDB(uri) {
  // Fail after 10 seconds instead of hanging when MongoDB is not running
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  console.log(`MongoDB connected: ${mongoose.connection.name}`);
}
