import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useSearchParams, useNavigate, useLocation, Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ServiceCategory, Service, ServiceMode, EngagementType, ProviderProfile, ClinicProfile, LabProfile } from '../types';
import { formatProviderName, formatCategoryName } from '../utils/nameUtils';
import { INDIAN_STATES_AND_UTS, parseNominatimAddress, reverseGeocodeLocation, buildReadableAddress, calculateHaversineDistance, lookupIndianPincode } from '../utils/location';
import { LocationMap } from '../components/LocationMap';
import { ProviderCard } from '../components/ProviderCard';
import { ProviderProfileModal, ProviderModalData } from '../components/ProviderProfileModal';
import { Calendar, Clock, MapPin, Check, ArrowLeft, ArrowRight, Home, Building2, FlaskConical, AlertCircle, Search, Navigation, Edit2, ShieldCheck, Activity, HeartHandshake, UserCheck, RefreshCw, Lock, LogIn, X } from 'lucide-react';

const DEFAULT_CATEGORIES: ServiceCategory[] = [
  {
    _id: 'cat_physiotherapy',
    name: 'Physiotherapy',
    slug: 'physiotherapy',
    description: 'Physiotherapy home visit',
    iconName: 'Activity',
    displayOrder: 1,
    isActive: true,
  },
  {
    _id: 'cat_occupational_therapy',
    name: 'Occupational Therapy',
    slug: 'occupational-therapy',
    description: 'Occupational therapy home visit',
    iconName: 'HeartHandshake',
    displayOrder: 2,
    isActive: true,
  },
  {
    _id: 'cat_elder_care',
    name: 'Elder Care',
    slug: 'elder-care',
    description: 'Elder / geriatric care at home',
    iconName: 'UserCheck',
    displayOrder: 3,
    isActive: true,
  },
  {
    _id: 'cat_lab_test',
    name: 'Lab Test',
    slug: 'lab-test',
    description: 'Home sample collection',
    iconName: 'FlaskConical',
    displayOrder: 4,
    isActive: true,
  },
];

const DEFAULT_SERVICES: Service[] = [
  // Physiotherapy (ALL ₹450 with 25% discount)
  { _id: 'srv_physio_home', categoryId: 'cat_physiotherapy', name: 'Home Physiotherapy', description: 'Full physiotherapy sessions delivered at your doorstep.', basePrice: 450, originalPrice: 600, discountPercent: 25, durationMinutes: 60, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },
  { _id: 'srv_physio_geriatric', categoryId: 'cat_physiotherapy', name: 'Geriatric Physiotherapy', description: 'Mobility and strength care for the elderly.', basePrice: 450, originalPrice: 600, discountPercent: 25, durationMinutes: 60, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },
  { _id: 'srv_physio_pain', categoryId: 'cat_physiotherapy', name: 'Pain Management', description: 'Evidence-based relief for chronic pain.', basePrice: 450, originalPrice: 600, discountPercent: 25, durationMinutes: 45, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },
  { _id: 'srv_physio_joint_back', categoryId: 'cat_physiotherapy', name: 'Joint & Back Pain', description: 'Targeted therapy for knees, hips and spine.', basePrice: 450, originalPrice: 600, discountPercent: 25, durationMinutes: 60, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },
  { _id: 'srv_physio_sports', categoryId: 'cat_physiotherapy', name: 'Sports Injury Rehab', description: 'Return-to-play plans for athletes.', basePrice: 450, originalPrice: 600, discountPercent: 25, durationMinutes: 60, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },
  { _id: 'srv_physio_hand', categoryId: 'cat_physiotherapy', name: 'Hand Therapy', description: 'Fine motor recovery and splinting.', basePrice: 450, originalPrice: 600, discountPercent: 25, durationMinutes: 45, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },
  { _id: 'srv_physio_balance', categoryId: 'cat_physiotherapy', name: 'Balance & Fall Prevention', description: 'Gait training and balance work.', basePrice: 450, originalPrice: 600, discountPercent: 25, durationMinutes: 50, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },

  // Occupational Therapy (ALL ₹550 with 27% discount)
  { _id: 'srv_ot_general', categoryId: 'cat_occupational_therapy', name: 'Occupational Therapy', description: 'Regain independence in everyday activities.', basePrice: 550, originalPrice: 750, discountPercent: 27, durationMinutes: 60, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },
  { _id: 'srv_ot_pediatric', categoryId: 'cat_occupational_therapy', name: 'Pediatric Occupational Therapy', description: "Therapy focused on children's developmental and everyday functional skills.", basePrice: 550, originalPrice: 750, discountPercent: 27, durationMinutes: 60, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },
  { _id: 'srv_ot_hand', categoryId: 'cat_occupational_therapy', name: 'Hand & Fine Motor Therapy', description: 'Improve hand function, coordination and fine motor skills.', basePrice: 550, originalPrice: 750, discountPercent: 27, durationMinutes: 50, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },
  { _id: 'srv_ot_adl', categoryId: 'cat_occupational_therapy', name: 'Activities of Daily Living Training', description: 'Support independence in dressing, eating, grooming and everyday activities.', basePrice: 550, originalPrice: 750, discountPercent: 27, durationMinutes: 60, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },
  { _id: 'srv_ot_sensory', categoryId: 'cat_occupational_therapy', name: 'Sensory Integration Therapy', description: 'Support sensory processing, regulation and functional participation.', basePrice: 550, originalPrice: 750, discountPercent: 27, durationMinutes: 60, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },
  { _id: 'srv_ot_cognitive', categoryId: 'cat_occupational_therapy', name: 'Cognitive & Functional Rehabilitation', description: 'Improve cognitive and functional skills needed for everyday activities.', basePrice: 550, originalPrice: 750, discountPercent: 27, durationMinutes: 60, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },

  // Elder Care
  { _id: 'srv_elder_companion', categoryId: 'cat_elder_care', name: 'Senior Companion & Caregiver', description: 'Assistance with daily living activities (bathing, dressing, meals, mobility, medication reminders).', basePrice: 1100, originalPrice: 1375, discountPercent: 20, durationMinutes: 240, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },
  { _id: 'srv_elder_nursing', categoryId: 'cat_elder_care', name: 'Geriatric Nursing & Wound Care', description: 'Catheter care, bed sore treatment, IV drip management, and vital checks for elderly patients.', basePrice: 1400, originalPrice: 1750, discountPercent: 20, durationMinutes: 60, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },

  // Lab Test
  { _id: 'srv_lab_fullbody', categoryId: 'cat_lab_test', name: 'Full Body Health Checkup Panel', description: 'Complete blood count, lipid profile, liver function, kidney function, and blood sugar test.', basePrice: 1199, originalPrice: 1499, discountPercent: 20, durationMinutes: 30, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },
  { _id: 'srv_lab_thyroid', categoryId: 'cat_lab_test', name: 'Thyroid & Diabetes Profile', description: 'TSH, T3, T4, HbA1c, Fasting Blood Sugar test.', basePrice: 799, originalPrice: 999, discountPercent: 20, durationMinutes: 30, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },
  { _id: 'srv_lab_cbc', categoryId: 'cat_lab_test', name: 'Complete Blood Count (CBC)', description: 'Essential 24-parameter blood test profile', basePrice: 350, originalPrice: 450, discountPercent: 22, durationMinutes: 15, serviceModesSupported: ['HOME_VISIT'], engagementTypesSupported: ['ONE_TIME'], isActive: true },
];

export const deduplicateCategories = (cats: ServiceCategory[]): ServiceCategory[] => {
  const seen = new Set<string>();
  return cats.filter((cat) => {
    const clean = formatCategoryName(cat.name);
    const key = clean.toLowerCase().replace(/s$/, '').replace(/[^a-z0-9]/g, '');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export const BookingWizardPage: React.FC = () => {
  const { serviceId: paramServiceId } = useParams<{ serviceId?: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  const queryMode = searchParams.get('mode') as ServiceMode | null;
  const queryClinicId = searchParams.get('clinicId') || '';
  const queryLabId = searchParams.get('labId') || '';
  const queryCategory = searchParams.get('category') || '';

  // Active Multi-Screen Step Index (1 to 6)
  // 1: Visit Mode | 2: Category | 3: Specific Service | 4: Location/Address | 5: Specialist/Facility | 6: Schedule & Confirm
  const [step, setStep] = useState<number>(1);

  // Selected Booking State
  const [serviceMode, setServiceMode] = useState<ServiceMode>(queryMode || 'HOME_VISIT');
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory | null>(null);
  const [selectedServiceId, setSelectedServiceId] = useState<string>(paramServiceId || '');
  const [selectedService, setSelectedService] = useState<Service | null>(null);

  // Lab Visit Sub-purpose: 'LAB_CENTER' | 'HOME_COLLECTION'
  const [labVisitSubMode, setLabVisitSubMode] = useState<'LAB_CENTER' | 'HOME_COLLECTION'>('LAB_CENTER');

  // Candidate Entities
  const [providers, setProviders] = useState<ProviderProfile[]>([]);
  const [clinics, setClinics] = useState<ClinicProfile[]>([]);
  const [labs, setLabs] = useState<LabProfile[]>([]);
  const [clinicSearchQuery, setClinicSearchQuery] = useState('');
  const [labSearchQuery, setLabSearchQuery] = useState('');
  const [serviceSearchQuery, setServiceSearchQuery] = useState('');

  // Selected Entity ID
  const [selectedProviderId, setSelectedProviderId] = useState<string>('');
  const [selectedClinicId, setSelectedClinicId] = useState<string>(queryClinicId);
  const [selectedLabId, setSelectedLabId] = useState<string>(queryLabId);

  // Previously Booked Providers State
  const [previousProviders, setPreviousProviders] = useState<any[]>([]);
  const [loadingPreviousProviders, setLoadingPreviousProviders] = useState<boolean>(false);
  const [viewingProfileProvider, setViewingProfileProvider] = useState<ProviderModalData | null>(null);

  // Booking For (Myself vs Someone Else) and Patient Gender Selection State
  const [bookingFor, setBookingFor] = useState<'SELF' | 'SOMEONE_ELSE' | null>(
    (location.state as any)?.bookingFor || null
  );
  const [patientType, setPatientType] = useState<'MALE' | 'FEMALE' | 'CHILD' | null>(
    (location.state as any)?.patientType || null
  );
  const [preferredProviderGender, setPreferredProviderGender] = useState<'MALE' | 'FEMALE' | 'NO_PREFERENCE'>(
    (location.state as any)?.preferredProviderGender || 'NO_PREFERENCE'
  );
  const [showPreferenceChangeModal, setShowPreferenceChangeModal] = useState<boolean>(false);

  const handleSelectPatientType = (type: 'MALE' | 'FEMALE' | 'CHILD') => {
    setPatientType(type);
    if (requiresGenderMatching) {
      if (type === 'MALE') {
        setPreferredProviderGender('MALE');
      } else if (type === 'FEMALE') {
        setPreferredProviderGender('FEMALE');
      } else if (type === 'CHILD') {
        // Guardian selects provider gender preference; default to NO_PREFERENCE
        setPreferredProviderGender('NO_PREFERENCE');
      }
    } else {
      setPreferredProviderGender('NO_PREFERENCE');
    }
  };

  // Schedule & Slot State
  const [engagementType, setEngagementType] = useState<EngagementType>('ONE_TIME');
  const [bookingPlan, setBookingPlan] = useState<'SINGLE' | 'WEEKLY' | 'MONTHLY'>('SINGLE');
  const [planScheduleType, setPlanScheduleType] = useState<'WEEKDAYS' | 'ALL_DAYS'>('WEEKDAYS');
  const [bookingDate, setBookingDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [availableSlots, setAvailableSlots] = useState<{ startTime: string; endTime: string }[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<{ startTime: string; endTime: string } | null>(null);
  const [notes, setNotes] = useState<string>('');

  // Structured Address State (Zero Hardcoded Defaults)
  const [houseNumber, setHouseNumber] = useState<string>('');
  const [flatNumber, setFlatNumber] = useState<string>('');
  const [buildingName, setBuildingName] = useState<string>('');
  const [street, setStreet] = useState<string>('');
  const [area, setArea] = useState<string>('');
  const [landmark, setLandmark] = useState<string>('');
  const [district, setDistrict] = useState<string>('');
  const [addressLine1, setAddressLine1] = useState<string>('');
  const [city, setCity] = useState<string>('');
  const [state, setState] = useState<string>('');
  const [pincode, setPincode] = useState<string>('');
  const [isPincodeLoading, setIsPincodeLoading] = useState<boolean>(false);
  const [pinSuccessMsg, setPinSuccessMsg] = useState<string>('');
  const [pinErrorMsg, setPinErrorMsg] = useState<string>('');

  const handlePincodeChange = async (val: string) => {
    const clean = val.replace(/\D/g, '').slice(0, 6);
    setPincode(clean);
    setPinErrorMsg('');
    setPinSuccessMsg('');

    if (!clean) {
      setCity('');
      setDistrict('');
      setState('');
      return;
    }

    if (clean.length < 6) {
      setCity('');
      setDistrict('');
      setState('');
      setPinErrorMsg('Invalid PIN code. Please enter a valid 6-digit Indian PIN code.');
      return;
    }

    setIsPincodeLoading(true);
    try {
      const res = await lookupIndianPincode(clean);
      if (res.success) {
        setCity(res.city);
        setDistrict(res.district);
        setState(res.state);
        setPinSuccessMsg(`✓ Location identified: ${res.city}, ${res.state}`);
        setPinErrorMsg('');
      } else {
        setCity('');
        setDistrict('');
        setState('');
        setPinErrorMsg(res.error || 'Location not found for this PIN code. Please check the PIN code and try again.');
      }
    } catch (err) {
      setCity('');
      setDistrict('');
      setState('');
      setPinErrorMsg('Location not found for this PIN code. Please check the PIN code and try again.');
    } finally {
      setIsPincodeLoading(false);
    }
  };

  // Location UI State
  const [userCoords, setUserCoords] = useState<{ latitude: number; longitude: number; accuracy?: number } | null>(null);
  const [formattedAddressLines, setFormattedAddressLines] = useState<string[]>([]);
  const [locationChoice, setLocationChoice] = useState<'GPS' | 'MANUAL' | null>(null);
  const [isEditingAddress, setIsEditingAddress] = useState<boolean>(false);
  const [locLoading, setLocLoading] = useState(false);
  const [locSuccessMsg, setLocSuccessMsg] = useState('');
  const [locErrorMsg, setLocErrorMsg] = useState('');

  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showAuthRequiredModal, setShowAuthRequiredModal] = useState(false);

  // Restore saved pending booking state after login/register
  useEffect(() => {
    const savedState = sessionStorage.getItem('pending_booking_state');
    if (savedState) {
      try {
        const parsed = JSON.parse(savedState);
        if (parsed.serviceMode) setServiceMode(parsed.serviceMode);
        if (parsed.selectedCategoryId) setSelectedCategoryId(parsed.selectedCategoryId);
        if (parsed.selectedCategory) setSelectedCategory(parsed.selectedCategory);
        if (parsed.selectedServiceId) setSelectedServiceId(parsed.selectedServiceId);
        if (parsed.selectedService) setSelectedService(parsed.selectedService);
        if (parsed.houseNumber) setHouseNumber(parsed.houseNumber);
        if (parsed.flatNumber) setFlatNumber(parsed.flatNumber);
        if (parsed.buildingName) setBuildingName(parsed.buildingName);
        if (parsed.street) setStreet(parsed.street);
        if (parsed.area) setArea(parsed.area);
        if (parsed.landmark) setLandmark(parsed.landmark);
        if (parsed.district) setDistrict(parsed.district);
        if (parsed.addressLine1) setAddressLine1(parsed.addressLine1);
        if (parsed.city) setCity(parsed.city);
        if (parsed.state) setState(parsed.state);
        if (parsed.pincode) setPincode(parsed.pincode);
        if (parsed.userCoords) setUserCoords(parsed.userCoords);
        if (parsed.bookingFor) setBookingFor(parsed.bookingFor);
        if (parsed.patientType) setPatientType(parsed.patientType);
        if (parsed.preferredProviderGender) setPreferredProviderGender(parsed.preferredProviderGender);
        if (parsed.selectedProviderId) setSelectedProviderId(parsed.selectedProviderId);
        if (parsed.engagementType) setEngagementType(parsed.engagementType);
        if (parsed.bookingDate) setBookingDate(parsed.bookingDate);
        if (parsed.selectedSlot) setSelectedSlot(parsed.selectedSlot);
        if (parsed.notes) setNotes(parsed.notes);

        if (user) {
          setStep(6);
          sessionStorage.removeItem('pending_booking_state');
        } else {
          setStep(parsed.step || 6);
        }
      } catch (err) {
        console.error('Error parsing saved pending booking state:', err);
      }
    }
  }, [user]);

  // Fetch previously booked providers for relevant category when entering provider selection
  useEffect(() => {
    if (user && (user.role === 'CUSTOMER' || (user.role as string) === 'customer' || !user.role) && step === 5) {
      const fetchPrevious = async () => {
        setLoadingPreviousProviders(true);
        try {
          const res = await api.get('/bookings/previously-booked-providers', {
            params: {
              categoryId: selectedCategoryId,
              serviceId: selectedServiceId,
              ...(preferredProviderGender ? { preferredProviderGender } : {}),
              ...(patientType ? { patientType } : {}),
              ...(userCoords ? { latitude: userCoords.latitude, longitude: userCoords.longitude } : {}),
            },
          });
          if (res.data?.success && Array.isArray(res.data.providers)) {
            setPreviousProviders(res.data.providers);
          } else {
            setPreviousProviders([]);
          }
        } catch (e) {
          setPreviousProviders([]);
        } finally {
          setLoadingPreviousProviders(false);
        }
      };
      fetchPrevious();
    }
  }, [step, selectedCategoryId, selectedServiceId, user, userCoords, preferredProviderGender, patientType]);

  // Fetch catalog data from backend API
  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    setCatalogError(null);
    try {
      const [cRes, sRes, pRes, clRes, lRes] = await Promise.all([
        api.get('/services/categories'),
        api.get('/services'),
        api.get('/providers'),
        api.get('/clinics'),
        api.get('/labs'),
      ]);

      if (cRes.data.success && Array.isArray(cRes.data.categories) && cRes.data.categories.length > 0) {
        setCategories(deduplicateCategories(cRes.data.categories));
      } else {
        setCategories(DEFAULT_CATEGORIES);
      }

      if (sRes.data.success && Array.isArray(sRes.data.services)) {
        setServices(sRes.data.services);
        if (paramServiceId) {
          const found = sRes.data.services.find((s: Service) => s._id === paramServiceId);
          if (found) {
            setSelectedService(found);
            setSelectedServiceId(found._id);
            const cId = typeof found.categoryId === 'object' ? found.categoryId._id : found.categoryId;
            setSelectedCategoryId(cId);
            const foundCat = (cRes.data.categories || DEFAULT_CATEGORIES).find((c: ServiceCategory) => c._id === cId);
            if (foundCat) setSelectedCategory(foundCat);
            setStep(4);
          }
        }
      }

      if (pRes.data.success) setProviders(pRes.data.providers);
      if (clRes.data.success) setClinics(clRes.data.clinics);
      if (lRes.data.success) setLabs(lRes.data.labs);
    } catch (err: any) {
      console.error('Catalog load error', err);
      setCatalogError('Unable to load healthcare services.');
      setCategories(DEFAULT_CATEGORIES);
    } finally {
      setLoading(false);
    }
  }, [paramServiceId]);

  // Initial Load
  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  const displayCategories = deduplicateCategories(categories.length > 0 ? categories : DEFAULT_CATEGORIES);

  // Synchronize URL path, search parameters & step index
  useEffect(() => {
    const path = location.pathname;

    if (path.startsWith('/book/home') || queryMode === 'HOME_VISIT') {
      setServiceMode('HOME_VISIT');
      const parts = path.replace('/book/home', '').split('/').filter(Boolean);
      const catSlug = parts[0] || queryCategory;

      if (catSlug) {
        const found = displayCategories.find(
          (c) =>
            c.slug === catSlug ||
            c._id === catSlug ||
            c.name.toLowerCase().replace(/\s+/g, '-') === catSlug.toLowerCase() ||
            (catSlug === 'lab-test' && c.slug === 'lab-tests') ||
            (catSlug === 'lab-tests' && c.slug === 'lab-test')
        );

        if (found) {
          setSelectedCategory(found);
          setSelectedCategoryId(found._id);
          setStep((prev) => (prev < 3 ? 3 : prev));
        } else {
          setStep((prev) => (prev < 2 ? 2 : prev));
        }
      } else {
        setStep((prev) => (prev < 2 ? 2 : prev));
      }
    } else if (path.startsWith('/book/clinic') || queryMode === 'CLINIC_VISIT') {
      setServiceMode('HOME_VISIT');
      navigate('/book/home', { replace: true });
    } else if (path.startsWith('/book/lab') || queryMode === 'LAB_VISIT') {
      setServiceMode('HOME_VISIT');
      setStep((prev) => (prev < 2 ? 2 : prev));
    }
  }, [location.pathname, queryMode, queryCategory, displayCategories]);

  // Update selected Category Object
  useEffect(() => {
    if (selectedCategoryId && categories.length > 0) {
      const found = categories.find((c) => c._id === selectedCategoryId);
      if (found) setSelectedCategory(found);
    }
  }, [selectedCategoryId, categories]);

  // Update selected Service Object
  useEffect(() => {
    if (selectedServiceId && services.length > 0) {
      const found = services.find((s) => s._id === selectedServiceId);
      if (found) setSelectedService(found);
    }
  }, [selectedServiceId, services]);

const DEFAULT_FALLBACK_SLOTS = [
  { startTime: '09:00', endTime: '10:00' },
  { startTime: '10:00', endTime: '11:00' },
  { startTime: '11:00', endTime: '12:00' },
  { startTime: '12:00', endTime: '13:00' },
  { startTime: '14:00', endTime: '15:00' },
  { startTime: '15:00', endTime: '16:00' },
  { startTime: '16:00', endTime: '17:00' },
  { startTime: '17:00', endTime: '18:00' },
];

  // Fetch Available Slots for Step 6
  useEffect(() => {
    const fetchSlots = async () => {
      if (!bookingDate) return;
      try {
        let queryParams = `date=${bookingDate}`;
        let targetEntityUserId = '';

        if (selectedProviderId) {
          targetEntityUserId = selectedProviderId;
        } else if (selectedLabId) {
          targetEntityUserId = selectedLabId;
        }

        if (targetEntityUserId) {
          if (providers.some((p) => (p.userId?._id || p.userId) === targetEntityUserId)) {
            queryParams += `&providerId=${targetEntityUserId}`;
          } else if (labs.some((l) => (l.userId?._id || l.userId) === targetEntityUserId)) {
            queryParams += `&labId=${targetEntityUserId}`;
          }
        }

        const res = await api.get(`/availability/slots?${queryParams}`);
        if (res.data.success && Array.isArray(res.data.availableSlots) && res.data.availableSlots.length > 0) {
          setAvailableSlots(res.data.availableSlots);
          setSelectedSlot(res.data.availableSlots[0]);
        } else {
          setAvailableSlots(DEFAULT_FALLBACK_SLOTS);
          setSelectedSlot(DEFAULT_FALLBACK_SLOTS[0]);
        }
      } catch (err) {
        console.error('Slot fetch error, applying standard slots', err);
        setAvailableSlots(DEFAULT_FALLBACK_SLOTS);
        setSelectedSlot(DEFAULT_FALLBACK_SLOTS[0]);
      }
    };
    fetchSlots();
  }, [bookingDate, selectedProviderId, selectedClinicId, selectedLabId, serviceMode]);

  // Dynamically format address lines when manual address inputs change
  useEffect(() => {
    const { lines } = buildReadableAddress({
      houseNumber,
      flatNumber,
      buildingName,
      street,
      area,
      landmark,
      city,
      district,
      state,
      pincode,
      addressLine1,
    });
    setFormattedAddressLines(lines);
  }, [houseNumber, flatNumber, buildingName, street, area, landmark, city, district, state, pincode, addressLine1]);

  // GPS Location Handler with Rapido-style reverse geocoding and location card
  const handleUseCurrentLocation = () => {
    setLocErrorMsg('');
    setLocSuccessMsg('');

    if (!navigator.geolocation) {
      setLocErrorMsg('Geolocation is not supported by your browser. Please enter your address manually.');
      setLocationChoice('MANUAL');
      setIsEditingAddress(true);
      return;
    }

    setLocLoading(true);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const accuracy = position.coords.accuracy;

        try {
          const parsed = await reverseGeocodeLocation(lat, lng, accuracy);

          if (!parsed.isValidInIndia) {
            setUserCoords(null);
            setLocLoading(false);
            setLocErrorMsg(parsed.error || 'This service is currently available only in India.');
            setLocationChoice(null);
            return;
          }

          setUserCoords({ latitude: lat, longitude: lng, accuracy });

          if (parsed.houseNumber) setHouseNumber(parsed.houseNumber);
          if (parsed.flatNumber) setFlatNumber(parsed.flatNumber);
          if (parsed.buildingName) setBuildingName(parsed.buildingName);
          if (parsed.street) setStreet(parsed.street);
          if (parsed.area) setArea(parsed.area);
          if (parsed.landmark) setLandmark(parsed.landmark);
          if (parsed.district) setDistrict(parsed.district);
          if (parsed.city) setCity(parsed.city);
          if (parsed.state) setState(parsed.state);
          if (parsed.pincode) setPincode(parsed.pincode);
          if (parsed.addressLine1) setAddressLine1(parsed.addressLine1);

          setFormattedAddressLines(parsed.formattedLines);
          setLocationChoice('GPS');
          setIsEditingAddress(false);
          setLocSuccessMsg('✓ Location detected');
        } catch (err) {
          console.warn('Geocoding error:', err);
          setUserCoords({ latitude: lat, longitude: lng, accuracy });
          setLocErrorMsg('Could not detect your exact location. Please enter your address manually.');
          setLocationChoice('MANUAL');
          setIsEditingAddress(true);
        } finally {
          setLocLoading(false);
        }
      },
      (err) => {
        setLocLoading(false);
        let msg = 'Could not detect your exact location. Please enter your address manually.';
        if (err.code === 1) msg = 'Location permission is required to detect your current address.';
        else if (err.code === 2) msg = 'Could not detect your exact location. Please enter your address manually.';
        else if (err.code === 3) msg = 'Location detection timed out. Please enter your address manually.';
        setLocErrorMsg(msg);
        setLocationChoice('MANUAL');
        setIsEditingAddress(true);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleMapLocationChange = async (newLat: number, newLng: number) => {
    setLocLoading(true);
    setLocErrorMsg('');
    try {
      const parsed = await reverseGeocodeLocation(newLat, newLng);
      if (!parsed.isValidInIndia) {
        setLocErrorMsg(parsed.error || 'This service is currently available only in India.');
        return;
      }
      setUserCoords({ latitude: newLat, longitude: newLng, accuracy: userCoords?.accuracy });
      if (parsed.houseNumber) setHouseNumber(parsed.houseNumber);
      if (parsed.flatNumber) setFlatNumber(parsed.flatNumber);
      if (parsed.buildingName) setBuildingName(parsed.buildingName);
      if (parsed.street) setStreet(parsed.street);
      if (parsed.area) setArea(parsed.area);
      if (parsed.landmark) setLandmark(parsed.landmark);
      if (parsed.district) setDistrict(parsed.district);
      if (parsed.city) setCity(parsed.city);
      if (parsed.state) setState(parsed.state);
      if (parsed.pincode) setPincode(parsed.pincode);
      if (parsed.addressLine1) setAddressLine1(parsed.addressLine1);
      setFormattedAddressLines(parsed.formattedLines);
      setLocSuccessMsg('✓ Location updated from map pin');
    } catch (err) {
      console.warn('Map pin location update error:', err);
    } finally {
      setLocLoading(false);
    }
  };

  const handleManualAddressChoice = () => {
    setLocationChoice('MANUAL');
    setIsEditingAddress(true);
    setLocErrorMsg('');
    setLocSuccessMsg('');
  };

  const validateAddress = (): boolean => {
    if (!/^[1-9][0-9]{5}$/.test(pincode.trim())) {
      setPinErrorMsg('Invalid PIN code. Please enter a valid 6-digit Indian PIN code.');
      setErrorMsg('Invalid PIN code. Please enter a valid 6-digit Indian PIN code.');
      return false;
    }
    if (!city.trim() || city.toLowerCase() === 'metropolis' || city.toLowerCase() === 'unknown') {
      setErrorMsg('Location not found for this PIN code. Please check the PIN code and try again.');
      return false;
    }
    if (!state.trim() || state.toLowerCase() === 'state') {
      setErrorMsg('Please select a valid Indian State or Union Territory from dropdown.');
      return false;
    }
    return true;
  };

  // Submit Booking Payload
  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      const pendingState = {
        step: 6,
        serviceMode,
        selectedCategoryId,
        selectedCategory,
        selectedServiceId,
        selectedService,
        houseNumber,
        flatNumber,
        buildingName,
        street,
        area,
        landmark,
        district,
        addressLine1,
        city,
        state,
        pincode,
        userCoords,
        bookingFor,
        patientType,
        preferredProviderGender,
        selectedProviderId,
        engagementType,
        bookingDate,
        selectedSlot,
        notes,
      };
      sessionStorage.setItem('pending_booking_state', JSON.stringify(pendingState));
      setShowAuthRequiredModal(true);
      return;
    }

    if (!selectedServiceId) {
      setErrorMsg('Please select a service or diagnostic test panel.');
      return;
    }

    if (!selectedSlot) {
      setErrorMsg('Please select an available time slot.');
      return;
    }

    if ((serviceMode === 'HOME_VISIT' || (serviceMode === 'LAB_VISIT' && labVisitSubMode === 'HOME_COLLECTION')) && !validateAddress()) {
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      let finalProviderId: string | undefined = undefined;
      let finalLabId: string | undefined = undefined;

      const isLabTest = selectedService?.categoryId && (typeof selectedService.categoryId === 'object' ? selectedService.categoryId.slug === 'lab-tests' || selectedService.categoryId.slug === 'lab-test' : false);
      if (isLabTest) {
        finalLabId = selectedLabId || (labs.length > 0 ? (labs[0].userId?._id || labs[0].userId) : undefined);
      } else {
        finalProviderId = selectedProviderId || undefined;
      }

      const constructedLine1 = addressLine1 || [houseNumber || flatNumber, buildingName, street || area].filter(Boolean).join(', ') || `${city}, ${state}`;

      const payload: any = {
        serviceCategoryId: typeof selectedService!.categoryId === 'object' ? selectedService!.categoryId._id : selectedService!.categoryId,
        serviceId: selectedService!._id,
        serviceMode: 'HOME_VISIT',
        engagementType,
        providerId: finalProviderId,
        labId: finalLabId,
        bookingFor: bookingFor || undefined,
        patientType: patientType || undefined,
        preferredProviderGender: requiresGenderMatching ? (preferredProviderGender || undefined) : undefined,
        bookingPlan: planInfo.effectivePlan,
        scheduledDates: planInfo.scheduledDates,
        scheduledVisitsCount: planInfo.visitCount,
        recurringConfig: planInfo.effectivePlan !== 'SINGLE' ? {
          frequency: 'WEEKLY',
          startDate: bookingDate,
          endDate: planInfo.endDate,
          durationWeeks: planInfo.effectivePlan === 'WEEKLY' ? 1 : 4,
          daysOfWeek: planScheduleType === 'WEEKDAYS' ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6],
          preferredTimeSlot: selectedSlot,
          totalSessionsExpected: planInfo.visitCount,
        } : undefined,
        bookingDate,
        timeSlot: selectedSlot,
        serviceAddress: {
          label: 'Home',
          addressLine1: constructedLine1,
          houseNumber,
          flatNumber,
          buildingName,
          street,
          area,
          landmark,
          district: district || city,
          city,
          state,
          pincode,
          country: 'India',
          countryCode: 'IN',
          latitude: userCoords?.latitude,
          longitude: userCoords?.longitude,
        },
        notes,
      };

      const res = await api.post('/bookings', payload);
      if (res.data.success) {
        navigate(`/booking-live/${res.data.booking._id}`);
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to submit booking request. Slot may no longer be available.');
    } finally {
      setSubmitting(false);
    }
  };

  // Helper to resolve icon, title, description, and visual styling for each category card
  const getCategoryDetails = (cat: ServiceCategory) => {
    const slug = (cat.slug || cat.name).toLowerCase();
    if (slug.includes('physio')) {
      return {
        emoji: '🧑‍⚕️',
        title: 'Physiotherapy',
        description: 'Physiotherapy home visit',
        icon: <Activity size={24} color="#0284c7" />,
        badgeBg: '#e0f2fe',
      };
    }
    if (slug.includes('occupational') || slug.includes('ot')) {
      return {
        emoji: '🧑‍⚕️',
        title: 'Occupational Therapy',
        description: 'Occupational therapy home visit',
        icon: <HeartHandshake size={24} color="#0d9488" />,
        badgeBg: '#ccfbf1',
      };
    }
    if (slug.includes('elder') || slug.includes('geriatric')) {
      return {
        emoji: '👵',
        title: 'Elder Care',
        description: 'Elder / geriatric care at home',
        icon: <UserCheck size={24} color="#7c3aed" />,
        badgeBg: '#f3e8ff',
      };
    }
    if (slug.includes('lab') || slug.includes('test') || slug.includes('pathology')) {
      return {
        emoji: '🧪',
        title: 'Lab Test',
        description: 'Home sample collection',
        icon: <FlaskConical size={24} color="#0284c7" />,
        badgeBg: '#e0f2fe',
      };
    }
    return {
      emoji: '🩺',
      title: cat.name,
      description: cat.description || 'Healthcare service home visit',
      icon: <Activity size={24} color="#0284c7" />,
      badgeBg: '#e0f2fe',
    };
  };

  const displayServices = services.length > 0 ? services : DEFAULT_SERVICES;

  // Filter Services strictly for Selected Category (by ID, Slug, or Name)
  const categoryServices = displayServices.filter((s) => {
    if (!selectedCategory && !selectedCategoryId) return true;

    const sCatId = typeof s.categoryId === 'object' ? s.categoryId._id : s.categoryId;
    const sCatSlug = typeof s.categoryId === 'object' ? s.categoryId.slug : '';
    const sCatName = typeof s.categoryId === 'object' ? s.categoryId.name : '';

    const targetId = selectedCategoryId;
    const targetSlug = (selectedCategory?.slug || searchParams.get('category') || '').toLowerCase();
    const targetName = (selectedCategory?.name || '').toLowerCase();

    // 1. Exact ID match
    if (targetId && sCatId === targetId) return true;

    // 2. ID match with selectedCategory._id
    if (selectedCategory?._id && sCatId === selectedCategory._id) return true;

    // 3. Slug match (flexible matching for physio, occupational/ot, elder, lab)
    if (targetSlug && sCatSlug) {
      const sSlugClean = sCatSlug.toLowerCase();
      if (sSlugClean === targetSlug) return true;
      if ((targetSlug === 'lab-test' || targetSlug === 'lab-tests') && (sSlugClean === 'lab-test' || sSlugClean === 'lab-tests')) return true;
      if ((targetSlug === 'physiotherapy' || targetSlug === 'physio') && sSlugClean.includes('physio')) return true;
      if ((targetSlug === 'occupational-therapy' || targetSlug === 'ot') && (sSlugClean.includes('occupational') || sSlugClean.includes('ot'))) return true;
      if ((targetSlug === 'elder-care' || targetSlug === 'elder') && (sSlugClean.includes('elder') || sSlugClean.includes('geriatric'))) return true;
    }

    // 4. Name match (case-insensitive substring match)
    if (targetName && sCatName) {
      const sNameClean = sCatName.toLowerCase();
      if (sNameClean === targetName) return true;
      if (targetName.includes('physio') && sNameClean.includes('physio')) return true;
      if (targetName.includes('occupational') && sNameClean.includes('occupational')) return true;
      if (targetName.includes('elder') && sNameClean.includes('elder')) return true;
      if (targetName.includes('lab') && sNameClean.includes('lab')) return true;
    }

    return false;
  });

  // Filter category services by user search input
  const filteredCategoryServices = categoryServices.filter((s) => {
    if (!serviceSearchQuery.trim()) return true;
    const q = serviceSearchQuery.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      (s.testCategory && s.testCategory.toLowerCase().includes(q)) ||
      (s.description && s.description.toLowerCase().includes(q))
    );
  });

  // Calculate distances & filter Clinics & Labs
  const filteredClinics = clinics
    .map((c) => {
      let dist = 999;
      if (userCoords && c.latitude && c.longitude) {
        dist = calculateHaversineDistance(userCoords.latitude, userCoords.longitude, c.latitude, c.longitude);
      }
      return { ...c, distance: dist };
    })
    .filter((c) => {
      if (!clinicSearchQuery.trim()) return true;
      const q = clinicSearchQuery.toLowerCase();
      return c.clinicName.toLowerCase().includes(q) || c.city.toLowerCase().includes(q) || c.addressLine1.toLowerCase().includes(q);
    })
    .sort((a, b) => a.distance - b.distance);

  const filteredLabs = labs
    .map((l) => {
      let dist = 999;
      if (userCoords && l.latitude && l.longitude) {
        dist = calculateHaversineDistance(userCoords.latitude, userCoords.longitude, l.latitude, l.longitude);
      }
      return { ...l, distance: dist };
    })
    .filter((l) => {
      if (!labSearchQuery.trim()) return true;
      const q = labSearchQuery.toLowerCase();
      return l.labName.toLowerCase().includes(q) || l.city.toLowerCase().includes(q) || l.addressLine1.toLowerCase().includes(q);
    })
    .sort((a, b) => a.distance - b.distance);

  // Lab Test Exception & Safe Gender Matching Flag
  const selectedCatSlug = (selectedCategory?.slug || (typeof selectedService?.categoryId === 'object' ? selectedService.categoryId.slug : '') || '').toLowerCase();
  const selectedCatName = (selectedCategory?.name || (typeof selectedService?.categoryId === 'object' ? selectedService.categoryId.name : '') || '').toLowerCase();
  const isLabCategory = selectedCatSlug.includes('lab') || selectedCatName.includes('lab');
  const isHomeLabTest = (serviceMode === 'LAB_VISIT' && labVisitSubMode === 'HOME_COLLECTION') || (serviceMode === 'HOME_VISIT' && selectedService?.categoryId && (typeof selectedService.categoryId === 'object' ? selectedService.categoryId.slug === 'lab-tests' : false));

  // Dynamic Pricing & Plan Schedule Resolver
  const planInfo = React.useMemo(() => {
    let catKey: 'PHYSIOTHERAPY' | 'OCCUPATIONAL_THERAPY' | 'ELDER_CARE' | 'LAB_TEST' = 'PHYSIOTHERAPY';
    if (selectedCatSlug.includes('occupational') || selectedCatName.includes('occupational') || selectedCatSlug.includes('ot')) {
      catKey = 'OCCUPATIONAL_THERAPY';
    } else if (selectedCatSlug.includes('elder') || selectedCatName.includes('elder') || selectedCatSlug.includes('adult')) {
      catKey = 'ELDER_CARE';
    } else if (isLabCategory) {
      catKey = 'LAB_TEST';
    }

    const effectivePlan = isLabCategory ? 'SINGLE' : bookingPlan;
    const baseP = selectedService?.basePrice || (catKey === 'PHYSIOTHERAPY' ? 450 : catKey === 'OCCUPATIONAL_THERAPY' ? 550 : 1100);

    // Dynamic Scheduled Dates Generator
    const dates: string[] = [];
    const startDateObj = new Date(bookingDate || new Date().toISOString().slice(0, 10));

    if (effectivePlan === 'SINGLE') {
      dates.push(bookingDate);
    } else {
      const weeks = effectivePlan === 'WEEKLY' ? 1 : 4;
      const totalDays = weeks * 7;
      const cur = new Date(startDateObj);
      for (let i = 0; i < totalDays; i++) {
        const day = cur.getDay(); // 0 is Sun, 6 is Sat
        const dStr = cur.toISOString().slice(0, 10);
        if (planScheduleType === 'ALL_DAYS') {
          dates.push(dStr);
        } else {
          // WEEKDAYS: Mon-Fri (1, 2, 3, 4, 5)
          if (day >= 1 && day <= 5) {
            dates.push(dStr);
          }
        }
        cur.setDate(cur.getDate() + 1);
      }
      if (dates.length === 0) dates.push(bookingDate);
    }

    const visitCount = dates.length;

    // Pricing calculation per visit
    let custPerVisit = 450;
    let commPerVisit = 50;
    let provPerVisit = 400;
    let discountPercent = 0;

    if (catKey === 'PHYSIOTHERAPY') {
      if (effectivePlan === 'SINGLE') {
        custPerVisit = 450; commPerVisit = 50; provPerVisit = 400; discountPercent = 0;
      } else if (effectivePlan === 'WEEKLY') {
        custPerVisit = 440; commPerVisit = 30; provPerVisit = 410; discountPercent = 2.22;
      } else {
        custPerVisit = 430; commPerVisit = 20; provPerVisit = 410; discountPercent = 4.44;
      }
    } else if (catKey === 'OCCUPATIONAL_THERAPY') {
      if (effectivePlan === 'SINGLE') {
        custPerVisit = 550; commPerVisit = 50; provPerVisit = 500; discountPercent = 0;
      } else if (effectivePlan === 'WEEKLY') {
        custPerVisit = 540; commPerVisit = 30; provPerVisit = 510; discountPercent = 1.82;
      } else {
        custPerVisit = 530; commPerVisit = 20; provPerVisit = 510; discountPercent = 3.64;
      }
    } else if (catKey === 'ELDER_CARE') {
      if (effectivePlan === 'SINGLE') {
        custPerVisit = baseP;
        commPerVisit = Math.round(baseP * 0.20);
        provPerVisit = baseP - commPerVisit;
        discountPercent = 0;
      } else if (effectivePlan === 'WEEKLY') {
        custPerVisit = Math.round(baseP * 0.95);
        commPerVisit = Math.round(baseP * 0.15);
        provPerVisit = custPerVisit - commPerVisit;
        discountPercent = 5;
      } else {
        custPerVisit = Math.round(baseP * 0.92);
        commPerVisit = Math.round(baseP * 0.12);
        provPerVisit = custPerVisit - commPerVisit;
        discountPercent = 8;
      }
    } else {
      // Lab test
      custPerVisit = baseP;
      commPerVisit = Math.round(baseP * 0.20);
      provPerVisit = baseP - commPerVisit;
      discountPercent = 0;
    }

    const homeCollection = isHomeLabTest ? 150 : 0;
    const totalCustPrice = (custPerVisit * visitCount) + homeCollection;

    return {
      catKey,
      effectivePlan,
      custPerVisit,
      commPerVisit,
      provPerVisit,
      discountPercent,
      visitCount,
      scheduledDates: dates,
      endDate: dates[dates.length - 1],
      totalCustPrice,
      homeCollection,
    };
  }, [selectedCatSlug, selectedCatName, isLabCategory, bookingPlan, selectedService, bookingDate, planScheduleType, isHomeLabTest]);

  const basePrice = planInfo.custPerVisit;
  const homeFee = planInfo.homeCollection;
  const totalAmount = planInfo.totalCustPrice;

  const requiresGenderMatching = !isLabCategory && (
    selectedCatSlug.includes('physio') ||
    selectedCatSlug.includes('occupational') ||
    selectedCatSlug.includes('elder') ||
    selectedCatSlug.includes('adult') ||
    selectedCatName.includes('physio') ||
    selectedCatName.includes('occupational') ||
    selectedCatName.includes('elder') ||
    selectedCatName.includes('adult')
  );

  // Category Selection Handler
  const handleSelectCategory = (cat: ServiceCategory) => {
    setSelectedCategoryId(cat._id);
    setSelectedCategory(cat);
    setStep(3);
    const slug = cat.slug || cat.name.toLowerCase().replace(/\s+/g, '-');
    if (serviceMode === 'HOME_VISIT') {
      navigate(`/book/home/${slug}`, { replace: false });
    }
  };

  // Service Selection Handler
  const handleSelectService = (srv: Service) => {
    setSelectedServiceId(srv._id);
    setSelectedService(srv);
    const cId = typeof srv.categoryId === 'object' ? srv.categoryId._id : srv.categoryId;
    setSelectedCategoryId(cId);
    setStep(4);
  };

  // Step Back Navigation Helper
  const handleGoBack = () => {
    setErrorMsg('');
    if (step === 3) {
      setStep(2);
      setSelectedCategoryId('');
      setSelectedCategory(null);
      if (serviceMode === 'HOME_VISIT') {
        navigate('/book/home');
      }
    } else if (step === 2) {
      setStep(1);
      navigate('/book');
    } else if (step > 3) {
      setStep(step - 1);
    } else {
      navigate('/');
    }
  };

  return (
    <div className="container" style={{ padding: '2rem 1.25rem', maxWidth: '720px' }}>
      {/* Top Header & Progress Bar */}
      <div style={{ marginBottom: '1.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <button
            type="button"
            onClick={handleGoBack}
            className="btn btn-outline btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}
          >
            <ArrowLeft size={16} /> Back
          </button>

          <span style={{ fontSize: '0.775rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Vitlojas Mobile Booking • Step {step} of 6
          </span>
        </div>

        {/* Compact Progress Bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', backgroundColor: '#e2e8f0', height: '6px', borderRadius: '999px', overflow: 'hidden' }}>
          <div style={{ width: `${(step / 6) * 100}%`, height: '100%', backgroundColor: 'var(--primary)', transition: 'all 0.3s ease' }}></div>
        </div>
      </div>

      {errorMsg && (
        <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '0.75rem 1rem', borderRadius: '10px', marginBottom: '1.25rem', fontSize: '0.875rem' }}>
          ⚠️ {errorMsg}
        </div>
      )}

      {/* =========================================================================
          SCREEN 1: HOME VISIT MODE SELECTION
         ========================================================================= */}
      {step === 1 && (
        <div>
          <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
            <h1 style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-main)' }}>
              Vitlojas Home Visit Booking
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.925rem', marginTop: '0.35rem' }}>
              Healthcare professional visits your home for personalized care.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', marginBottom: '2rem' }}>
            {/* Prominent Card: Home Visit */}
            <div
              onClick={() => {
                setServiceMode('HOME_VISIT');
                setStep(2);
                navigate('/book/home');
              }}
              style={{
                padding: '1.5rem',
                borderRadius: '20px',
                border: '2px solid var(--primary)',
                backgroundColor: 'var(--primary-light)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '1.25rem',
                boxShadow: '0 4px 14px rgba(2, 132, 199, 0.15)',
                transition: 'all 0.2s ease',
              }}
            >
              <div style={{ width: '56px', height: '56px', borderRadius: '16px', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Home size={30} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-main)' }}>🏠 Home Visit</h3>
                  <ArrowRight size={22} color="var(--primary)" />
                </div>
                <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginTop: '0.25rem', lineHeight: '1.4' }}>
                  Healthcare professional visits your home. Certified specialists for Physiotherapy, OT, Elder Care & Home Lab Sample Collection.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setServiceMode('HOME_VISIT');
                setStep(2);
                navigate('/book/home');
              }}
              className="btn btn-primary btn-lg"
              style={{ width: '100%', justifyContent: 'center', fontWeight: 800, padding: '0.9rem', fontSize: '1rem', borderRadius: '14px' }}
            >
              Select Service Category <ArrowRight size={18} />
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          SCREEN 2: SELECT SERVICE CATEGORY ONLY
         ========================================================================= */}
      {step === 2 && (
        <div>
          <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
            <span style={{ fontSize: '0.8rem', backgroundColor: 'var(--primary-light)', color: 'var(--primary-dark)', padding: '0.25rem 0.75rem', borderRadius: '999px', fontWeight: 700 }}>
              Mode: 🏠 Home Visit Only
            </span>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '0.5rem' }}>
              What service category do you need?
            </h2>
          </div>

          {loading ? (
            <div style={{ padding: '3rem 1.5rem', textAlign: 'center', backgroundColor: '#f8fafc', borderRadius: '16px', border: '1px solid var(--border)' }}>
              <RefreshCw size={28} className="animate-spin" color="var(--primary)" style={{ margin: '0 auto 1rem', display: 'block' }} />
              <p style={{ fontWeight: 700, color: 'var(--text-main)' }}>Loading healthcare services...</p>
            </div>
          ) : catalogError && categories.length === 0 ? (
            <div style={{ padding: '2.5rem 1.5rem', textAlign: 'center', backgroundColor: '#fee2e2', borderRadius: '16px', border: '1px solid #fca5a5' }}>
              <AlertCircle size={32} color="#dc2626" style={{ margin: '0 auto 0.75rem' }} />
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#991b1b', marginBottom: '0.5rem' }}>
                Unable to load healthcare services.
              </h3>
              <p style={{ fontSize: '0.875rem', color: '#7f1d1d', marginBottom: '1.25rem' }}>
                Please check your network connection and try again.
              </p>
              <button
                type="button"
                onClick={fetchCatalog}
                className="btn btn-primary btn-sm"
                style={{ fontWeight: 700 }}
              >
                Try Again
              </button>
            </div>
          ) : displayCategories.length === 0 ? (
            <div style={{ padding: '2.5rem 1.5rem', textAlign: 'center', backgroundColor: '#f8fafc', borderRadius: '16px', border: '1px solid var(--border)' }}>
              <p style={{ fontWeight: 700, color: 'var(--text-muted)', marginBottom: '1rem' }}>
                No home visit services are currently available.
              </p>
              <button
                type="button"
                onClick={fetchCatalog}
                className="btn btn-outline btn-sm"
              >
                Refresh Services
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
              {displayCategories.map((cat) => {
                const details = getCategoryDetails(cat);
                const isSelected = selectedCategoryId === cat._id || selectedCategory?.slug === cat.slug;
                return (
                  <div
                    key={cat._id || cat.slug}
                    onClick={() => handleSelectCategory(cat)}
                    className="card card-hover"
                    style={{
                      padding: '1.25rem 1.5rem',
                      borderRadius: '16px',
                      border: `2px solid ${isSelected ? 'var(--primary)' : 'var(--border)'}`,
                      backgroundColor: isSelected ? 'var(--primary-light)' : 'white',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '1rem',
                      transition: 'all 0.2s ease',
                      boxShadow: 'var(--shadow-sm)',
                    }}
                  >
                    <div style={{ width: '48px', height: '48px', borderRadius: '12px', backgroundColor: details.badgeBg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      {details.icon}
                    </div>
                    <div style={{ flex: 1 }}>
                      <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span>{details.emoji}</span>
                        <span>{details.title}</span>
                      </h3>
                      <p style={{ fontSize: '0.825rem', color: 'var(--text-muted)', marginTop: '0.2rem', lineHeight: '1.35' }}>
                        {details.description}
                      </p>
                    </div>
                    <ArrowRight size={20} color="var(--primary)" style={{ flexShrink: 0 }} />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          SCREEN 3: SELECT SPECIFIC SERVICE ONLY
         ========================================================================= */}
      {step === 3 && (
        <div>
          <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
            <span style={{ fontSize: '0.8rem', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '0.25rem 0.75rem', borderRadius: '999px', fontWeight: 700 }}>
              Category: {selectedCategory?.name || 'Selected Category'}
            </span>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '0.5rem' }}>
              What type of {selectedCategory?.name || 'service'} do you need?
            </h2>
          </div>

          {/* Search Input for Tests / Services */}
          {categoryServices.length > 4 && (
            <div style={{ position: 'relative', marginBottom: '1.25rem' }}>
              <Search size={18} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                className="form-control"
                placeholder={`Search ${categoryServices.length} tests or services...`}
                value={serviceSearchQuery}
                onChange={(e) => setServiceSearchQuery(e.target.value)}
                style={{ paddingLeft: '2.5rem', borderRadius: '12px' }}
              />
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '2rem' }}>
            {categoryServices.length === 0 ? (
              <div style={{ padding: '2.5rem 1.5rem', textAlign: 'center', backgroundColor: '#f8fafc', borderRadius: '16px', border: '1px solid var(--border)' }}>
                <p style={{ fontWeight: 700, color: 'var(--text-muted)', marginBottom: '1rem' }}>
                  No active services found for {selectedCategory?.name || 'this category'}.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setStep(2);
                    if (serviceMode === 'HOME_VISIT') navigate('/book/home');
                  }}
                  className="btn btn-outline btn-sm"
                >
                  ← Select Another Category
                </button>
              </div>
            ) : filteredCategoryServices.length === 0 ? (
              <div style={{ padding: '2rem 1.5rem', textAlign: 'center', backgroundColor: '#f8fafc', borderRadius: '16px', border: '1px solid var(--border)' }}>
                <p style={{ fontWeight: 600, color: 'var(--text-muted)' }}>
                  No tests or services found matching &quot;{serviceSearchQuery}&quot;.
                </p>
              </div>
            ) : (
              filteredCategoryServices.map((srv) => (
                <div
                  key={srv._id}
                  onClick={() => handleSelectService(srv)}
                  className="card card-hover"
                  style={{
                    padding: '1.25rem 1.5rem',
                    borderRadius: '16px',
                    border: `2px solid ${selectedServiceId === srv._id ? 'var(--primary)' : 'var(--border)'}`,
                    backgroundColor: selectedServiceId === srv._id ? 'var(--primary-light)' : 'white',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '1rem',
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.2rem' }}>
                      {srv.testCategory && (
                        <span style={{ fontSize: '0.7rem', fontWeight: 700, backgroundColor: '#f1f5f9', color: '#475569', padding: '0.15rem 0.45rem', borderRadius: '4px' }}>
                          {srv.testCategory}
                        </span>
                      )}
                    </div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1.35 }}>{srv.name}</h3>
                    <p style={{ fontSize: '0.825rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>{srv.description}</p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginTop: '0.45rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--primary)' }}>
                        ₹{srv.basePrice}
                      </span>
                      {srv.originalPrice && srv.originalPrice > srv.basePrice && (
                        <>
                          <span style={{ fontSize: '0.9rem', textDecoration: 'line-through', color: '#94a3b8', fontWeight: 500 }}>
                            ₹{srv.originalPrice}
                          </span>
                          <span style={{ fontSize: '0.75rem', fontWeight: 800, backgroundColor: '#dcfce7', color: '#15803d', padding: '0.15rem 0.5rem', borderRadius: '6px' }}>
                            {srv.discountPercent ? `${srv.discountPercent}% OFF` : `${Math.round(((srv.originalPrice - srv.basePrice) / srv.originalPrice) * 100)}% OFF`}
                          </span>
                          <span style={{ fontSize: '0.7rem', fontWeight: 700, backgroundColor: '#fef3c7', color: '#92400e', padding: '0.15rem 0.45rem', borderRadius: '4px' }}>
                            Special Offer
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <ArrowRight size={20} color="var(--primary)" style={{ flexShrink: 0 }} />
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          SCREEN 4: LOCATION & ADDRESS FORM
         ========================================================================= */}
      {step === 4 && (
        <div>
          {/* Selected Service Summary Header */}
          <div style={{ backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', padding: '0.85rem 1rem', borderRadius: '14px', marginBottom: '1.5rem' }}>
            <div style={{ fontSize: '0.75rem', color: '#0369a1', fontWeight: 700, textTransform: 'uppercase' }}>Selected Service:</div>
            <div style={{ fontWeight: 800, color: '#0c4a6e', fontSize: '0.95rem' }}>
              {selectedService?.name} (₹{basePrice})
            </div>
          </div>

          {/* Optional Lab Collection Sub-purpose Selection */}
          {serviceMode === 'LAB_VISIT' && (
            <div style={{ marginBottom: '1.5rem' }}>
              <label className="form-label" style={{ marginBottom: '0.5rem', display: 'block' }}>Choose Sample Collection Method:</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setLabVisitSubMode('LAB_CENTER')}
                  style={{
                    padding: '0.85rem',
                    borderRadius: '12px',
                    border: `2px solid ${labVisitSubMode === 'LAB_CENTER' ? '#0284c7' : 'var(--border)'}`,
                    backgroundColor: labVisitSubMode === 'LAB_CENTER' ? '#e0f2fe' : 'white',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    color: labVisitSubMode === 'LAB_CENTER' ? '#0369a1' : 'var(--text-main)',
                  }}
                >
                  🧪 Visit Lab Center
                </button>

                <button
                  type="button"
                  onClick={() => setLabVisitSubMode('HOME_COLLECTION')}
                  style={{
                    padding: '0.85rem',
                    borderRadius: '12px',
                    border: `2px solid ${labVisitSubMode === 'HOME_COLLECTION' ? '#0284c7' : 'var(--border)'}`,
                    backgroundColor: labVisitSubMode === 'HOME_COLLECTION' ? '#e0f2fe' : 'white',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    color: labVisitSubMode === 'HOME_COLLECTION' ? '#0369a1' : 'var(--text-main)',
                  }}
                >
                  🏠 Collect at Home (+₹150)
                </button>
              </div>
            </div>
          )}

          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)' }}>
              {serviceMode === 'HOME_VISIT' || labVisitSubMode === 'HOME_COLLECTION' ? 'Patient & Visit Details' : 'Where are you located?'}
            </h2>
          </div>

          {/* =========================================================================
              PATIENT DETAILS STEP (Q1: WHO IS THIS BOOKING FOR?, Q2: PATIENT'S GENDER, Q3: PROVIDER PREFERENCE)
             ========================================================================= */}
          <div style={{
            backgroundColor: 'white',
            borderRadius: '20px',
            border: `2px solid ${(!bookingFor || !patientType) ? '#f59e0b' : 'var(--border)'}`,
            padding: '1.25rem 1.5rem',
            marginBottom: '1.75rem',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.05)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '1.25rem' }}>👤</span>
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                    Patient Details *
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Tell us about the person receiving care
                  </span>
                </div>
              </div>
              <span style={{ fontSize: '0.72rem', backgroundColor: '#eff6ff', color: '#1d4ed8', fontWeight: 800, padding: '0.2rem 0.6rem', borderRadius: '999px' }}>
                Required
              </span>
            </div>

            {/* 1. WHO ARE YOU BOOKING THIS SERVICE FOR? */}
            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.925rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.5rem' }}>
                1. Who are you booking this service for? *
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                {/* Myself Card */}
                <div
                  id="booking-for-self"
                  onClick={() => setBookingFor('SELF')}
                  style={{
                    padding: '1rem',
                    borderRadius: '16px',
                    border: `2px solid ${bookingFor === 'SELF' ? 'var(--primary)' : 'var(--border)'}`,
                    backgroundColor: bookingFor === 'SELF' ? 'var(--primary-light)' : 'white',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <div style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '12px',
                    backgroundColor: bookingFor === 'SELF' ? 'white' : '#f1f5f9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.4rem',
                    flexShrink: 0,
                  }}>
                    🙋‍♂️
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.95rem', color: bookingFor === 'SELF' ? 'var(--primary)' : 'var(--text-main)' }}>
                      Myself
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      Service is for my own care
                    </div>
                  </div>
                  {bookingFor === 'SELF' && (
                    <span style={{ fontSize: '0.68rem', backgroundColor: '#dcfce7', color: '#166534', fontWeight: 800, padding: '0.15rem 0.5rem', borderRadius: '4px' }}>
                      Selected ✓
                    </span>
                  )}
                </div>

                {/* Someone Else Card */}
                <div
                  id="booking-for-someone-else"
                  onClick={() => setBookingFor('SOMEONE_ELSE')}
                  style={{
                    padding: '1rem',
                    borderRadius: '16px',
                    border: `2px solid ${bookingFor === 'SOMEONE_ELSE' ? 'var(--primary)' : 'var(--border)'}`,
                    backgroundColor: bookingFor === 'SOMEONE_ELSE' ? 'var(--primary-light)' : 'white',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <div style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '12px',
                    backgroundColor: bookingFor === 'SOMEONE_ELSE' ? 'white' : '#f1f5f9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.4rem',
                    flexShrink: 0,
                  }}>
                    👥
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.95rem', color: bookingFor === 'SOMEONE_ELSE' ? 'var(--primary)' : 'var(--text-main)' }}>
                      Someone Else
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      Family Member / Other Person
                    </div>
                  </div>
                  {bookingFor === 'SOMEONE_ELSE' && (
                    <span style={{ fontSize: '0.68rem', backgroundColor: '#dcfce7', color: '#166534', fontWeight: 800, padding: '0.15rem 0.5rem', borderRadius: '4px' }}>
                      Selected ✓
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* 2. WHAT IS THE PATIENT'S GENDER? */}
            {bookingFor && (
              <div style={{ marginBottom: requiresGenderMatching ? '1.25rem' : '0.5rem' }}>
                <label style={{ display: 'block', fontSize: '0.925rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.2rem' }}>
                  2. What is the patient's gender? *
                </label>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.65rem' }}>
                  {bookingFor === 'SELF'
                    ? "Please specify your gender for accurate healthcare service (never assumed from account profile)."
                    : "Please specify the actual patient's gender, not your own."}
                </p>

                {/* Three Selectable Options: Male, Female, Child */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
                  {/* Male Patient Card */}
                  <div
                    id="patient-option-male"
                    onClick={() => handleSelectPatientType('MALE')}
                    style={{
                      padding: '1.1rem 1rem',
                      borderRadius: '16px',
                      border: `2px solid ${patientType === 'MALE' ? 'var(--primary)' : 'var(--border)'}`,
                      backgroundColor: patientType === 'MALE' ? 'var(--primary-light)' : 'white',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '0.35rem',
                      textAlign: 'center',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <span style={{ fontSize: '2.2rem' }}>👨</span>
                    <span style={{ fontWeight: 800, fontSize: '0.975rem', color: patientType === 'MALE' ? 'var(--primary)' : 'var(--text-main)' }}>
                      Male
                    </span>
                    {requiresGenderMatching && (
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Matched with eligible male specialist
                      </span>
                    )}
                    {patientType === 'MALE' && (
                      <span style={{ fontSize: '0.68rem', backgroundColor: '#dcfce7', color: '#166534', fontWeight: 800, padding: '0.15rem 0.5rem', borderRadius: '4px', marginTop: '0.25rem' }}>
                        Selected ✓
                      </span>
                    )}
                  </div>

                  {/* Female Patient Card */}
                  <div
                    id="patient-option-female"
                    onClick={() => handleSelectPatientType('FEMALE')}
                    style={{
                      padding: '1.1rem 1rem',
                      borderRadius: '16px',
                      border: `2px solid ${patientType === 'FEMALE' ? '#0d9488' : 'var(--border)'}`,
                      backgroundColor: patientType === 'FEMALE' ? '#ccfbf1' : 'white',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '0.35rem',
                      textAlign: 'center',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <span style={{ fontSize: '2.2rem' }}>👩</span>
                    <span style={{ fontWeight: 800, fontSize: '0.975rem', color: patientType === 'FEMALE' ? '#0f766e' : 'var(--text-main)' }}>
                      Female
                    </span>
                    {requiresGenderMatching && (
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Matched with eligible female specialist
                      </span>
                    )}
                    {patientType === 'FEMALE' && (
                      <span style={{ fontSize: '0.68rem', backgroundColor: '#dcfce7', color: '#166534', fontWeight: 800, padding: '0.15rem 0.5rem', borderRadius: '4px', marginTop: '0.25rem' }}>
                        Selected ✓
                      </span>
                    )}
                  </div>

                  {/* Child Patient Card */}
                  <div
                    id="patient-option-child"
                    onClick={() => handleSelectPatientType('CHILD')}
                    style={{
                      padding: '1.1rem 1rem',
                      borderRadius: '16px',
                      border: `2px solid ${patientType === 'CHILD' ? '#7c3aed' : 'var(--border)'}`,
                      backgroundColor: patientType === 'CHILD' ? '#f5f3ff' : 'white',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '0.35rem',
                      textAlign: 'center',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <span style={{ fontSize: '2.2rem' }}>🧒</span>
                    <span style={{ fontWeight: 800, fontSize: '0.975rem', color: patientType === 'CHILD' ? '#6d28d9' : 'var(--text-main)' }}>
                      Child
                    </span>
                    {requiresGenderMatching && (
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Parent / guardian chooses provider
                      </span>
                    )}
                    {patientType === 'CHILD' && (
                      <span style={{ fontSize: '0.68rem', backgroundColor: '#dcfce7', color: '#166534', fontWeight: 800, padding: '0.15rem 0.5rem', borderRadius: '4px', marginTop: '0.25rem' }}>
                        Selected ✓
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 3. PROVIDER GENDER PREFERENCE (Only for Physiotherapy, OT, Elder Care; Skipped for Lab Test) */}
            {bookingFor && patientType && requiresGenderMatching && (
              <>
                {patientType === 'CHILD' ? (
                  <div style={{
                    backgroundColor: '#f8fafc',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '1.1rem 1.25rem',
                    marginTop: '0.85rem',
                  }}>
                    <div style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--text-main)', marginBottom: '0.2rem' }}>
                      3. Which provider would you prefer? *
                    </div>
                    <p style={{ fontSize: '0.775rem', color: 'var(--text-muted)', marginBottom: '0.85rem' }}>
                      Select parent / guardian preference for the child's visit:
                    </p>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.6rem' }}>
                      <button
                        type="button"
                        id="child-provider-male"
                        onClick={() => setPreferredProviderGender('MALE')}
                        style={{
                          padding: '0.75rem 0.6rem',
                          borderRadius: '10px',
                          border: `2px solid ${preferredProviderGender === 'MALE' ? 'var(--primary)' : 'var(--border)'}`,
                          backgroundColor: preferredProviderGender === 'MALE' ? 'var(--primary-light)' : 'white',
                          color: preferredProviderGender === 'MALE' ? 'var(--primary)' : 'var(--text-main)',
                          fontWeight: 800,
                          fontSize: '0.85rem',
                          cursor: 'pointer',
                        }}
                      >
                        👨 Male Provider
                      </button>
                      <button
                        type="button"
                        id="child-provider-female"
                        onClick={() => setPreferredProviderGender('FEMALE')}
                        style={{
                          padding: '0.75rem 0.6rem',
                          borderRadius: '10px',
                          border: `2px solid ${preferredProviderGender === 'FEMALE' ? '#0d9488' : 'var(--border)'}`,
                          backgroundColor: preferredProviderGender === 'FEMALE' ? '#ccfbf1' : 'white',
                          color: preferredProviderGender === 'FEMALE' ? '#0f766e' : 'var(--text-main)',
                          fontWeight: 800,
                          fontSize: '0.85rem',
                          cursor: 'pointer',
                        }}
                      >
                        👩 Female Provider
                      </button>
                      <button
                        type="button"
                        id="child-provider-none"
                        onClick={() => setPreferredProviderGender('NO_PREFERENCE')}
                        style={{
                          padding: '0.75rem 0.6rem',
                          borderRadius: '10px',
                          border: `2px solid ${preferredProviderGender === 'NO_PREFERENCE' ? '#475569' : 'var(--border)'}`,
                          backgroundColor: preferredProviderGender === 'NO_PREFERENCE' ? '#f1f5f9' : 'white',
                          color: preferredProviderGender === 'NO_PREFERENCE' ? '#1e293b' : 'var(--text-main)',
                          fontWeight: 800,
                          fontSize: '0.85rem',
                          cursor: 'pointer',
                        }}
                      >
                        🤝 No Preference
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    borderRadius: '12px',
                    padding: '0.75rem 1rem',
                    fontSize: '0.825rem',
                    color: '#166534',
                    marginTop: '0.65rem',
                    flexWrap: 'wrap',
                    gap: '0.5rem',
                  }}>
                    <span>
                      🛡️ Safe Gender Matching: Matching only eligible <strong>{preferredProviderGender === 'MALE' ? 'Male' : preferredProviderGender === 'FEMALE' ? 'Female' : 'Any'}</strong> specialists.
                    </span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Location Choice Block */}
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem', marginBottom: '1rem' }}>
              <button
                type="button"
                disabled={locLoading}
                onClick={handleUseCurrentLocation}
                style={{
                  padding: '1rem',
                  borderRadius: '14px',
                  border: `2px solid ${locationChoice === 'GPS' ? 'var(--primary)' : 'var(--border)'}`,
                  backgroundColor: locationChoice === 'GPS' ? 'var(--primary-light)' : 'white',
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                }}
              >
                <div style={{ padding: '0.5rem', borderRadius: '10px', backgroundColor: '#e0f2fe', color: '#0284c7' }}>
                  <Navigation size={22} />
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                    {locLoading ? 'Detecting Location...' : '📍 Use Current Location'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Detect GPS automatically</div>
                </div>
              </button>

              <button
                type="button"
                onClick={handleManualAddressChoice}
                style={{
                  padding: '1rem',
                  borderRadius: '14px',
                  border: `2px solid ${locationChoice === 'MANUAL' ? '#0d9488' : 'var(--border)'}`,
                  backgroundColor: locationChoice === 'MANUAL' ? '#ccfbf1' : 'white',
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                }}
              >
                <div style={{ padding: '0.5rem', borderRadius: '10px', backgroundColor: '#ccfbf1', color: '#0f766e' }}>
                  <Edit2 size={22} />
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                    ✏️ Enter Address Manually
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Enter house, area, PIN code</div>
                </div>
              </button>
            </div>

            {/* Rapido-Style Location Summary Card */}
            {locationChoice === 'GPS' && userCoords && (
              <div style={{
                backgroundColor: 'white',
                borderRadius: '20px',
                border: '2px solid var(--primary)',
                padding: '1.25rem 1.5rem',
                marginBottom: '1.5rem',
                boxShadow: '0 8px 24px rgba(2, 132, 199, 0.12)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem' }}>
                      📍
                    </div>
                    <div>
                      <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                        Current Location
                      </h3>
                      <span style={{ fontSize: '0.75rem', color: '#166534', fontWeight: 700, backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', padding: '0.15rem 0.55rem', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', marginTop: '0.15rem' }}>
                        ✓ GPS Location Detected {userCoords.accuracy ? `(±${Math.round(userCoords.accuracy)}m)` : ''}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsEditingAddress(!isEditingAddress)}
                    className="btn btn-outline btn-sm"
                    style={{ borderRadius: '10px', fontSize: '0.8rem', fontWeight: 700, padding: '0.4rem 0.85rem' }}
                  >
                    <Edit2 size={14} style={{ marginRight: '0.3rem' }} />
                    {isEditingAddress ? 'Hide Form' : 'Edit Address'}
                  </button>
                </div>

                {/* Structured Multi-line Display Card */}
                <div style={{ backgroundColor: '#f8fafc', padding: '1.1rem 1.25rem', borderRadius: '14px', border: '1px solid #e2e8f0', marginBottom: '1.25rem' }}>
                  {formattedAddressLines.length > 0 ? (
                    formattedAddressLines.map((line, idx) => (
                      <div key={idx} style={{
                        fontSize: idx === 0 ? '0.975rem' : '0.875rem',
                        fontWeight: idx === 0 ? 800 : 600,
                        color: idx === 0 ? 'var(--text-main)' : 'var(--text-muted)',
                        lineHeight: '1.5',
                        marginBottom: idx < formattedAddressLines.length - 1 ? '0.2rem' : 0,
                      }}>
                        {line}
                      </div>
                    ))
                  ) : (
                    <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)', lineHeight: '1.5' }}>
                      {[houseNumber || flatNumber, buildingName, street || area, `${city}, ${state}${pincode ? ` - ${pincode}` : ''}`].filter(Boolean).join('\n')}
                    </div>
                  )}
                  <div style={{ fontSize: '0.75rem', color: '#0284c7', fontWeight: 600, marginTop: '0.5rem' }}>
                    Detected from your current GPS location
                  </div>
                </div>

                {/* Map Location Preview */}
                <div>
                  <div style={{ fontSize: '0.825rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <MapPin size={16} color="#0284c7" />
                    <span>Location Pin Preview</span>
                  </div>
                  <LocationMap
                    latitude={userCoords.latitude}
                    longitude={userCoords.longitude}
                    onLocationChange={handleMapLocationChange}
                    height="220px"
                  />
                </div>
              </div>
            )}

            {locErrorMsg && (
              <div style={{ backgroundColor: '#fffbebf0', border: '1px solid #fde68a', color: '#92400e', padding: '0.75rem 1rem', borderRadius: '10px', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                ⚠️ {locErrorMsg}
              </div>
            )}

            {(isEditingAddress || locationChoice === 'MANUAL') && (
              <div style={{ backgroundColor: '#f8fafc', padding: '1.25rem', borderRadius: '14px', border: '1px solid var(--border)', marginBottom: '1.5rem' }}>
                <h4 style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: '0.85rem' }}>Full Address Details</h4>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>House / Flat / Door No.</label>
                    <input type="text" placeholder="e.g. Flat 204" value={houseNumber} onChange={(e) => setHouseNumber(e.target.value)} className="form-input" />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>Building / Apartment Name</label>
                    <input type="text" placeholder="e.g. Shree Residency" value={buildingName} onChange={(e) => setBuildingName(e.target.value)} className="form-input" />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>Street / Road / Area</label>
                    <input type="text" placeholder="e.g. Vijay Nagar" value={street || addressLine1} onChange={(e) => { setStreet(e.target.value); setAddressLine1(e.target.value); }} className="form-input" />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>Landmark (Optional)</label>
                    <input type="text" placeholder="e.g. Near Apollo Hospital" value={landmark} onChange={(e) => setLandmark(e.target.value)} className="form-input" />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem' }}>
                    <div>
                      <label className="form-label" style={{ fontSize: '0.8rem' }}>PIN Code (6 digits) *</label>
                      <div style={{ position: 'relative' }}>
                        <input
                          type="text"
                          required
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={6}
                          placeholder="e.g. 452010"
                          value={pincode}
                          onChange={(e) => handlePincodeChange(e.target.value)}
                          className="form-input"
                        />
                        {isPincodeLoading && (
                          <span style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', fontSize: '0.725rem', color: 'var(--primary)', fontWeight: 700 }}>
                            Validating...
                          </span>
                        )}
                      </div>
                    </div>
                    <div>
                      <label className="form-label" style={{ fontSize: '0.8rem' }}>City *</label>
                      <input type="text" required placeholder="Auto-populated from PIN" value={city} onChange={(e) => setCity(e.target.value)} className="form-input" />
                    </div>
                    <div>
                      <label className="form-label" style={{ fontSize: '0.8rem' }}>District</label>
                      <input type="text" placeholder="District" value={district || city} onChange={(e) => setDistrict(e.target.value)} className="form-input" />
                    </div>
                    <div>
                      <label className="form-label" style={{ fontSize: '0.8rem' }}>State / UT *</label>
                      <select required value={state} onChange={(e) => setState(e.target.value)} className="form-input">
                        <option value="">Select State / UT</option>
                        {INDIAN_STATES_AND_UTS.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="form-label" style={{ fontSize: '0.8rem' }}>Country</label>
                      <input type="text" readOnly value="India 🇮🇳" className="form-input" style={{ backgroundColor: '#e2e8f0', fontWeight: 700 }} />
                    </div>
                  </div>

                  {pinErrorMsg && (
                    <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', border: '1px solid #fca5a5', padding: '0.65rem 0.85rem', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 600, marginTop: '0.75rem' }}>
                      ⚠️ {pinErrorMsg}
                    </div>
                  )}

                  {pinSuccessMsg && (
                    <div style={{ backgroundColor: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0', padding: '0.65rem 0.85rem', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 600, marginTop: '0.75rem' }}>
                      {pinSuccessMsg}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            id="btn-goto-step-5"
            onClick={() => {
              if (!bookingFor) {
                setErrorMsg('Please select who you are booking this service for (Myself or Someone Else).');
                return;
              }
              if (!patientType) {
                setErrorMsg("Please select the patient's gender before proceeding.");
                return;
              }
              if (requiresGenderMatching && patientType === 'CHILD' && !preferredProviderGender) {
                setErrorMsg('Please select your preferred provider gender for the child.');
                return;
              }
              if ((serviceMode === 'HOME_VISIT' || labVisitSubMode === 'HOME_COLLECTION') && !validateAddress()) return;
              setErrorMsg('');
              setStep(5);
            }}
            className="btn btn-primary btn-lg btn-mobile-full"
            style={{ width: '100%', justifyContent: 'center', fontWeight: 800 }}
          >
            Next: Find Nearby Specialists <ArrowRight size={18} />
          </button>
        </div>
      )}

      {/* =========================================================================
          SCREEN 5: SELECT NEARBY PROVIDER / CLINIC / LAB
         ========================================================================= */}
      {step === 5 && (
        <div>
          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <span style={{ fontSize: '0.8rem', backgroundColor: '#dcfce7', color: '#15803d', padding: '0.25rem 0.75rem', borderRadius: '999px', fontWeight: 700 }}>
              📍 Search Radius: Within 5 KM
            </span>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '0.4rem' }}>
              Select Nearby Verified Professional
            </h2>
          </div>

          {/* HOME VISIT PROVIDER SELECTION */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '2rem' }}>
            <div
              onClick={() => {
                setSelectedProviderId('');
                setStep(6);
              }}
              className="card card-hover"
              style={{
                padding: '1.25rem',
                borderRadius: '16px',
                border: `2px solid ${selectedProviderId === '' ? 'var(--primary)' : 'var(--border)'}`,
                backgroundColor: selectedProviderId === '' ? 'var(--primary-light)' : 'white',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '0.95rem',
                color: 'var(--text-main)',
              }}
            >
              ⚡ Any Available Verified Professional (Fastest Auto-Assignment)
            </div>

            {/* PREVIOUSLY BOOKED PROFESSIONALS SECTION (Relevant category only, filtered by gender preference) */}
            {(() => {
              const eligiblePrevious = previousProviders.filter((prov) => {
                if (!requiresGenderMatching) return true;
                if (!preferredProviderGender || preferredProviderGender === 'NO_PREFERENCE') return true;
                const pGen = (prov.gender || '').toUpperCase();
                if (pGen !== 'MALE' && pGen !== 'FEMALE') return false;
                return pGen === preferredProviderGender;
              });

              if (eligiblePrevious.length === 0) return null;

              return (
                <div style={{ marginTop: '0.25rem', marginBottom: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                      {(() => {
                        const cName = selectedCategory?.name || 'Specialist';
                        if (cName.toLowerCase().includes('physio')) return 'Previously Booked Physiotherapists';
                        if (cName.toLowerCase().includes('occupational')) return 'Previously Booked Occupational Therapists';
                        if (cName.toLowerCase().includes('elder') || cName.toLowerCase().includes('nurse')) return 'Previously Booked Care Specialists';
                        return `Previously Booked ${cName}s`;
                      })()}
                    </h3>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, backgroundColor: '#f1f5f9', color: '#64748b', padding: '0.2rem 0.6rem', borderRadius: '999px' }}>
                      {eligiblePrevious.length} past staff
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
                    {eligiblePrevious.map((prov) => {
                      const isSelected = selectedProviderId === prov.providerId;
                      const cardData: ProviderModalData = {
                        providerId: prov.providerId,
                        fullName: prov.fullName,
                        photo: prov.photo,
                        category: prov.category,
                        qualification: prov.qualification,
                        experienceYears: prov.experienceYears,
                        experienceText: prov.experienceText,
                        rating: prov.rating ?? 5.0,
                        reviewCount: prov.reviewCount ?? 0,
                        distanceKm: prov.distanceKm,
                        distanceText: prov.distanceText,
                        isAvailable: prov.isAvailable,
                        availabilityStatus: prov.availabilityStatus,
                        bio: prov.bio,
                        chargesPerSession: prov.chargesPerSession,
                        gender: prov.gender,
                      };
                      return (
                        <ProviderCard
                          key={prov.providerId}
                          provider={cardData}
                          isSelected={isSelected}
                          onSelect={() => {
                            setSelectedProviderId(prov.providerId);
                            setStep(6);
                          }}
                          onViewProfile={() => setViewingProfileProvider(cardData)}
                          actionLabel="Book Again"
                          price={basePrice || prov.lastService?.basePrice}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {(() => {
              const categoryFiltered = providers.filter((p) => {
                if (!selectedCategory && !selectedCategoryId) return true;
                const pCatId = typeof p.category === 'object' ? p.category?._id : p.category;
                if (!pCatId) return true;

                const matchId = selectedCategoryId && pCatId === selectedCategoryId;
                const matchCatObjId = selectedCategory?._id && pCatId === selectedCategory._id;

                let matchSlugOrName = false;
                if (typeof p.category === 'object' && p.category) {
                  const pCatSlug = p.category.slug?.toLowerCase() || '';
                  const pCatName = p.category.name?.toLowerCase() || '';
                  const targetSlug = (selectedCategory?.slug || '').toLowerCase();
                  const targetName = (selectedCategory?.name || '').toLowerCase();

                  if (targetSlug && pCatSlug && (pCatSlug === targetSlug || (targetSlug.includes('physio') && pCatSlug.includes('physio')) || (targetSlug.includes('occupational') && pCatSlug.includes('occupational')))) {
                    matchSlugOrName = true;
                  }
                  if (targetName && pCatName && ((targetName.includes('physio') && pCatName.includes('physio')) || (targetName.includes('occupational') && pCatName.includes('occupational')))) {
                    matchSlugOrName = true;
                  }
                }

                return matchId || matchCatObjId || matchSlugOrName;
              });

              // Strict Provider Gender Compatibility Filtering
              const genderFiltered = categoryFiltered.filter((p) => {
                if (!requiresGenderMatching) return true;
                if (!preferredProviderGender || preferredProviderGender === 'NO_PREFERENCE') return true;
                const pGen = (p.gender || '').toUpperCase();
                // Undisclosed / unrecorded providers are excluded from restricted matching
                if (pGen !== 'MALE' && pGen !== 'FEMALE') return false;
                return pGen === preferredProviderGender;
              });

              // Compute Haversine distance and sort by proximity
              const providersWithDistance = genderFiltered.map((p) => {
                const distanceKm = (userCoords?.latitude && userCoords?.longitude && p.latitude && p.longitude)
                  ? calculateHaversineDistance(userCoords.latitude, userCoords.longitude, p.latitude, p.longitude)
                  : undefined;
                return { ...p, distanceKm };
              });

              if (userCoords) {
                providersWithDistance.sort((a, b) => {
                  if (a.distanceKm === undefined) return 1;
                  if (b.distanceKm === undefined) return -1;
                  return a.distanceKm - b.distanceKm;
                });
              }

              // Within 5 KM matching filter
              const nearby5KMProviders = providersWithDistance.filter((p) => {
                if (userCoords && p.distanceKm !== undefined) return p.distanceKm <= 5.0;
                return true;
              });

              // NO MATCHING PROVIDER AVAILABLE FALLBACK
              if (nearby5KMProviders.length === 0) {
                return (
                  <div
                    id="no-matching-provider-card"
                    style={{
                      backgroundColor: '#fffbebf0',
                      border: '1.5px solid #fde68a',
                      borderRadius: '16px',
                      padding: '1.75rem 1.25rem',
                      textAlign: 'center',
                      marginTop: '0.5rem',
                      boxShadow: '0 4px 14px rgba(217, 119, 6, 0.08)',
                    }}
                  >
                    <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📍</div>
                    <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#92400e', marginBottom: '0.4rem' }}>
                      No matching verified provider is currently available nearby.
                    </h3>
                    <p style={{ fontSize: '0.85rem', color: '#b45309', maxWidth: '420px', margin: '0 auto 1.25rem', lineHeight: '1.5' }}>
                      {requiresGenderMatching && preferredProviderGender !== 'NO_PREFERENCE'
                        ? `We could not find active verified ${preferredProviderGender.toLowerCase()} specialists within 5 KM matching your preferences.`
                        : 'We could not find active verified specialists within 5 KM matching this request.'}
                    </p>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', maxWidth: '320px', margin: '0 auto' }}>
                      <button
                        type="button"
                        id="btn-refresh-nearby"
                        onClick={fetchCatalog}
                        className="btn btn-primary btn-sm"
                        style={{ fontWeight: 800, padding: '0.7rem', justifyContent: 'center', borderRadius: '10px' }}
                      >
                        <RefreshCw size={15} style={{ marginRight: '0.35rem' }} /> Refresh nearby providers
                      </button>

                      {requiresGenderMatching && (
                        <button
                          type="button"
                          id="btn-change-gender-pref"
                          onClick={() => {
                            const next = preferredProviderGender === 'NO_PREFERENCE'
                              ? (patientType === 'MALE' ? 'MALE' : 'FEMALE')
                              : 'NO_PREFERENCE';
                            setPreferredProviderGender(next);
                          }}
                          className="btn btn-outline btn-sm"
                          style={{ fontWeight: 700, padding: '0.7rem', justifyContent: 'center', borderRadius: '10px' }}
                        >
                          ⚙️ {preferredProviderGender === 'NO_PREFERENCE' ? 'Filter by patient gender' : 'Change preference (Allow any gender)'}
                        </button>
                      )}

                      <button
                        type="button"
                        id="btn-search-again"
                        onClick={() => setStep(4)}
                        className="btn btn-outline btn-sm"
                        style={{ fontWeight: 700, padding: '0.7rem', justifyContent: 'center', borderRadius: '10px' }}
                      >
                        Search again
                      </button>

                      <button
                        type="button"
                        id="btn-cancel-request"
                        onClick={() => navigate('/')}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#dc2626',
                          fontWeight: 700,
                          fontSize: '0.825rem',
                          cursor: 'pointer',
                          padding: '0.4rem',
                          textDecoration: 'underline',
                        }}
                      >
                        Cancel request
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
                  {nearby5KMProviders.map((p) => {
                    const entityUserId = p.userId?._id || p.userId;
                    const cardData: ProviderModalData = {
                      providerId: entityUserId,
                      fullName: p.fullName,
                      photo: p.photo,
                      category: p.category,
                      qualification: p.qualification,
                      experienceYears: p.experienceYears,
                      experienceText: p.experienceYears ? `${p.experienceYears}+ Yrs Exp` : undefined,
                      rating: p.rating ?? 5.0,
                      reviewCount: p.reviewCount ?? 0,
                      distanceKm: p.distanceKm,
                      isAvailable: p.isAvailable !== undefined ? Boolean(p.isAvailable) : true,
                      availabilityStatus: p.availabilityStatus || 'available',
                      isVerified: true,
                      gender: p.gender,
                      chargesPerSession: p.chargesPerSession,
                      servicesOffered: p.servicesOffered,
                      bio: p.bio,
                    };
                    return (
                      <ProviderCard
                        key={p._id}
                        provider={cardData}
                        isSelected={selectedProviderId === entityUserId}
                        onSelect={() => {
                          setSelectedProviderId(entityUserId);
                          setStep(6);
                        }}
                        onViewProfile={() => setViewingProfileProvider(cardData)}
                        actionLabel="Select Specialist"
                        price={basePrice || p.chargesPerSession}
                      />
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* =========================================================================
          SCREEN 6: SCHEDULE DATE, SLOT & FINAL CONFIRMATION
         ========================================================================= */}
      {step === 6 && (
        <form onSubmit={handleSubmitBooking}>
          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)' }}>
              Choose Plan & Schedule Appointment
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
              Select your care frequency, start date, and preferred time slot.
            </p>
          </div>

          {/* 1. Booking Plan Options (Physiotherapy, OT, Elder Care) */}
          {!isLabCategory && (
            <div style={{ marginBottom: '1.5rem' }}>
              <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Select Care Plan</span>
                <span style={{ fontSize: '0.75rem', color: '#0284c7', fontWeight: 700 }}>Choose Single or Save with Recurring Plans</span>
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', marginTop: '0.5rem' }}>
                {/* Single Visit Card */}
                <div
                  onClick={() => setBookingPlan('SINGLE')}
                  style={{
                    border: bookingPlan === 'SINGLE' ? '2.5px solid var(--primary)' : '1px solid #cbd5e1',
                    borderRadius: '14px',
                    padding: '1rem',
                    cursor: 'pointer',
                    backgroundColor: bookingPlan === 'SINGLE' ? '#f0f9ff' : 'white',
                    boxShadow: bookingPlan === 'SINGLE' ? '0 4px 12px rgba(2, 132, 199, 0.15)' : 'none',
                    transition: 'all 0.2s ease',
                    position: 'relative',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <span style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>Single Visit</span>
                    <span style={{ fontSize: '0.7rem', backgroundColor: '#e2e8f0', color: '#475569', fontWeight: 700, padding: '0.1rem 0.4rem', borderRadius: '6px' }}>
                      Standard
                    </span>
                  </div>
                  <div style={{ fontSize: '1.3rem', fontWeight: 900, color: 'var(--primary)', marginBottom: '0.25rem' }}>
                    ₹{planInfo.catKey === 'PHYSIOTHERAPY' ? 450 : planInfo.catKey === 'OCCUPATIONAL_THERAPY' ? 550 : (selectedService?.basePrice || 1100)}
                    <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}> / visit</span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.35rem' }}>
                    • 1 Scheduled Session<br />
                    • Provider Earns: ₹{planInfo.catKey === 'PHYSIOTHERAPY' ? 400 : planInfo.catKey === 'OCCUPATIONAL_THERAPY' ? 500 : Math.round((selectedService?.basePrice || 1100) * 0.8)} / visit
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#0369a1', fontWeight: 600, borderTop: '1px dashed #cbd5e1', paddingTop: '0.35rem' }}>
                    Free cancel & reschedule before visit
                  </div>
                </div>

                {/* Weekly Plan Card */}
                <div
                  onClick={() => setBookingPlan('WEEKLY')}
                  style={{
                    border: bookingPlan === 'WEEKLY' ? '2.5px solid var(--primary)' : '1px solid #cbd5e1',
                    borderRadius: '14px',
                    padding: '1rem',
                    cursor: 'pointer',
                    backgroundColor: bookingPlan === 'WEEKLY' ? '#f0f9ff' : 'white',
                    boxShadow: bookingPlan === 'WEEKLY' ? '0 4px 12px rgba(2, 132, 199, 0.15)' : 'none',
                    transition: 'all 0.2s ease',
                    position: 'relative',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <span style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>Weekly Plan</span>
                    <span style={{ fontSize: '0.7rem', backgroundColor: '#dcfce7', color: '#166534', fontWeight: 800, padding: '0.1rem 0.4rem', borderRadius: '6px' }}>
                      {planInfo.catKey === 'ELDER_CARE' ? '5% OFF' : '₹10 OFF/visit'}
                    </span>
                  </div>
                  <div style={{ fontSize: '1.3rem', fontWeight: 900, color: 'var(--primary)', marginBottom: '0.25rem' }}>
                    ₹{planInfo.catKey === 'PHYSIOTHERAPY' ? 440 : planInfo.catKey === 'OCCUPATIONAL_THERAPY' ? 540 : Math.round((selectedService?.basePrice || 1100) * 0.95)}
                    <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}> / visit</span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.35rem' }}>
                    • {planScheduleType === 'WEEKDAYS' ? '5 Scheduled Visits' : '7 Scheduled Visits'}<br />
                    • Provider Earns: ₹{planInfo.catKey === 'PHYSIOTHERAPY' ? 410 : planInfo.catKey === 'OCCUPATIONAL_THERAPY' ? 510 : Math.round((selectedService?.basePrice || 1100) * 0.8)} / visit
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#0369a1', fontWeight: 600, borderTop: '1px dashed #cbd5e1', paddingTop: '0.35rem' }}>
                    Flexible per-visit cancel & reschedule
                  </div>
                </div>

                {/* Monthly Plan Card */}
                <div
                  onClick={() => setBookingPlan('MONTHLY')}
                  style={{
                    border: bookingPlan === 'MONTHLY' ? '2.5px solid var(--primary)' : '1px solid #cbd5e1',
                    borderRadius: '14px',
                    padding: '1rem',
                    cursor: 'pointer',
                    backgroundColor: bookingPlan === 'MONTHLY' ? '#f0f9ff' : 'white',
                    boxShadow: bookingPlan === 'MONTHLY' ? '0 4px 12px rgba(2, 132, 199, 0.15)' : 'none',
                    transition: 'all 0.2s ease',
                    position: 'relative',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <span style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>Monthly Plan</span>
                    <span style={{ fontSize: '0.7rem', backgroundColor: '#fef3c7', color: '#92400e', fontWeight: 800, padding: '0.1rem 0.4rem', borderRadius: '6px' }}>
                      {planInfo.catKey === 'ELDER_CARE' ? '8% OFF' : '₹20 OFF/visit'}
                    </span>
                  </div>
                  <div style={{ fontSize: '1.3rem', fontWeight: 900, color: 'var(--primary)', marginBottom: '0.25rem' }}>
                    ₹{planInfo.catKey === 'PHYSIOTHERAPY' ? 430 : planInfo.catKey === 'OCCUPATIONAL_THERAPY' ? 530 : Math.round((selectedService?.basePrice || 1100) * 0.92)}
                    <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}> / visit</span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.35rem' }}>
                    • {planScheduleType === 'WEEKDAYS' ? '20 Scheduled Visits' : '28 Scheduled Visits'}<br />
                    • Provider Earns: ₹{planInfo.catKey === 'PHYSIOTHERAPY' ? 410 : planInfo.catKey === 'OCCUPATIONAL_THERAPY' ? 510 : Math.round((selectedService?.basePrice || 1100) * 0.8)} / visit
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#0369a1', fontWeight: 600, borderTop: '1px dashed #cbd5e1', paddingTop: '0.35rem' }}>
                    Top value • Reschedule any visit freely
                  </div>
                </div>
              </div>

              {/* Recurring Schedule Frequency Selector */}
              {bookingPlan !== 'SINGLE' && (
                <div style={{ marginTop: '1rem', backgroundColor: '#f8fafc', padding: '0.9rem 1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.5rem' }}>
                    📅 Recurring Plan Schedule Option:
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      type="button"
                      onClick={() => setPlanScheduleType('WEEKDAYS')}
                      style={{
                        padding: '0.45rem 0.85rem',
                        borderRadius: '8px',
                        border: planScheduleType === 'WEEKDAYS' ? '2px solid var(--primary)' : '1px solid #cbd5e1',
                        backgroundColor: planScheduleType === 'WEEKDAYS' ? 'white' : '#f1f5f9',
                        color: planScheduleType === 'WEEKDAYS' ? 'var(--primary)' : '#475569',
                        fontWeight: 800,
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                      }}
                    >
                      ✓ Mon - Fri (Weekdays: {bookingPlan === 'WEEKLY' ? '5' : '20'} sessions)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlanScheduleType('ALL_DAYS')}
                      style={{
                        padding: '0.45rem 0.85rem',
                        borderRadius: '8px',
                        border: planScheduleType === 'ALL_DAYS' ? '2px solid var(--primary)' : '1px solid #cbd5e1',
                        backgroundColor: planScheduleType === 'ALL_DAYS' ? 'white' : '#f1f5f9',
                        color: planScheduleType === 'ALL_DAYS' ? 'var(--primary)' : '#475569',
                        fontWeight: 800,
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                      }}
                    >
                      Everyday (All 7 Days: {bookingPlan === 'WEEKLY' ? '7' : '28'} sessions)
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="form-group">
            <label className="form-label">{bookingPlan === 'SINGLE' ? 'Booking Date' : 'Plan Start Date'}</label>
            <input
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              value={bookingDate}
              onChange={(e) => setBookingDate(e.target.value)}
              className="form-input"
            />
          </div>

          {/* Exact Schedule Dates Preview (Do not assume fixed visit counts) */}
          {bookingPlan !== 'SINGLE' && planInfo.scheduledDates.length > 0 && (
            <div style={{ margin: '0.8rem 0 1.25rem', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '12px', padding: '0.85rem 1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#166534' }}>
                  🗓️ Exact Scheduled Dates ({planInfo.visitCount} visits confirmed):
                </span>
                <span style={{ fontSize: '0.75rem', color: '#15803d', fontWeight: 700 }}>
                  Ends {planInfo.endDate}
                </span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', maxHeight: '110px', overflowY: 'auto' }}>
                {planInfo.scheduledDates.map((d, i) => (
                  <span
                    key={d}
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      backgroundColor: 'white',
                      border: '1px solid #86efac',
                      color: '#166534',
                      padding: '0.15rem 0.5rem',
                      borderRadius: '6px',
                    }}
                  >
                    #{i + 1}: {new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric', weekday: 'short' })}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="form-group" style={{ marginTop: '1.25rem', marginBottom: '1.5rem' }}>
            <label className="form-label">Available Time Slots for {bookingDate}</label>
            {availableSlots.length === 0 ? (
              <p style={{ color: '#dc2626', fontSize: '0.875rem', padding: '0.85rem', background: '#fee2e2', borderRadius: '10px' }}>
                No available slots for this date. Please pick another date.
              </p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: '0.6rem', marginTop: '0.4rem' }}>
                {availableSlots.map((slot, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedSlot(slot)}
                    style={{
                      padding: '0.6rem 0.4rem',
                      borderRadius: '10px',
                      border: `1.5px solid ${selectedSlot?.startTime === slot.startTime ? 'var(--primary)' : 'var(--border)'}`,
                      backgroundColor: selectedSlot?.startTime === slot.startTime ? 'var(--primary)' : 'white',
                      color: selectedSlot?.startTime === slot.startTime ? 'white' : 'var(--text-main)',
                      fontWeight: 700,
                      fontSize: '0.85rem',
                      minHeight: '44px',
                    }}
                  >
                    {slot.startTime} - {slot.endTime}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="form-group" style={{ marginBottom: '1.5rem' }}>
            <label className="form-label">Special Patient Instructions / Notes</label>
            <textarea rows={2} placeholder="Any specific health or entry instructions..." value={notes} onChange={(e) => setNotes(e.target.value)} className="form-textarea" />
          </div>

          {/* Patient Details Summary */}
          <div style={{ backgroundColor: '#f0f9ff', padding: '1.1rem 1.25rem', borderRadius: '16px', border: '1px solid #bae6fd', marginBottom: '1.25rem' }}>
            <div style={{ fontWeight: 800, fontSize: '0.9rem', color: '#0369a1', marginBottom: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span>👤</span> Patient Details Overview
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem', fontSize: '0.85rem' }}>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Booking For:</span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>{bookingFor === 'SELF' ? 'Myself' : 'Someone Else'}</span>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Patient Gender:</span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>{patientType === 'CHILD' ? 'Child 🧒' : patientType === 'FEMALE' ? 'Female 👩' : 'Male 👨'}</span>
              </div>
              {requiresGenderMatching && (
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Provider Matching:</span>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>
                    {preferredProviderGender === 'FEMALE' ? 'Female Specialist 👩‍⚕️' : preferredProviderGender === 'MALE' ? 'Male Specialist 👨‍⚕️' : 'Any Gender'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Summary Price Breakdown with Plan & Discount Highlight */}
          <div style={{ backgroundColor: '#f8fafc', padding: '1.25rem', borderRadius: '16px', border: '1px solid var(--border)', marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
              <span style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>
                {planInfo.effectivePlan === 'SINGLE' ? 'Single Visit Care' : planInfo.effectivePlan === 'WEEKLY' ? 'Weekly Care Package' : 'Monthly Care Package'}
              </span>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, padding: '0.15rem 0.5rem', borderRadius: '6px', backgroundColor: planInfo.effectivePlan === 'SINGLE' ? '#e2e8f0' : '#dcfce7', color: planInfo.effectivePlan === 'SINGLE' ? '#475569' : '#166534' }}>
                {planInfo.visitCount} {planInfo.visitCount === 1 ? 'Visit' : 'Visits'}
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem', fontSize: '0.875rem' }}>
              <span>Price Per Visit:</span>
              <span style={{ fontWeight: 700 }}>₹{planInfo.custPerVisit}</span>
            </div>

            {planInfo.discountPercent > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem', fontSize: '0.875rem', color: '#16a34a' }}>
                <span style={{ fontWeight: 600 }}>Plan Discount Applied ({planInfo.discountPercent}% OFF):</span>
                <span style={{ fontWeight: 700 }}>Active</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem', fontSize: '0.875rem', color: '#0369a1' }}>
              <span>Specialist Direct Payout:</span>
              <span style={{ fontWeight: 700 }}>₹{planInfo.provPerVisit} / completed visit</span>
            </div>

            {isHomeLabTest && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem', fontSize: '0.875rem' }}>
                <span>Home Sample Collection Fee:</span>
                <span style={{ fontWeight: 700 }}>₹150</span>
              </div>
            )}

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.65rem', marginTop: '0.65rem', display: 'flex', justifyContent: 'space-between', fontSize: '1.15rem', fontWeight: 900 }}>
              <span>Total Plan Amount:</span>
              <span style={{ color: 'var(--primary)' }}>₹{totalAmount}</span>
            </div>

            {/* Clear Cancellation & Rescheduling Rules */}
            <div style={{ marginTop: '0.75rem', paddingTop: '0.65rem', borderTop: '1px dashed #cbd5e1', fontSize: '0.75rem', color: '#64748b' }}>
              <div style={{ marginBottom: '0.2rem' }}>
                <strong style={{ color: '#0f172a' }}>Cancellation Rule:</strong> Free cancellation up to session start. You pay ONLY after a visit is completed.
              </div>
              <div>
                <strong style={{ color: '#0f172a' }}>Rescheduling Rule:</strong> Free rescheduling of individual visits available anytime.
              </div>
            </div>
          </div>

          <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', padding: '0.75rem 1rem', borderRadius: '12px', fontSize: '0.85rem', fontWeight: 600, marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldCheck size={18} />
            <span>Post-Service Payment: No payment required upfront. You pay only after the session is completed.</span>
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedSlot}
            className="btn btn-primary btn-lg btn-mobile-full"
            style={{ width: '100%', justifyContent: 'center', fontWeight: 800, fontSize: '1.05rem', boxShadow: '0 4px 14px rgba(2, 132, 199, 0.35)' }}
          >
            {submitting ? 'Submitting Request...' : (serviceMode === 'HOME_VISIT' || labVisitSubMode === 'HOME_COLLECTION' ? '🚀 SEND HOME VISIT SERVICE REQUEST' : 'CONFIRM APPOINTMENT BOOKING')}
          </button>
        </form>
      )}

      {/* Login Required Overlay Modal for Guest Users */}
      {showAuthRequiredModal && (
        <div className="modal-overlay" onClick={() => setShowAuthRequiredModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px', textAlign: 'center', padding: '2.25rem 1.75rem', borderRadius: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', margin: '-1rem -0.5rem 0.5rem 0' }}>
              <button type="button" onClick={() => setShowAuthRequiredModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: '#e0f2fe', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem', boxShadow: '0 4px 12px rgba(2,132,199,0.2)' }}>
              <Lock size={32} />
            </div>
            <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.5rem' }}>
              Login Required
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.925rem', lineHeight: '1.5', marginBottom: '1.75rem' }}>
              Login required to book a healthcare service.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => navigate('/auth/login?redirect=/book')}
                className="btn btn-primary btn-lg"
                style={{ width: '100%', justifyContent: 'center', fontWeight: 800, padding: '0.85rem' }}
              >
                <LogIn size={18} /> Login
              </button>
              <button
                type="button"
                onClick={() => navigate('/auth/register?redirect=/book')}
                className="btn btn-outline btn-lg"
                style={{ width: '100%', justifyContent: 'center', fontWeight: 700, padding: '0.85rem' }}
              >
                Create Account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dedicated Provider Profile Details Modal */}
      <ProviderProfileModal
        provider={viewingProfileProvider}
        isOpen={Boolean(viewingProfileProvider)}
        onClose={() => setViewingProfileProvider(null)}
        onSelectProvider={(p) => {
          setSelectedProviderId(p.providerId);
          setStep(6);
        }}
        currentServicePrice={basePrice}
      />
    </div>
  );
};
