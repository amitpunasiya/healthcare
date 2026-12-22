export type UserRole = 'CUSTOMER' | 'PROVIDER' | 'CLINIC' | 'LAB' | 'LAB_EMPLOYEE' | 'ADMIN';
export type VerificationStatus = 'NOT_REQUIRED' | 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED';
export type BookingSource = 'ONLINE' | 'MANUAL';
export type ServiceMode = 'HOME_VISIT' | 'CLINIC_VISIT' | 'LAB_VISIT';
export type EngagementType = 'ONE_TIME' | 'REGULAR_RECURRING';
export type BookingStatus =
  | 'REQUESTED'
  | 'SEARCHING'
  | 'PENDING'
  | 'ACCEPTED'
  | 'ASSIGNED'
  | 'ON_THE_WAY'
  | 'SAMPLE_COLLECTED'
  | 'REPORTS_PENDING'
  | 'REJECTED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'PAYMENT_PENDING'
  | 'PAID'
  | 'NO_PROVIDER_FOUND'
  | 'CANCELLED'
  | 'NO_SHOW';
export type PlanStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'CANCELLED';

export interface Address {
  _id?: string;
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
  isDefault?: boolean;
}

export interface EmergencyContact {
  name?: string;
  relationship?: string;
  phone?: string;
}

export interface User {
  id: string;
  carePulseId?: string;
  email: string;
  phone: string;
  role: UserRole;
  verificationStatus: VerificationStatus;
  rejectionReason?: string;
  isGuest?: boolean;
  fullName?: string;
  photo?: string;
  clinicName?: string;
  labName?: string;
  createdAt?: string;
  preferences?: {
    notifications?: {
      email?: boolean;
      sms?: boolean;
      push?: boolean;
    };
    language?: string;
    theme?: string;
  };
  profile?: any;
}

export interface Complaint {
  _id: string;
  complaintNumber: string;
  category: string;
  subject: string;
  description: string;
  status: 'OPEN' | 'UNDER_REVIEW' | 'INVESTIGATING' | 'RESOLVED' | 'REJECTED' | 'CLOSED';
  priority?: string;
  bookingId?: any;
  reportedUserId?: any;
  resolutionNotes?: string;
  createdAt: string;
}

export interface NotificationItem {
  _id: string;
  userId: string;
  title: string;
  message: string;
  type: string;
  bookingId?: string;
  read?: boolean;
  isRead?: boolean;
  createdAt: string;
}

export interface ServiceCategory {
  _id: string;
  name: string;
  slug: string;
  description: string;
  iconName: string;
  isActive: boolean;
  displayOrder: number;
}

export interface Service {
  _id: string;
  categoryId: string | ServiceCategory;
  name: string;
  description: string;
  basePrice: number;
  originalPrice?: number;
  discountPercent?: number;
  testCategory?: string;
  visitChargeType?: 'FREE' | 'PAID';
  visitChargeAmount?: number;
  durationMinutes: number;
  serviceModesSupported: ServiceMode[];
  engagementTypesSupported: EngagementType[];
  prepInstructions?: string;
  sampleCollectionInfo?: string;
  isActive: boolean;
}

export interface ProviderProfile {
  _id: string;
  userId: any;
  fullName: string;
  photo?: string;
  category: ServiceCategory;
  qualification: string;
  experienceYears: number;
  bio?: string;
  servicesOffered: Service[];
  chargesPerSession: number;
  homeVisitAvailable: boolean;
  clinicVisitAvailable: boolean;
  gender?: 'MALE' | 'FEMALE' | 'UNDISCLOSED';
  serviceLocations: string[];
  city?: string;
  latitude?: number;
  longitude?: number;
  workingHours: { day: string; available: boolean; startTime: string; endTime: string }[];
  rating?: number;
  reviewCount?: number;
  isAvailable?: boolean;
  availabilityStatus?: string;
  distanceKm?: number;
  distanceText?: string;
  experienceText?: string;
}

export interface ClinicProfile {
  _id: string;
  userId: any;
  clinicName: string;
  ownerContactPerson: string;
  phone: string;
  email: string;
  addressLine1: string;
  city: string;
  state: string;
  pincode: string;
  googleMapsUrl?: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  servicesOffered: Service[];
  openingHours: { day: string; available: boolean; startTime: string; endTime: string }[];
}

export interface LabProfile {
  _id: string;
  userId: any;
  labName: string;
  contactPerson: string;
  phone: string;
  email: string;
  addressLine1: string;
  city: string;
  state: string;
  pincode: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  testsOffered: Service[];
  homeSampleCollectionAvailable: boolean;
  labVisitAvailable: boolean;
  homeCollectionFee: number;
  openingHours?: { day: string; available: boolean; startTime: string; endTime: string }[];
}

export interface Booking {
  _id: string;
  bookingNumber: string;
  bookingSource: BookingSource;
  createdById: string;
  customerId: any;
  customerDetails: {
    name: string;
    phone: string;
    email?: string;
  };
  providerId?: any;
  assignedProvider?: any;
  clinicId?: any;
  labId?: any;
  serviceCategoryId: ServiceCategory;
  serviceId: Service;
  items?: Array<{
    serviceId: any;
    name?: string;
    serviceName?: string;
    price: number;
    originalPrice?: number;
    discountPercent?: number;
    testCategory?: string;
  }>;
  serviceMode: ServiceMode;
  engagementType: EngagementType;

  bookingFor?: 'SELF' | 'SOMEONE_ELSE';
  patientType?: 'MALE' | 'FEMALE' | 'CHILD';
  preferredProviderGender?: 'MALE' | 'FEMALE' | 'NO_PREFERENCE';

  isRecurringParent?: boolean;
  parentBookingId?: string;
  planStatus?: PlanStatus;
  recurringConfig?: {
    frequency: 'DAILY' | 'WEEKLY';
    interval?: number;
    startDate: string;
    endDate?: string;
    durationWeeks?: number;
    daysOfWeek?: number[];
    preferredTimeSlot: { startTime: string; endTime: string };
    totalSessionsExpected?: number;
  };

  serviceAddress?: Address;
  bookingDate: string;
  timeSlot: {
    startTime: string;
    endTime: string;
  };
  pricing: {
    baseFee: number;
    homeCollectionFee: number;
    discountFee: number;
    totalAmount: number;
  };
  status: BookingStatus;
  statusHistory: { status: BookingStatus; changedBy: string; timestamp: string; notes?: string }[];
  rejectionReason?: string;
  bookingPlan?: 'SINGLE' | 'WEEKLY' | 'MONTHLY';
  pricingRules?: {
    bookingPlan: 'SINGLE' | 'WEEKLY' | 'MONTHLY';
    basePrice: number;
    discountPercent: number;
    perVisitCustomerPrice: number;
    perVisitCommission: number;
    perVisitProviderEarning: number;
    cancellationPolicy?: string;
    reschedulePolicy?: string;
  };
  perVisitPrice?: number;
  scheduledVisitsCount?: number;
  discountPercent?: number;
  rescheduledFrom?: string;
  visitType?: string;
  bookingType?: string;
  totalPrice?: number;
  paymentStatus?: string;
  scheduledDate?: string;
  scheduledTime?: string;
  address?: { street?: string; city?: string; state?: string; zipCode?: string; pincode?: string };
  notes?: string;
  rebookedFromBookingId?: string;
  serviceOtp?: string;
  rejectedAt?: string;
  rejectedBy?: any;
  cancelledAt?: string;
  cancelledBy?: any;
  cancelledByRole?: 'CUSTOMER' | 'PROVIDER' | 'ADMIN';
  cancellationReason?: string;
  createdAt: string;
}

export type PaymentStatus = 'PENDING' | 'PROCESSING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED' | 'CANCELLED';
export type PaymentMethod = 'RAZORPAY' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'NET_BANKING' | 'UPI' | 'WALLET' | 'CASH_OFFLINE' | 'BANK_TRANSFER';
export type PaymentSource = 'ONLINE' | 'MANUAL';
export type RefundStatus = 'PENDING' | 'PROCESSED' | 'FAILED';
export type SettlementStatus = 'PENDING' | 'SETTLED';

export interface PaymentRecord {
  _id: string;
  bookingId: any;
  customerId: any;
  providerId?: any;
  clinicId?: any;
  labId?: any;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  paymentMethod: PaymentMethod;
  paymentSource: PaymentSource;
  paidAt?: string;
  failureReason?: string;
  pricingBreakdown?: {
    baseFee: number;
    homeCollectionFee: number;
    platformFee: number;
    taxAmount: number;
    discountFee: number;
    totalAmount: number;
  };
  createdAt: string;
}

export interface RefundRecord {
  _id: string;
  refundId: string;
  bookingId: any;
  paymentId: any;
  customerId: any;
  amount: number;
  status: RefundStatus;
  reason: string;
  initiatedBy: string;
  gatewayRefundId?: string;
  createdAt: string;
}

export interface SettlementRecord {
  _id: string;
  settlementId: string;
  bookingId: any;
  paymentId: any;
  entityRole: UserRole;
  entityUserId: any;
  grossAmount: number;
  platformFee: number;
  taxAmount: number;
  netEarning: number;
  status: SettlementStatus;
  settledAt?: string;
  settlementReference?: string;
  paymentMethod?: string;
  platformSettlementStatus?: string;
  cashCollectedByProvider?: number;
  platformPayableAmount?: number;
  cashRecordedAt?: string;
  paymentDeadline?: string;
  createdAt: string;
}

export type DocumentStatus = 'NOT_UPLOADED' | 'UPLOADED' | 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED';
export type DocumentType =
  | 'AADHAAR'
  | 'PAN'
  | 'STUDENT_ID'
  | 'DEGREE'
  | 'EXPERIENCE_CERT'
  | 'LAB_CERT'
  | 'OWNER_AADHAAR'
  | 'OWNER_PAN'
  | 'DMLT_CERT'
  | 'NURSING_DEGREE'
  | 'NURSING_REG'
  | 'PROFILE_PHOTO'
  | 'SELFIE';

export interface ProviderDocumentItem {
  _id: string;
  documentType: DocumentType;
  originalName: string;
  mimeType: string;
  fileSize: number;
  status: DocumentStatus;
  rejectionReason?: string;
  uploadedAt: string;
  viewUrl?: string;
}
