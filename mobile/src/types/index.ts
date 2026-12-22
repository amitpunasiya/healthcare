export type UserRole = 'CUSTOMER' | 'PROVIDER' | 'CLINIC' | 'LAB' | 'LAB_EMPLOYEE' | 'ADMIN';
export type VerificationStatus = 'NOT_REQUIRED' | 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED';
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

export interface User {
  id: string;
  carePulseId?: string;
  email: string;
  phone: string;
  role: UserRole;
  fullName?: string;
  photo?: string;
  verificationStatus?: VerificationStatus;
  rejectionReason?: string;
  isAvailable?: boolean;
  availabilityStatus?: 'available' | 'offline';
  profile?: any;
  createdAt?: string;
}

export interface ServiceCategory {
  _id: string;
  name: string;
  slug: string;
  description: string;
  iconName?: string;
  displayOrder?: number;
}

export interface Service {
  _id: string;
  name: string;
  description: string;
  basePrice: number;
  originalPrice?: number;
  discountPercent?: number;
  testCategory?: string;
  visitChargeType?: 'FREE' | 'PAID';
  visitChargeAmount?: number;
  durationMinutes: number;
  categoryId: string | ServiceCategory;
}

export interface Booking {
  _id: string;
  bookingNumber?: string;
  customerId?: any;
  customerCarePulseId?: string;
  providerCarePulseId?: string;
  customerName?: string;
  customerPhone?: string;
  customerDetails?: {
    name?: string;
    phone?: string;
    email?: string;
  };
  serviceMode: 'HOME_VISIT' | 'CLINIC_VISIT' | 'LAB_VISIT';
  serviceCategory?: string;
  serviceId?: any;
  serviceCategoryId?: any;
  status: BookingStatus;
  paymentStatus?: string;
  paymentMethod?: string;
  netEarning?: number;
  platformFee?: number;
  platformPayableAmount?: number;
  platformSettlementStatus?: string;
  bookingDate: string;
  timeSlot?: {
    startTime: string;
    endTime: string;
  };
  totalAmount?: number;
  finalPayableAmount?: number;
  pricing?: {
    baseFee?: number;
    homeCollectionFee?: number;
    visitCharges?: number;
    visitChargeType?: string;
    discountFee?: number;
    totalAmount?: number;
    couponDiscount?: number;
    couponCode?: string;
    platformCommission?: number;
    providerAmount?: number;
  };
  labId?: any;
  assignedStaff?: any;
  employeeId?: any;
  items?: Array<{
    serviceId: any;
    serviceName: string;
    price: number;
    finalPrice: number;
    turnaroundHours?: number;
  }>;
  serviceAddress?: {
    label?: string;
    addressLine1?: string;
    addressLine2?: string;
    city?: string;
    state?: string;
    pincode?: string;
    latitude?: number;
    longitude?: number;
  };
  address?: {
    addressLine1?: string;
    addressLine2?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  serviceOtp?: string;
  startOtp?: string;
  providerId?: any;
  providerPhotoSnapshot?: string;
  assignedProvider?: any;
  providerContact?: any;
  nearbyProviderCount?: number;
  hasReview?: boolean;
  reviewId?: string;
  rebookedFromBookingId?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  rejectedBy?: any;
  notes?: string;
  bookingFor?: 'SELF' | 'SOMEONE_ELSE';
  patientType?: 'MALE' | 'FEMALE' | 'CHILD';
  preferredProviderGender?: 'MALE' | 'FEMALE' | 'NO_PREFERENCE';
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
  cancellationReason?: string;
  cancelledAt?: string;
  cancelledBy?: any;
  cancelledByRole?: 'CUSTOMER' | 'PROVIDER' | 'ADMIN';
  createdAt: string;
}

export interface Review {
  _id: string;
  bookingId: string;
  customerId: string;
  providerId: string;
  rating: number;
  comment?: string;
  customerName: string;
  createdAt: string;
}

export interface PreviousProvider {
  providerId: string;
  profileId?: string;
  fullName: string;
  photo?: string | null;
  verificationStatus?: string;
  isVerified?: boolean;
  qualification?: string;
  experienceYears?: number;
  experienceText?: string;
  rating: number;
  reviewCount: number;
  isAvailable: boolean;
  availabilityStatus?: string;
  distanceKm?: number;
  distanceText?: string;
  isNearby?: boolean;
  category?: {
    id: string;
    name: string;
  };
  lastService?: {
    id: string;
    name: string;
    basePrice?: number;
  };
  lastBookingDate?: string;
  lastBookingId?: string;
  bio?: string;
  chargesPerSession?: number;
  servicesOffered?: any[];
  specializations?: string[];
}

export interface EducationDetails {
  collegeName: string;
  studentIdNumber?: string;
  courseName: string;
  startYear: number;
  completionYear?: number;
  courseStatus: 'CURRENTLY_STUDYING' | 'COMPLETED';
}

export interface ExperienceWorkplace {
  facilityName: string;
  fromYear: number;
  toYear: number;
  certificateDocId?: string;
}

export interface NursingDetails {
  qualification: string;
  registrationNumber: string;
}

export interface ProviderProfile {
  _id: string;
  userId: string;
  fullName: string;
  gender: 'MALE' | 'FEMALE' | 'UNDISCLOSED';
  photo?: string | null;
  profilePhotoDocId?: string;
  selfieDocId?: string;
  qualification: string;
  experienceYears: number;
  chargesPerSession: number;
  bio?: string;
  isAvailable: boolean;
  education?: EducationDetails;
  experienceType?: 'FRESHER' | 'MONTHS' | 'YEARS';
  experienceValue?: number;
  experienceWorkplaces?: ExperienceWorkplace[];
  isNurse?: boolean;
  nursingDetails?: NursingDetails;
  category?: any;
  servicesOffered?: any[];
}

