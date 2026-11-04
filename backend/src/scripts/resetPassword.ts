import mongoose from 'mongoose';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import User from '../models/User';
import { VerificationStatus } from '../constants/enums';

dotenv.config();

const run = async () => {
  const email = process.argv[2] ? process.argv[2].trim().toLowerCase() : '';
  const newPass = process.argv[3] ? process.argv[3].trim() : 'Pass@123';

  if (!email) {
    console.error('Usage: npm run reset:password <email> [newPassword]');
    console.error('Example: npm run reset:password amitpunasiya352@gmail.com Pass@123');
    process.exit(1);
  }

  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/healthcare_marketplace';
  await mongoose.connect(mongoUri);

  const user = await User.findOne({ email });
  if (!user) {
    console.error(`User with email "${email}" was not found in the database.`);
    process.exit(1);
  }

  const salt = await bcrypt.genSalt(12);
  user.passwordHash = await bcrypt.hash(newPass, salt);
  user.isActive = true;
  user.isBlocked = false;
  if (user.role === 'PROVIDER' && user.verificationStatus !== VerificationStatus.VERIFIED) {
    user.verificationStatus = VerificationStatus.VERIFIED;
  }
  await user.save();

  console.log(`✓ SUCCESS: Password for "${email}" reset to: ${newPass}`);
  console.log(`  Account is active and verified.`);
  process.exit(0);
};

run().catch((err) => {
  console.error('Error resetting password:', err);
  process.exit(1);
});
