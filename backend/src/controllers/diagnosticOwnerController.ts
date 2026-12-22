import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import LabProfile from '../models/LabProfile';
import DiagnosticEmployee from '../models/DiagnosticEmployee';
import Booking from '../models/Booking';
import Service from '../models/Service';
import ServiceCategory from '../models/ServiceCategory';
import DocumentModel from '../models/Document';
import Notification from '../models/Notification';
import User from '../models/User';
import { UserRole, BookingStatus, DocumentStatus, DocumentType } from '../constants/enums';
import { sendPushNotificationToUsers } from '../services/pushNotificationService';
import { getSocketIO } from '../services/socketService';
import { resolveLabOwnerPhotoUrl, resolveProviderPhotoUrl } from '../utils/photoUtils';
import { getNextLabEmployeeId } from '../utils/carePulseIdGenerator';
import { cleanPhoneNumber } from './authController';

const MAX_ACTIVE_EMPLOYEES_PER_CENTRE = 10;

const LAB_DOCUMENT_SLOTS: Array<{
  type: DocumentType;
  label: string;
  required: boolean;
  profileField?: string;
  altTypes?: DocumentType[];
}> = [
  { type: DocumentType.OWNER_AADHAAR, label: 'Aadhaar Card', required: true, profileField: 'ownerAadhaarDocId', altTypes: [DocumentType.AADHAAR] },
  { type: DocumentType.OWNER_PAN, label: 'PAN Card', required: true, profileField: 'ownerPanDocId', altTypes: [DocumentType.PAN] },
  { type: DocumentType.LAB_CERT, label: 'Laboratory Registration Certificate', required: true, profileField: 'labCertDocId' },
  { type: DocumentType.LAB_LICENSE, label: 'Lab License', required: false, profileField: 'labLicenseDocId' },
  { type: DocumentType.DMLT_CERT, label: 'DMLT / Relevant Qualification Certificate', required: true, profileField: 'dmltCertDocId' },
  { type: DocumentType.OWNERSHIP_PROOF, label: 'Business Ownership Proof', required: false, profileField: 'ownershipProofDocId' },
  { type: DocumentType.ADDRESS_PROOF, label: 'Address Proof', required: false, profileField: 'addressProofDocId' },
  { type: DocumentType.GST_CERT, label: 'GST Certificate', required: false, profileField: 'gstCertDocId' },
  { type: DocumentType.OTHER_DOCUMENT, label: 'Other Supporting Documents', required: false },
];

export const buildLabDocumentsList = async (lab: any, userId: mongoose.Types.ObjectId | string) => {
  const referencedIds = [
    lab?.ownerAadhaarDocId,
    lab?.ownerPanDocId,
    lab?.labCertDocId,
    lab?.labLicenseDocId,
    lab?.dmltCertDocId,
    lab?.ownershipProofDocId,
    lab?.addressProofDocId,
    lab?.gstCertDocId,
    lab?.ownerPhotoDocId,
    ...(Array.isArray(lab?.otherDocIds) ? lab.otherDocIds : []),
  ]
    .map((id: any) => (id && typeof id === 'object' && id._id ? id._id : id))
    .filter(Boolean);

  const allUserDocs = await DocumentModel.find({
    $or: [
      { userId },
      ...(referencedIds.length > 0 ? [{ _id: { $in: referencedIds } }] : []),
    ],
  })
    .sort({ uploadedAt: -1, createdAt: -1 })
    .lean();

  const docsById = new Map<string, any>();
  for (const d of allUserDocs) {
    docsById.set(d._id.toString(), d);
  }

  const slots = LAB_DOCUMENT_SLOTS.map((slot) => {
    let matchedDoc: any = null;
    if (slot.profileField && lab?.[slot.profileField]) {
      const ref = lab[slot.profileField];
      const refId = typeof ref === 'object' && ref._id ? ref._id.toString() : String(ref);
      matchedDoc = docsById.get(refId) || null;
    }
    if (!matchedDoc) {
      const allowedTypes = [slot.type, ...(slot.altTypes || [])];
      matchedDoc = allUserDocs.find((d) => allowedTypes.includes(d.documentType as DocumentType)) || null;
    }

    return {
      documentType: slot.type,
      label: slot.label,
      required: slot.required,
      status: matchedDoc ? matchedDoc.status || DocumentStatus.UPLOADED : DocumentStatus.NOT_UPLOADED,
      docId: matchedDoc ? matchedDoc._id.toString() : null,
      originalName: matchedDoc?.originalName || null,
      mimeType: matchedDoc?.mimeType || null,
      fileSize: matchedDoc?.fileSize || null,
      uploadedAt: matchedDoc?.uploadedAt || matchedDoc?.createdAt || null,
      rejectionReason: matchedDoc?.rejectionReason || null,
    };
  });

  // Also include extra supporting documents (if multiple OTHER_DOCUMENT were uploaded)
  const primaryIds = new Set(slots.map((s) => s.docId).filter(Boolean));
  const extraDocs = allUserDocs
    .filter(
      (d) =>
        !primaryIds.has(d._id.toString()) &&
        d.documentType !== DocumentType.PROFILE_PHOTO &&
        d.documentType !== DocumentType.SELFIE &&
        d.documentType !== DocumentType.TEAM_PHOTO &&
        d.documentType !== DocumentType.TEAM_QUALIFICATION &&
        d.documentType !== DocumentType.TEAM_ID_PROOF
    )
    .map((d) => ({
      documentType: d.documentType,
      label: d.originalName || String(d.documentType),
      required: false,
      status: d.status || DocumentStatus.UPLOADED,
      docId: d._id.toString(),
      originalName: d.originalName,
      mimeType: d.mimeType,
      fileSize: d.fileSize,
      uploadedAt: d.uploadedAt || d.createdAt,
      rejectionReason: d.rejectionReason || null,
    }));

  // Resolve owner photo doc if present in Document collection
  let resolvedPhoto = resolveLabOwnerPhotoUrl(lab);
  if (!resolvedPhoto) {
    const photoDoc = allUserDocs.find(
      (d) => d.documentType === DocumentType.PROFILE_PHOTO || d.documentType === DocumentType.SELFIE
    );
    if (photoDoc) {
      resolvedPhoto = `/api/v1/documents/profile-photo/${photoDoc._id.toString()}`;
    }
  }

  return { documents: [...slots, ...extraDocs], resolvedOwnerPhoto: resolvedPhoto };
};

export const computeLabRegistrationProgress = (lab: any, user: any, documents: any[]) => {
  const personalComplete = Boolean(
    (lab?.ownerFullName || lab?.contactPerson) &&
    (user?.phone || lab?.phone) &&
    (user?.email || lab?.email)
  );
  const businessComplete = Boolean(
    lab?.labName &&
    lab?.addressLine1 &&
    lab?.city &&
    lab?.state &&
    lab?.pincode
  );
  const requiredDocTypes = [
    DocumentType.OWNER_AADHAAR,
    DocumentType.OWNER_PAN,
    DocumentType.LAB_CERT,
    DocumentType.DMLT_CERT,
  ];
  const uploadedRequiredCount = requiredDocTypes.filter((dt) => {
    const found = documents.find((d) => d.documentType === dt);
    return found && found.status !== DocumentStatus.NOT_UPLOADED;
  }).length;
  const documentsComplete = uploadedRequiredCount === requiredDocTypes.length;
  const ownerPhotoUploaded = Boolean(resolveLabOwnerPhotoUrl(lab));

  const steps = [
    { key: 'personal', stepNumber: 1, label: 'Personal Information & Owner Photo', completed: personalComplete && ownerPhotoUploaded },
    { key: 'business', stepNumber: 2, label: 'Business Information & Registered Address', completed: businessComplete },
    { key: 'documents', stepNumber: 3, label: 'Mandatory Documents & Certificates', completed: documentsComplete },
    { key: 'verification', stepNumber: 4, label: 'Admin Verification & Approval', completed: user?.verificationStatus === 'VERIFIED' },
  ];

  const completedCore = [personalComplete, businessComplete, documentsComplete, ownerPhotoUploaded].filter(Boolean).length;
  const progressPercentage = Math.round((completedCore / 4) * 100);
  const firstIncomplete = steps.find((s) => !s.completed);

  return {
    progressPercentage,
    isComplete: progressPercentage >= 100,
    firstIncompleteStep: firstIncomplete ? firstIncomplete.stepNumber : 4,
    completedSteps: steps.filter((s) => s.completed).map((s) => s.key),
    pendingSteps: steps.filter((s) => !s.completed).map((s) => s.key),
    steps,
    verificationStatus: user?.verificationStatus || 'PENDING_VERIFICATION',
  };
};

// 1. Owner Profile (Personal Info, Business Info, Documents & Verification, Registration Progress)
export const getOwnerCentreProfile = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const lab = await LabProfile.findOne({ userId })
      .populate('userId', 'email phone verificationStatus rejectionReason isActive isBlocked carePulseId createdAt')
      .populate('testsOffered');

    if (!lab) {
      return res.status(404).json({ success: false, message: 'Diagnostic centre profile not found' });
    }

    const userObj: any = lab.userId || (await User.findById(userId).lean());
    const { documents, resolvedOwnerPhoto } = await buildLabDocumentsList(lab, userId);

    // Sync resolved ownerPhoto back to lab if missing so Website/Mobile/Admin stay synchronized
    if (resolvedOwnerPhoto && !lab.ownerPhoto) {
      lab.ownerPhoto = resolvedOwnerPhoto;
      await lab.save().catch(() => {});
    }

    const registrationProgress = computeLabRegistrationProgress(lab, userObj, documents);
    const employees = await DiagnosticEmployee.find({ labId: lab._id }).lean();
    const employeeCount = employees.filter((e) => e.isActive).length;
    const pendingEmployeeCount = employees.filter((e) => e.verificationStatus === 'PENDING_VERIFICATION').length;

    const labObj: any = lab.toObject();
    labObj.ownerPhoto = resolvedOwnerPhoto || labObj.ownerPhoto || null;

    return res.json({
      success: true,
      lab: labObj,
      personalInfo: {
        ownerFullName: lab.ownerFullName || lab.contactPerson || 'Lab Owner',
        ownerPhoto: resolvedOwnerPhoto || null,
        ownerPhotoDocId: lab.ownerPhotoDocId || null,
        phone: userObj?.phone || lab.phone || '',
        email: userObj?.email || lab.email || '',
        dob: lab.ownerDob || null,
        partnerId: userObj?.carePulseId || 'VT-LAB',
        registrationDate: userObj?.createdAt || lab.createdAt,
        verificationStatus: userObj?.verificationStatus || 'PENDING_VERIFICATION',
        rejectionReason: userObj?.rejectionReason || null,
      },
      businessInfo: {
        labName: lab.labName,
        businessType: lab.businessType || 'Diagnostic Pathology Laboratory',
        addressLine1: lab.addressLine1,
        addressLine2: lab.addressLine2 || '',
        landmark: lab.landmark || '',
        city: lab.city,
        district: lab.district || '',
        state: lab.state,
        pincode: lab.pincode,
        latitude: lab.latitude ?? null,
        longitude: lab.longitude ?? null,
        phone: lab.phone,
        email: lab.email,
        labCertNumber: lab.labCertNumber || '',
        labLicenseNumber: lab.labLicenseNumber || '',
        gstNumber: lab.gstNumber || '',
        dmltQualification: lab.dmltQualification || '',
        dmltCertNumber: lab.dmltCertNumber || '',
      },
      documents,
      registrationProgress,
      fleetSummary: {
        totalStaff: employees.length,
        activeStaff: employeeCount,
        pendingStaff: pendingEmployeeCount,
        verifiedStaff: employees.filter((e) => e.verificationStatus === 'VERIFIED').length,
        maxLimit: MAX_ACTIVE_EMPLOYEES_PER_CENTRE,
      },
      employeeCount,
      maxEmployees: MAX_ACTIVE_EMPLOYEES_PER_CENTRE,
    });
  } catch (error) {
    next(error);
  }
};

export const updateOwnerCentreProfile = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const lab = await LabProfile.findOne({ userId });
    if (!lab) {
      return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
    }

    const {
      labName,
      businessType,
      contactPerson,
      ownerFullName,
      ownerDob,
      ownerPhoto,
      ownerPhotoDocId,
      phone,
      email,
      addressLine1,
      addressLine2,
      landmark,
      city,
      district,
      state,
      pincode,
      latitude,
      longitude,
      labCertNumber,
      labLicenseNumber,
      gstNumber,
      dmltQualification,
      dmltCertNumber,
      description,
      photos,
      homeSampleCollectionAvailable,
      labVisitAvailable,
      visitingChargeThreshold,
      visitingChargeAmount,
      openingHours,
    } = req.body;

    if (labName) lab.labName = String(labName).trim();
    if (businessType !== undefined) lab.businessType = String(businessType).trim();
    if (contactPerson) lab.contactPerson = String(contactPerson).trim();
    if (ownerFullName) lab.ownerFullName = String(ownerFullName).trim();
    if (ownerDob !== undefined) lab.ownerDob = ownerDob ? String(ownerDob).trim() : undefined;
    if (ownerPhotoDocId) {
      lab.ownerPhotoDocId = new mongoose.Types.ObjectId(ownerPhotoDocId);
      lab.ownerPhoto = `/api/v1/documents/profile-photo/${String(ownerPhotoDocId).trim()}`;
      await DocumentModel.updateOne({ _id: ownerPhotoDocId }, { $set: { userId } }).catch(() => {});
    } else if (ownerPhoto !== undefined) {
      lab.ownerPhoto = ownerPhoto ? String(ownerPhoto).trim() : undefined;
    }
    if (phone) lab.phone = String(phone).trim();
    if (email) lab.email = String(email).trim();
    if (addressLine1) lab.addressLine1 = String(addressLine1).trim();
    if (addressLine2 !== undefined) lab.addressLine2 = String(addressLine2).trim();
    if (landmark !== undefined) lab.landmark = String(landmark).trim();
    if (city) lab.city = String(city).trim();
    if (district !== undefined) lab.district = String(district).trim();
    if (state) lab.state = String(state).trim();
    if (pincode) lab.pincode = String(pincode).trim();
    if (latitude !== undefined && latitude !== null && latitude !== '') lab.latitude = Number(latitude);
    if (longitude !== undefined && longitude !== null && longitude !== '') lab.longitude = Number(longitude);
    if (labCertNumber !== undefined) lab.labCertNumber = String(labCertNumber).trim();
    if (labLicenseNumber !== undefined) lab.labLicenseNumber = String(labLicenseNumber).trim();
    if (gstNumber !== undefined) lab.gstNumber = String(gstNumber).trim();
    if (dmltQualification !== undefined) lab.dmltQualification = String(dmltQualification).trim();
    if (dmltCertNumber !== undefined) lab.dmltCertNumber = String(dmltCertNumber).trim();
    if (description !== undefined) lab.description = description;
    if (photos && Array.isArray(photos)) lab.photos = photos;
    if (homeSampleCollectionAvailable !== undefined) lab.homeSampleCollectionAvailable = Boolean(homeSampleCollectionAvailable);
    if (labVisitAvailable !== undefined) lab.labVisitAvailable = Boolean(labVisitAvailable);
    if (visitingChargeThreshold != null) lab.visitingChargeThreshold = Number(visitingChargeThreshold);
    if (visitingChargeAmount != null) lab.visitingChargeAmount = Number(visitingChargeAmount);
    if (openingHours && Array.isArray(openingHours)) lab.openingHours = openingHours;

    lab.lastRegistrationActivityAt = new Date();
    await lab.save();

    return res.json({
      success: true,
      message: 'Diagnostic centre profile updated successfully',
      lab,
      ownerPhoto: resolveLabOwnerPhotoUrl(lab),
    });
  } catch (error) {
    next(error);
  }
};

export const getOwnerRegistrationProgress = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const [lab, user] = await Promise.all([
      LabProfile.findOne({ userId }),
      User.findById(userId).lean(),
    ]);
    if (!lab || !user) {
      return res.status(404).json({ success: false, message: 'Lab profile not found' });
    }
    const { documents } = await buildLabDocumentsList(lab, userId);
    const breakdown = computeLabRegistrationProgress(lab, user, documents);

    lab.registrationProgress = breakdown.progressPercentage;
    lab.currentRegistrationStep = breakdown.firstIncompleteStep;
    lab.completedSteps = breakdown.completedSteps;
    await lab.save().catch(() => {});

    return res.json({ success: true, breakdown, documents });
  } catch (error) {
    next(error);
  }
};

// 2. Test Catalogue & Custom Pricing Management
export const getOwnerCatalogue = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const lab = await LabProfile.findOne({ userId });
    if (!lab) {
      return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
    }

    const labCategory = await ServiceCategory.findOne({ slug: 'lab-test' });
    const allBloodTests = await Service.find({
      $or: [
        { categoryId: labCategory?._id },
        { testCategory: { $exists: true, $ne: null } },
      ],
      isActive: true,
    }).sort({ name: 1 });

    const customPricingMap = new Map<string, { customPrice: number; isEnabled: boolean }>();
    if (lab.customPricing && Array.isArray(lab.customPricing)) {
      for (const cp of lab.customPricing) {
        customPricingMap.set(cp.serviceId.toString(), {
          customPrice: cp.customPrice,
          isEnabled: cp.isEnabled,
        });
      }
    }

    const catalogue = allBloodTests.map((t) => {
      const custom = customPricingMap.get(t._id.toString());
      return {
        _id: t._id,
        name: t.name,
        description: t.description,
        originalPrice: t.originalPrice || t.basePrice,
        basePrice: t.basePrice,
        customPrice: custom ? custom.customPrice : t.basePrice,
        isEnabled: custom ? custom.isEnabled : true,
        visitChargeType: t.visitChargeType || 'FREE',
        visitChargeAmount: t.visitChargeAmount || 0,
        testCategory: t.testCategory || 'General Pathology',
      };
    });

    return res.json({ success: true, catalogue, count: catalogue.length });
  } catch (error) {
    next(error);
  }
};

export const updateOwnerTestPricing = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const lab = await LabProfile.findOne({ userId });
    if (!lab) {
      return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
    }

    const { serviceId, customPrice, isEnabled } = req.body;
    if (!serviceId) {
      return res.status(400).json({ success: false, message: 'serviceId is required' });
    }

    if (!lab.customPricing) {
      lab.customPricing = [];
    }

    const existingIndex = lab.customPricing.findIndex((p) => p.serviceId.toString() === serviceId.toString());
    if (existingIndex >= 0) {
      if (customPrice != null) lab.customPricing[existingIndex].customPrice = Number(customPrice);
      if (isEnabled !== undefined) lab.customPricing[existingIndex].isEnabled = Boolean(isEnabled);
    } else {
      lab.customPricing.push({
        serviceId: new mongoose.Types.ObjectId(serviceId),
        customPrice: customPrice != null ? Number(customPrice) : 0,
        isEnabled: isEnabled !== undefined ? Boolean(isEnabled) : true,
      });
    }

    await lab.save();
    return res.json({ success: true, message: 'Test pricing updated for centre', customPricing: lab.customPricing });
  } catch (error) {
    next(error);
  }
};

// 3. Phlebotomist Fleet / Employee Management (ENFORCES MAX 10 ACTIVE EMPLOYEES)
export const getOwnerEmployees = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const lab = await LabProfile.findOne({ userId });
    if (!lab) {
      return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
    }

    const employees = await DiagnosticEmployee.find({ labId: lab._id })
      .populate('userId', 'email phone isActive isBlocked isPhoneVerified')
      .populate('dmltCertDocId', 'originalName mimeType status uploadedAt rejectionReason')
      .populate('qualificationDocId', 'originalName mimeType status uploadedAt rejectionReason')
      .populate('idProofDocId', 'originalName mimeType status uploadedAt rejectionReason')
      .sort({ createdAt: -1 });

    // Determine currently assigned employees (active ongoing bookings)
    const activeAssignedBookings = await Booking.find({
      $or: [{ labId: lab.userId }, { labId: lab._id }],
      assignedEmployeeId: { $exists: true, $ne: null },
      status: { $in: [BookingStatus.ASSIGNED, BookingStatus.ON_THE_WAY, BookingStatus.ACCEPTED, BookingStatus.IN_PROGRESS] },
    })
      .select('assignedEmployeeId bookingNumber')
      .lean();

    const assignedMap = new Map<string, number>();
    for (const ab of activeAssignedBookings) {
      if (ab.assignedEmployeeId) {
        const key = ab.assignedEmployeeId.toString();
        assignedMap.set(key, (assignedMap.get(key) || 0) + 1);
      }
    }

    const enrichedEmployees = employees.map((e) => {
      const obj: any = e.toObject();
      obj.photo = resolveProviderPhotoUrl(obj) || obj.photo;
      obj.activeAssignmentsCount = assignedMap.get(e._id.toString()) || 0;
      obj.assignedStatus = obj.activeAssignmentsCount > 0 ? 'ON_DUTY' : 'AVAILABLE';
      obj.isEligibleForAssignment = Boolean(
        obj.isActive && !obj.isSuspended && obj.verificationStatus === 'VERIFIED'
      );
      return obj;
    });

    const activeCount = enrichedEmployees.filter((e) => e.isActive && !e.isSuspended).length;
    const pendingCount = enrichedEmployees.filter((e) => e.verificationStatus === 'PENDING_VERIFICATION').length;
    const verifiedCount = enrichedEmployees.filter((e) => e.verificationStatus === 'VERIFIED').length;
    const assignedEmployeesCount = enrichedEmployees.filter((e) => e.activeAssignmentsCount > 0).length;
    const availableEmployeesCount = enrichedEmployees.filter(
      (e) => e.isEligibleForAssignment && e.isAvailable !== false && e.activeAssignmentsCount === 0
    ).length;

    return res.json({
      success: true,
      employees: enrichedEmployees,
      totalStaff: enrichedEmployees.length,
      totalEmployees: enrichedEmployees.length,
      activeCount,
      activeStaff: activeCount,
      activeEmployees: activeCount,
      pendingStaff: pendingCount,
      pendingVerification: pendingCount,
      verifiedStaff: verifiedCount,
      verifiedEmployees: verifiedCount,
      availableEmployees: availableEmployeesCount,
      assignedEmployees: assignedEmployeesCount,
      maxLimit: MAX_ACTIVE_EMPLOYEES_PER_CENTRE,
      canAddMore: activeCount < MAX_ACTIVE_EMPLOYEES_PER_CENTRE,
    });
  } catch (error) {
    next(error);
  }
};

export const createOwnerEmployee = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const lab = await LabProfile.findOne({ userId });
    if (!lab) {
      return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
    }

    // STRICT BACKEND ENFORCEMENT: Max 10 active employees
    const activeCount = await DiagnosticEmployee.countDocuments({ labId: lab._id, isActive: true });
    if (activeCount >= MAX_ACTIVE_EMPLOYEES_PER_CENTRE) {
      return res.status(400).json({
        success: false,
        message: `Maximum active staff limit reached (${MAX_ACTIVE_EMPLOYEES_PER_CENTRE}). Deactivate an existing staff member before adding a new one.`,
      });
    }

    const {
      fullName,
      phone,
      email,
      dob,
      gender,
      photo,
      photoDocId,
      professionalCategory,
      qualification,
      experienceYears,
      specialization,
      previousWorkExperience,
      dmltCertDocId,
      qualificationDocId,
      idProofDocId,
      otherDocIds,
      role,
      password,
    } = req.body;

    if (!fullName || !phone) {
      return res.status(400).json({ success: false, message: 'Full name and mobile number are mandatory.' });
    }

    // Validate 10-digit Indian mobile number
    const cPhone = cleanPhoneNumber(String(phone));
    if (!cPhone || cPhone.length !== 10) {
      return res.status(400).json({
        success: false,
        message: 'A valid 10-digit Indian mobile number is required for the employee.',
      });
    }

    // Prevent using Lab Owner's own phone or duplicating any existing user/employee phone
    const existingPhoneUser = await User.findOne({ phone: cPhone });
    if (existingPhoneUser) {
      return res.status(409).json({
        success: false,
        message: 'This mobile number is already registered on Vitlojas. Each employee must have their own unique mobile number.',
      });
    }
    const existingPhoneEmp = await DiagnosticEmployee.findOne({ phone: cPhone });
    if (existingPhoneEmp) {
      return res.status(409).json({
        success: false,
        message: 'An employee account with this mobile number already exists.',
      });
    }

    const resolvedPhoto =
      (photo && String(photo).trim()) ||
      (photoDocId ? `/api/v1/documents/profile-photo/${String(photoDocId).trim()}` : '');

    // Mandatory real individual photograph validation
    if (!resolvedPhoto) {
      return res.status(400).json({
        success: false,
        message: 'An individual real profile photograph is mandatory for every phlebotomist / staff member.',
      });
    }

    // Prevent reusing the Lab Owner's own photo for team members
    const ownerPhoto = resolveLabOwnerPhotoUrl(lab);
    if (ownerPhoto && resolvedPhoto === ownerPhoto) {
      return res.status(400).json({
        success: false,
        message: 'Please upload the employee’s own individual photograph rather than the Lab Owner’s photo.',
      });
    }

    // Generate globally unique sequential Vitlojas Employee ID (VIT-LAB-0001, VIT-LAB-0002, ...)
    const finalEmployeeId = await getNextLabEmployeeId();

    const cleanEmail = email && String(email).trim()
      ? String(email).trim().toLowerCase()
      : `${finalEmployeeId.toLowerCase().replace(/[^a-z0-9]/g, '')}_${Date.now()}@vitlojas.internal`;

    // Check email collision if an explicit email was provided
    if (email && String(email).trim()) {
      const existingEmailUser = await User.findOne({ email: cleanEmail });
      if (existingEmailUser) {
        return res.status(409).json({
          success: false,
          message: 'This email address is already linked to another Vitlojas account.',
        });
      }
    }

    // Create individual User account with existing LAB_EMPLOYEE role (logs in via OTP on their own phone)
    const bcrypt = await import('bcryptjs');
    const finalPassword = password || `VitEmp#${Date.now()}`;
    const passwordHash = await bcrypt.hash(finalPassword, 10);

    const employeeUser = await User.create({
      carePulseId: finalEmployeeId,
      email: cleanEmail,
      phone: cPhone,
      passwordHash,
      role: UserRole.LAB_EMPLOYEE,
      isActive: true,
      isPhoneVerified: true,
      verificationStatus: 'PENDING_VERIFICATION',
    });

    const hasVerificationDocs = Boolean(idProofDocId || dmltCertDocId || qualificationDocId);
    const initialStage = hasVerificationDocs ? 'UNDER_REVIEW' : 'DOCUMENTS_PENDING';

    const newEmployee = await DiagnosticEmployee.create({
      labId: lab._id,
      labOwnerUserId: userId,
      userId: employeeUser._id,
      employeeId: finalEmployeeId,
      fullName: String(fullName).trim(),
      phone: cPhone,
      email: email ? cleanEmail : undefined,
      dob: dob ? String(dob).trim() : undefined,
      gender: gender || 'OTHER',
      photo: resolvedPhoto,
      photoDocId: photoDocId || undefined,
      professionalCategory: (professionalCategory && String(professionalCategory).trim()) || 'Phlebotomist',
      qualification: (qualification && String(qualification).trim()) || 'DMLT / Certified Phlebotomist',
      experienceYears: experienceYears != null ? Math.max(0, Number(experienceYears)) : 1,
      specialization: (specialization && String(specialization).trim()) || 'Home Blood Sample Collection',
      previousWorkExperience: previousWorkExperience ? String(previousWorkExperience).trim() : '',
      dmltCertDocId: dmltCertDocId || undefined,
      qualificationDocId: qualificationDocId || undefined,
      idProofDocId: idProofDocId || undefined,
      otherDocIds: Array.isArray(otherDocIds) ? otherDocIds.filter(Boolean) : [],
      verificationStatus: 'PENDING_VERIFICATION',
      lifecycleStage: initialStage,
      role: role || 'PHLEBOTOMIST',
      isActive: true,
      isSuspended: false,
      isAvailable: true,
      joiningDate: new Date(),
    });

    // Associate uploaded documents with employeeUser._id so employee, lab owner & admin can access them securely
    const staffDocIds = [
      photoDocId,
      dmltCertDocId,
      qualificationDocId,
      idProofDocId,
      ...(Array.isArray(otherDocIds) ? otherDocIds : []),
    ].filter(Boolean);
    if (staffDocIds.length > 0) {
      await DocumentModel.updateMany({ _id: { $in: staffDocIds } }, { $set: { userId: employeeUser._id } }).catch(() => {});
    }

    // Notifications for Lab Owner & Newly Created Employee
    try {
      await Notification.insertMany([
        {
          userId,
          type: 'EMPLOYEE_ADDED',
          title: 'New Employee Added to Fleet',
          message: `${newEmployee.fullName} (${finalEmployeeId}) has been added and submitted for Vitlojas Admin verification.`,
        },
        {
          userId: employeeUser._id,
          type: 'ACCOUNT_CREATED',
          title: 'Welcome to Vitlojas!',
          message: `Your Lab Employee account (${finalEmployeeId}) was created by ${lab.labName}. Sign in using the Vitlojas App with your registered mobile number +91 ${cPhone} via OTP.`,
        },
      ]);
    } catch (_) {}

    return res.status(201).json({
      success: true,
      message: `Employee ${newEmployee.fullName} (${finalEmployeeId}) created and submitted for Admin Verification.`,
      employeeId: finalEmployeeId,
      employee: newEmployee,
    });
  } catch (error) {
    next(error);
  }
};

export const toggleEmployeeStatus = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const lab = await LabProfile.findOne({ userId });
    if (!lab) {
      return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
    }

    const { id } = req.params;
    const { isActive } = req.body;

    const employee = await DiagnosticEmployee.findOne({ _id: id, labId: lab._id });
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    if (isActive === true && !employee.isActive) {
      const activeCount = await DiagnosticEmployee.countDocuments({ labId: lab._id, isActive: true });
      if (activeCount >= MAX_ACTIVE_EMPLOYEES_PER_CENTRE) {
        return res.status(400).json({
          success: false,
          message: `Cannot activate: Maximum ${MAX_ACTIVE_EMPLOYEES_PER_CENTRE} active employee limit reached.`,
        });
      }
    }

    employee.isActive = Boolean(isActive);
    await employee.save();

    await User.findByIdAndUpdate(employee.userId, { isActive: employee.isActive });

    return res.json({
      success: true,
      message: `Employee ${employee.isActive ? 'activated' : 'deactivated'} successfully`,
      employee,
    });
  } catch (error) {
    next(error);
  }
};

// 4. Booking & Employee Assignment (Verified Staff Only + Reassignment Notification)
export const getOwnerBookings = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const lab = await LabProfile.findOne({ userId });
    if (!lab) {
      return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
    }

    const { status } = req.query;
    const filter: any = {
      $or: [{ labId: lab.userId }, { labId: lab._id }],
    };
    if (status) filter.status = status;

    const bookings = await Booking.find(filter)
      .sort({ createdAt: -1 })
      .populate('customerId', 'fullName phone email')
      .populate('serviceId', 'name basePrice testCategory')
      .populate('assignedEmployeeId', 'fullName phone photo employeeId role qualification experienceYears specialization verificationStatus');

    return res.json({ success: true, count: bookings.length, bookings });
  } catch (error) {
    next(error);
  }
};

export const assignEmployeeToBooking = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const lab = await LabProfile.findOne({ userId });
    if (!lab) {
      return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
    }

    const { id } = req.params;
    const { employeeId } = req.body;

    const nonAssignableStatuses = [
      BookingStatus.CANCELLED,
      BookingStatus.REJECTED,
      BookingStatus.COMPLETED,
      BookingStatus.SAMPLE_COLLECTED,
      BookingStatus.REPORTS_PENDING,
    ];

    const employee = await DiagnosticEmployee.findOne({
      _id: employeeId,
      labId: lab._id,
      isActive: true,
    });
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Active employee not found in your centre' });
    }

    // Enforce verification rule: Unverified or rejected phlebotomists cannot be assigned to patient bookings
    if (employee.verificationStatus && employee.verificationStatus !== 'VERIFIED') {
      return res.status(400).json({
        success: false,
        message: `Cannot assign ${employee.fullName}: Staff verification status is '${employee.verificationStatus}'. Admin approval is required before assigning to patient bookings.`,
      });
    }

    const existingBefore = await Booking.findOne({
      _id: id,
      $or: [{ labId: lab.userId }, { labId: lab._id }],
    }).lean();

    if (!existingBefore) {
      return res.status(404).json({ success: false, message: 'Booking not found for your diagnostic centre' });
    }

    const isReassignment =
      Boolean(existingBefore.assignedEmployeeId) &&
      existingBefore.assignedEmployeeId?.toString() !== employee._id.toString();

    const resolvedEmpPhoto = resolveProviderPhotoUrl(employee) || employee.photo;

    const assignedDetails = {
      name: employee.fullName,
      phone: employee.phone,
      photo: resolvedEmpPhoto,
      employeeId: employee.employeeId,
      role: employee.role,
      qualification: employee.qualification || 'DMLT / Certified Phlebotomist',
      experienceYears: employee.experienceYears ?? 1,
      specialization: employee.specialization || 'Blood Sample Collection',
      verificationStatus: employee.verificationStatus || 'VERIFIED',
    };

    const assignedProfessional = {
      source: 'LAB_EMPLOYEE' as const,
      professionalId: employee._id.toString(),
      fullName: employee.fullName,
      photo: resolvedEmpPhoto,
      category: employee.professionalCategory || 'Phlebotomist',
      qualification: employee.qualification || 'DMLT / Certified Phlebotomist',
      experienceYears: employee.experienceYears ?? 1,
      specialization: employee.specialization || 'Home Blood Sample Collection',
      labName: lab.labName,
      phone: employee.phone,
      isVerified: true,
      rating: employee.rating ?? lab.rating ?? 4.8,
      reviewCount: employee.reviewCount ?? lab.reviewCount ?? 0,
      employeeCode: employee.employeeId,
      assignedAt: new Date(),
    };

    const previousEmployeeId = existingBefore.assignedEmployeeId;

    // Concurrency-safe atomic assignment update
    const booking = await Booking.findOneAndUpdate(
      {
        _id: id,
        $or: [{ labId: lab.userId }, { labId: lab._id }],
        status: { $nin: nonAssignableStatuses },
      },
      {
        $set: {
          assignedEmployeeId: employee._id,
          assignedEmployeeDetails: assignedDetails,
          assignedProfessional,
          employeeAcceptanceStatus: 'PENDING',
          status: BookingStatus.ASSIGNED,
          sampleCollectionStatus: 'ASSIGNED',
        },
        $push: {
          statusHistory: {
            status: BookingStatus.ASSIGNED,
            changedBy: userId,
            timestamp: new Date(),
            notes: isReassignment
              ? `Phlebotomist reassigned to ${employee.fullName} (${employee.employeeId}) by centre owner`
              : `Phlebotomist ${employee.fullName} (${employee.employeeId}) assigned by centre owner`,
          },
          assignmentHistory: {
            employeeId: employee._id,
            employeeCode: employee.employeeId,
            employeeName: employee.fullName,
            action: isReassignment ? 'REASSIGNED' : 'ASSIGNED',
            actorUserId: userId,
            reason: isReassignment ? 'Reassigned by Lab Owner' : 'Assigned by Lab Owner',
            timestamp: new Date(),
          },
        },
      },
      { new: true }
    );

    if (!booking) {
      return res.status(400).json({
        success: false,
        message: `Cannot assign employee: Booking is currently in '${existingBefore.status}' state and is not eligible for assignment.`,
      });
    }

    // Persist in-app Notifications & notify BOTH Patient and Newly Assigned Employee (+ previous employee if changed)
    const notifTitle = isReassignment ? 'Assigned Phlebotomist Updated' : 'Verified Phlebotomist Assigned';
    const notifBody = isReassignment
      ? `Your home sample collection has been reassigned to ${employee.fullName} (${assignedProfessional.qualification}) from ${lab.labName}.`
      : `${employee.fullName} (${assignedProfessional.qualification}) from ${lab.labName} has been assigned to your home visit.`;

    const empNotifTitle = 'New Blood Sample Collection Assigned';
    const empNotifBody = `Booking #${booking.bookingNumber} (${booking.customerDetails?.name || 'Patient'}) on ${booking.bookingDate} (${booking.timeSlot?.startTime || 'Scheduled'}) has been assigned to you by ${lab.labName}.`;

    try {
      const notificationsToCreate: any[] = [
        {
          userId: booking.customerId,
          type: 'BOOKING_ASSIGNED',
          title: notifTitle,
          message: notifBody,
          relatedBookingId: booking._id,
        },
        {
          userId: employee.userId,
          type: 'EMPLOYEE_BOOKING_ASSIGNED',
          title: empNotifTitle,
          message: empNotifBody,
          relatedBookingId: booking._id,
        },
      ];

      if (isReassignment && previousEmployeeId) {
        const prevEmp = await DiagnosticEmployee.findById(previousEmployeeId).select('userId').lean();
        if (prevEmp?.userId) {
          notificationsToCreate.push({
            userId: prevEmp.userId,
            type: 'BOOKING_REASSIGNED',
            title: 'Booking Assignment Changed',
            message: `Booking #${booking.bookingNumber} has been reassigned to another phlebotomist by ${lab.labName}.`,
            relatedBookingId: booking._id,
          });
        }
      }

      await Notification.insertMany(notificationsToCreate);

      const io = getSocketIO();
      if (io) {
        io.emit(`booking:${booking._id}:status`, {
          status: BookingStatus.ASSIGNED,
          assignedEmployee: booking.assignedEmployeeDetails,
          assignedProfessional: booking.assignedProfessional,
          isReassignment,
        });
        io.to(employee.userId.toString()).emit('employee:booking_assigned', {
          bookingId: booking._id,
          bookingNumber: booking.bookingNumber,
          title: empNotifTitle,
          message: empNotifBody,
        });
      }

      await sendPushNotificationToUsers({
        userIds: [booking.customerId.toString()],
        title: notifTitle,
        body: notifBody,
        data: { bookingId: booking._id.toString(), type: isReassignment ? 'DIAGNOSTIC_REASSIGNED' : 'DIAGNOSTIC_ASSIGNED' },
      });
      await sendPushNotificationToUsers({
        userIds: [employee.userId.toString()],
        title: empNotifTitle,
        body: empNotifBody,
        data: { bookingId: booking._id.toString(), type: 'EMPLOYEE_BOOKING_ASSIGNED' },
      });
    } catch (_) {
      // ignore notification transport failures
    }

    return res.json({
      success: true,
      message: isReassignment
        ? `Booking reassigned to ${employee.fullName} and patient notified`
        : `Employee ${employee.fullName} successfully assigned to booking`,
      booking,
      assignedProfessional,
      isReassignment,
    });
  } catch (error) {
    next(error);
  }
};

// 5. Centre Financials (Real Backend Financial Records)
export const getOwnerEarnings = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const lab = await LabProfile.findOne({ userId });
    if (!lab) {
      return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
    }

    const allBookings = await Booking.find({
      $or: [{ labId: lab.userId }, { labId: lab._id }],
      status: { $nin: [BookingStatus.CANCELLED, BookingStatus.REJECTED] },
    })
      .sort({ createdAt: -1 })
      .populate('serviceId', 'name')
      .lean();

    const completedStatuses = new Set<string>([BookingStatus.COMPLETED, BookingStatus.PAID]);
    const nowMs = Date.now();
    const weekAgoMs = nowMs - 7 * 24 * 60 * 60 * 1000;
    const monthAgoMs = nowMs - 30 * 24 * 60 * 60 * 1000;

    let totalRevenue = 0;
    let totalPlatformCommission = 0;
    let totalCentreEarnings = 0;
    let pendingPayments = 0;
    let weeklyEarnings = 0;
    let monthlyEarnings = 0;
    let completedOrdersCount = 0;

    const transactions: any[] = [];

    for (const b of allBookings) {
      const total = b.pricing?.totalAmount || 0;
      const comm = b.pricing?.platformFee || b.pricing?.platformCommission || Math.round(total * 0.2);
      const earn = b.pricing?.providerAmount || Math.max(0, total - comm);
      const ts = new Date(b.serviceCompletedAt || b.updatedAt || b.createdAt).getTime();

      if (completedStatuses.has(b.status)) {
        completedOrdersCount += 1;
        totalRevenue += total;
        totalPlatformCommission += comm;
        totalCentreEarnings += earn;
        if (ts >= weekAgoMs) weeklyEarnings += earn;
        if (ts >= monthAgoMs) monthlyEarnings += earn;
      } else {
        pendingPayments += earn;
      }

      transactions.push({
        bookingId: b._id,
        bookingNumber: b.bookingNumber,
        patientName: b.customerDetails?.name || 'Patient',
        serviceName: (b.serviceId as any)?.name || (b.items?.[0]?.name) || 'Diagnostic Test',
        bookingDate: b.bookingDate,
        status: b.status,
        paymentStatus: b.paymentStatus || (completedStatuses.has(b.status) ? 'PAID' : 'PENDING'),
        totalAmount: total,
        platformCharge: comm,
        netEarning: earn,
      });
    }

    return res.json({
      success: true,
      totalBookings: allBookings.length,
      completedOrdersCount,
      totalRevenue,
      totalPlatformCommission,
      totalCentreEarnings,
      netEarnings: totalCentreEarnings,
      pendingPayments,
      weeklyEarnings,
      monthlyEarnings,
      summary: {
        totalBookings: allBookings.length,
        completedOrdersCount,
        totalRevenue,
        totalGrossRevenue: totalRevenue,
        platformFee: totalPlatformCommission,
        totalPlatformCommission,
        netEarnings: totalCentreEarnings,
        pendingPayments,
        weeklyEarnings,
        monthlyEarnings,
      },
      transactions: transactions.slice(0, 50),
    });
  } catch (error) {
    next(error);
  }
};
