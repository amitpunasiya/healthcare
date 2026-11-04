import mongoose from 'mongoose';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import User from '../models/User';
import CustomerProfile from '../models/CustomerProfile';
import ProviderProfile from '../models/ProviderProfile';
import ServiceCategory from '../models/ServiceCategory';
import { UserRole, VerificationStatus } from '../constants/enums';

dotenv.config();

export const seedDemoAccounts = async () => {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/healthcare_marketplace';
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(mongoUri);
  }

  const defaultPassword = 'Pass@123';
  const salt = await bcrypt.genSalt(12);
  const passwordHash = await bcrypt.hash(defaultPassword, salt);

  console.log('[Seed Demo] Initializing demo accounts with password:', defaultPassword);

  // 1. Customer Demo: patient@carepulse.in
  let patient = await User.findOne({ email: 'patient@carepulse.in' });
  if (!patient) {
    patient = await User.create({
      email: 'patient@carepulse.in',
      passwordHash,
      phone: '9876543210',
      role: UserRole.CUSTOMER,
      verificationStatus: VerificationStatus.NOT_REQUIRED,
      isGuest: false,
      isActive: true,
      isBlocked: false,
    });
    console.log('[Seed Demo] Created User: patient@carepulse.in');
  } else {
    patient.passwordHash = passwordHash;
    patient.isActive = true;
    patient.isBlocked = false;
    await patient.save();
    console.log('[Seed Demo] Updated password for: patient@carepulse.in');
  }

  let custProfile = await CustomerProfile.findOne({ userId: patient._id });
  if (!custProfile) {
    await CustomerProfile.create({
      userId: patient._id,
      fullName: 'Rahul Sharma (Test Patient)',
      gender: 'Male',
      dob: '1995-05-15',
      emergencyContact: '9876543210',
      addresses: [
        {
          label: 'Home',
          addressLine1: '102 Green Park Colony',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452001',
          isDefault: true,
        },
      ],
    });
    console.log('[Seed Demo] Created CustomerProfile for: patient@carepulse.in');
  }

  // 2. Provider Demo: provider@carepulse.in
  let defaultCategory = await ServiceCategory.findOne();
  let provider = await User.findOne({ email: 'provider@carepulse.in' });
  if (!provider) {
    provider = await User.create({
      email: 'provider@carepulse.in',
      passwordHash,
      phone: '9876543211',
      role: UserRole.PROVIDER,
      verificationStatus: VerificationStatus.VERIFIED,
      isGuest: false,
      isActive: true,
      isBlocked: false,
    });
    console.log('[Seed Demo] Created User: provider@carepulse.in');
  } else {
    provider.passwordHash = passwordHash;
    provider.verificationStatus = VerificationStatus.VERIFIED;
    provider.isActive = true;
    provider.isBlocked = false;
    await provider.save();
    console.log('[Seed Demo] Updated password for: provider@carepulse.in');
  }

  let provProfile = await ProviderProfile.findOne({ userId: provider._id });
  if (!provProfile) {
    await ProviderProfile.create({
      userId: provider._id,
      fullName: 'Dr. Priya Verma (Physiotherapist)',
      category: defaultCategory?._id,
      qualification: 'B.P.T / M.P.T',
      experienceYears: 4,
      experienceType: 'YEARS',
      chargesPerSession: 500,
      homeVisitAvailable: true,
      clinicVisitAvailable: true,
      serviceLocations: ['Indore'],
      availabilityStatus: 'available',
      isAvailable: true,
      workingHours: [
        { day: 'Monday', available: true, startTime: '09:00', endTime: '18:00' },
        { day: 'Tuesday', available: true, startTime: '09:00', endTime: '18:00' },
        { day: 'Wednesday', available: true, startTime: '09:00', endTime: '18:00' },
        { day: 'Thursday', available: true, startTime: '09:00', endTime: '18:00' },
        { day: 'Friday', available: true, startTime: '09:00', endTime: '18:00' },
        { day: 'Saturday', available: true, startTime: '09:00', endTime: '14:00' },
        { day: 'Sunday', available: false, startTime: '09:00', endTime: '14:00' },
      ],
    });
    console.log('[Seed Demo] Created ProviderProfile for: provider@carepulse.in');
  }

  // 3. Sync amitpunasiya352@gmail.com with Pass@123 so the user can easily log in
  const amitUser = await User.findOne({ email: 'amitpunasiya352@gmail.com' });
  if (amitUser) {
    amitUser.passwordHash = passwordHash;
    amitUser.isActive = true;
    amitUser.isBlocked = false;
    amitUser.verificationStatus = VerificationStatus.VERIFIED;
    await amitUser.save();
    console.log('[Seed Demo] Successfully set amitpunasiya352@gmail.com password to Pass@123 and status VERIFIED');
  }

  console.log('[Seed Demo] All demo and test accounts ready!');
};

if (require.main === module) {
  seedDemoAccounts()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Seed Demo] Failed:', err);
      process.exit(1);
    });
}
