import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

async function inspectUsers() {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/healthcare_marketplace';
  await mongoose.connect(mongoUri);
  const users = await mongoose.connection.collection('users').find({}).project({ email: 1, phone: 1, role: 1, isBlocked: 1 }).toArray();
  console.log('Total users:', users.length);
  for (const u of users) {
    console.log(`- ID: ${u._id}, Email: ${u.email}, Phone: ${u.phone}, Role: ${u.role}`);
  }
  await mongoose.disconnect();
}

inspectUsers();
