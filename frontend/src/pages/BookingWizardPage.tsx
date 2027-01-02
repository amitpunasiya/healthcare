import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useParams, useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  ServiceCategory,
  Service,
  ProviderProfile,
} from '../types';
import { formatCategoryName } from '../utils/nameUtils';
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
import {
  BookingStep,
  buildBookingStepUrl,
  canNavigateToBookingStep,
  createWebBackGuard,
  parseBookingStepFromSearch,
  resolveWebBackAction,
} from '../utils/bookingBackNavigation';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  SkeletonCard,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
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
  const toast = useToast();

  const [step, setStep] = useState<number>(1);
  const stepRef = useRef<number>(1);
  const backGuardRef = useRef(createWebBackGuard(220));
  const step2FormRef = useRef<HTMLDivElement>(null);
  const step3FormRef = useRef<HTMLDivElement>(null);

  const queryCategoryParam = searchParams.get('category') || '';
  const queryServiceId = readBookingTargetServiceId(undefined, location.search);
  const targetServiceId = readBookingTargetServiceId(paramServiceId, location.search);
  const lastAppliedRouteKeyRef = useRef<string | null>(null);

  // Core Data
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [labs, setLabs] = useState<any[]>([]);
  const [, setProviders] = useState<ProviderProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [bookingSuccessData, setBookingSuccessData] = useState<any>(null);

  // Step 1 State
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory | null>(null);
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [serviceSearch, setServiceSearch] = useState('');

  // Selected Blood Tests Cart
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
  const [locStatus, setLocStatus] = useState<{ text: string; tone: 'info' | 'danger' } | null>(null);
  const [step2Errors, setStep2Errors] = useState<Record<string, string>>({});

  // Step 3 State
  const [selectedLab, setSelectedLab] = useState<any | null>(null);
  const [labSearchQuery, setLabSearchQuery] = useState('');
  const [labSort, setLabSort] = useState<'nearest' | 'rating'>('nearest');
  const [nearbyOnly, setNearbyOnly] = useState<boolean>(true);
  const [loadingLabs, setLoadingLabs] = useState(false);

  // Non-lab Plan & Provider
  const [bookingPlan, setBookingPlan] = useState<'SINGLE' | 'WEEKLY' | 'MONTHLY'>('SINGLE');
  const [planScheduleType] = useState<'WEEKDAYS' | 'ALL_DAYS'>('WEEKDAYS');
  const [selectedProviderId, setSelectedProviderId] = useState<string>('');
  const [bookingFor] = useState<'SELF' | 'SOMEONE_ELSE'>('SELF');
  const [patientType] = useState<'MALE' | 'FEMALE' | 'CHILD'>('MALE');
  const [preferredProviderGender] = useState<'MALE' | 'FEMALE' | 'NO_PREFERENCE'>('NO_PREFERENCE');
  const [bookingDate, setBookingDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [selectedSlot, setSelectedSlot] = useState<{ startTime: string; endTime: string }>(DEFAULT_SLOTS[1]);
  const [notes, setNotes] = useState('');
  const [step3DateError, setStep3DateError] = useState('');
  const [showAuthModal, setShowAuthModal] = useState(false);

  const isLabCategory = useMemo(() => {
    return isLabCategoryLike(selectedCategory);
  }, [selectedCategory]);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [{ categories: verifiedCategories, services: verifiedServices }, pRes] = await Promise.all([
        fetchVerifiedCatalog(),
        api.get('/providers').catch(() => ({ data: { providers: [] } })),
      ]);

      const deduplicated = deduplicateCategories(verifiedCategories);
      setCategories(deduplicated.length > 0 ? deduplicated : DEFAULT_CATEGORIES);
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
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (categories.length === 0) return;
    const routeKey = `${paramServiceId || ''}|${queryServiceId}|${queryCategoryParam}`;
    const needsSync = !selectedCategory || lastAppliedRouteKeyRef.current !== routeKey;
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

  const testsSubtotal = useMemo(() => {
    return selectedTests.reduce((sum, t) => sum + (Number(t.basePrice) || 0), 0);
  }, [selectedTests]);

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

  const indoreCheck = useMemo(() => {
    return validateIndoreLocation(fullAddressObject, userCoords?.latitude, userCoords?.longitude);
  }, [fullAddressObject, userCoords]);

  const handleUseCurrentLocation = () => {
    setLocStatus(null);
    if (!navigator.geolocation) {
      setLocStatus({ text: 'Geolocation is not supported by your browser.', tone: 'danger' });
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
          setStep2Errors({});
          setLocStatus({ text: 'Location detected via GPS.', tone: 'info' });
        } catch {
          setLocStatus({ text: 'GPS coordinates captured. Review your address fields below.', tone: 'info' });
        } finally {
          setLocLoading(false);
        }
      },
      () => {
        setLocLoading(false);
        setLocStatus({ text: 'Location access denied or unavailable. Enter your Indore address manually.', tone: 'danger' });
      }
    );
  };

  const handlePincodeChange = async (val: string) => {
    const clean = val.replace(/\D/g, '').slice(0, 6);
    setPincode(clean);
    if (step2Errors.pincode && clean.length === 6) {
      setStep2Errors((prev) => {
        const next = { ...prev };
        delete next.pincode;
        return next;
      });
    }
    if (clean.length === 6) {
      try {
        const res = await lookupIndianPincode(clean);
        if (res.success) {
          setCity(res.city || 'Indore');
          setDistrict(res.district || 'Indore');
          setState(res.state || 'Madhya Pradesh');
        }
      } catch {
        // ignore lookup failure
      }
    }
  };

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

      if (nearbyOnly && !labSearchQuery.trim()) {
        params.nearbyOnly = 'true';
        params.radius = 5.0;
      }

      const res = await api.get('/labs', { params });
      if (res.data?.success && Array.isArray(res.data.labs)) {
        setLabs(res.data.labs);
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
      void fetchEligibleLabs();
    }
  }, [step, isLabCategory, fetchEligibleLabs]);

  const handleSelectLab = (lab: any) => {
    if (selectedLab && selectedLab._id !== lab._id) {
      toast.info(`Switched to "${lab.labName}". All ${selectedTests.length} selected tests are available here.`);
    }
    setSelectedLab(lab);
  };

  // Care plan unit pricing aligned across Step 3 and Step 4
  const nonLabUnitRates = useMemo(() => {
    const baseP = selectedService?.basePrice || 450;
    const isPhysio = (selectedCategory?.slug || '').includes('physio');
    const isOT = (selectedCategory?.slug || '').includes('occupational');
    const isElder = (selectedCategory?.slug || '').includes('elder');

    return {
      single: isPhysio ? 450 : isOT ? 550 : baseP,
      weekly: isPhysio ? 440 : isOT ? 540 : Math.round(baseP * 0.95),
      monthly: isPhysio ? 430 : isOT ? 530 : Math.round(baseP * 0.92),
      isElder,
    };
  }, [selectedService, selectedCategory]);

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

    let visitCount = 1;
    let pricePerVisit = nonLabUnitRates.single;
    let discountStr = '';

    if (bookingPlan === 'SINGLE') {
      visitCount = 1;
      pricePerVisit = nonLabUnitRates.single;
    } else if (bookingPlan === 'WEEKLY') {
      visitCount = planScheduleType === 'WEEKDAYS' ? 5 : 7;
      pricePerVisit = nonLabUnitRates.weekly;
      discountStr = nonLabUnitRates.isElder ? '5% OFF' : '₹10 OFF/visit';
    } else if (bookingPlan === 'MONTHLY') {
      visitCount = planScheduleType === 'WEEKDAYS' ? 20 : 28;
      pricePerVisit = nonLabUnitRates.monthly;
      discountStr = nonLabUnitRates.isElder ? '8% OFF' : '₹20 OFF/visit';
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
  }, [isLabCategory, testsSubtotal, selectedLab, selectedTests, bookingPlan, planScheduleType, selectedService, nonLabUnitRates]);

  const hasStep1Selection = isLabCategory ? selectedTests.length > 0 : Boolean(selectedService?._id);
  const hasValidLocation = indoreCheck.isIndore && Boolean(houseNumber.trim()) && Boolean(area.trim());
  const hasSelectedLab = !isLabCategory || Boolean(selectedLab);

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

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

  useEffect(() => {
    if (!bookingSuccessData) return;
    if (parseBookingStepFromSearch(location.search) > 1) {
      const cleanUrl = buildBookingStepUrl(location.pathname, location.search, 1);
      navigate(cleanUrl, { replace: true });
    }
  }, [bookingSuccessData, location.pathname, location.search, navigate]);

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

  const validateStep2Field = (field: 'houseNumber' | 'street' | 'area' | 'city' | 'pincode', val: string): string => {
    if (field === 'houseNumber' && !val.trim()) return 'Enter house, flat, or building number.';
    if (field === 'street' && !val.trim()) return 'Enter street or lane name.';
    if (field === 'area' && !val.trim()) return 'Enter your Indore locality / area.';
    if (field === 'city' && !val.trim()) return 'Enter city name.';
    if (field === 'pincode') {
      if (!val.trim()) return 'Enter a 6-digit PIN code.';
      if (!/^\d{6}$/.test(val.trim())) return 'PIN code must be 6 digits.';
    }
    return '';
  };

  const handleStep2Blur = (field: 'houseNumber' | 'street' | 'area' | 'city' | 'pincode', val: string) => {
    const err = validateStep2Field(field, val);
    setStep2Errors((prev) => {
      if (!err && !prev[field]) return prev;
      const next = { ...prev };
      if (err) next[field] = err;
      else delete next[field];
      return next;
    });
  };

  const handleContinueFromStep2 = () => {
    setErrorMsg('');
    const nextErrors: Record<string, string> = {};
    const eHouse = validateStep2Field('houseNumber', houseNumber);
    if (eHouse) nextErrors.houseNumber = eHouse;
    const eStreet = validateStep2Field('street', street);
    if (eStreet) nextErrors.street = eStreet;
    const eArea = validateStep2Field('area', area);
    if (eArea) nextErrors.area = eArea;
    const eCity = validateStep2Field('city', city);
    if (eCity) nextErrors.city = eCity;
    const ePin = validateStep2Field('pincode', pincode);
    if (ePin) nextErrors.pincode = ePin;

    setStep2Errors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setErrorMsg('Please fill in all required Indore address fields below.');
      window.setTimeout(() => {
        focusFirstInvalidField(step2FormRef.current, ['houseNumber', 'street', 'area', 'city', 'pincode']);
      }, 0);
      return;
    }

    if (!indoreCheck.isIndore) {
      setErrorMsg(INDORE_UNAVAILABLE_MESSAGE);
      window.setTimeout(() => {
        focusFirstInvalidField(step2FormRef.current, ['city', 'pincode']);
      }, 0);
      return;
    }

    goToStep(3);
  };

  const handleContinueFromStep3 = () => {
    setErrorMsg('');
    if (isLabCategory && !selectedLab) {
      const msg = 'Please select a verified diagnostic laboratory.';
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }
    if (!bookingDate.trim()) {
      const msg = isLabCategory ? 'Please select a sample collection date.' : 'Please select an appointment date.';
      setStep3DateError(msg);
      setErrorMsg(msg);
      window.setTimeout(() => {
        focusFirstInvalidField(step3FormRef.current, ['bookingDate']);
      }, 0);
      return;
    }
    setStep3DateError('');
    goToStep(4);
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setShowAuthModal(true);
      return;
    }

    if (!indoreCheck.isIndore) {
      setErrorMsg(INDORE_UNAVAILABLE_MESSAGE);
      return;
    }

    if (!bookingDate) {
      setErrorMsg('Please select an appointment date before confirming your booking.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      if (isLabCategory) {
        if (!selectedLab) {
          setErrorMsg('Please select a diagnostic laboratory.');
          setSubmitting(false);
          return;
        }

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
            toast.success('Consolidated sample collection booked!');
            setBookingSuccessData({
              booking: checkoutRes.data.booking,
              isLab: true,
              labName: selectedLab.labName,
              testCount: selectedTests.length,
            });
          } else {
            setErrorMsg(checkoutRes.data?.message || 'Unable to confirm booking. Please verify your details.');
          }
        } else {
          setErrorMsg(batchRes.data?.message || 'Unable to prepare your test cart. Please try again.');
        }
      } else {
        if (!selectedService?._id) {
          setErrorMsg('Please select a service first before confirming your booking.');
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
          toast.success('Booking request submitted!');
          setBookingSuccessData({
            booking: res.data.booking,
            isLab: false,
          });
        } else {
          setErrorMsg(res.data?.message || 'Unable to place booking request. Please check details and try again.');
        }
      }
    } catch (err: any) {
      const msg =
        err.response?.data?.outsideIndore || err.response?.data?.message?.includes('Indore')
          ? INDORE_UNAVAILABLE_MESSAGE
          : err.response?.data?.message || 'Failed to place booking request. Please check details and try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (bookingSuccessData) {
    const { booking, isLab: wasLab, labName, testCount } = bookingSuccessData;
    return (
      <div className="vit-page vit-page--narrow" style={{ maxWidth: '680px' }}>
        <Card
          padding="lg"
          style={{ textAlign: 'center', borderColor: colors.successBorder, backgroundColor: colors.successBg }}
        >
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: radius.full,
              backgroundColor: colors.surface,
              color: colors.success,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: `0 auto ${spacing[4]}`,
            }}
          >
            <CheckCircle2 size={36} strokeWidth={2} aria-hidden="true" />
          </div>
          <h1 className="vit-h1" style={{ color: colors.successText }}>
            {wasLab ? 'Sample Collection Booked' : 'Booking Request Submitted'}
          </h1>
          <p style={{ fontSize: fontSize.sm, color: colors.successText, fontWeight: 700, marginBottom: spacing[6] }}>
            Consolidated Order #{booking.bookingNumber}
          </p>

          <Card padding="md" style={{ textAlign: 'left', marginBottom: spacing[6] }}>
            <h2 style={{ fontWeight: 700, fontSize: fontSize.base, color: colors.text, margin: `0 0 ${spacing[2]} 0` }}>
              {wasLab ? `Sample Collection with ${labName || 'Diagnostic Centre'}` : 'Home Visit Service Request'}
            </h2>
            <p style={{ color: colors.textMuted, fontSize: fontSize.sm, lineHeight: 1.5, margin: `0 0 ${spacing[3]} 0` }}>
              {wasLab
                ? `Your sample collection for ${testCount || selectedTests.length} tests is booked with ${labName} on ${bookingDate} (${selectedSlot.startTime} - ${selectedSlot.endTime}).`
                : 'Your booking request has been broadcast to nearby verified specialists in Indore.'}
            </p>
            <div className="vit-kv-row">
              <span style={{ color: colors.textMuted }}>Total Payable Amount</span>
              <strong style={{ color: colors.primary, fontSize: fontSize.lg }}>
                ₹{booking.pricing?.totalAmount || pricingSummary.total}
              </strong>
            </div>
            <div
              style={{
                marginTop: spacing[2],
                fontSize: fontSize.xs,
                color: colors.successText,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: spacing[1],
              }}
            >
              <ShieldCheck size={14} strokeWidth={2} aria-hidden="true" />
              <span>Payment is collected only after service completion.</span>
            </div>
          </Card>

          <div style={{ display: 'flex', gap: spacing[3], justifyContent: 'center', flexWrap: 'wrap' }}>
            <Button variant="primary" size="lg" onClick={() => navigate('/my-bookings')}>
              Track in My Bookings
            </Button>
            <Button variant="secondary" size="lg" onClick={() => navigate('/')}>
              Return to Home
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const chosenLabel = isLabCategory
    ? selectedTests.length > 0
      ? `${selectedTests.length} Blood ${selectedTests.length === 1 ? 'Test' : 'Tests'}`
      : 'Laboratory Test'
    : selectedService?.name || selectedCategory?.name || 'Select a service';

  const currentPriceLabel = isLabCategory
    ? selectedTests.length > 0
      ? `₹${step >= 3 ? pricingSummary.total : testsSubtotal}`
      : '—'
    : selectedService
    ? `₹${step >= 3 ? pricingSummary.total : selectedService.basePrice}`
    : '—';

  return (
    <div
      className={`vit-page vit-page--narrow ${step === 1 && isLabCategory && selectedTests.length > 0 ? 'vit-page--with-floating-bar' : ''}`}
      style={{ maxWidth: '900px' }}
    >
      {/* Persistent 4-Step Progress Header */}
      <div style={{ marginBottom: spacing[4] }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: spacing[3],
            flexWrap: 'wrap',
            marginBottom: spacing[3],
          }}
        >
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={<ArrowLeft size={16} strokeWidth={2} />}
            onClick={handleGoBack}
          >
            Back
          </Button>
          <div style={{ textAlign: 'right' }}>
            <span className="vit-eyebrow" style={{ marginBottom: 0 }}>
              Step {step} of 4
            </span>
            <h1 className="vit-h2" style={{ margin: 0, fontSize: fontSize.lg }}>
              {step === 1 && (isLabCategory ? 'Select Blood Tests' : 'Select Service')}
              {step === 2 && 'Confirm Service Location in Indore'}
              {step === 3 && (isLabCategory ? 'Select Laboratory & Collection Slot' : 'Care Plan & Schedule')}
              {step === 4 && 'Review & Confirm Booking'}
            </h1>
          </div>
        </div>

        {/* Named 4-Step Progress Stepper */}
        <div
          className="vit-stepper"
          role="progressbar"
          aria-valuenow={step}
          aria-valuemin={1}
          aria-valuemax={4}
          aria-label={`Booking step ${step} of 4`}
        >
          {[
            { num: 1, label: isLabCategory ? 'Tests' : 'Service' },
            { num: 2, label: 'Address' },
            { num: 3, label: isLabCategory ? 'Lab & Slot' : 'Slot & Plan' },
            { num: 4, label: 'Confirm' },
          ].map((item) => {
            const isActive = step === item.num;
            const isDone = step > item.num;
            return (
              <div
                key={item.num}
                className={`vit-stepper__item${isActive ? ' vit-stepper__item--active' : ''}${isDone ? ' vit-stepper__item--done' : ''}`}
              >
                <span className="vit-stepper__dot" aria-hidden="true">
                  {isDone ? <Check size={12} strokeWidth={3} /> : item.num}
                </span>
                <span className="vit-stepper__label">{item.label}</span>
              </div>
            );
          })}
        </div>

        {/* Always-visible Context Summary Strip (Chosen Service, Date/Time, Price) */}
        <div
          style={{
            backgroundColor: colors.surfaceSubtle,
            border: `1px solid ${colors.border}`,
            borderRadius: radius.sm,
            padding: `${spacing[2]} ${spacing[3]}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: spacing[2],
            fontSize: fontSize.xs,
            color: colors.textSecondary,
          }}
        >
          <span>
            <strong>Service:</strong> {chosenLabel}
          </span>
          <span>
            <strong>Schedule:</strong> {bookingDate} • {selectedSlot.startTime}–{selectedSlot.endTime}
          </span>
          <span>
            <strong>Estimate:</strong>{' '}
            <strong style={{ color: colors.primary, fontSize: fontSize.sm }}>{currentPriceLabel}</strong>
          </span>
        </div>
      </div>

      {/* Inline Error Banner */}
      {errorMsg ? (
        <div
          role="alert"
          style={{
            backgroundColor: colors.dangerBg,
            border: `1px solid ${colors.dangerBorder}`,
            color: colors.dangerText,
            padding: spacing[4],
            borderRadius: radius.md,
            marginBottom: spacing[6],
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: spacing[3],
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flex: 1 }}>
            <AlertCircle size={18} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span style={{ fontSize: fontSize.sm, fontWeight: 600 }}>{errorMsg}</span>
          </div>
          {services.length === 0 ? (
            <Button variant="primary" size="sm" onClick={() => void loadCatalog()}>
              Retry
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Loading / Catalog Failure before rendering steps */}
      {loading && categories.length === 0 ? (
        <div className="vit-grid">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      ) : !loading && categories.length === 0 ? (
        <EmptyState
          variant="error"
          title="Unable to load booking catalog"
          description={errorMsg || 'Please retry loading services.'}
          actionLabel="Retry"
          onAction={() => void loadCatalog()}
        />
      ) : null}

      {/* =========================================================================
          STEP 1: SELECT SERVICE OR BLOOD TESTS
         ========================================================================= */}
      {step === 1 && categories.length > 0 ? (
        <div>
          <div style={{ marginBottom: spacing[4] }}>
            <div style={{ fontWeight: 700, fontSize: fontSize.sm, color: colors.text, marginBottom: spacing[2] }}>
              Choose Healthcare Category
            </div>
            <div
              className="vit-book-cat-grid"
              role="group"
              aria-label="Healthcare categories"
            >
              {categories.map((cat) => {
                const isSelected =
                  selectedCategory?._id === cat._id ||
                  (Boolean(selectedCategory?.slug) && selectedCategory?.slug === cat.slug);
                return (
                  <button
                    key={cat._id}
                    type="button"
                    aria-pressed={isSelected}
                    className="vit-book-cat-tile"
                    onClick={() => handleSelectCategory(cat)}
                    style={{
                      border: isSelected ? `2px solid ${colors.primary}` : `1px solid ${colors.border}`,
                      backgroundColor: isSelected ? colors.primaryLight : colors.surface,
                    }}
                  >
                    <div
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: radius.full,
                        backgroundColor: isSelected ? colors.surface : colors.surfaceSubtle,
                        color: isSelected ? colors.primary : colors.textSecondary,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {cat.slug?.includes('physio') ? (
                        <Activity size={20} strokeWidth={2} aria-hidden="true" />
                      ) : cat.slug?.includes('occupational') ? (
                        <HeartHandshake size={20} strokeWidth={2} aria-hidden="true" />
                      ) : cat.slug?.includes('elder') ? (
                        <UserCheck size={20} strokeWidth={2} aria-hidden="true" />
                      ) : (
                        <FlaskConical size={20} strokeWidth={2} aria-hidden="true" />
                      )}
                    </div>
                    <span
                      style={{
                        fontWeight: isSelected ? 800 : 600,
                        fontSize: fontSize.sm,
                        color: isSelected ? colors.primary : colors.text,
                      }}
                    >
                      {cat.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {isLabCategory ? (
            <div>
              {/* Sticky Compact Test Selection Summary & Search */}
              <div
                className="vit-sticky-subbar"
                style={{
                  backgroundColor: colors.surface,
                  padding: `${spacing[2]} ${spacing[3]}`,
                  borderRadius: radius.md,
                  border: selectedTests.length > 0 ? `2px solid ${colors.primary}` : `1px solid ${colors.border}`,
                  boxShadow: 'var(--shadow-sm)',
                  marginBottom: spacing[3],
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: `${spacing[1]} ${spacing[2]}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' }}>
                    <span style={{ fontSize: fontSize.sm, fontWeight: 800, color: colors.text }}>
                      {selectedTests.length} {selectedTests.length === 1 ? 'Test' : 'Tests'} Selected
                    </span>
                    <span style={{ fontSize: fontSize.sm, fontWeight: 800, color: colors.primary }}>
                      ₹{testsSubtotal}
                    </span>
                  </div>
                  <Badge variant={testsSubtotal > 350 ? 'success' : 'warning'}>
                    {testsSubtotal > 350
                      ? 'FREE Collection'
                      : `Collection ₹50 · +₹${351 - testsSubtotal} for FREE`}
                  </Badge>
                </div>

                {selectedTests.length > 0 ? (
                  <div
                    style={{
                      marginTop: spacing[2],
                      paddingTop: spacing[2],
                      borderTop: `1px solid ${colors.border}`,
                      display: 'flex',
                      flexWrap: 'nowrap',
                      gap: spacing[1],
                      overflowX: 'auto',
                      WebkitOverflowScrolling: 'touch',
                      scrollbarWidth: 'thin',
                    }}
                  >
                    {selectedTests.map((t) => (
                      <span
                        key={t._id}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '2px',
                          flexShrink: 0,
                          whiteSpace: 'nowrap',
                          backgroundColor: colors.primaryLight,
                          border: `1px solid ${colors.primaryBorder}`,
                          color: colors.primary,
                          fontSize: fontSize.xs,
                          fontWeight: 700,
                          padding: `1px ${spacing[1]} 1px ${spacing[2]}`,
                          borderRadius: radius.full,
                          lineHeight: 1.4,
                        }}
                      >
                        <span>{t.name} (₹{t.basePrice})</span>
                        <button
                          type="button"
                          aria-label={`Remove ${t.name}`}
                          title={`Remove ${t.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectTest(t);
                          }}
                          style={{
                            border: 'none',
                            background: 'none',
                            color: colors.dangerText,
                            cursor: 'pointer',
                            padding: '2px',
                            display: 'inline-flex',
                            alignItems: 'center',
                          }}
                        >
                          <X size={12} strokeWidth={2.5} aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : null}

                <div className="ui-input-wrap" style={{ marginTop: spacing[2] }}>
                  <span className="ui-input__adornment-left">
                    <Search size={16} strokeWidth={2} aria-hidden="true" />
                  </span>
                  <input
                    type="text"
                    inputMode="search"
                    enterKeyHint="search"
                    aria-label="Search blood tests"
                    placeholder="Search CBC, Thyroid, Sugar, Lipid, Vitamin D..."
                    value={testSearch}
                    onChange={(e) => setTestSearch(e.target.value)}
                    className={`ui-input ui-input--with-left${testSearch ? ' ui-input--with-right' : ''}`}
                    style={{
                      minHeight: '38px',
                      height: '38px',
                      paddingTop: '6px',
                      paddingBottom: '6px',
                      fontSize: fontSize.sm,
                    }}
                  />
                  {testSearch ? (
                    <span className="ui-input__adornment-right">
                      <button
                        type="button"
                        className="ui-icon-btn"
                        aria-label="Clear test search"
                        onClick={() => setTestSearch('')}
                        style={{ minWidth: '32px', minHeight: '32px', padding: '4px' }}
                      >
                        <X size={15} strokeWidth={2} aria-hidden="true" />
                      </button>
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Blood Tests Grid */}
              <div className="vit-grid" style={{ marginBottom: spacing[6] }}>
                {filteredBloodTests.map((test) => {
                  const selected = isTestSelected(test._id);
                  return (
                    <Card
                      key={test._id}
                      padding="md"
                      onClick={() => toggleSelectTest(test)}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: spacing[3],
                        border: selected ? `2px solid ${colors.primary}` : undefined,
                        backgroundColor: selected ? colors.primaryLight : colors.surface,
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing[2], marginBottom: spacing[2] }}>
                          <h3 style={{ fontWeight: 700, fontSize: fontSize.base, color: colors.text, margin: 0 }}>
                            {test.name}
                          </h3>
                          <span
                            aria-hidden="true"
                            style={{
                              width: '22px',
                              height: '22px',
                              borderRadius: radius.xs,
                              border: `2px solid ${selected ? colors.primary : colors.borderStrong}`,
                              backgroundColor: selected ? colors.primary : colors.surface,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: colors.textInverse,
                              flexShrink: 0,
                            }}
                          >
                            {selected ? <Check size={14} strokeWidth={2.5} /> : null}
                          </span>
                        </div>

                        <p style={{ color: colors.textMuted, fontSize: fontSize.xs, lineHeight: 1.45, margin: 0 }}>
                          {test.description || 'Certified pathology blood diagnostic panel.'}
                        </p>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          borderTop: `1px solid ${colors.border}`,
                          paddingTop: spacing[3],
                        }}
                      >
                        <div>
                          <span style={{ fontSize: fontSize.lg, fontWeight: 800, color: colors.primary }}>
                            ₹{test.basePrice}
                          </span>
                          {test.originalPrice && test.originalPrice > test.basePrice ? (
                            <span
                              style={{
                                fontSize: fontSize.xs,
                                color: colors.textMuted,
                                textDecoration: 'line-through',
                                marginLeft: spacing[2],
                              }}
                            >
                              ₹{test.originalPrice}
                            </span>
                          ) : null}
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          variant={selected ? 'secondary' : 'primary'}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectTest(test);
                          }}
                        >
                          {selected ? 'Remove' : 'Add Test'}
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>

              {/* Persistent Floating Selection Cart Bar */}
              {selectedTests.length > 0 ? (
                <div className="vit-floating-bar" role="region" aria-label="Selected blood tests summary">
                  <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], minWidth: 0 }}>
                    <div
                      className="vit-floating-bar__icon"
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: radius.full,
                        backgroundColor: colors.primary,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <ShoppingCart size={18} strokeWidth={2} color={colors.textInverse} aria-hidden="true" />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="vit-floating-bar__title" style={{ fontWeight: 700, fontSize: fontSize.sm, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {selectedTests.length} {selectedTests.length === 1 ? 'Blood Test' : 'Blood Tests'} Selected • ₹{testsSubtotal}
                      </div>
                      <div className="vit-floating-bar__sub" style={{ fontSize: fontSize.xs, color: testsSubtotal > 350 ? '#4ade80' : '#fbbf24', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {testsSubtotal > 350
                          ? 'FREE home collection'
                          : `Add ₹${351 - testsSubtotal} more for FREE`}
                      </div>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    rightIcon={<ArrowRight size={16} strokeWidth={2} />}
                    onClick={() => goToStep(2)}
                  >
                    Continue ({selectedTests.length} Tests)
                  </Button>
                </div>
              ) : null}
            </div>
          ) : (
            /* Non-Lab Categories */
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-end',
                  marginBottom: spacing[4],
                  flexWrap: 'wrap',
                  gap: spacing[3],
                }}
              >
                <h2 className="vit-h2" style={{ margin: 0 }}>
                  Available {selectedCategory?.name} Services
                </h2>
                <div style={{ width: '100%', maxWidth: '300px' }}>
                  <Input
                    label="Search services"
                    type="search"
                    placeholder="Search services..."
                    value={serviceSearch}
                    onChange={(e) => setServiceSearch(e.target.value)}
                    leftAdornment={<Search size={18} strokeWidth={2} aria-hidden="true" />}
                    rightAdornment={
                      serviceSearch ? (
                        <button
                          type="button"
                          className="ui-icon-btn"
                          aria-label="Clear service search"
                          onClick={() => setServiceSearch('')}
                        >
                          <X size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                      ) : null
                    }
                  />
                </div>
              </div>

              <div className="vit-grid">
                {filteredServices.map((srv) => {
                  const isChosen = selectedService?._id === srv._id;
                  const chooseService = () => {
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
                    goToStep(2);
                  };

                  return (
                    <Card
                      key={srv._id}
                      padding="md"
                      onClick={chooseService}
                      style={{
                        border: isChosen ? `2px solid ${colors.primary}` : undefined,
                        backgroundColor: isChosen ? colors.primaryLight : colors.surface,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: spacing[3],
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing[2], marginBottom: spacing[2] }}>
                          <h3 style={{ fontWeight: 700, fontSize: fontSize.base, color: colors.text, margin: 0 }}>
                            {srv.name}
                          </h3>
                          <Badge variant="neutral">{srv.durationMinutes} mins</Badge>
                        </div>
                        <p style={{ color: colors.textMuted, fontSize: fontSize.sm, lineHeight: 1.45, margin: 0 }}>
                          {srv.description}
                        </p>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          borderTop: `1px solid ${colors.border}`,
                          paddingTop: spacing[3],
                        }}
                      >
                        <span style={{ fontSize: fontSize.lg, fontWeight: 800, color: colors.primary }}>
                          ₹{srv.basePrice}
                        </span>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          rightIcon={<ArrowRight size={14} strokeWidth={2} />}
                          onClick={(e) => {
                            e.stopPropagation();
                            chooseService();
                          }}
                        >
                          Select Service
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* =========================================================================
          STEP 2: CONFIRM LOCATION IN INDORE
         ========================================================================= */}
      {step === 2 ? (
        <div ref={step2FormRef}>
          <Card padding="lg">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: spacing[4],
                flexWrap: 'wrap',
                gap: spacing[3],
              }}
            >
              <div>
                <h2 className="vit-h2" style={{ margin: 0 }}>Service Address in Indore</h2>
                <p style={{ color: colors.textMuted, fontSize: fontSize.sm, margin: `${spacing[1]} 0 0 0` }}>
                  {isLabCategory
                    ? 'Our certified phlebotomist will collect your sample at this address.'
                    : 'Our verified specialist will visit this address.'}
                </p>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={locLoading}
                loadingText="Locating..."
                leftIcon={<Navigation size={15} strokeWidth={2} />}
                onClick={handleUseCurrentLocation}
              >
                Use Current Location (GPS)
              </Button>
            </div>

            {locStatus ? (
              <div
                role={locStatus.tone === 'info' ? 'status' : 'alert'}
                className={`vit-status-note vit-status-note--${locStatus.tone}`}
                style={{ marginTop: 0, marginBottom: spacing[4] }}
              >
                <MapPin size={15} strokeWidth={2} aria-hidden="true" />
                <span>{locStatus.text}</span>
              </div>
            ) : null}

            <div className="vit-grid">
              <Input
                name="houseNumber"
                label="House / Flat / Building No."
                type="text"
                required
                autoComplete="address-line1"
                placeholder="e.g. Flat 304, Royal Apartments"
                value={houseNumber}
                error={step2Errors.houseNumber}
                onChange={(e) => {
                  setHouseNumber(e.target.value);
                  if (step2Errors.houseNumber) handleStep2Blur('houseNumber', e.target.value);
                }}
                onBlur={(e) => handleStep2Blur('houseNumber', e.target.value)}
              />

              <Input
                name="street"
                label="Street / Road / Lane"
                type="text"
                required
                autoComplete="address-line2"
                placeholder="e.g. Ring Road, MG Road"
                value={street}
                error={step2Errors.street}
                onChange={(e) => {
                  setStreet(e.target.value);
                  if (step2Errors.street) handleStep2Blur('street', e.target.value);
                }}
                onBlur={(e) => handleStep2Blur('street', e.target.value)}
              />

              <Input
                name="area"
                label="Area / Locality in Indore"
                type="text"
                required
                placeholder="e.g. Vijay Nagar, Palasia, Rajwada"
                value={area}
                error={step2Errors.area}
                onChange={(e) => {
                  setArea(e.target.value);
                  if (step2Errors.area) handleStep2Blur('area', e.target.value);
                }}
                onBlur={(e) => handleStep2Blur('area', e.target.value)}
              />

              <Input
                name="landmark"
                label="Landmark (Optional)"
                type="text"
                placeholder="e.g. Near C21 Mall"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
              />

              <Input
                name="city"
                label="City"
                type="text"
                required
                autoComplete="address-level2"
                placeholder="Indore"
                value={city}
                error={step2Errors.city}
                onChange={(e) => {
                  setCity(e.target.value);
                  if (step2Errors.city) handleStep2Blur('city', e.target.value);
                }}
                onBlur={(e) => handleStep2Blur('city', e.target.value)}
              />

              <Input
                name="pincode"
                label="6-Digit PIN Code"
                type="text"
                required
                inputMode="numeric"
                autoComplete="postal-code"
                maxLength={6}
                placeholder="452001"
                value={pincode}
                error={step2Errors.pincode}
                onChange={(e) => void handlePincodeChange(e.target.value)}
                onBlur={(e) => handleStep2Blur('pincode', e.target.value)}
              />
            </div>

            <div
              style={{
                backgroundColor: colors.surfaceSubtle,
                padding: spacing[4],
                borderRadius: radius.sm,
                marginTop: spacing[4],
                border: `1px solid ${colors.border}`,
              }}
            >
              <div style={{ fontSize: fontSize.xs, color: colors.textMuted, fontWeight: 700, textTransform: 'uppercase' }}>
                Confirmed Service Address
              </div>
              <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text, marginTop: spacing[1] }}>
                {fullAddressObject.addressLine1 || 'Enter address fields above'}, {fullAddressObject.city} - {fullAddressObject.pincode}
              </div>
            </div>

            {!indoreCheck.isIndore ? (
              <div
                role="alert"
                style={{
                  backgroundColor: colors.warningBg,
                  border: `1px solid ${colors.warningBorder}`,
                  padding: spacing[4],
                  marginTop: spacing[4],
                  textAlign: 'center',
                  borderRadius: radius.md,
                }}
              >
                <MapPin size={24} strokeWidth={2} color={colors.warning} style={{ margin: `0 auto ${spacing[2]}` }} aria-hidden="true" />
                <h3 style={{ fontWeight: 700, color: colors.warningText, margin: `0 0 ${spacing[1]} 0`, fontSize: fontSize.base }}>
                  Service Not Available in Your Area
                </h3>
                <p style={{ color: colors.warningText, fontSize: fontSize.sm, lineHeight: 1.5, margin: 0 }}>
                  {INDORE_UNAVAILABLE_MESSAGE}
                </p>
              </div>
            ) : (
              <div
                style={{
                  backgroundColor: colors.successBg,
                  border: `1px solid ${colors.successBorder}`,
                  color: colors.successText,
                  padding: `${spacing[3]} ${spacing[4]}`,
                  borderRadius: radius.sm,
                  marginTop: spacing[4],
                  fontSize: fontSize.sm,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: spacing[2],
                }}
              >
                <CheckCircle2 size={18} strokeWidth={2} aria-hidden="true" />
                <span>Service is available in Indore. Proceed to the next step.</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: spacing[6] }}>
              <Button
                type="button"
                variant="primary"
                size="lg"
                rightIcon={<ArrowRight size={16} strokeWidth={2} />}
                onClick={handleContinueFromStep2}
              >
                {isLabCategory ? 'Continue to Select Laboratory (Step 3)' : 'Continue to Schedule (Step 3)'}
              </Button>
            </div>
          </Card>
        </div>
      ) : null}

      {/* =========================================================================
          STEP 3: SELECT LABORATORY / SCHEDULE
         ========================================================================= */}
      {step === 3 ? (
        <div ref={step3FormRef}>
          {isLabCategory ? (
            <div>
              <Card
                padding="md"
                style={{
                  backgroundColor: colors.primaryLight,
                  borderColor: colors.primaryBorder,
                  marginBottom: spacing[4],
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing[3] }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: fontSize.sm, color: colors.primary }}>
                      Selected Blood Tests ({selectedTests.length})
                    </div>
                    <div style={{ display: 'flex', gap: spacing[1], flexWrap: 'wrap', marginTop: spacing[2] }}>
                      {selectedTests.map((t) => (
                        <Badge key={t._id} variant="neutral">
                          {t.name} (₹{t.basePrice})
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: fontSize.xs, color: colors.textMuted }}>Tests Subtotal</span>
                    <div style={{ fontSize: fontSize.lg, fontWeight: 800, color: colors.primary }}>
                      ₹{testsSubtotal}
                    </div>
                  </div>
                </div>
              </Card>

              {/* Lab Filter Bar */}
              <div className="vit-filter-bar">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-end',
                    marginBottom: spacing[3],
                    flexWrap: 'wrap',
                    gap: spacing[3],
                  }}
                >
                  <div>
                    <h2 className="vit-h2" style={{ margin: 0, fontSize: fontSize.lg }}>
                      Verified Diagnostic Laboratories in Indore
                    </h2>
                    <p style={{ color: colors.textMuted, fontSize: fontSize.xs, margin: `${spacing[1]} 0 0 0` }}>
                      Laboratories offering all {selectedTests.length} selected tests
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: spacing[2], alignItems: 'flex-end', flexWrap: 'wrap' }}>
                    <Select
                      label="Sort labs"
                      value={labSort}
                      onChange={(e) => setLabSort(e.target.value as any)}
                      options={[
                        { value: 'nearest', label: 'Nearest First' },
                        { value: 'rating', label: 'Highest Rated' },
                      ]}
                    />

                    <Button
                      type="button"
                      size="sm"
                      variant={nearbyOnly ? 'primary' : 'secondary'}
                      onClick={() => setNearbyOnly(!nearbyOnly)}
                    >
                      {nearbyOnly ? 'Within 5 km (Nearby)' : 'All Indore'}
                    </Button>
                  </div>
                </div>

                <Input
                  label="Search laboratories"
                  type="search"
                  placeholder="Search by lab name or area (e.g. Rau, Palasia, Vijay Nagar)..."
                  value={labSearchQuery}
                  onChange={(e) => setLabSearchQuery(e.target.value)}
                  leftAdornment={<Search size={18} strokeWidth={2} aria-hidden="true" />}
                  rightAdornment={
                    labSearchQuery ? (
                      <button
                        type="button"
                        className="ui-icon-btn"
                        aria-label="Clear laboratory search"
                        onClick={() => setLabSearchQuery('')}
                      >
                        <X size={16} strokeWidth={2} aria-hidden="true" />
                      </button>
                    ) : null
                  }
                />
              </div>

              {loadingLabs ? (
                <div className="vit-grid" style={{ marginBottom: spacing[6] }}>
                  <SkeletonCard lines={3} />
                  <SkeletonCard lines={3} />
                </div>
              ) : labs.length === 0 ? (
                <div style={{ marginBottom: spacing[6] }}>
                  <EmptyState
                    variant="empty"
                    title="No laboratories found"
                    description='No nearby laboratory within 5 km offers all selected tests. Try searching an area or switching to "All Indore".'
                    actionLabel="View All Indore Laboratories"
                    onAction={() => setNearbyOnly(false)}
                  />
                </div>
              ) : (
                <div className="vit-grid" style={{ marginBottom: spacing[6] }}>
                  {labs.map((l) => {
                    const isSelected = selectedLab?._id === l._id;
                    return (
                      <Card
                        key={l._id}
                        padding="md"
                        onClick={() => handleSelectLab(l)}
                        style={{
                          border: isSelected ? `2px solid ${colors.primary}` : undefined,
                          backgroundColor: isSelected ? colors.primaryLight : colors.surface,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: spacing[3],
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing[2], marginBottom: spacing[2] }}>
                            <h3 style={{ fontWeight: 700, fontSize: fontSize.base, color: colors.text, margin: 0 }}>
                              {l.labName}
                            </h3>
                            <Badge variant="success">Verified</Badge>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3], flexWrap: 'wrap', marginBottom: spacing[2], fontSize: fontSize.xs }}>
                            {l.rating ? (
                              <Badge variant="warning" icon={<Star size={12} strokeWidth={2} aria-hidden="true" />}>
                                {Number(l.rating).toFixed(1)}
                                {l.reviewCount ? ` (${l.reviewCount})` : ''}
                              </Badge>
                            ) : null}
                            {l.formattedDistance ? (
                              <span style={{ color: colors.primary, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <MapPin size={13} strokeWidth={2} aria-hidden="true" />
                                {l.formattedDistance}
                              </span>
                            ) : null}
                          </div>

                          <p style={{ fontSize: fontSize.xs, color: colors.textMuted, display: 'flex', alignItems: 'flex-start', gap: spacing[1], margin: `0 0 ${spacing[3]} 0` }}>
                            <MapPin size={13} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
                            <span>{l.addressLine1}, {l.city}</span>
                          </p>

                          <div style={{ marginBottom: spacing[2] }}>
                            <Badge variant="success" icon={<Check size={12} strokeWidth={2} aria-hidden="true" />}>
                              All {selectedTests.length} selected tests available
                            </Badge>
                          </div>

                          <div
                            style={{
                              backgroundColor: colors.surfaceSubtle,
                              padding: `${spacing[2]} ${spacing[3]}`,
                              borderRadius: radius.xs,
                              fontSize: fontSize.xs,
                              color: colors.primary,
                              fontWeight: 700,
                              border: `1px dashed ${colors.borderStrong}`,
                            }}
                          >
                            Home Collection:{' '}
                            {testsSubtotal > 350
                              ? 'FREE (Orders > ₹350)'
                              : `₹${l.visitingChargeAmount !== undefined ? l.visitingChargeAmount : 50}`}
                          </div>
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          fullWidth
                          variant={isSelected ? 'primary' : 'secondary'}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectLab(l);
                          }}
                        >
                          {isSelected ? 'Selected Laboratory' : 'Select This Laboratory'}
                        </Button>
                      </Card>
                    );
                  })}
                </div>
              )}

              {/* Collection Schedule */}
              <Card padding="md" style={{ marginBottom: spacing[6] }}>
                <h3 className="vit-h2" style={{ fontSize: fontSize.base, marginBottom: spacing[3] }}>
                  Sample Collection Date &amp; Time Slot
                </h3>
                <div className="vit-grid--2" style={{ marginBottom: spacing[3] }}>
                  <Input
                    name="bookingDate"
                    label="Collection Date"
                    type="date"
                    required
                    min={new Date().toISOString().slice(0, 10)}
                    value={bookingDate}
                    error={step3DateError}
                    onChange={(e) => {
                      setBookingDate(e.target.value);
                      if (step3DateError && e.target.value) setStep3DateError('');
                    }}
                  />

                  <Select
                    label="Time Slot"
                    required
                    value={selectedSlot.startTime}
                    onChange={(e) => {
                      const found = DEFAULT_SLOTS.find((s) => s.startTime === e.target.value);
                      if (found) setSelectedSlot(found);
                    }}
                    options={DEFAULT_SLOTS.map((slot) => ({
                      value: slot.startTime,
                      label: `${slot.startTime} - ${slot.endTime}${slot.startTime < '11:00' ? ' (Fasting Recommended)' : ''}`,
                    }))}
                  />
                </div>

                <Input
                  label="Special Instructions / Patient Notes (Optional)"
                  type="text"
                  placeholder="e.g. Please call on arrival / Patient requires gentle draw"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </Card>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  disabled={!selectedLab}
                  rightIcon={<ArrowRight size={16} strokeWidth={2} />}
                  onClick={handleContinueFromStep3}
                >
                  Review Consolidated Booking (Step 4)
                </Button>
              </div>
            </div>
          ) : (
            /* Non-Lab Care Plan & Schedule */
            <Card padding="lg">
              <h2 className="vit-h2" style={{ marginBottom: spacing[4] }}>
                Select Care Plan &amp; Schedule
              </h2>

              <div style={{ marginBottom: spacing[6] }}>
                <div style={{ fontWeight: 700, fontSize: fontSize.sm, color: colors.text, marginBottom: spacing[2] }}>
                  1. Care Plan Duration
                </div>
                <div className="vit-grid">
                  <Card
                    padding="md"
                    onClick={() => setBookingPlan('SINGLE')}
                    style={{
                      border: bookingPlan === 'SINGLE' ? `2px solid ${colors.primary}` : undefined,
                      backgroundColor: bookingPlan === 'SINGLE' ? colors.primaryLight : colors.surface,
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: fontSize.sm, color: colors.text }}>Single Visit</div>
                    <div style={{ fontSize: fontSize.xl, fontWeight: 800, color: colors.primary, margin: `${spacing[1]} 0` }}>
                      ₹{nonLabUnitRates.single}
                    </div>
                    <div style={{ fontSize: fontSize.xs, color: colors.textMuted }}>1 Scheduled Session</div>
                  </Card>

                  <Card
                    padding="md"
                    onClick={() => setBookingPlan('WEEKLY')}
                    style={{
                      border: bookingPlan === 'WEEKLY' ? `2px solid ${colors.primary}` : undefined,
                      backgroundColor: bookingPlan === 'WEEKLY' ? colors.primaryLight : colors.surface,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2] }}>
                      <span style={{ fontWeight: 700, fontSize: fontSize.sm, color: colors.text }}>Weekly Plan</span>
                      <Badge variant="success">Discounted</Badge>
                    </div>
                    <div style={{ fontSize: fontSize.xl, fontWeight: 800, color: colors.primary, margin: `${spacing[1]} 0` }}>
                      ₹{nonLabUnitRates.weekly} <span style={{ fontSize: fontSize.xs, color: colors.textMuted }}>/ visit</span>
                    </div>
                    <div style={{ fontSize: fontSize.xs, color: colors.textMuted }}>5 Scheduled Visits Package</div>
                  </Card>

                  <Card
                    padding="md"
                    onClick={() => setBookingPlan('MONTHLY')}
                    style={{
                      border: bookingPlan === 'MONTHLY' ? `2px solid ${colors.primary}` : undefined,
                      backgroundColor: bookingPlan === 'MONTHLY' ? colors.primaryLight : colors.surface,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2] }}>
                      <span style={{ fontWeight: 700, fontSize: fontSize.sm, color: colors.text }}>Monthly Plan</span>
                      <Badge variant="warning">Best Value</Badge>
                    </div>
                    <div style={{ fontSize: fontSize.xl, fontWeight: 800, color: colors.primary, margin: `${spacing[1]} 0` }}>
                      ₹{nonLabUnitRates.monthly} <span style={{ fontSize: fontSize.xs, color: colors.textMuted }}>/ visit</span>
                    </div>
                    <div style={{ fontSize: fontSize.xs, color: colors.textMuted }}>20 Scheduled Visits Package</div>
                  </Card>
                </div>
              </div>

              <div style={{ marginBottom: spacing[6] }}>
                <div style={{ fontWeight: 700, fontSize: fontSize.sm, color: colors.text, marginBottom: spacing[2] }}>
                  2. Specialist Assignment
                </div>
                <Card
                  padding="md"
                  onClick={() => setSelectedProviderId('')}
                  style={{
                    border: !selectedProviderId ? `2px solid ${colors.primary}` : undefined,
                    backgroundColor: !selectedProviderId ? colors.primaryLight : colors.surface,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3] }}>
                    <div
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: radius.full,
                        backgroundColor: colors.surface,
                        color: colors.primary,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <ShieldCheck size={20} strokeWidth={2} aria-hidden="true" />
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: fontSize.sm, color: colors.text }}>
                        Any Available Verified Specialist (Auto-Match)
                      </div>
                      <div style={{ fontSize: fontSize.xs, color: colors.textMuted }}>
                        Automatically matches verified nearby specialists in Indore.
                      </div>
                    </div>
                  </div>
                </Card>
              </div>

              <div style={{ marginBottom: spacing[6] }}>
                <div style={{ fontWeight: 700, fontSize: fontSize.sm, color: colors.text, marginBottom: spacing[2] }}>
                  3. Appointment Date &amp; Slot
                </div>
                <div className="vit-grid--2">
                  <Input
                    name="bookingDate"
                    label="Appointment Date"
                    type="date"
                    required
                    min={new Date().toISOString().slice(0, 10)}
                    value={bookingDate}
                    error={step3DateError}
                    onChange={(e) => {
                      setBookingDate(e.target.value);
                      if (step3DateError && e.target.value) setStep3DateError('');
                    }}
                  />

                  <Select
                    label="Preferred Time Slot"
                    required
                    value={selectedSlot.startTime}
                    onChange={(e) => {
                      const found = DEFAULT_SLOTS.find((s) => s.startTime === e.target.value);
                      if (found) setSelectedSlot(found);
                    }}
                    options={DEFAULT_SLOTS.map((slot) => ({
                      value: slot.startTime,
                      label: `${slot.startTime} - ${slot.endTime}`,
                    }))}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  rightIcon={<ArrowRight size={16} strokeWidth={2} />}
                  onClick={handleContinueFromStep3}
                >
                  Review Booking (Step 4)
                </Button>
              </div>
            </Card>
          )}
        </div>
      ) : null}

      {/* =========================================================================
          STEP 4: REVIEW & CONFIRM
         ========================================================================= */}
      {step === 4 ? (
        <form onSubmit={handleConfirmBooking} noValidate>
          <Card padding="lg">
            <h2 className="vit-h2" style={{ marginBottom: spacing[4] }}>Review Booking Summary</h2>

            <div
              style={{
                backgroundColor: colors.surfaceSubtle,
                padding: spacing[4],
                borderRadius: radius.md,
                border: `1px solid ${colors.border}`,
                marginBottom: spacing[4],
              }}
            >
              <div style={{ fontWeight: 700, fontSize: fontSize.base, color: colors.text, marginBottom: spacing[1] }}>
                {isLabCategory ? selectedLab?.labName : selectedService?.name}
              </div>
              <div style={{ fontSize: fontSize.sm, color: colors.textMuted, marginBottom: spacing[2] }}>
                {isLabCategory
                  ? `Consolidated Home Sample Collection for ${selectedTests.length} tests`
                  : `${bookingPlan} Care Plan (${pricingSummary.visitCount} visits)`}
              </div>
              <div style={{ fontSize: fontSize.xs, color: colors.primary, fontWeight: 700, display: 'flex', alignItems: 'center', gap: spacing[1], marginBottom: spacing[1] }}>
                <Calendar size={14} strokeWidth={2} aria-hidden="true" />
                <span>
                  Scheduled: {bookingDate} ({selectedSlot.startTime} - {selectedSlot.endTime})
                </span>
              </div>
              <div style={{ fontSize: fontSize.xs, color: colors.textSecondary, display: 'flex', alignItems: 'flex-start', gap: spacing[1] }}>
                <MapPin size={14} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  Service Address: {fullAddressObject.addressLine1}, {fullAddressObject.city} ({fullAddressObject.pincode})
                </span>
              </div>
            </div>

            {isLabCategory ? (
              <div style={{ marginBottom: spacing[4] }}>
                <h3 style={{ fontWeight: 700, fontSize: fontSize.sm, color: colors.text, margin: `0 0 ${spacing[2]} 0` }}>
                  Included Tests ({selectedTests.length})
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[2] }}>
                  {selectedTests.map((t) => (
                    <div
                      key={t._id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: `${spacing[2]} ${spacing[3]}`,
                        backgroundColor: colors.surface,
                        border: `1px solid ${colors.border}`,
                        borderRadius: radius.sm,
                        fontSize: fontSize.sm,
                      }}
                    >
                      <span style={{ fontWeight: 600, color: colors.text }}>{t.name}</span>
                      <strong style={{ color: colors.primary }}>₹{t.basePrice}</strong>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div style={{ border: `1px solid ${colors.border}`, borderRadius: radius.md, padding: spacing[4], marginBottom: spacing[4] }}>
              <h3 style={{ fontWeight: 700, fontSize: fontSize.sm, color: colors.text, margin: `0 0 ${spacing[3]} 0` }}>
                Itemized Price Breakdown
              </h3>

              <div className="vit-kv-row">
                <span style={{ color: colors.textMuted }}>Tests / Service Subtotal</span>
                <strong>₹{pricingSummary.subtotal}</strong>
              </div>

              {isLabCategory ? (
                <div className="vit-kv-row">
                  <div>
                    <span style={{ color: colors.textMuted }}>Home Visiting Charges</span>
                    <div style={{ fontSize: fontSize.xs, color: colors.textMuted }}>
                      FREE for orders strictly above ₹350 across Indore
                    </div>
                  </div>
                  <strong style={{ color: pricingSummary.isFreeVisit ? colors.successText : colors.text }}>
                    {pricingSummary.isFreeVisit ? 'FREE (₹0)' : `₹${pricingSummary.visitingCharge}`}
                  </strong>
                </div>
              ) : null}

              {pricingSummary.discountStr ? (
                <div className="vit-kv-row" style={{ color: colors.successText }}>
                  <span>Package Discount Applied</span>
                  <strong>{pricingSummary.discountStr}</strong>
                </div>
              ) : null}

              <div
                style={{
                  paddingTop: spacing[3],
                  marginTop: spacing[2],
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: fontSize.lg,
                  fontWeight: 800,
                }}
              >
                <span>Total Amount Payable</span>
                <span style={{ color: colors.primary }}>₹{pricingSummary.total}</span>
              </div>
            </div>

            <div
              style={{
                backgroundColor: colors.successBg,
                border: `1px solid ${colors.successBorder}`,
                color: colors.successText,
                padding: spacing[4],
                borderRadius: radius.md,
                marginBottom: spacing[4],
                display: 'flex',
                alignItems: 'center',
                gap: spacing[3],
              }}
            >
              <ShieldCheck size={22} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0 }} />
              <div>
                <strong style={{ display: 'block', fontSize: fontSize.sm, marginBottom: '2px' }}>
                  Payment is collected only after service completion.
                </strong>
                <span style={{ fontSize: fontSize.xs }}>
                  No upfront advance payment required. Pay safely after your appointment or sample collection completes.
                </span>
              </div>
            </div>

            <div
              data-testid="booking-wizard-policy-strip"
              style={{
                backgroundColor: colors.surfaceSubtle,
                border: `1px solid ${colors.borderStrong}`,
                color: colors.text,
                padding: spacing[4],
                borderRadius: radius.md,
                marginBottom: spacing[4],
                fontSize: fontSize.xs,
                lineHeight: 1.55,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: spacing[2],
                  marginBottom: spacing[2],
                }}
              >
                <strong style={{ color: colors.primary, fontSize: fontSize.sm }}>
                  Vitlojas Cancellation &amp; Refund Policy
                </strong>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/customer/policies')}
                >
                  Read All Patient Policies
                </Button>
              </div>
              <ul style={{ margin: 0, paddingLeft: '1.1rem', color: colors.textSecondary }}>
                <li>
                  <strong>Free Cancellation (₹0):</strong> Cancel anytime before a healthcare provider accepts your booking.
                </li>
                <li>
                  <strong>After Acceptance:</strong> Applicable charges and refund eligibility are shown before cancellation until the provider arrives.
                </li>
                <li>
                  <strong>Non-Arrival Protection:</strong> Direct cancellation locks once the provider arrives or starts service, but you can raise a complaint and request a refund if a provider does not arrive.
                </li>
              </ul>
            </div>

            {errorMsg ? (
              <div
                role="alert"
                style={{
                  backgroundColor: colors.dangerBg,
                  border: `1px solid ${colors.dangerBorder}`,
                  color: colors.dangerText,
                  padding: spacing[3],
                  borderRadius: radius.sm,
                  marginBottom: spacing[4],
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: spacing[2],
                  fontSize: fontSize.sm,
                  fontWeight: 600,
                }}
              >
                <AlertCircle size={18} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>{errorMsg}</span>
              </div>
            ) : null}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              loadingText="Confirming Booking..."
              leftIcon={<Clock size={18} strokeWidth={2} />}
            >
              Confirm Booking
            </Button>
          </Card>
        </form>
      ) : null}

      {/* Accessible Guest Login Prompt Modal */}
      <Modal
        open={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        title="Login Required"
        description="Sign in or create an account to confirm and track your healthcare booking."
        size="sm"
      >
        <div style={{ textAlign: 'center', marginBottom: spacing[4] }}>
          <div
            style={{
              width: '52px',
              height: '52px',
              borderRadius: radius.full,
              backgroundColor: colors.primaryLight,
              color: colors.primary,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Lock size={24} strokeWidth={2} aria-hidden="true" />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
          <Button
            type="button"
            variant="primary"
            size="lg"
            fullWidth
            leftIcon={<LogIn size={18} strokeWidth={2} />}
            onClick={() => navigate('/auth/login?redirect=/book')}
          >
            Login
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            fullWidth
            onClick={() => navigate('/auth/register?redirect=/book')}
          >
            Create Account
          </Button>
        </div>
      </Modal>
    </div>
  );
};
