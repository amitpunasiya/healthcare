import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useParams, useSearchParams, useNavigate, useLocation, Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  ServiceCategory,
  Service,
  ProviderProfile,
} from '../types';
import { formatProviderName, formatCategoryName } from '../utils/nameUtils';
import { fetchVerifiedCatalog } from '../utils/catalogApi';
import {
  extractCatalogErrorMessage,
  isLabCategoryLike,
  isLaboratoryTestService,
  readBookingTargetServiceId,
  resolveWizardInitialSelection,
} from '../utils/catalogValidation';
import {
  reverseGeocodeLocation,
  buildReadableAddress,
  lookupIndianPincode,
  validateIndoreLocation,
  INDORE_UNAVAILABLE_MESSAGE,
} from '../utils/location';
import { showValidationAlert } from '../utils/formValidationAlert';
import {
  BookingStep,
  buildBookingStepUrl,
  canNavigateToBookingStep,
  createWebBackGuard,
  parseBookingStepFromSearch,
  resolveWebBackAction,
} from '../utils/bookingBackNavigation';
import {
  Calendar,
  Clock,
  MapPin,
  Check,
  ArrowLeft,
  ArrowRight,
  FlaskConical,
  AlertCircle,
  Search,
  Navigation,
  ShieldCheck,
  Activity,
  HeartHandshake,
  UserCheck,
  Lock,
  LogIn,
  X,
  ShoppingCart,
  Star,
  CheckCircle2,
  Trash2,
  Plus,
} from 'lucide-react';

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
    name: 'Laboratory Test',
    slug: 'lab-test',
    description: 'Home sample collection & pathology',
    iconName: 'FlaskConical',
    displayOrder: 4,
    isActive: true,
  },
];

const WIZARD_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

const DEFAULT_SLOTS = [
  { startTime: '07:00', endTime: '08:00' },
  { startTime: '08:00', endTime: '09:00' },
  { startTime: '09:00', endTime: '10:00' },
  { startTime: '10:00', endTime: '11:00' },
  { startTime: '11:00', endTime: '12:00' },
  { startTime: '14:00', endTime: '15:00' },
  { startTime: '16:00', endTime: '17:00' },
  { startTime: '18:00', endTime: '19:00' },
];

export const BookingWizardPage: React.FC = () => {
  const { serviceId: paramServiceId } = useParams<{ serviceId?: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  // Exactly 4 Steps:
  // Step 1: Select Service / Blood Tests (Blood test selection FIRST)
  // Step 2: Confirm Location in Indore
  // Step 3: Select Laboratory (Nearby <= 5 KM + Search Outside 5 KM) & Slot
  // Step 4: Review & Confirm
  const [step, setStep] = useState<number>(1);
  const stepRef = useRef<number>(1);
  const backGuardRef = useRef(createWebBackGuard(220));
  const queryCategoryParam = searchParams.get('category') || '';
  const queryServiceId = readBookingTargetServiceId(undefined, location.search);
  const targetServiceId = readBookingTargetServiceId(paramServiceId, location.search);
  const lastAppliedRouteKeyRef = useRef<string | null>(null);

  // Core Data
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [labs, setLabs] = useState<any[]>([]);
  const [providers, setProviders] = useState<ProviderProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [bookingSuccessData, setBookingSuccessData] = useState<any>(null);

  // Step 1 State: Category & Tests Selection
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory | null>(null);
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [serviceSearch, setServiceSearch] = useState('');

  // Selected Blood Tests Cart (Persistent State)
  const [selectedTests, setSelectedTests] = useState<Service[]>([]);
  const [testSearch, setTestSearch] = useState('');
  const [testCategoryFilter, setTestCategoryFilter] = useState('ALL');

  // Step 2 State: Location in Indore
  const [houseNumber, setHouseNumber] = useState('');
  const [street, setStreet] = useState('');
  const [area, setArea] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('Indore');
  const [district, setDistrict] = useState('Indore');
  const [state, setState] = useState('Madhya Pradesh');
  const [pincode, setPincode] = useState('452001');
  const [userCoords, setUserCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [locStatusMsg, setLocStatusMsg] = useState('');

  // Step 3 State: Laboratory Selection & Schedule
  const [selectedLab, setSelectedLab] = useState<any | null>(null);
  const [labSearchQuery, setLabSearchQuery] = useState('');
  const [labSort, setLabSort] = useState<'nearest' | 'rating'>('nearest');
  const [nearbyOnly, setNearbyOnly] = useState<boolean>(true); // Default <= 5 KM nearby view
  const [labSwitchNotice, setLabSwitchNotice] = useState('');
  const [loadingLabs, setLoadingLabs] = useState(false);

  // Non-lab: Plan & Provider
  const [bookingPlan, setBookingPlan] = useState<'SINGLE' | 'WEEKLY' | 'MONTHLY'>('SINGLE');
  const [planScheduleType, setPlanScheduleType] = useState<'WEEKDAYS' | 'ALL_DAYS'>('WEEKDAYS');
  const [selectedProviderId, setSelectedProviderId] = useState<string>('');
  const [bookingFor, setBookingFor] = useState<'SELF' | 'SOMEONE_ELSE'>('SELF');
  const [patientType, setPatientType] = useState<'MALE' | 'FEMALE' | 'CHILD'>('MALE');
  const [preferredProviderGender, setPreferredProviderGender] = useState<'MALE' | 'FEMALE' | 'NO_PREFERENCE'>('NO_PREFERENCE');
  const [bookingDate, setBookingDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [selectedSlot, setSelectedSlot] = useState<{ startTime: string; endTime: string }>(DEFAULT_SLOTS[1]);
  const [notes, setNotes] = useState('');
  const [showAuthModal, setShowAuthModal] = useState(false);

  // Check if current category is Lab Tests
  const isLabCategory = useMemo(() => {
    return isLabCategoryLike(selectedCategory);
  }, [selectedCategory]);

  // Load Catalog Data (runs once on mount or explicit retry — independent of category tab switches)
  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [{ categories: verifiedCategories, services: verifiedServices }, pRes] = await Promise.all([
        fetchVerifiedCatalog(),
        api.get('/providers').catch(() => ({ data: { providers: [] } })),
      ]);

      const deduplicated = deduplicateCategories(verifiedCategories);
      setCategories(deduplicated);
      setServices(verifiedServices);

      if (pRes.data?.providers?.length > 0) {
        setProviders(pRes.data.providers);
      }
    } catch (e: any) {
      console.error('Catalog load error', e);
      setCategories([]);
      setServices([]);
      setSelectedCategory(null);
      setErrorMsg(
        extractCatalogErrorMessage(
          e,
          'Unable to load services from the server. Ensure API Gateway is reachable and retry.'
        )
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // Synchronize initial / deep-linked ?category=, ?serviceId=, or /book/:serviceId once catalog is loaded
  useEffect(() => {
    if (categories.length === 0) return;
    const routeKey = `${paramServiceId || ''}|${queryServiceId}|${queryCategoryParam}`;
    const needsSync =
      !selectedCategory || lastAppliedRouteKeyRef.current !== routeKey;
    if (!needsSync) return;
    if (targetServiceId && services.length === 0) return;

    const resolved = resolveWizardInitialSelection({
      categories,
      services,
      targetServiceId,
      queryCategory: queryCategoryParam,
      prevCategory: selectedCategory,
    });

    const prevRouteKey = lastAppliedRouteKeyRef.current;
    lastAppliedRouteKeyRef.current = routeKey;
    if (resolved.category) {
      setSelectedCategory(resolved.category);
    }
    if (resolved.selectedTest) {
      setSelectedService(null);
      setSelectedTests([resolved.selectedTest]);
    } else if (resolved.selectedService) {
      setSelectedService(resolved.selectedService);
    } else if (prevRouteKey !== null && prevRouteKey !== routeKey) {
      setSelectedService(null);
    }
  }, [
    categories,
    services,
    selectedCategory,
    paramServiceId,
    queryServiceId,
    queryCategoryParam,
    targetServiceId,
  ]);

  const handleSelectCategory = useCallback(
    (cat: ServiceCategory) => {
      setSelectedCategory(cat);
      setSelectedService(null);
      setSelectedLab(null);
      setServiceSearch('');
      setTestSearch('');
      setTestCategoryFilter('ALL');
      setErrorMsg('');

      const nextParams = new URLSearchParams(location.search);
      nextParams.set('category', cat.slug);
      nextParams.delete('serviceId');
      nextParams.delete('labId');
      nextParams.delete('step');
      const qs = nextParams.toString();
      const nextUrl = qs ? `/book?${qs}` : '/book';
      lastAppliedRouteKeyRef.current = `||${cat.slug}`;
      if (`${location.pathname}${location.search}` !== nextUrl) {
        navigate(nextUrl, { replace: true });
      }
    },
    [location.pathname, location.search, navigate]
  );

  // Filter Regular Services for non-lab categories
  const filteredServices = useMemo(() => {
    if (!selectedCategory) return [];
    const catId = selectedCategory._id;
    const catSlug = (selectedCategory.slug || '').toLowerCase();
    const catName = (selectedCategory.name || '').toLowerCase();

    return services.filter((s) => {
      const sCatId = typeof s.categoryId === 'object' ? s.categoryId?._id : s.categoryId;
      const sCatSlug = typeof s.categoryId === 'object' ? (s.categoryId?.slug || '').toLowerCase() : '';
      const sCatName = typeof s.categoryId === 'object' ? (s.categoryId?.name || '').toLowerCase() : '';

      const isMatch =
        sCatId === catId ||
        sCatSlug === catSlug ||
        (catSlug.includes('physio') && sCatSlug.includes('physio')) ||
        (catSlug.includes('occupational') && sCatSlug.includes('occupational')) ||
        (catSlug.includes('elder') && (sCatSlug.includes('elder') || sCatSlug.includes('geriatric'))) ||
        sCatName.includes(catName);

      if (!isMatch) return false;
      if (serviceSearch.trim()) {
        const q = serviceSearch.toLowerCase();
        return s.name.toLowerCase().includes(q) || (s.description && s.description.toLowerCase().includes(q));
      }
      return true;
    });
  }, [selectedCategory, services, serviceSearch]);

  // All Blood Tests Available across catalog for Lab Tests (Displayed FIRST in Step 1)
  const allBloodTests = useMemo(() => {
    return services.filter((s) => isLaboratoryTestService(s) || s.testCategory === 'Blood Test');
  }, [services]);

  const filteredBloodTests = useMemo(() => {
    return allBloodTests.filter((t) => {
      if (testCategoryFilter !== 'ALL' && t.testCategory !== testCategoryFilter) return false;
      if (testSearch.trim()) {
        const q = testSearch.toLowerCase();
        return t.name.toLowerCase().includes(q) || (t.description && t.description.toLowerCase().includes(q));
      }
      return true;
    });
  }, [allBloodTests, testSearch, testCategoryFilter]);

  // Selected Tests Helpers (Toggle Add / Remove)
  const isTestSelected = useCallback(
    (testId: string) => selectedTests.some((t) => t._id === testId),
    [selectedTests]
  );

  const toggleSelectTest = (test: Service) => {
    if (isTestSelected(test._id)) {
      setSelectedTests((prev) => prev.filter((t) => t._id !== test._id));
    } else {
      setSelectedTests((prev) => [...prev, test]);
    }
  };

  const removeSelectedTest = (testId: string) => {
    setSelectedTests((prev) => prev.filter((t) => t._id !== testId));
  };

  // Subtotal for Selected Tests
  const testsSubtotal = useMemo(() => {
    return selectedTests.reduce((sum, t) => sum + (Number(t.basePrice) || 0), 0);
  }, [selectedTests]);

  // Current Constructed Address
  const fullAddressObject = useMemo(() => {
    const { singleLine } = buildReadableAddress({
      houseNumber,
      street,
      area,
      landmark,
      city,
      district,
      state,
      pincode,
    });
    return {
      addressLine1: singleLine || `${houseNumber} ${street} ${area}`.trim(),
      city: city || 'Indore',
      district: district || 'Indore',
      state: state || 'Madhya Pradesh',
      pincode: pincode || '452001',
      latitude: userCoords?.latitude,
      longitude: userCoords?.longitude,
    };
  }, [houseNumber, street, area, landmark, city, district, state, pincode, userCoords]);

  // Live Indore Boundary Check
  const indoreCheck = useMemo(() => {
    return validateIndoreLocation(fullAddressObject, userCoords?.latitude, userCoords?.longitude);
  }, [fullAddressObject, userCoords]);

  // GPS Location Fetch
  const handleUseCurrentLocation = () => {
    setLocStatusMsg('');
    if (!navigator.geolocation) {
      setLocStatusMsg('Geolocation is not supported by your browser.');
      return;
    }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setUserCoords({ latitude: lat, longitude: lng });

        try {
          const parsed = await reverseGeocodeLocation(lat, lng, pos.coords.accuracy);
          if (parsed.houseNumber) setHouseNumber(parsed.houseNumber);
          if (parsed.street) setStreet(parsed.street);
          if (parsed.area) setArea(parsed.area);
          if (parsed.landmark) setLandmark(parsed.landmark);
          if (parsed.city) setCity(parsed.city);
          if (parsed.district) setDistrict(parsed.district);
          if (parsed.state) setState(parsed.state);
          if (parsed.pincode) setPincode(parsed.pincode);
          setLocStatusMsg('✓ Location detected via GPS');
        } catch (e) {
          setLocStatusMsg('GPS coordinates captured.');
        } finally {
          setLocLoading(false);
        }
      },
      (err) => {
        setLocLoading(false);
        setLocStatusMsg('Location access denied or unavailable. Please enter address manually.');
      }
    );
  };

  // Pincode Lookup
  const handlePincodeChange = async (val: string) => {
    const clean = val.replace(/\D/g, '').slice(0, 6);
    setPincode(clean);
    if (clean.length === 6) {
      try {
        const res = await lookupIndianPincode(clean);
        if (res.success) {
          setCity(res.city || 'Indore');
          setDistrict(res.district || 'Indore');
          setState(res.state || 'Madhya Pradesh');
        }
      } catch (_) {}
    }
  };

  // STEP 3: Fetch Verified Laboratories Offering ALL Selected Blood Tests
  const fetchEligibleLabs = useCallback(async () => {
    if (!isLabCategory || selectedTests.length === 0) return;
    setLoadingLabs(true);
    try {
      const params: any = {
        city: 'Indore',
        homeSampleCollection: 'true',
        sort: labSort,
        testIds: selectedTests.map((t) => t._id).join(','),
      };

      if (labSearchQuery.trim()) {
        params.search = labSearchQuery.trim();
      }

      if (userCoords?.latitude && userCoords?.longitude) {
        params.lat = userCoords.latitude;
        params.lng = userCoords.longitude;
      }

      // Default nearby view: <= 5 KM if nearbyOnly is true AND no search query is active
      if (nearbyOnly && !labSearchQuery.trim()) {
        params.nearbyOnly = 'true';
        params.radius = 5.0;
      }

      const res = await api.get('/labs', { params });
      if (res.data?.success && Array.isArray(res.data.labs)) {
        setLabs(res.data.labs);
        // Auto-select first lab if none selected or previous selection no longer present
        if (!selectedLab && res.data.labs.length > 0) {
          setSelectedLab(res.data.labs[0]);
        } else if (selectedLab) {
          const match = res.data.labs.find((l: any) => l._id === selectedLab._id);
          if (match) setSelectedLab(match);
        }
      }
    } catch (e) {
      console.warn('Labs fetch error', e);
    } finally {
      setLoadingLabs(false);
    }
  }, [isLabCategory, selectedTests, labSort, labSearchQuery, userCoords, nearbyOnly, selectedLab]);

  useEffect(() => {
    if (step === 3 && isLabCategory) {
      fetchEligibleLabs();
    }
  }, [step, isLabCategory, fetchEligibleLabs]);

  // Handle Lab Selection & Explain Availability Check
  const handleSelectLab = (lab: any) => {
    if (selectedLab && selectedLab._id !== lab._id) {
      setLabSwitchNotice(`Switched to "${lab.labName}". All ${selectedTests.length} selected tests are verified for availability and pricing with this laboratory.`);
      setTimeout(() => setLabSwitchNotice(''), 5000);
    }
    setSelectedLab(lab);
  };

  // Step 4 Pricing Summary
  const pricingSummary = useMemo(() => {
    if (isLabCategory) {
      const subtotal = testsSubtotal;
      const labThreshold = selectedLab?.visitingChargeThreshold || 350;
      const labFee = selectedLab?.visitingChargeAmount !== undefined ? selectedLab.visitingChargeAmount : 50;
      const isFree = subtotal > labThreshold;
      const visitingCharge = isFree ? 0 : labFee;
      const total = subtotal + visitingCharge;
      return {
        isMulti: selectedTests.length > 1,
        items: selectedTests,
        testCount: selectedTests.length,
        subtotal,
        visitingCharge,
        isFreeVisit: isFree,
        total,
      };
    }

    const baseP = selectedService?.basePrice || 450;
    const isPhysio = (selectedCategory?.slug || '').includes('physio');
    const isOT = (selectedCategory?.slug || '').includes('occupational');
    const isElder = (selectedCategory?.slug || '').includes('elder');

    let visitCount = 1;
    let pricePerVisit = baseP;
    let discountStr = '';

    if (bookingPlan === 'SINGLE') {
      visitCount = 1;
      pricePerVisit = isPhysio ? 450 : isOT ? 550 : baseP;
    } else if (bookingPlan === 'WEEKLY') {
      visitCount = planScheduleType === 'WEEKDAYS' ? 5 : 7;
      pricePerVisit = isPhysio ? 440 : isOT ? 540 : Math.round(baseP * 0.95);
      discountStr = isElder ? '5% OFF' : '₹10 OFF/visit';
    } else if (bookingPlan === 'MONTHLY') {
      visitCount = planScheduleType === 'WEEKDAYS' ? 20 : 28;
      pricePerVisit = isPhysio ? 430 : isOT ? 530 : Math.round(baseP * 0.92);
      discountStr = isElder ? '8% OFF' : '₹20 OFF/visit';
    }

    const subtotal = pricePerVisit * visitCount;
    return {
      isMulti: false,
      items: [{ name: selectedService?.name || 'Healthcare Visit', price: pricePerVisit }],
      visitCount,
      pricePerVisit,
      discountStr,
      subtotal,
      visitingCharge: 0,
      isFreeVisit: true,
      total: subtotal,
    };
  }, [isLabCategory, testsSubtotal, selectedLab, selectedTests, bookingPlan, planScheduleType, selectedCategory, selectedService]);

  // Centralized 4-Step Forward & Back Navigation (Synced with Browser History for Mobile & Desktop Back)
  const hasStep1Selection = isLabCategory ? selectedTests.length > 0 : Boolean(selectedService?._id);
  const hasValidLocation = indoreCheck.isIndore && Boolean(houseNumber.trim()) && Boolean(area.trim());
  const hasSelectedLab = !isLabCategory || Boolean(selectedLab);

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  // Keep UI step synchronized with URL ?step=2|3|4 across mobile hardware/browser back, iOS swipe-back & desktop Back/Forward
  useEffect(() => {
    if (bookingSuccessData) return;
    const urlStep = parseBookingStepFromSearch(location.search);
    if (loading && urlStep > 1) return;

    const safeStep = canNavigateToBookingStep(urlStep, {
      hasStep1Selection,
      hasValidLocation,
      isLabCategory,
      hasSelectedLab,
    });

    if (safeStep !== urlStep) {
      const safeUrl = buildBookingStepUrl(location.pathname, location.search, safeStep);
      navigate(safeUrl, { replace: true });
    }

    if (stepRef.current !== safeStep) {
      stepRef.current = safeStep;
      setStep(safeStep);
      setErrorMsg('');
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  }, [
    location.search,
    location.pathname,
    loading,
    bookingSuccessData,
    hasStep1Selection,
    hasValidLocation,
    isLabCategory,
    hasSelectedLab,
    navigate,
  ]);

  const goToStep = useCallback(
    (nextStep: BookingStep) => {
      setErrorMsg('');
      if (stepRef.current === nextStep) return;
      stepRef.current = nextStep;
      setStep(nextStep);
      const targetUrl = buildBookingStepUrl(location.pathname, location.search, nextStep);
      const currentUrl = `${location.pathname}${location.search}`;
      if (targetUrl !== currentUrl) {
        navigate(targetUrl, {
          replace: false,
          state: {
            ...((location.state as Record<string, any> | null) || {}),
            bookingWizardStep: nextStep,
          },
        });
      }
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [location.pathname, location.search, location.state, navigate]
  );

  // Clean ?step= param after booking succeeds so Back from Confirmation never re-enters Step 4
  useEffect(() => {
    if (!bookingSuccessData) return;
    if (parseBookingStepFromSearch(location.search) > 1) {
      const cleanUrl = buildBookingStepUrl(location.pathname, location.search, 1);
      navigate(cleanUrl, { replace: true });
    }
  }, [bookingSuccessData, location.pathname, location.search, navigate]);

  // Back Navigation Helper (Preserves all entered form state and keeps history in sync)
  const handleGoBack = useCallback(() => {
    if (!backGuardRef.current.tryAcquire()) {
      return;
    }
    setErrorMsg('');
    const historyIdx =
      typeof window !== 'undefined' && window.history?.state && typeof window.history.state.idx === 'number'
        ? window.history.state.idx
        : 0;
    const action = resolveWebBackAction(stepRef.current, location.search, historyIdx);

    if (action.type === 'POP_HISTORY') {
      navigate(-1);
      return;
    }
    if (action.type === 'STEP_REPLACE') {
      stepRef.current = action.targetStep;
      setStep(action.targetStep);
      const targetUrl = buildBookingStepUrl(location.pathname, location.search, action.targetStep);
      navigate(targetUrl, { replace: true });
      return;
    }
    navigate('/', { replace: true });
  }, [location.pathname, location.search, navigate]);

  // Final Consolidated Booking Submission
  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setShowAuthModal(true);
      return;
    }

    if (!indoreCheck.isIndore) {
      setErrorMsg(INDORE_UNAVAILABLE_MESSAGE);
      showValidationAlert([INDORE_UNAVAILABLE_MESSAGE]);
      return;
    }

    if (!bookingDate) {
      const msg = 'Please select an appointment date before confirming your booking.';
      setErrorMsg(msg);
      showValidationAlert([msg]);
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      if (isLabCategory) {
        if (!selectedLab) {
          const msg = 'Please select a diagnostic laboratory.';
          setErrorMsg(msg);
          showValidationAlert([msg]);
          setSubmitting(false);
          return;
        }

        // Set batch items in cart for selected lab and perform checkout
        const batchRes = await api.post('/cart/batch', {
          labId: selectedLab._id,
          serviceIds: selectedTests.map((t) => t._id),
        });

        if (batchRes.data?.success) {
          const checkoutRes = await api.post('/cart/checkout', {
            serviceAddress: fullAddressObject,
            bookingDate,
            timeSlot: selectedSlot,
            notes,
          });

          if (checkoutRes.data?.success && checkoutRes.data.booking) {
            setBookingSuccessData({
              booking: checkoutRes.data.booking,
              isLab: true,
              labName: selectedLab.labName,
              testCount: selectedTests.length,
            });
          } else {
            const msg = checkoutRes.data?.message || 'Unable to confirm booking. Please verify your details.';
            setErrorMsg(msg);
            showValidationAlert([msg]);
          }
        } else {
          const msg = batchRes.data?.message || 'Unable to prepare your test cart. Please try again.';
          setErrorMsg(msg);
          showValidationAlert([msg]);
        }
      } else {
        if (!selectedService?._id) {
          const msg = 'Please select a service first before confirming your booking.';
          setErrorMsg(msg);
          showValidationAlert([msg]);
          setSubmitting(false);
          return;
        }

        const rawServiceCatObj = typeof selectedService.categoryId === 'object' ? selectedService.categoryId : null;
        const rawServiceCatId = rawServiceCatObj ? rawServiceCatObj._id : selectedService.categoryId;
        const matchedRealCat = categories.find(
          (c) =>
            WIZARD_UUID_REGEX.test(String(c._id || '')) &&
            (c._id === selectedCategory?._id || c.slug === selectedCategory?.slug || c._id === rawServiceCatId)
        );
        const resolvedCategoryId =
          selectedCategory?._id && WIZARD_UUID_REGEX.test(selectedCategory._id)
            ? selectedCategory._id
            : rawServiceCatId && WIZARD_UUID_REGEX.test(String(rawServiceCatId))
              ? String(rawServiceCatId)
              : matchedRealCat?._id;

        // Non-Lab Service Booking
        const payload: any = {
          serviceId: selectedService._id,
          ...(resolvedCategoryId ? { serviceCategoryId: resolvedCategoryId } : {}),
          serviceMode: 'HOME_VISIT',
          engagementType: 'ONE_TIME',
          bookingPlan,
          serviceAddress: fullAddressObject,
          bookingDate,
          timeSlot: selectedSlot,
          bookingFor,
          patientType,
          preferredProviderGender,
          notes,
        };

        if (selectedProviderId) {
          payload.providerId = selectedProviderId;
        }

        const res = await api.post('/bookings', payload);
        if (res.data?.success && res.data.booking) {
          setBookingSuccessData({
            booking: res.data.booking,
            isLab: false,
          });
        } else {
          const msg = res.data?.message || 'Unable to place booking request. Please check details and try again.';
          setErrorMsg(msg);
          showValidationAlert([msg]);
        }
      }
    } catch (err: any) {
      const msg =
        err.response?.data?.outsideIndore || err.response?.data?.message?.includes('Indore')
          ? INDORE_UNAVAILABLE_MESSAGE
          : err.response?.data?.message || 'Failed to place booking request. Please check details and try again.';
      setErrorMsg(msg);
      showValidationAlert([msg]);
    } finally {
      setSubmitting(false);
    }
  };

  // Confirmation Success View
  if (bookingSuccessData) {
    const { booking, isLab: wasLab, labName, testCount } = bookingSuccessData;
    return (
      <div className="container" style={{ padding: '3.5rem 1.5rem', maxWidth: '680px', margin: '0 auto' }}>
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 2rem', borderRadius: '24px', border: '1px solid #bbf7d0', backgroundColor: '#f0fdf4' }}>
          <div style={{ width: '72px', height: '72px', borderRadius: '50%', backgroundColor: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem' }}>
            <CheckCircle2 size={40} />
          </div>
          <h2 style={{ fontSize: '1.75rem', fontWeight: 900, color: '#166534', marginBottom: '0.5rem' }}>
            {wasLab ? 'Sample Collection Booked!' : 'Booking Request Submitted!'}
          </h2>
          <p style={{ fontSize: '0.95rem', color: '#15803d', fontWeight: 700, marginBottom: '1.5rem' }}>
            Consolidated Order #{booking.bookingNumber}
          </p>

          <div style={{ backgroundColor: 'white', padding: '1.25rem', borderRadius: '16px', border: '1px solid #e2e8f0', textAlign: 'left', marginBottom: '1.75rem' }}>
            <h4 style={{ fontWeight: 800, fontSize: '1.05rem', color: '#0f172a', marginBottom: '0.5rem' }}>
              {wasLab ? `Consolidated Sample Collection with ${labName || 'Diagnostic Centre'}` : 'Home Visit Service Request'}
            </h4>
            <p style={{ color: '#475569', fontSize: '0.9rem', lineHeight: '1.5', marginBottom: '0.75rem' }}>
              {wasLab
                ? `Your consolidated sample collection for ${testCount || selectedTests.length} tests has been booked with ${labName}. A certified phlebotomist will arrive at your address on ${bookingDate} during ${selectedSlot.startTime} - ${selectedSlot.endTime}.`
                : 'Your booking request has been submitted to nearby verified specialists in Indore.'}
            </p>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem', fontSize: '0.9rem' }}>
              <span style={{ color: '#64748b' }}>Total Payable Amount:</span>
              <strong style={{ color: 'var(--primary)', fontSize: '1.15rem' }}>₹{booking.pricing?.totalAmount || pricingSummary.total}</strong>
            </div>
            <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: '#059669', fontWeight: 700 }}>
              🛡️ Payment is collected only after service completion.
            </div>
          </div>

          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
            <button
              onClick={() => navigate('/my-bookings')}
              className="btn btn-primary btn-lg"
              style={{ padding: '0.85rem 1.75rem', fontWeight: 800 }}
            >
              Track in My Bookings
            </button>
            <button
              onClick={() => navigate('/')}
              className="btn btn-outline btn-lg"
              style={{ padding: '0.85rem 1.75rem', fontWeight: 700 }}
            >
              Return to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ padding: '2rem 1.5rem', maxWidth: '880px', margin: '0 auto' }}>
      {/* 4-Step Progress Indicator Header */}
      <div style={{ marginBottom: '2rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
          <button
            type="button"
            onClick={handleGoBack}
            className="btn btn-outline btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700 }}
          >
            <ArrowLeft size={16} /> Back
          </button>
          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: '0.775rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Vitlojas Booking • Step {step} of 4
            </span>
            <div style={{ fontSize: '1.1rem', fontWeight: 900, color: 'var(--text-main)' }}>
              {step === 1 && (isLabCategory ? 'Select Blood Tests' : 'Select Service')}
              {step === 2 && 'Confirm Service Location in Indore'}
              {step === 3 && (isLabCategory ? 'Select Laboratory & Collection Slot' : 'Specialist & Schedule')}
              {step === 4 && 'Review & Confirm'}
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div style={{ backgroundColor: '#e2e8f0', height: '8px', borderRadius: '999px', overflow: 'hidden' }}>
          <div
            style={{
              width: `${(step / 4) * 100}%`,
              height: '100%',
              backgroundColor: 'var(--primary)',
              transition: 'width 0.3s ease',
            }}
          />
        </div>
      </div>

      {/* Global Error Banner */}
      {errorMsg && (
        <div
          style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            padding: '1rem',
            borderRadius: '12px',
            marginBottom: '1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', flex: 1 }}>
            <AlertCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ fontSize: '0.9rem', lineHeight: '1.5' }}>{errorMsg}</div>
          </div>
          {services.length === 0 && (
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="btn btn-primary btn-sm"
              style={{ borderRadius: '8px', flexShrink: 0 }}
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* =========================================================================
          STEP 1: SELECT SERVICE (OR BLOOD TESTS FIRST)
          ========================================================================= */}
      {step === 1 && (
        <div>
          {/* Category Tabs */}
          <div style={{ marginBottom: '1.75rem' }}>
            <label className="form-label" style={{ fontWeight: 800, fontSize: '1rem', marginBottom: '0.75rem', display: 'block' }}>
              Choose Healthcare Category
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
              {categories.map((cat) => {
                const isSelected =
                  selectedCategory?._id === cat._id ||
                  (Boolean(selectedCategory?.slug) && selectedCategory?.slug === cat.slug);
                return (
                  <button
                    key={cat._id}
                    type="button"
                    onClick={() => handleSelectCategory(cat)}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.5rem',
                      padding: '1rem 0.75rem',
                      borderRadius: '16px',
                      border: isSelected ? '2.5px solid var(--primary)' : '1px solid #e2e8f0',
                      backgroundColor: isSelected ? '#f0f9ff' : 'white',
                      boxShadow: isSelected ? '0 4px 12px rgba(2, 132, 199, 0.15)' : 'none',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <div
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '50%',
                        backgroundColor: isSelected ? '#e0f2fe' : '#f8fafc',
                        color: isSelected ? 'var(--primary)' : '#64748b',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {cat.slug?.includes('physio') ? (
                        <Activity size={20} />
                      ) : cat.slug?.includes('occupational') ? (
                        <HeartHandshake size={20} />
                      ) : cat.slug?.includes('elder') ? (
                        <UserCheck size={20} />
                      ) : (
                        <FlaskConical size={20} />
                      )}
                    </div>
                    <span style={{ fontWeight: isSelected ? 800 : 600, fontSize: '0.9rem', color: isSelected ? '#0369a1' : '#1e293b' }}>
                      {cat.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* IF LAB TESTS: BLOOD TEST SELECTION MUST COME FIRST */}
          {isLabCategory ? (
            <div>
              {/* TOP ACTION & SELECTION SUMMARY (No scrolling required!) */}
              <div
                style={{
                  position: 'sticky',
                  top: '12px',
                  zIndex: 35,
                  backgroundColor: '#ffffff',
                  padding: '1.25rem',
                  borderRadius: '16px',
                  border: selectedTests.length > 0 ? '2px solid var(--primary)' : '1px solid #e2e8f0',
                  marginBottom: '1.5rem',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.08)',
                  backdropFilter: 'blur(8px)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '1.15rem', fontWeight: 900, color: '#0f172a' }}>
                        {selectedTests.length} {selectedTests.length === 1 ? 'Test' : 'Tests'} Selected
                      </span>
                      <span style={{ fontSize: '1.15rem', fontWeight: 900, color: 'var(--primary)' }}>
                        Subtotal: ₹{testsSubtotal}
                      </span>
                      <span
                        style={{
                          fontSize: '0.75rem',
                          fontWeight: 800,
                          padding: '0.25rem 0.55rem',
                          borderRadius: '6px',
                          backgroundColor: testsSubtotal > 350 ? '#dcfce7' : '#fef3c7',
                          color: testsSubtotal > 350 ? '#166534' : '#92400e',
                        }}
                      >
                        {testsSubtotal > 350 ? '✓ FREE Home Collection' : `Home Collection ₹50 (Add ₹${351 - testsSubtotal} more for FREE)`}
                      </span>
                    </div>
                    <p style={{ color: '#64748b', fontSize: '0.8rem', margin: '0.25rem 0 0' }}>
                      {selectedTests.length === 0
                        ? 'Select one or more blood tests below to enable the Continue button.'
                        : 'Review selected tests or continue directly to select location and verified laboratories.'}
                    </p>
                  </div>

                  {/* PROMINENT TOP CONTINUE BUTTON */}
                  <button
                    type="button"
                    disabled={selectedTests.length === 0}
                    onClick={() => goToStep(2)}
                    className="btn btn-primary"
                    style={{
                      padding: '0.75rem 1.5rem',
                      fontWeight: 800,
                      fontSize: '0.95rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      backgroundColor: selectedTests.length === 0 ? '#94a3b8' : 'var(--primary)',
                      cursor: selectedTests.length === 0 ? 'not-allowed' : 'pointer',
                      boxShadow: selectedTests.length > 0 ? '0 4px 14px rgba(2, 132, 199, 0.35)' : 'none',
                    }}
                    title={selectedTests.length === 0 ? 'Please select at least 1 blood test to proceed' : 'Continue to select location & laboratory'}
                  >
                    Continue to Select Laboratory (Step 2) →
                  </button>
                </div>

                {/* Selected Test Chips with Instant Remove Buttons */}
                {selectedTests.length > 0 && (
                  <div style={{ marginTop: '0.85rem', paddingTop: '0.75rem', borderTop: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', marginBottom: '0.35rem' }}>
                      Selected Tests ({selectedTests.length}):
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', maxHeight: '90px', overflowY: 'auto' }}>
                      {selectedTests.map((t) => (
                        <span
                          key={t._id}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            backgroundColor: '#f0f9ff',
                            border: '1px solid #bae6fd',
                            color: '#0369a1',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            padding: '0.2rem 0.6rem',
                            borderRadius: '999px',
                          }}
                        >
                          {t.name} (₹{t.basePrice})
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleSelectTest(t);
                            }}
                            style={{
                              border: 'none',
                              background: 'none',
                              color: '#ef4444',
                              cursor: 'pointer',
                              padding: 0,
                              display: 'flex',
                              alignItems: 'center',
                            }}
                            title={`Remove ${t.name}`}
                          >
                            <X size={13} />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Search Bar */}
                <div style={{ position: 'relative', marginTop: '0.85rem' }}>
                  <Search size={16} style={{ position: 'absolute', left: '10px', top: '11px', color: '#94a3b8' }} />
                  <input
                    type="text"
                    placeholder="Search blood tests by name (e.g. CBC, Thyroid, Sugar, Lipid, Vitamin D)..."
                    value={testSearch}
                    onChange={(e) => setTestSearch(e.target.value)}
                    className="form-input"
                    style={{ paddingLeft: '2rem', height: '38px', fontSize: '0.875rem' }}
                  />
                  {testSearch && (
                    <button
                      type="button"
                      onClick={() => setTestSearch('')}
                      style={{
                        position: 'absolute',
                        right: '10px',
                        top: '10px',
                        background: 'none',
                        border: 'none',
                        color: '#94a3b8',
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              </div>

              {/* Blood Tests Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
                {filteredBloodTests.map((test) => {
                  const selected = isTestSelected(test._id);
                  return (
                    <div
                      key={test._id}
                      onClick={() => toggleSelectTest(test)}
                      style={{
                        padding: '1.1rem',
                        borderRadius: '14px',
                        border: selected ? '2.5px solid var(--primary)' : '1px solid #e2e8f0',
                        backgroundColor: selected ? '#f0f9ff' : 'white',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        boxShadow: selected ? '0 4px 12px rgba(2, 132, 199, 0.12)' : 'none',
                        transition: 'all 0.2s ease',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.4rem' }}>
                          <h4 style={{ fontWeight: 800, fontSize: '1rem', color: '#0f172a', margin: 0 }}>
                            {test.name}
                          </h4>
                          <div
                            style={{
                              width: '22px',
                              height: '22px',
                              borderRadius: '6px',
                              border: selected ? '2px solid var(--primary)' : '2px solid #cbd5e1',
                              backgroundColor: selected ? 'var(--primary)' : 'white',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: 'white',
                            }}
                          >
                            {selected && <Check size={14} />}
                          </div>
                        </div>

                        <p style={{ color: '#64748b', fontSize: '0.8rem', lineHeight: '1.4', marginBottom: '0.75rem' }}>
                          {test.description || 'Certified pathology blood diagnostic panel.'}
                        </p>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #f1f5f9', paddingTop: '0.65rem' }}>
                        <div>
                          <span style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--primary)' }}>
                            ₹{test.basePrice}
                          </span>
                          {test.originalPrice && test.originalPrice > test.basePrice && (
                            <span style={{ fontSize: '0.75rem', color: '#94a3b8', textDecoration: 'line-through', marginLeft: '6px' }}>
                              ₹{test.originalPrice}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectTest(test);
                          }}
                          className={`btn btn-sm ${selected ? 'btn-outline' : 'btn-primary'}`}
                          style={{ fontWeight: 800, fontSize: '0.775rem', padding: '0.35rem 0.8rem' }}
                        >
                          {selected ? '✓ Remove' : '+ Add Test'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Persistent Selected Tests Cart Bar */}
              {selectedTests.length > 0 && (
                <div
                  style={{
                    position: 'sticky',
                    bottom: '20px',
                    zIndex: 50,
                    backgroundColor: '#0f172a',
                    color: 'white',
                    padding: '1.1rem 1.5rem',
                    borderRadius: '20px',
                    boxShadow: '0 10px 32px rgba(0,0,0,0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '1rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                    <div style={{ width: '44px', height: '44px', borderRadius: '50%', backgroundColor: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <ShoppingCart size={22} color="white" />
                    </div>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>
                        {selectedTests.length} {selectedTests.length === 1 ? 'Blood Test' : 'Blood Tests'} Selected
                      </div>
                      <div style={{ fontSize: '0.85rem', color: '#94a3b8', marginTop: '2px' }}>
                        Tests Subtotal: <strong style={{ color: 'white' }}>₹{testsSubtotal}</strong> • {testsSubtotal > 350 ? (
                          <span style={{ color: '#4ade80', fontWeight: 800 }}>Qualifies for FREE Home Collection</span>
                        ) : (
                          <span style={{ color: '#facc15' }}>Add ₹{351 - testsSubtotal} more for FREE collection</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      className="btn btn-primary btn-md"
                      style={{ fontWeight: 900, padding: '0.75rem 1.5rem', fontSize: '0.95rem' }}
                    >
                      Continue to Location &amp; Laboratories ({selectedTests.length} Tests) →
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* NON-LAB CATEGORIES (Physiotherapy, OT, Elder Care) */
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                  Available {selectedCategory?.name} Services
                </h3>
                <div style={{ position: 'relative', width: '260px' }}>
                  <Search size={16} style={{ position: 'absolute', left: '10px', top: '10px', color: '#94a3b8' }} />
                  <input
                    type="text"
                    placeholder="Search services..."
                    value={serviceSearch}
                    onChange={(e) => setServiceSearch(e.target.value)}
                    className="form-input"
                    style={{ paddingLeft: '2rem', height: '36px', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                {filteredServices.map((srv) => (
                  <div
                    key={srv._id}
                    onClick={() => {
                      setSelectedService(srv);
                      const srvCatObj = typeof srv.categoryId === 'object' ? srv.categoryId : null;
                      const srvCatId = srvCatObj ? srvCatObj._id : srv.categoryId;
                      if (!selectedCategory?._id || !WIZARD_UUID_REGEX.test(selectedCategory._id)) {
                        const matchedCat = categories.find(
                          (c) =>
                            WIZARD_UUID_REGEX.test(String(c._id || '')) &&
                            (c._id === srvCatId || (srvCatObj?.slug && c.slug === srvCatObj.slug) || c.slug === selectedCategory?.slug)
                        );
                        if (matchedCat) {
                          setSelectedCategory(matchedCat);
                        } else if (srvCatObj && WIZARD_UUID_REGEX.test(srvCatObj._id)) {
                          setSelectedCategory(srvCatObj as ServiceCategory);
                        }
                      }
                      setErrorMsg('');
                      goToStep(2); // Proceed to Step 2 Location
                    }}
                    className="card card-hover"
                    style={{
                      borderRadius: '16px',
                      border: selectedService?._id === srv._id ? '2px solid var(--primary)' : '1px solid #e2e8f0',
                      backgroundColor: selectedService?._id === srv._id ? '#f0f9ff' : 'white',
                      cursor: 'pointer',
                      padding: '1.25rem',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                        <h4 style={{ fontWeight: 800, fontSize: '1.05rem', color: '#0f172a', margin: 0 }}>{srv.name}</h4>
                        <span style={{ fontSize: '0.75rem', backgroundColor: '#e2e8f0', color: '#475569', padding: '0.15rem 0.5rem', borderRadius: '6px', fontWeight: 700 }}>
                          {srv.durationMinutes} mins
                        </span>
                      </div>
                      <p style={{ color: '#64748b', fontSize: '0.85rem', lineHeight: '1.4', marginBottom: '1rem' }}>
                        {srv.description}
                      </p>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem' }}>
                      <span style={{ fontSize: '1.25rem', fontWeight: 900, color: 'var(--primary)' }}>
                        ₹{srv.basePrice}
                      </span>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ fontWeight: 800, borderRadius: '8px' }}
                      >
                        Select Service →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          STEP 2: CONFIRM LOCATION IN INDORE
          ========================================================================= */}
      {step === 2 && (
        <div>
          <div className="card" style={{ padding: '1.75rem', borderRadius: '20px', marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                  Service Address in Indore
                </h3>
                <p style={{ color: '#64748b', fontSize: '0.85rem', margin: '0.2rem 0 0' }}>
                  {isLabCategory
                    ? 'Our certified phlebotomist will arrive at this address to collect your blood samples.'
                    : 'Our verified healthcare specialist will visit this address.'}
                </p>
              </div>

              <button
                type="button"
                disabled={locLoading}
                onClick={handleUseCurrentLocation}
                className="btn btn-outline btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderColor: '#0284c7', color: '#0284c7', fontWeight: 800, backgroundColor: '#f0f9ff' }}
              >
                <Navigation size={15} />
                {locLoading ? 'Locating...' : '📍 Use Current Location (GPS)'}
              </button>
            </div>

            {locStatusMsg && (
              <div style={{ fontSize: '0.85rem', color: '#0369a1', fontWeight: 700, marginBottom: '1rem' }}>
                {locStatusMsg}
              </div>
            )}

            {/* Address Fields */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
              <div>
                <label className="form-label" style={{ fontWeight: 700, fontSize: '0.85rem' }}>House / Flat / Building No. *</label>
                <input
                  type="text"
                  placeholder="e.g. Flat 304, Royal Apartments"
                  value={houseNumber}
                  onChange={(e) => setHouseNumber(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              <div>
                <label className="form-label" style={{ fontWeight: 700, fontSize: '0.85rem' }}>Street / Road / Lane *</label>
                <input
                  type="text"
                  placeholder="e.g. Ring Road, MG Road"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              <div>
                <label className="form-label" style={{ fontWeight: 700, fontSize: '0.85rem' }}>Area / Locality in Indore *</label>
                <input
                  type="text"
                  placeholder="e.g. Vijay Nagar, Palasia, Rajwada, Rau"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              <div>
                <label className="form-label" style={{ fontWeight: 700, fontSize: '0.85rem' }}>Landmark (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Near C21 Mall"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  className="form-input"
                />
              </div>

              <div>
                <label className="form-label" style={{ fontWeight: 700, fontSize: '0.85rem' }}>City *</label>
                <input
                  type="text"
                  placeholder="Indore"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              <div>
                <label className="form-label" style={{ fontWeight: 700, fontSize: '0.85rem' }}>6-Digit PIN Code *</label>
                <input
                  type="text"
                  placeholder="452001"
                  value={pincode}
                  onChange={(e) => handlePincodeChange(e.target.value)}
                  className="form-input"
                  maxLength={6}
                  required
                />
              </div>
            </div>

            {/* Address Confirmation Box */}
            <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', marginTop: '1.25rem', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                Confirmed Service Address:
              </div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                {fullAddressObject.addressLine1 || 'Please enter address above'}, {fullAddressObject.city} - {fullAddressObject.pincode}
              </div>
            </div>

            {/* INDORE AVAILABILITY VALIDATION CARD */}
            {!indoreCheck.isIndore ? (
              <div
                style={{
                  backgroundColor: '#fffbeb',
                  border: '1.5px solid #fde68a',
                  padding: '1.5rem',
                  marginTop: '1.25rem',
                  textAlign: 'center',
                  borderRadius: '16px',
                }}
              >
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    backgroundColor: '#fef3c7',
                    color: '#d97706',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 0.75rem',
                  }}
                >
                  <MapPin size={24} />
                </div>
                <h4 style={{ fontWeight: 800, color: '#92400e', marginBottom: '0.5rem', fontSize: '1.1rem' }}>
                  Service Not Available in Your Area
                </h4>
                <p style={{ color: '#78350f', fontSize: '0.95rem', lineHeight: '1.6', maxWidth: '620px', margin: '0 auto' }}>
                  {INDORE_UNAVAILABLE_MESSAGE}
                </p>
              </div>
            ) : (
              <div
                style={{
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  color: '#166534',
                  padding: '0.75rem 1rem',
                  borderRadius: '12px',
                  marginTop: '1.25rem',
                  fontSize: '0.875rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <CheckCircle2 size={18} />
                <span>✓ Service is available in Indore! Proceed to select your nearby laboratory.</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.75rem' }}>
              <button
                type="button"
                disabled={!indoreCheck.isIndore || !houseNumber.trim() || !area.trim()}
                onClick={() => goToStep(3)}
                className="btn btn-primary btn-lg"
                style={{ fontWeight: 800, padding: '0.75rem 2rem' }}
              >
                {isLabCategory ? 'Continue to Select Laboratory (Step 3) →' : 'Continue to Schedule (Step 3) →'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          STEP 3: SELECT LABORATORY (AFTER TESTS) & COLLECTION SLOT
          ========================================================================= */}
      {step === 3 && (
        <div>
          {isLabCategory ? (
            <div>
              {/* Selected Tests Pill Summary Bar */}
              <div style={{ backgroundColor: '#f0f9ff', padding: '1rem 1.25rem', borderRadius: '16px', border: '1px solid #bae6fd', marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0369a1' }}>
                    Selected Blood Tests ({selectedTests.length})
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                    {selectedTests.map((t) => (
                      <span key={t._id} style={{ fontSize: '0.75rem', backgroundColor: 'white', color: '#0f172a', fontWeight: 700, padding: '0.2rem 0.6rem', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                        {t.name} (₹{t.basePrice})
                      </span>
                    ))}
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Tests Subtotal:</span>
                  <div style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--primary)' }}>
                    ₹{testsSubtotal}
                  </div>
                </div>
              </div>

              {/* Lab Switch Notice */}
              {labSwitchNotice && (
                <div style={{ backgroundColor: '#dcfce7', border: '1px solid #86efac', color: '#166534', padding: '0.75rem 1rem', borderRadius: '12px', marginBottom: '1.25rem', fontWeight: 700, fontSize: '0.875rem' }}>
                  {labSwitchNotice}
                </div>
              )}

              {/* Diagnostic Discovery Toolbar */}
              <div style={{ backgroundColor: 'white', padding: '1.25rem', borderRadius: '16px', border: '1px solid #e2e8f0', marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div>
                    <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                      Verified Diagnostic Laboratories in Indore
                    </h3>
                    <p style={{ color: '#64748b', fontSize: '0.825rem', margin: '0.2rem 0 0' }}>
                      Showing laboratories that offer all {selectedTests.length} selected tests
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <select
                      value={labSort}
                      onChange={(e) => setLabSort(e.target.value as any)}
                      className="form-input"
                      style={{ height: '36px', fontSize: '0.85rem', padding: '0.2rem 0.5rem' }}
                    >
                      <option value="nearest">Nearest First</option>
                      <option value="rating">Highest Rated</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => setNearbyOnly(!nearbyOnly)}
                      className={`btn btn-sm ${nearbyOnly ? 'btn-primary' : 'btn-outline'}`}
                      style={{ height: '36px', fontSize: '0.8rem', fontWeight: 700 }}
                    >
                      {nearbyOnly ? 'Within 5 KM (Nearby)' : 'All Indore (Beyond 5 KM)'}
                    </button>
                  </div>
                </div>

                {/* Prominent Search Bar */}
                <div style={{ position: 'relative' }}>
                  <Search size={16} style={{ position: 'absolute', left: '10px', top: '10px', color: '#94a3b8' }} />
                  <input
                    type="text"
                    placeholder="Search laboratories by name or area (e.g. Rau, Palasia, Vijay Nagar)..."
                    value={labSearchQuery}
                    onChange={(e) => setLabSearchQuery(e.target.value)}
                    className="form-input"
                    style={{ paddingLeft: '2rem', height: '38px', fontSize: '0.875rem' }}
                  />
                </div>
              </div>

              {/* Laboratories List */}
              {loadingLabs ? (
                <div className="card" style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
                  Finding verified laboratories in Indore offering your selected tests...
                </div>
              ) : labs.length === 0 ? (
                <div className="card" style={{ padding: '3rem', textAlign: 'center', color: '#64748b', borderRadius: '16px' }}>
                  <MapPin size={32} style={{ color: '#94a3b8', margin: '0 auto 0.5rem' }} />
                  <h4 style={{ fontWeight: 800, color: '#0f172a' }}>No Laboratories Found</h4>
                  <p style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>
                    No nearby laboratory within 5 KM offers all selected tests. Try searching by area (e.g. "Rau", "Palasia") or switch to "All Indore".
                  </p>
                  <button
                    type="button"
                    onClick={() => setNearbyOnly(false)}
                    className="btn btn-outline btn-sm"
                    style={{ marginTop: '0.75rem', fontWeight: 800 }}
                  >
                    View All Indore Laboratories
                  </button>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
                  {labs.map((l) => {
                    const isSelected = selectedLab?._id === l._id;
                    return (
                      <div
                        key={l._id}
                        onClick={() => handleSelectLab(l)}
                        className="card card-hover"
                        style={{
                          borderRadius: '16px',
                          border: isSelected ? '2.5px solid var(--primary)' : '1px solid #e2e8f0',
                          backgroundColor: isSelected ? '#f0f9ff' : 'white',
                          cursor: 'pointer',
                          padding: '1.25rem',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          boxShadow: isSelected ? '0 4px 14px rgba(2, 132, 199, 0.15)' : 'none',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.4rem' }}>
                            <h4 style={{ fontWeight: 800, fontSize: '1.05rem', color: '#0f172a', margin: 0 }}>
                              {l.labName}
                            </h4>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', color: '#16a34a', fontSize: '0.75rem', fontWeight: 800, backgroundColor: '#dcfce7', padding: '0.15rem 0.4rem', borderRadius: '6px' }}>
                              <CheckCircle2 size={12} /> Verified
                            </span>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.6rem', fontSize: '0.8rem', color: '#64748b' }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', color: '#d97706', fontWeight: 700 }}>
                              <Star size={13} fill="#d97706" /> {l.rating ? Number(l.rating).toFixed(1) : '4.8'} ({l.reviewCount || 15})
                            </span>
                            {l.formattedDistance && (
                              <span style={{ color: '#0369a1', fontWeight: 700 }}>
                                📍 {l.formattedDistance}
                              </span>
                            )}
                          </div>

                          <p style={{ fontSize: '0.8rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.3rem', marginBottom: '0.75rem' }}>
                            <MapPin size={13} /> {l.addressLine1}, {l.city}
                          </p>

                          <div style={{ backgroundColor: '#dcfce7', padding: '0.4rem 0.6rem', borderRadius: '6px', fontSize: '0.75rem', color: '#166534', fontWeight: 700, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Check size={14} /> All {selectedTests.length} selected tests available
                          </div>

                          <div style={{ backgroundColor: '#f8fafc', padding: '0.5rem 0.75rem', borderRadius: '8px', fontSize: '0.75rem', color: '#0369a1', fontWeight: 700, marginBottom: '0.75rem', border: '1px dashed #cbd5e1' }}>
                            Home Collection: {testsSubtotal > 350 ? 'FREE (Orders > ₹350)' : `₹${l.visitingChargeAmount !== undefined ? l.visitingChargeAmount : 50}`}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectLab(l);
                          }}
                          className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-outline'}`}
                          style={{ width: '100%', justifyContent: 'center', fontWeight: 800, marginTop: '0.5rem' }}
                        >
                          {isSelected ? '✓ Selected Laboratory' : 'Select This Laboratory'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Sample Collection Schedule */}
              <div className="card" style={{ padding: '1.5rem', borderRadius: '16px', marginBottom: '1.5rem' }}>
                <h4 style={{ fontWeight: 800, fontSize: '1.05rem', color: '#0f172a', marginBottom: '0.75rem' }}>
                  Sample Collection Date &amp; 1-Hour Time Slot
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 700 }}>Collection Date *</label>
                    <input
                      type="date"
                      value={bookingDate}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setBookingDate(e.target.value)}
                      className="form-input"
                      required
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 700 }}>Time Slot *</label>
                    <select
                      value={selectedSlot.startTime}
                      onChange={(e) => {
                        const found = DEFAULT_SLOTS.find((s) => s.startTime === e.target.value);
                        if (found) setSelectedSlot(found);
                      }}
                      className="form-input"
                    >
                      {DEFAULT_SLOTS.map((slot) => (
                        <option key={slot.startTime} value={slot.startTime}>
                          {slot.startTime} - {slot.endTime} {slot.startTime < '11:00' ? '(Fasting Recommended)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div style={{ marginTop: '1rem' }}>
                  <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 700 }}>Special Instructions / Patient Notes (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Please call on arrival / Patient requires gentle draw"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="form-input"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.75rem' }}>
                <button
                  type="button"
                  disabled={!selectedLab}
                  onClick={() => {
                    if (!bookingDate) {
                      const msg = 'Please select a sample collection date.';
                      setErrorMsg(msg);
                      showValidationAlert([msg]);
                      return;
                    }
                    setErrorMsg('');
                    goToStep(4);
                  }}
                  className="btn btn-primary btn-lg"
                  style={{ fontWeight: 800, padding: '0.75rem 2rem' }}
                >
                  Review Consolidated Booking (Step 4) →
                </button>
              </div>
            </div>
          ) : (
            /* NON-LAB (Physio / OT / Elder Care) Step 3 */
            <div className="card" style={{ padding: '1.75rem', borderRadius: '20px', marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '1.25rem' }}>
                Select Care Plan &amp; Schedule
              </h3>

              {/* Care Plan Cards */}
              <div style={{ marginBottom: '1.75rem' }}>
                <label className="form-label" style={{ fontWeight: 800, fontSize: '0.9rem', marginBottom: '0.6rem', display: 'block' }}>
                  1. Care Plan Duration
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                  <div
                    onClick={() => setBookingPlan('SINGLE')}
                    style={{
                      border: bookingPlan === 'SINGLE' ? '2.5px solid var(--primary)' : '1px solid #cbd5e1',
                      borderRadius: '14px',
                      padding: '1rem',
                      cursor: 'pointer',
                      backgroundColor: bookingPlan === 'SINGLE' ? '#f0f9ff' : 'white',
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>Single Visit</div>
                    <div style={{ fontSize: '1.3rem', fontWeight: 900, color: 'var(--primary)', margin: '0.25rem 0' }}>
                      ₹{selectedService?.basePrice || 450}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Standard 1 Scheduled Session</div>
                  </div>

                  <div
                    onClick={() => setBookingPlan('WEEKLY')}
                    style={{
                      border: bookingPlan === 'WEEKLY' ? '2.5px solid var(--primary)' : '1px solid #cbd5e1',
                      borderRadius: '14px',
                      padding: '1rem',
                      cursor: 'pointer',
                      backgroundColor: bookingPlan === 'WEEKLY' ? '#f0f9ff' : 'white',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>Weekly Plan</span>
                      <span style={{ fontSize: '0.7rem', backgroundColor: '#dcfce7', color: '#166534', fontWeight: 800, padding: '0.1rem 0.4rem', borderRadius: '4px' }}>
                        Discounted
                      </span>
                    </div>
                    <div style={{ fontSize: '1.3rem', fontWeight: 900, color: 'var(--primary)', margin: '0.25rem 0' }}>
                      ₹{selectedCategory?.slug?.includes('physio') ? 440 : 540} <span style={{ fontSize: '0.75rem', color: '#64748b' }}>/ visit</span>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>5 Scheduled Visits Package</div>
                  </div>

                  <div
                    onClick={() => setBookingPlan('MONTHLY')}
                    style={{
                      border: bookingPlan === 'MONTHLY' ? '2.5px solid var(--primary)' : '1px solid #cbd5e1',
                      borderRadius: '14px',
                      padding: '1rem',
                      cursor: 'pointer',
                      backgroundColor: bookingPlan === 'MONTHLY' ? '#f0f9ff' : 'white',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>Monthly Plan</span>
                      <span style={{ fontSize: '0.7rem', backgroundColor: '#fef3c7', color: '#92400e', fontWeight: 800, padding: '0.1rem 0.4rem', borderRadius: '4px' }}>
                        Best Value
                      </span>
                    </div>
                    <div style={{ fontSize: '1.3rem', fontWeight: 900, color: 'var(--primary)', margin: '0.25rem 0' }}>
                      ₹{selectedCategory?.slug?.includes('physio') ? 430 : 530} <span style={{ fontSize: '0.75rem', color: '#64748b' }}>/ visit</span>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>20 Scheduled Visits Package</div>
                  </div>
                </div>
              </div>

              {/* Specialist Preference */}
              <div style={{ marginBottom: '1.75rem' }}>
                <label className="form-label" style={{ fontWeight: 800, fontSize: '0.9rem', marginBottom: '0.6rem', display: 'block' }}>
                  2. Specialist Assignment
                </label>
                <div
                  onClick={() => setSelectedProviderId('')}
                  style={{
                    border: !selectedProviderId ? '2.5px solid var(--primary)' : '1px solid #cbd5e1',
                    borderRadius: '14px',
                    padding: '1rem',
                    cursor: 'pointer',
                    backgroundColor: !selectedProviderId ? '#f0f9ff' : 'white',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                  }}
                >
                  <div style={{ width: '38px', height: '38px', borderRadius: '50%', backgroundColor: '#e0f2fe', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <ShieldCheck size={20} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>
                      Any Available Verified Specialist (Auto-Match)
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      Fastest arrival • Automatically matches verified nearby specialists in Indore.
                    </div>
                  </div>
                </div>
              </div>

              {/* Appointment Date & Slot */}
              <div style={{ marginBottom: '1.5rem' }}>
                <label className="form-label" style={{ fontWeight: 800, fontSize: '0.9rem', marginBottom: '0.6rem', display: 'block' }}>
                  3. Appointment Date &amp; Slot
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                  <div>
                    <input
                      type="date"
                      value={bookingDate}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setBookingDate(e.target.value)}
                      className="form-input"
                      required
                    />
                  </div>
                  <div>
                    <select
                      value={selectedSlot.startTime}
                      onChange={(e) => {
                        const found = DEFAULT_SLOTS.find((s) => s.startTime === e.target.value);
                        if (found) setSelectedSlot(found);
                      }}
                      className="form-input"
                    >
                      {DEFAULT_SLOTS.map((slot) => (
                        <option key={slot.startTime} value={slot.startTime}>
                          {slot.startTime} - {slot.endTime}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.75rem' }}>
                <button
                  type="button"
                  onClick={() => {
                    if (!bookingDate) {
                      const msg = 'Please select an appointment date.';
                      setErrorMsg(msg);
                      showValidationAlert([msg]);
                      return;
                    }
                    setErrorMsg('');
                    goToStep(4);
                  }}
                  className="btn btn-primary btn-lg"
                  style={{ fontWeight: 800, padding: '0.75rem 2rem' }}
                >
                  Review Booking (Step 4) →
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          STEP 4: REVIEW & CONFIRM
          ========================================================================= */}
      {step === 4 && (
        <form onSubmit={handleConfirmBooking}>
          <div className="card" style={{ padding: '1.75rem', borderRadius: '20px', marginBottom: '1.5rem' }}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '1.25rem' }}>
              Review Booking Summary
            </h3>

            {/* Diagnostic / Service Summary */}
            <div style={{ backgroundColor: '#f8fafc', padding: '1.25rem', borderRadius: '14px', border: '1px solid #e2e8f0', marginBottom: '1.25rem' }}>
              <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#0f172a', marginBottom: '0.25rem' }}>
                {isLabCategory ? selectedLab?.labName : selectedService?.name}
              </div>
              <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
                {isLabCategory
                  ? `Consolidated Home Sample Collection for ${selectedTests.length} tests`
                  : `${bookingPlan} Care Plan (${pricingSummary.visitCount} visits)`}
              </div>
              <div style={{ fontSize: '0.85rem', color: '#0369a1', fontWeight: 700, marginTop: '0.5rem' }}>
                📅 Scheduled: {bookingDate} ({selectedSlot.startTime} - {selectedSlot.endTime})
              </div>
              <div style={{ fontSize: '0.85rem', color: '#475569', marginTop: '0.25rem' }}>
                📍 Service Address: {fullAddressObject.addressLine1}, {fullAddressObject.city} ({fullAddressObject.pincode})
              </div>
            </div>

            {/* Itemized Tests List */}
            {isLabCategory && (
              <div style={{ marginBottom: '1.25rem' }}>
                <h4 style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0f172a', marginBottom: '0.5rem' }}>
                  Included Tests ({selectedTests.length})
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {selectedTests.map((t) => (
                    <div
                      key={t._id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '0.65rem 0.9rem',
                        backgroundColor: 'white',
                        border: '1px solid #e2e8f0',
                        borderRadius: '8px',
                        fontSize: '0.875rem',
                      }}
                    >
                      <span style={{ fontWeight: 700, color: '#1e293b' }}>{t.name}</span>
                      <strong style={{ color: 'var(--primary)' }}>₹{t.basePrice}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Price Breakdown */}
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '14px', padding: '1.25rem', marginBottom: '1.5rem' }}>
              <h4 style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0f172a', marginBottom: '0.75rem' }}>
                Itemized Price Breakdown
              </h4>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                <span style={{ color: '#64748b' }}>Tests / Service Subtotal:</span>
                <span style={{ fontWeight: 700 }}>₹{pricingSummary.subtotal}</span>
              </div>

              {isLabCategory && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                  <div>
                    <span style={{ color: '#64748b' }}>Home Visiting Charges:</span>
                    <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                      (FREE for orders strictly above ₹350 across Indore)
                    </div>
                  </div>
                  <span style={{ fontWeight: 800, color: pricingSummary.isFreeVisit ? '#16a34a' : '#0f172a' }}>
                    {pricingSummary.isFreeVisit ? 'FREE (₹0)' : `₹${pricingSummary.visitingCharge}`}
                  </span>
                </div>
              )}

              {pricingSummary.discountStr && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem', color: '#16a34a' }}>
                  <span style={{ fontWeight: 700 }}>Package Discount Applied:</span>
                  <span style={{ fontWeight: 800 }}>{pricingSummary.discountStr}</span>
                </div>
              )}

              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem', marginTop: '0.75rem', display: 'flex', justifyContent: 'space-between', fontSize: '1.15rem', fontWeight: 900 }}>
                <span>Total Amount Payable:</span>
                <span style={{ color: 'var(--primary)' }}>₹{pricingSummary.total}</span>
              </div>
            </div>

            {/* Post-Service Payment Assurance Notice */}
            <div
              style={{
                backgroundColor: '#f0fdf4',
                border: '1.5px solid #bbf7d0',
                color: '#166534',
                padding: '1rem 1.25rem',
                borderRadius: '14px',
                marginBottom: '1rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
              }}
            >
              <ShieldCheck size={24} style={{ flexShrink: 0 }} />
              <div>
                <strong style={{ display: 'block', fontSize: '0.95rem', marginBottom: '0.2rem' }}>
                  Payment is collected only after service completion.
                </strong>
                <span style={{ fontSize: '0.85rem', color: '#15803d' }}>
                  No upfront advance payment required. You verify the specialist arrival and pay safely once your appointment or sample collection is completed.
                </span>
              </div>
            </div>

            {/* Patient Cancellation & Refund Policy Strip */}
            <div
              data-testid="booking-wizard-policy-strip"
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                color: '#1e293b',
                padding: '0.95rem 1.15rem',
                borderRadius: '14px',
                marginBottom: '1.5rem',
                fontSize: '0.82rem',
                lineHeight: 1.55,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.45rem' }}>
                <strong style={{ color: '#0369a1', fontSize: '0.86rem' }}>
                  Vitlojas Cancellation &amp; Refund Policy
                </strong>
                <button
                  type="button"
                  onClick={() => navigate('/customer/policies')}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    color: '#0284c7',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                  }}
                >
                  Read All Patient Policies →
                </button>
              </div>
              <ul style={{ margin: 0, paddingLeft: '1.1rem', color: '#475569' }}>
                <li><strong>Free Cancellation (₹0):</strong> Cancel anytime before a healthcare provider accepts your booking.</li>
                <li><strong>After Acceptance:</strong> Applicable charges &amp; refund eligibility are clearly shown before cancellation, up until the provider arrives at your location.</li>
                <li><strong>Non-Arrival Protection:</strong> Normal cancellation locks once the provider arrives or starts service, but you can always raise a complaint &amp; request a refund if the provider does not arrive.</li>
              </ul>
            </div>

            {errorMsg && (
              <div
                role="alert"
                style={{
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#991b1b',
                  padding: '0.9rem 1rem',
                  borderRadius: '12px',
                  marginBottom: '1rem',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.65rem',
                  fontSize: '0.88rem',
                  fontWeight: 600,
                }}
              >
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary btn-lg"
              style={{
                width: '100%',
                justifyContent: 'center',
                fontWeight: 900,
                fontSize: '1.1rem',
                padding: '0.9rem',
                boxShadow: '0 4px 14px rgba(2, 132, 199, 0.35)',
              }}
            >
              {submitting ? 'Confirming Consolidated Booking...' : '✓ CONFIRM BOOKING'}
            </button>
          </div>
        </form>
      )}

      {/* Auth Modal if guest clicks submit */}
      {showAuthModal && (
        <div className="modal-overlay" onClick={() => setShowAuthModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '400px', textAlign: 'center', padding: '2rem', borderRadius: '20px' }}>
            <div style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#e0f2fe', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
              <Lock size={26} />
            </div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '0.5rem' }}>Login Required</h3>
            <p style={{ color: '#64748b', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
              Please login or create an account to place and track your healthcare booking.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => navigate('/auth/login?redirect=/book')}
                className="btn btn-primary btn-lg"
                style={{ width: '100%', justifyContent: 'center', fontWeight: 800 }}
              >
                <LogIn size={18} /> Login
              </button>
              <button
                type="button"
                onClick={() => navigate('/auth/register?redirect=/book')}
                className="btn btn-outline btn-lg"
                style={{ width: '100%', justifyContent: 'center', fontWeight: 700 }}
              >
                Create Account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
