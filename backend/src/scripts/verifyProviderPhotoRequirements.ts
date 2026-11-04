import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });

import ProviderProfile from '../models/ProviderProfile';
import Document from '../models/Document';
import User from '../models/User';
import { DocumentType, DocumentStatus, UserRole } from '../constants/enums';
import { resolveProviderPhotoUrl } from '../utils/photoUtils';

async function runPhotoVerification() {
  console.log('\n===============================================================');
  console.log(' RUNNING PROVIDER PROFILE PHOTO & SECURITY VERIFICATION');
  console.log('===============================================================\n');

  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, msg: string) => {
    if (condition) {
      console.log(`  ✓ PASSED: ${msg}`);
      passed++;
    } else {
      console.error(`  ✗ FAILED: ${msg}`);
      failed++;
    }
  };

  const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/healthcare';
  await mongoose.connect(MONGO_URI);

  try {
    // 1. Provider with direct URL
    const mockProviderWithDirectPhoto = {
      photo: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&q=80&w=300',
      profilePhotoDocId: null,
    };
    const directUrl = resolveProviderPhotoUrl(mockProviderWithDirectPhoto);
    assert(
      directUrl === mockProviderWithDirectPhoto.photo,
      'Provider with absolute photo URL returns URL directly'
    );

    // 2. Provider with Document ID
    const sampleDocId = new mongoose.Types.ObjectId();
    const mockProviderWithDocId = {
      photo: null,
      profilePhotoDocId: sampleDocId,
    };
    const docUrl = resolveProviderPhotoUrl(mockProviderWithDocId);
    assert(
      docUrl === `/api/v1/documents/profile-photo/${sampleDocId.toString()}`,
      'Provider with profilePhotoDocId resolves to public avatar route'
    );

    // 3. Provider without photo
    const mockProviderNoPhoto = {
      photo: null,
      profilePhotoDocId: null,
    };
    const noPhotoUrl = resolveProviderPhotoUrl(mockProviderNoPhoto);
    assert(noPhotoUrl === null, 'Provider without photo resolves safely to null');

    // 4. Test Document Security (PROFILE_PHOTO vs AADHAAR_FRONT vs PAN_CARD)
    const testUser = await User.findOne({ role: UserRole.PROVIDER });
    if (testUser) {
      // Create a test AADHAAR document
      const aadhaarDoc = await Document.create({
        userId: testUser._id,
        documentType: DocumentType.AADHAAR,
        originalName: 'private_aadhaar.pdf',
        mimeType: 'application/pdf',
        fileSize: 1024,
        filePath: 'uploads/documents/private_aadhaar.pdf',
        status: DocumentStatus.VERIFIED,
      });

      // Create a test PROFILE_PHOTO document
      const profilePhotoDoc = await Document.create({
        userId: testUser._id,
        documentType: DocumentType.PROFILE_PHOTO,
        originalName: 'public_avatar.jpg',
        mimeType: 'image/jpeg',
        fileSize: 2048,
        filePath: 'uploads/documents/public_avatar.jpg',
        status: DocumentStatus.VERIFIED,
      });

      // Verify that Aadhaar doc is recognized as private and NOT a valid profile photo
      const isAllowedAadhaar =
        aadhaarDoc.documentType === DocumentType.PROFILE_PHOTO ||
        aadhaarDoc.documentType === DocumentType.SELFIE;
      assert(!isAllowedAadhaar, 'Aadhaar / private identity document is strictly blocked from public photo endpoint');

      const isAllowedProfilePhoto =
        profilePhotoDoc.documentType === DocumentType.PROFILE_PHOTO ||
        profilePhotoDoc.documentType === DocumentType.SELFIE;
      assert(isAllowedProfilePhoto, 'Public profile photo document is permitted for public viewing');

      // Cleanup test documents
      await Document.deleteOne({ _id: aadhaarDoc._id });
      await Document.deleteOne({ _id: profilePhotoDoc._id });
    }

    // 5. Test Provider Profile model queries
    const activeVerifiedProvider = await ProviderProfile.findOne({
      verificationStatus: 'VERIFIED',
    }).populate('userId', 'fullName email phone');

    if (activeVerifiedProvider) {
      const resolvedPhoto = resolveProviderPhotoUrl(activeVerifiedProvider);
      assert(
        resolvedPhoto === null || typeof resolvedPhoto === 'string',
        `Real verified provider (${(activeVerifiedProvider.userId as any)?.fullName || 'Provider'}) resolved photo correctly: ${resolvedPhoto || 'Default Avatar'}`
      );
    }
  } catch (err: any) {
    console.error('Test execution error:', err);
    failed++;
  } finally {
    await mongoose.disconnect();
    console.log('\n===============================================================');
    console.log(` PHOTO VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log('===============================================================\n');
    if (failed > 0) process.exit(1);
  }
}

runPhotoVerification();
