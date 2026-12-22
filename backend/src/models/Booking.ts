import mongoose, { Schema, Document } from 'mongoose';
import { BookingSource, ServiceMode, EngagementType, BookingStatus, BookingPlan } from '../constants/enums';

export enum PlanStatus {
  ACTIVE = 'ACTIVE',
  PAUSED = 'PAUSED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export interface IPricingRules {
  plan: 'SINGLE' | 'WEEKLY' | 'MONTHLY';
  serviceCategory: string;
  customerPricePerVisit: number;
  platformCommissionPerVisit: number;
  providerEarningPerVisit: number;
  discountPercent: number;
  discountAmountPerVisit: number;
  scheduledVisitsCount: number;
  totalPlanPrice: number;
  totalPlatformCommission?: number;
  totalProviderEarnings?: number;
  couponCode?: string;
  couponDiscount?: number;
  couponAllocation?: 'CAREPULSE' | 'PROVIDER' | 'PROPORTIONAL';
  pricingVersion?: number;
  startDate?: string;
  endDate?: string;
  rulesAppliedAt?: Date;
}

export interface IStatusHistoryItem {
  status: BookingStatus;
  changedBy: mongoose.Types.ObjectId;
  timestamp: Date;
  notes?: string;
}

export interface IRecurringConfig {
  frequency: 'DAILY' | 'WEEKLY';
  interval?: number;
  startDate: string; // YYYY-MM-DD
  endDate?: string;  // YYYY-MM-DD
  durationWeeks?: number;
  daysOfWeek?: number[]; // [1, 3, 5] (1=Mon, 7/0=Sun)
  preferredTimeSlot: { startTime: string; endTime: string };
  totalSessionsExpected?: number;
}

export interface ILiveCoordinate {
  latitude: number;
  longitude: number;
  accuracy?: number;
  heading?: number;
  speed?: number;
  updatedAt: Date;
}

export interface ILiveTracking {
  providerLocation?: ILiveCoordinate;
  customerLocation?: ILiveCoordinate;
  distanceMeters?: number;
  distanceFormatted?: string;
  isSharingActive: boolean;
  lastActiveAt?: Date;
}

export interface IBooking extends Document {
  bookingNumber: string;
  bookingSource: BookingSource;
  createdById: mongoose.Types.ObjectId;

  customerId: mongoose.Types.ObjectId;
  customerCarePulseId?: string;
  customerDetails: {
    name: string;
    phone: string;
    email?: string;
  };

  providerId?: mongoose.Types.ObjectId;
  providerCarePulseId?: string;
  providerPhotoSnapshot?: string;
  assignedProviderId?: mongoose.Types.ObjectId;
  clinicId?: mongoose.Types.ObjectId;
  labId?: mongoose.Types.ObjectId;

  serviceCategoryId: mongoose.Types.ObjectId;
  serviceId: mongoose.Types.ObjectId;
  serviceMode: ServiceMode;
  engagementType: EngagementType;

  // Multi-Test Diagnostic Items
  items?: Array<{
    serviceId: mongoose.Types.ObjectId;
    name: string;
    serviceName?: string;
    price: number;
    originalPrice?: number;
    discountPercent?: number;
    testCategory?: string;
  }>;
  assignedEmployeeId?: mongoose.Types.ObjectId;
  assignedEmployeeDetails?: {
    name: string;
    phone: string;
    photo: string;
    employeeId: string;
    role?: string;
    qualification?: string;
    experienceYears?: number;
    specialization?: string;
    verificationStatus?: string;
  };
  assignedTeamMemberId?: mongoose.Types.ObjectId;
  assignedProfessional?: {
    source: 'INDIVIDUAL_PROVIDER' | 'PROVIDER_TEAM_MEMBER' | 'LAB_EMPLOYEE';
    professionalId: string;
    fullName: string;
    photo?: string;
    category?: string;
    qualification?: string;
    experienceYears?: number;
    specialization?: string;
    labName?: string;
    phone?: string;
    isVerified: boolean;
    rating?: number;
    reviewCount?: number;
    employeeCode?: string;
    assignedAt?: Date;
  };
  assignmentHistory?: Array<{
    employeeId?: mongoose.Types.ObjectId;
    employeeCode?: string;
    employeeName?: string;
    action: 'ASSIGNED' | 'REASSIGNED' | 'ACCEPTED' | 'REJECTED' | 'COMPLETED';
    actorUserId?: mongoose.Types.ObjectId;
    reason?: string;
    timestamp: Date;
  }>;
  employeeAcceptanceStatus?: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  sampleCollectionStatus?: string;
  digitalReports?: Array<{
    reportId: mongoose.Types.ObjectId;
    testName: string;
    fileName: string;
    filePath: string;
    fileType: string;
    uploadedAt: Date;
  }>;

  // Patient Gender Selection & Safe Provider Matching
  bookingFor?: 'SELF' | 'SOMEONE_ELSE';
  patientType?: 'MALE' | 'FEMALE' | 'CHILD';
  preferredProviderGender?: 'MALE' | 'FEMALE' | 'NO_PREFERENCE';

  // Booking Plan (Single, Weekly, Monthly)
  bookingPlan?: BookingPlan;
  planType?: 'SINGLE' | 'WEEKLY' | 'MONTHLY';
  pricingRules?: IPricingRules;

  // Recurring Parent / Child Architecture
  isRecurringParent?: boolean;
  parentBookingId?: mongoose.Types.ObjectId;
  planStatus?: PlanStatus;
  recurringConfig?: IRecurringConfig;

  serviceAddress?: {
    label?: string;
    addressLine1: string;
    addressLine2?: string;
    houseNumber?: string;
    flatNumber?: string;
    buildingName?: string;
    street?: string;
    area?: string;
    district?: string;
    city: string;
    state: string;
    pincode: string;
    country?: string;
    countryCode?: string;
    landmark?: string;
    latitude?: number;
    longitude?: number;
  };

  bookingDate: string; // YYYY-MM-DD
  timeSlot: {
    startTime: string;
    endTime: string;
  };

  pricing: {
    baseFee: number;
    homeCollectionFee: number;
    visitCharges?: number;
    visitChargeType?: 'FREE' | 'PAID';
    discountFee: number;
    totalAmount: number;
    perVisitPrice?: number;
    scheduledVisitsCount?: number;
    discountPercent?: number;
    platformFee?: number;
    platformCommission?: number;
    providerAmount?: number;
    commissionType?: 'PERCENTAGE' | 'FIXED';
    commissionRate?: number;
    commissionFixedAmount?: number;
    couponCode?: string;
    couponDiscount?: number;
    couponAllocation?: 'CAREPULSE' | 'PROVIDER' | 'PROPORTIONAL';
    pricingVersion?: number;
  };

  rescheduledFrom?: {
    bookingDate: string;
    timeSlot: { startTime: string; endTime: string };
    rescheduledAt: Date;
    reason?: string;
  };

  nearbyProviderCount?: number;
  providerResponses?: Array<{
    providerId: mongoose.Types.ObjectId;
    status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED';
    respondedAt?: Date;
    distance?: number;
    rejectionReason?: string;
  }>;

  serviceOtp?: string;
  serviceOtpHash?: string;
  providerArrivedAt?: Date;
  serviceStartedAt?: Date;
  serviceCompletedAt?: Date;
  policySnapshot?: {
    cancellationPolicyVersion: string;
    refundPolicyVersion: string;
    cancellationPolicyTitle?: string;
    summary: string;
    capturedAt: Date;
  };
  paymentStatus?: string;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  paidAt?: Date;

  liveTracking?: ILiveTracking;

  status: BookingStatus;
  statusHistory: IStatusHistoryItem[];
  hasReview?: boolean;
  reviewId?: mongoose.Types.ObjectId;
  rebookedFromBookingId?: mongoose.Types.ObjectId;
  rejectedAt?: Date;
  rejectionReason?: string;
  rejectedBy?: mongoose.Types.ObjectId;
  cancellationReason?: string;
  cancelledAt?: Date;
  cancelledBy?: mongoose.Types.ObjectId;
  cancelledByRole?: 'CUSTOMER' | 'PROVIDER' | 'ADMIN';
  pushNotificationDispatchedAt?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RecurringConfigSchema = new Schema({
  frequency: { type: String, enum: ['DAILY', 'WEEKLY'], required: true },
  interval: { type: Number, default: 1 },
  startDate: { type: String, required: true },
  endDate: { type: String },
  durationWeeks: { type: Number, default: 2 },
  daysOfWeek: [{ type: Number }],
  preferredTimeSlot: {
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
  },
  totalSessionsExpected: { type: Number },
});

const BookingSchema: Schema = new Schema(
  {
    bookingNumber: { type: String, required: true, unique: true },
    bookingSource: { type: String, enum: Object.values(BookingSource), required: true },
    createdById: { type: Schema.Types.ObjectId, ref: 'User', required: true },

    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    customerCarePulseId: { type: String, index: true, trim: true },
    customerDetails: {
      name: { type: String, required: true },
      phone: { type: String, required: true },
      email: { type: String },
    },

    providerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    providerCarePulseId: { type: String, index: true, trim: true },
    providerPhotoSnapshot: { type: String, trim: true },
    assignedProviderId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    clinicId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    labId: { type: Schema.Types.ObjectId, ref: 'User', index: true },

    serviceCategoryId: { type: Schema.Types.ObjectId, ref: 'ServiceCategory', required: true },
    serviceId: { type: Schema.Types.ObjectId, ref: 'Service', required: true },
    serviceMode: { type: String, enum: Object.values(ServiceMode), required: true },
    engagementType: { type: String, enum: Object.values(EngagementType), default: EngagementType.ONE_TIME },

    // Multi-Test Diagnostic Items
    items: [
      {
        serviceId: { type: Schema.Types.ObjectId, ref: 'Service' },
        name: { type: String },
        serviceName: { type: String },
        price: { type: Number },
        originalPrice: { type: Number },
        discountPercent: { type: Number, default: 0 },
        testCategory: { type: String },
      },
    ],
    assignedEmployeeId: { type: Schema.Types.ObjectId, ref: 'DiagnosticEmployee', index: true },
    assignedEmployeeDetails: {
      name: { type: String },
      phone: { type: String },
      photo: { type: String },
      employeeId: { type: String },
      role: { type: String },
      qualification: { type: String },
      experienceYears: { type: Number },
      specialization: { type: String },
      verificationStatus: { type: String },
    },
    assignedTeamMemberId: { type: Schema.Types.ObjectId, ref: 'ProviderTeamMember', index: true },
    assignedProfessional: {
      source: {
        type: String,
        enum: ['INDIVIDUAL_PROVIDER', 'PROVIDER_TEAM_MEMBER', 'LAB_EMPLOYEE'],
      },
      professionalId: { type: String },
      fullName: { type: String },
      photo: { type: String },
      category: { type: String },
      qualification: { type: String },
      experienceYears: { type: Number },
      specialization: { type: String },
      labName: { type: String },
      phone: { type: String },
      isVerified: { type: Boolean, default: true },
      rating: { type: Number },
      reviewCount: { type: Number },
      employeeCode: { type: String },
      assignedAt: { type: Date },
    },
    assignmentHistory: [
      {
        employeeId: { type: Schema.Types.ObjectId, ref: 'DiagnosticEmployee' },
        employeeCode: { type: String },
        employeeName: { type: String },
        action: { type: String, enum: ['ASSIGNED', 'REASSIGNED', 'ACCEPTED', 'REJECTED', 'COMPLETED'] },
        actorUserId: { type: Schema.Types.ObjectId, ref: 'User' },
        reason: { type: String },
        timestamp: { type: Date, default: Date.now },
      },
    ],
    employeeAcceptanceStatus: {
      type: String,
      enum: ['PENDING', 'ACCEPTED', 'REJECTED'],
      default: undefined,
    },
    sampleCollectionStatus: { type: String, default: 'PENDING' },
    digitalReports: [
      {
        reportId: { type: Schema.Types.ObjectId, ref: 'DiagnosticReport' },
        testName: { type: String },
        fileName: { type: String },
        filePath: { type: String },
        fileType: { type: String },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],

    // Patient Gender Selection & Safe Provider Matching
    bookingFor: {
      type: String,
      enum: ['SELF', 'SOMEONE_ELSE'],
      required: false,
      index: true,
    },
    patientType: {
      type: String,
      enum: ['MALE', 'FEMALE', 'CHILD'],
      required: false,
      index: true,
    },
    preferredProviderGender: {
      type: String,
      enum: ['MALE', 'FEMALE', 'NO_PREFERENCE'],
      required: false,
      index: true,
    },

    // Booking Plan (Single, Weekly, Monthly)
    bookingPlan: { type: String, enum: ['SINGLE', 'WEEKLY', 'MONTHLY'], default: 'SINGLE', index: true },
    planType: { type: String, enum: ['SINGLE', 'WEEKLY', 'MONTHLY'], default: 'SINGLE' },
    pricingRules: {
      plan: { type: String, enum: ['SINGLE', 'WEEKLY', 'MONTHLY'], default: 'SINGLE' },
      serviceCategory: { type: String },
      customerPricePerVisit: { type: Number },
      platformCommissionPerVisit: { type: Number },
      providerEarningPerVisit: { type: Number },
      discountPercent: { type: Number, default: 0 },
      discountAmountPerVisit: { type: Number, default: 0 },
      scheduledVisitsCount: { type: Number, default: 1 },
      totalPlanPrice: { type: Number },
      totalPlatformCommission: { type: Number },
      totalProviderEarnings: { type: Number },
      couponCode: { type: String },
      couponDiscount: { type: Number, default: 0 },
      couponAllocation: { type: String, enum: ['CAREPULSE', 'PROVIDER', 'PROPORTIONAL'], default: 'CAREPULSE' },
      pricingVersion: { type: Number, default: 1 },
      startDate: { type: String },
      endDate: { type: String },
      rulesAppliedAt: { type: Date, default: Date.now },
    },

    // Recurring Parent / Child session relationship
    isRecurringParent: { type: Boolean, default: false, index: true },
    parentBookingId: { type: Schema.Types.ObjectId, ref: 'Booking', index: true },
    planStatus: { type: String, enum: Object.values(PlanStatus), default: null },
    recurringConfig: { type: RecurringConfigSchema },

    serviceAddress: {
      label: { type: String },
      addressLine1: { type: String },
      addressLine2: { type: String },
      houseNumber: { type: String },
      flatNumber: { type: String },
      buildingName: { type: String },
      street: { type: String },
      area: { type: String },
      district: { type: String },
      city: { type: String },
      state: { type: String },
      pincode: { type: String },
      country: { type: String, default: 'India' },
      countryCode: { type: String, default: 'IN' },
      landmark: { type: String },
      latitude: { type: Number },
      longitude: { type: Number },
    },

    bookingDate: { type: String, required: true, index: true }, // Format YYYY-MM-DD
    timeSlot: {
      startTime: { type: String, required: true },
      endTime: { type: String, required: true },
    },

    pricing: {
      baseFee: { type: Number, required: true },
      homeCollectionFee: { type: Number, default: 0 },
      visitCharges: { type: Number, default: 0 },
      visitChargeType: { type: String, enum: ['FREE', 'PAID'], default: 'FREE' },
      discountFee: { type: Number, default: 0 },
      totalAmount: { type: Number, required: true },
      perVisitPrice: { type: Number },
      scheduledVisitsCount: { type: Number, default: 1 },
      discountPercent: { type: Number, default: 0 },
      platformFee: { type: Number, default: 0 },
      platformCommission: { type: Number, default: 0 },
      providerAmount: { type: Number, default: 0 },
      commissionType: { type: String, enum: ['PERCENTAGE', 'FIXED'], default: 'PERCENTAGE' },
      commissionRate: { type: Number, default: 0 },
      commissionFixedAmount: { type: Number, default: 0 },
      couponCode: { type: String },
      couponDiscount: { type: Number, default: 0 },
      couponAllocation: { type: String, enum: ['CAREPULSE', 'PROVIDER', 'PROPORTIONAL'], default: 'CAREPULSE' },
      pricingVersion: { type: Number, default: 1 },
    },

    rescheduledFrom: {
      bookingDate: { type: String },
      timeSlot: {
        startTime: { type: String },
        endTime: { type: String },
      },
      rescheduledAt: { type: Date },
      reason: { type: String },
    },

    nearbyProviderCount: { type: Number, default: 0 },
    providerResponses: [
      {
        providerId: { type: Schema.Types.ObjectId, ref: 'User' },
        status: { type: String, enum: ['PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED'], default: 'PENDING' },
        respondedAt: { type: Date },
        distance: { type: Number },
        rejectionReason: { type: String },
      },
    ],

    serviceOtp: { type: String },
    serviceOtpHash: { type: String },
    providerArrivedAt: { type: Date },
    serviceStartedAt: { type: Date },
    serviceCompletedAt: { type: Date },
    policySnapshot: {
      cancellationPolicyVersion: { type: String },
      refundPolicyVersion: { type: String },
      cancellationPolicyTitle: { type: String },
      summary: { type: String },
      capturedAt: { type: Date },
    },
    paymentStatus: { type: String, default: 'PENDING', index: true },
    gatewayOrderId: { type: String },
    gatewayPaymentId: { type: String },
    paidAt: { type: Date },

    liveTracking: {
      providerLocation: {
        latitude: { type: Number },
        longitude: { type: Number },
        accuracy: { type: Number },
        heading: { type: Number },
        speed: { type: Number },
        updatedAt: { type: Date },
      },
      customerLocation: {
        latitude: { type: Number },
        longitude: { type: Number },
        accuracy: { type: Number },
        updatedAt: { type: Date },
      },
      distanceMeters: { type: Number },
      distanceFormatted: { type: String },
      isSharingActive: { type: Boolean, default: false },
      lastActiveAt: { type: Date },
    },

    status: { type: String, enum: Object.values(BookingStatus), default: BookingStatus.REQUESTED, index: true },
    hasReview: { type: Boolean, default: false, index: true },
    reviewId: { type: Schema.Types.ObjectId, ref: 'Review' },
    rebookedFromBookingId: { type: Schema.Types.ObjectId, ref: 'Booking', index: true },
    rejectedAt: { type: Date },
    rejectionReason: { type: String },
    rejectedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    statusHistory: [
      {
        status: { type: String, enum: Object.values(BookingStatus), required: true },
        changedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        timestamp: { type: Date, default: Date.now },
        notes: { type: String },
      },
    ],
    cancellationReason: { type: String },
    cancelledAt: { type: Date },
    cancelledBy: { type: Schema.Types.ObjectId, ref: 'User' },
    cancelledByRole: { type: String, enum: ['CUSTOMER', 'PROVIDER', 'ADMIN'] },
    pushNotificationDispatchedAt: { type: Date },
    notes: { type: String },
  },
  { timestamps: true }
);

// Compound indexes for availability conflict checks, parent-child listings & analytics
BookingSchema.index({ providerId: 1, bookingDate: 1, 'timeSlot.startTime': 1 });
BookingSchema.index({ providerId: 1, bookingDate: 1, status: 1 });
BookingSchema.index({ assignedProviderId: 1, bookingDate: 1, status: 1 });
BookingSchema.index({ clinicId: 1, bookingDate: 1, 'timeSlot.startTime': 1 });
BookingSchema.index({ labId: 1, bookingDate: 1, 'timeSlot.startTime': 1 });

export default mongoose.model<IBooking>('Booking', BookingSchema);
