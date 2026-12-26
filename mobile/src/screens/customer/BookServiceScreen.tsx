import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  BackHandler,
  PanResponder,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  BookingStep,
  clampBookingStep,
  createBackActionCoordinator,
  resolveBackStepAction,
  shouldPreventBeforeRemove,
} from '../../utils/bookingBackNavigation';
import * as Location from 'expo-location';
import { useAuth } from '../../context/AuthContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { Badge, Button, EmptyState, Modal, OfflineBanner, SkeletonCard, useToast } from '../../components/ui';
import api, {
  getApiBaseUrl,
  isNetworkOrTimeoutError,
  withServerAutoResolveRetry,
} from '../../api/client';
import { Service, ServiceCategory, PreviousProvider, Review } from '../../types';
import { Ionicons } from '@expo/vector-icons';
import { formatDuration } from '../../utils/formatters';
import { formatProviderName, formatCategoryName } from '../../utils/nameUtils';
import { getProviderPhotoUrl } from '../../utils/photoUtils';
import { calculateMobileLabPricing } from '../../utils/labPricing';
import {
  isLabCategoryLike,
  isLaboratoryTestService,
  sortServicesWithLabPriceOrder,
} from '../../utils/serviceSorting';
import {
  validateIndoreLocation,
  INDORE_UNAVAILABLE_MESSAGE,
  calculateHaversineDistance,
} from '../../utils/locationUtils';

interface TimeSlotOption {
  id: string;
  label: string;
  startTime: string; // HH:MM 24h format
  endTime: string;   // HH:MM 24h format
  period: 'morning' | 'afternoon' | 'evening';
  badge?: string;
}

const STANDARD_TIME_SLOTS: TimeSlotOption[] = [
  { id: '1', label: '07:00 AM - 08:00 AM', startTime: '07:00', endTime: '08:00', period: 'morning' },
  { id: '2', label: '08:00 AM - 09:00 AM', startTime: '08:00', endTime: '09:00', period: 'morning', badge: 'Recommended Fasting' },
  { id: '3', label: '09:00 AM - 10:00 AM', startTime: '09:00', endTime: '10:00', period: 'morning', badge: 'Recommended Fasting' },
  { id: '4', label: '10:00 AM - 11:00 AM', startTime: '10:00', endTime: '11:00', period: 'morning' },
  { id: '5', label: '11:00 AM - 12:00 PM', startTime: '11:00', endTime: '12:00', period: 'morning' },
  { id: '6', label: '12:00 PM - 01:00 PM', startTime: '12:00', endTime: '13:00', period: 'afternoon' },
  { id: '7', label: '02:00 PM - 03:00 PM', startTime: '14:00', endTime: '15:00', period: 'afternoon' },
  { id: '8', label: '04:00 PM - 05:00 PM', startTime: '16:00', endTime: '17:00', period: 'afternoon' },
  { id: '9', label: '06:00 PM - 07:00 PM', startTime: '18:00', endTime: '19:00', period: 'evening' },
];

export const BookServiceScreen: React.FC<{ route?: any; navigation: any }> = ({
  route,
  navigation,
}) => {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();
  const initialService: Service | undefined = route?.params?.service;
  const initialCategory: ServiceCategory | undefined = route?.params?.category;

  // Exactly 4 Steps:
  // Step 1: Select Service / Blood Tests (Blood test selection FIRST)
  // Step 2: Confirm Location (Indore boundary validation)
  // Step 3: Select Laboratory (Nearby <= 5 KM + Search Outside 5 KM) & Slot
  // Step 4: Review & Confirm
  const [step, setStep] = useState<number>(1);
  const stepRef = useRef<number>(1);
  const allowExitRef = useRef<boolean>(false);
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const backCoordinatorRef = useRef(createBackActionCoordinator(240));
  const houseRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const streetRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const areaRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const cityRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const pincodeRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  const goToStep = useCallback((nextStep: BookingStep) => {
    const safeNext = clampBookingStep(nextStep);
    stepRef.current = safeNext;
    setStep(safeNext);
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  }, []);

  // Catalog Data
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [labs, setLabs] = useState<any[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [loadingLabs, setLoadingLabs] = useState(false);

  // Step 1 State: Service & Category
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory | null>(initialCategory || null);
  const [selectedService, setSelectedService] = useState<Service | null>(initialService || null);
  const [serviceSearch, setServiceSearch] = useState('');

  // Selected Blood Tests Cart (Persistent State - Selection FIRST)
  const [selectedTests, setSelectedTests] = useState<Service[]>([]);
  const [testSearch, setTestSearch] = useState('');
  const [testCategoryFilter, setTestCategoryFilter] = useState('ALL');

  // Step 2 State: Location in Indore
  const [houseNumber, setHouseNumber] = useState('');
  const [street, setStreet] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState('Indore');
  const [state, setState] = useState('Madhya Pradesh');
  const [pincode, setPincode] = useState('452001');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [locStatusMsg, setLocStatusMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Step 3 State: Laboratory Discovery & Schedule
  const [selectedLab, setSelectedLab] = useState<any | null>(null);
  const [labSearch, setLabSearch] = useState('');
  const [labSort, setLabSort] = useState<'nearest' | 'rating'>('nearest');
  const [nearbyOnly, setNearbyOnly] = useState(true); // Default <= 5 KM nearby view
  const [labSwitchNotice, setLabSwitchNotice] = useState('');

  // Non-Lab Step 3 State: Plan, Provider & Slot
  const [bookingPlan, setBookingPlan] = useState<'SINGLE' | 'WEEKLY' | 'MONTHLY'>('SINGLE');
  const [bookingFor, setBookingFor] = useState<'SELF' | 'SOMEONE_ELSE'>('SELF');
  const [patientType, setPatientType] = useState<'MALE' | 'FEMALE' | 'CHILD'>('MALE');
  const [selectedProvider, setSelectedProvider] = useState<PreviousProvider | null>(null);
  const [notes, setNotes] = useState('');

  // Date & Slot Selection
  const dateOptions = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() + i + 1);
      const dateStr = d.toISOString().slice(0, 10);
      const title = i === 0 ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short' });
      const subtitle = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      return { dateStr, title, subtitle };
    });
  }, []);
  const [selectedDateIndex, setSelectedDateIndex] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlotOption>(STANDARD_TIME_SLOTS[1]);

  // Step 4 State: Submit
  const [submitting, setSubmitting] = useState(false);
  const [bookingSuccessModal, setBookingSuccessModal] = useState<{
    title: string;
    message: string;
    primaryLabel: string;
    onProceed: () => void;
  } | null>(null);

  // Determine if Lab Category (selectedCategory always takes precedence when explicitly selected)
  const isLab = useMemo(() => {
    if (selectedCategory) {
      return isLabCategoryLike(selectedCategory);
    }
    if (selectedService) {
      return (
        isLaboratoryTestService(selectedService) ||
        selectedService.testCategory === 'Blood Test'
      );
    }
    return selectedTests.length > 0;
  }, [selectedService, selectedCategory, selectedTests]);

  // Load Catalog
  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const [cRes, sRes] = await withServerAutoResolveRetry(() =>
        Promise.all([
          api.get('/services/categories'),
          api.get('/services'),
        ])
      );

      if (cRes.data?.categories) {
        setCategories(cRes.data.categories);
        if (!selectedCategory && cRes.data.categories.length > 0) {
          if (initialService) {
            const isInitialLab =
              isLaboratoryTestService(initialService) ||
              initialService.testCategory === 'Blood Test';
            const catId = typeof initialService.categoryId === 'object'
              ? (initialService.categoryId as ServiceCategory)?._id
              : initialService.categoryId;
            const matched = isInitialLab
              ? cRes.data.categories.find((c: any) => isLabCategoryLike(c))
              : cRes.data.categories.find((c: any) => c._id === catId || c.id === catId);
            setSelectedCategory(matched || cRes.data.categories[0]);
          } else {
            setSelectedCategory(cRes.data.categories[0]);
          }
        }
      }

      if (sRes.data?.services) {
        setServices(sortServicesWithLabPriceOrder<Service>(sRes.data.services));
        if (initialService) {
          const isBlood =
            isLaboratoryTestService(initialService) ||
            initialService.testCategory === 'Blood Test';

          if (isBlood) {
            setSelectedTests((prev) =>
              prev.some((t) => t._id === initialService._id) ? prev : [initialService]
            );
          }
        }
      }
    } catch (e: any) {
      console.warn('Mobile catalog load error', e);
      const targetUrl = getApiBaseUrl();
      setCatalogError(
        isNetworkOrTimeoutError(e)
          ? `Cannot reach Vitlojas backend (${targetUrl}). Ensure the backend/API Gateway is running on port 5000 and your phone is on the same Wi-Fi.`
          : e?.response?.data?.message || `Failed to load services from ${targetUrl}.`
      );
    } finally {
      setLoadingCatalog(false);
    }
  }, [selectedCategory, initialService]);

  useEffect(() => {
    loadCatalog();
  }, []);

  // Filter Services for Non-Lab
  const filteredServices = useMemo(() => {
    if (!selectedCategory) return services;
    return services.filter((s) => {
      const catId = typeof s.categoryId === 'object' ? s.categoryId?._id : s.categoryId;
      if (catId !== selectedCategory._id) return false;
      if (serviceSearch.trim()) {
        const q = serviceSearch.toLowerCase();
        return s.name.toLowerCase().includes(q) || (s.description && s.description.toLowerCase().includes(q));
      }
      return true;
    });
  }, [services, selectedCategory, serviceSearch]);

  // All Blood Tests Catalog for Lab Tests
  const allBloodTests = useMemo(() => {
    return services.filter(
      (s) => isLaboratoryTestService(s) || s.testCategory === 'Blood Test'
    );
  }, [services]);

  const filteredBloodTests = useMemo(() => {
    let list = allBloodTests;
    if (testSearch.trim()) {
      const q = testSearch.toLowerCase().trim();
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          (t.description && t.description.toLowerCase().includes(q))
      );
    }
    if (testCategoryFilter !== 'ALL') {
      list = list.filter((t) => (t.testCategory || '').toUpperCase() === testCategoryFilter.toUpperCase());
    }
    return list;
  }, [allBloodTests, testSearch, testCategoryFilter]);

  // Blood Test Selection Toggle
  const handleToggleTest = (test: Service) => {
    setSelectedTests((prev) => {
      const exists = prev.some((t) => t._id === test._id);
      if (exists) {
        return prev.filter((t) => t._id !== test._id);
      } else {
        return [...prev, test];
      }
    });
  };

  const handleRemoveTest = (testId: string) => {
    setSelectedTests((prev) => prev.filter((t) => t._id !== testId));
  };

  // GPS Location Handler
  const handleUseCurrentLocation = async () => {
    setLocLoading(true);
    setLocStatusMsg('');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocStatusMsg('Location permission was denied. Please enter address manually.');
        setLocLoading(false);
        return;
      }

      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setCoords({ latitude: position.coords.latitude, longitude: position.coords.longitude });

      const geocoded = await Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });

      if (geocoded && geocoded.length > 0) {
        const item = geocoded[0];
        if (item.name) setHouseNumber(item.name);
        if (item.street) setStreet(item.street);
        if (item.district) setArea(item.district);
        if (item.city) setCity(item.city);
        if (item.postalCode) setPincode(item.postalCode);
        setFieldErrors({});
        setLocStatusMsg('Location detected via GPS');
      }
    } catch (e) {
      setLocStatusMsg('Could not detect address automatically. Please enter manually.');
    } finally {
      setLocLoading(false);
    }
  };

  // Indore Boundary Check
  const indoreCheck = useMemo(() => {
    const addr = {
      addressLine1: `${houseNumber} ${street} ${area}`.trim(),
      city: city.trim(),
      state: state.trim(),
      pincode: pincode.trim(),
    };
    return validateIndoreLocation(addr, coords?.latitude, coords?.longitude);
  }, [houseNumber, street, area, city, state, pincode, coords]);

  // Fetch Eligible Diagnostic Centres Offering ALL Selected Tests (Step 3)
  const fetchEligibleLabs = useCallback(async () => {
    if (!isLab || selectedTests.length === 0) return;
    setLoadingLabs(true);
    try {
      const testIds = selectedTests.map((t) => t._id).join(',');
      const params: any = {
        city: 'Indore',
        homeSampleCollection: 'true',
        sort: labSort,
        testIds,
      };
      if (coords?.latitude && coords?.longitude) {
        params.lat = coords.latitude;
        params.lng = coords.longitude;
      }
      if (labSearch.trim()) {
        params.search = labSearch.trim();
      }
      if (nearbyOnly && !labSearch.trim()) {
        params.nearbyOnly = 'true';
      }

      const res = await api.get('/labs', { params });
      if (res.data?.success && Array.isArray(res.data.labs)) {
        setLabs(res.data.labs);
        if (selectedLab) {
          const stillValid = res.data.labs.find((l: any) => l._id === selectedLab._id);
          if (!stillValid && res.data.labs.length > 0) {
            setSelectedLab(res.data.labs[0]);
            setLabSwitchNotice('Laboratory updated based on test availability at your location.');
          } else if (!stillValid) {
            setSelectedLab(null);
          }
        } else if (res.data.labs.length > 0) {
          setSelectedLab(res.data.labs[0]);
        }
      }
    } catch (e) {
      console.warn('Error fetching labs for tests', e);
    } finally {
      setLoadingLabs(false);
    }
  }, [isLab, selectedTests, labSort, coords, labSearch, nearbyOnly, selectedLab]);

  useEffect(() => {
    if (step === 3 && isLab) {
      fetchEligibleLabs();
    }
  }, [step, isLab, fetchEligibleLabs]);

  // Pricing Calculations
  const labPricing = useMemo(() => {
    const subtotal = selectedTests.reduce((sum, t) => sum + (t.basePrice || 0), 0);
    const labFee = selectedLab?.visitingChargeAmount !== undefined ? selectedLab.visitingChargeAmount : 50;
    const threshold = selectedLab?.visitingChargeThreshold || 350;
    const calc = calculateMobileLabPricing(subtotal, labFee, threshold);
    return {
      ...calc,
      count: selectedTests.length,
    };
  }, [selectedTests, selectedLab]);

  const nonLabPricing = useMemo(() => {
    const baseP = selectedService?.basePrice || 450;
    const catName = (selectedCategory?.name || '').toLowerCase();
    const isPhysio = catName.includes('physio');
    const isOT = catName.includes('occupational');
    const isElder = catName.includes('elder');

    let visitCount = 1;
    let pricePerVisit = baseP;
    let discountStr = '';

    if (bookingPlan === 'SINGLE') {
      visitCount = 1;
      pricePerVisit = isPhysio ? 450 : isOT ? 550 : baseP;
    } else if (bookingPlan === 'WEEKLY') {
      visitCount = 5;
      pricePerVisit = isPhysio ? 440 : isOT ? 540 : Math.round(baseP * 0.95);
      discountStr = isElder ? '5% OFF' : '₹10 OFF/visit';
    } else if (bookingPlan === 'MONTHLY') {
      visitCount = 20;
      pricePerVisit = isPhysio ? 430 : isOT ? 530 : Math.round(baseP * 0.92);
      discountStr = isElder ? '8% OFF' : '₹20 OFF/visit';
    }

    const subtotal = pricePerVisit * visitCount;
    return {
      subtotal,
      pricePerVisit,
      visitCount,
      discountStr,
      total: subtotal,
    };
  }, [selectedService, selectedCategory, bookingPlan]);

  // Centralized Back Navigation (Shared by In-Screen Back, Native Header, Hardware Back & iOS Swipe)
  const exitBookingFlow = useCallback(() => {
    allowExitRef.current = true;
    if (typeof navigation?.canGoBack === 'function' && navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    const routeNames: string[] =
      typeof navigation?.getState === 'function' ? navigation.getState()?.routeNames || [] : [];
    if (routeNames.includes('HomeTab')) {
      navigation.navigate('HomeTab');
    } else if (routeNames.includes('Home')) {
      navigation.navigate('Home');
    } else if (typeof navigation?.goBack === 'function') {
      navigation.goBack();
    }
  }, [navigation]);

  const handleGoBack = useCallback(() => {
    if (!backCoordinatorRef.current.tryAcquire()) {
      return;
    }
    const action = resolveBackStepAction(stepRef.current);
    if (action.type === 'STEP_BACK') {
      goToStep(action.targetStep);
    } else {
      exitBookingFlow();
    }
  }, [exitBookingFlow, goToStep]);

  // Intercept Android Hardware Back ONLY while this booking screen is focused
  useFocusEffect(
    useCallback(() => {
      allowExitRef.current = false;
      backCoordinatorRef.current.reset();
      const onHardwareBackPress = () => {
        handleGoBack();
        return true;
      };
      const sub = BackHandler.addEventListener('hardwareBackPress', onHardwareBackPress);
      return () => {
        sub.remove();
      };
    }, [handleGoBack])
  );

  // Intercept React Navigation stack GO_BACK / POP (native header back button, etc.)
  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') return;
    const unsubscribe = navigation.addListener('beforeRemove', (e: any) => {
      const actionType = e?.data?.action?.type;
      if (!shouldPreventBeforeRemove(actionType, stepRef.current, allowExitRef.current)) {
        return;
      }
      e.preventDefault();
      handleGoBack();
    });
    return unsubscribe;
  }, [navigation, handleGoBack]);

  // Sync native stack header back button & iOS native swipe gesture (step === 1 only)
  useEffect(() => {
    if (!navigation || typeof navigation.getState !== 'function' || typeof navigation.setOptions !== 'function') {
      return;
    }
    const navState = navigation.getState();
    if (navState?.type !== 'stack') return;

    navigation.setOptions({
      gestureEnabled: step === 1,
      headerLeft: ({ tintColor }: { tintColor?: string }) => (
        <TouchableOpacity
          onPress={handleGoBack}
          accessibilityRole="button"
          accessibilityLabel="Go back one step"
          style={{ minWidth: TouchTarget.minWidth, minHeight: TouchTarget.minHeight, justifyContent: 'center', paddingRight: Spacing[3], flexDirection: 'row', alignItems: 'center' }}
        >
          <Ionicons name="arrow-back" size={24} color={tintColor || Palette.primary} />
        </TouchableOpacity>
      ),
    });
  }, [navigation, step, handleGoBack]);

  // iOS edge-swipe gesture handler for Steps 2-4 (Step 1 uses native UIKit gestureEnabled=true)
  const edgeSwipeResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (evt, gestureState) => {
          if (Platform.OS !== 'ios' || stepRef.current <= 1) return false;
          const startX = evt.nativeEvent.pageX - gestureState.dx;
          return (
            startX <= 36 &&
            gestureState.dx > 18 &&
            Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.5
          );
        },
        onPanResponderRelease: (_evt, gestureState) => {
          if (Platform.OS === 'ios' && stepRef.current > 1 && gestureState.dx > 60 && Math.abs(gestureState.dy) < 60) {
            handleGoBack();
          }
        },
      }),
    [handleGoBack]
  );

  // Location Field Validation (blur & submit)
  const validateLocationField = (field: string, value: string): string | null => {
    const trimmed = value.trim();
    if (field === 'houseNumber' && !trimmed) {
      return 'Enter your house, flat, or building number.';
    }
    if (field === 'area' && !trimmed) {
      return 'Enter your area or locality in Indore.';
    }
    if (field === 'city' && !trimmed) {
      return 'Enter your city name.';
    }
    if (field === 'pincode') {
      if (!/^\d{6}$/.test(trimmed)) {
        return 'Enter a valid 6-digit Indore PIN code.';
      }
    }
    return null;
  };

  const handleFieldBlur = (field: string, value: string) => {
    const err = validateLocationField(field, value);
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (err) next[field] = err;
      else delete next[field];
      return next;
    });
  };

  const handleContinueFromLocation = () => {
    const nextErrors: Record<string, string> = {};
    const hErr = validateLocationField('houseNumber', houseNumber);
    const aErr = validateLocationField('area', area);
    const cErr = validateLocationField('city', city);
    const pErr = validateLocationField('pincode', pincode);
    if (hErr) nextErrors.houseNumber = hErr;
    if (aErr) nextErrors.area = aErr;
    if (cErr) nextErrors.city = cErr;
    if (pErr) nextErrors.pincode = pErr;
    setFieldErrors(nextErrors);

    if (hErr) {
      houseRef.current?.focus();
      toast.error(hErr);
      return;
    }
    if (aErr) {
      areaRef.current?.focus();
      toast.error(aErr);
      return;
    }
    if (cErr) {
      cityRef.current?.focus();
      toast.error(cErr);
      return;
    }
    if (pErr) {
      pincodeRef.current?.focus();
      toast.error(pErr);
      return;
    }
    if (!indoreCheck.isIndore) {
      toast.error(INDORE_UNAVAILABLE_MESSAGE);
      return;
    }
    goToStep(3);
  };

  // Final Submit Handler
  const handleConfirmBooking = async () => {
    if (!indoreCheck.isIndore) {
      toast.error(INDORE_UNAVAILABLE_MESSAGE);
      return;
    }

    setSubmitting(true);
    try {
      const chosenDate = dateOptions[selectedDateIndex].dateStr;
      const fullAddress = `${houseNumber} ${street} ${area}`.trim();

      if (isLab) {
        if (selectedTests.length === 0) {
          toast.warning('Please select at least one blood test.');
          setSubmitting(false);
          return;
        }
        if (!selectedLab) {
          toast.warning('Please select a diagnostic centre.');
          setSubmitting(false);
          return;
        }

        // 1. Batch set cart items for chosen laboratory
        const batchRes = await api.post('/cart/batch', {
          labId: selectedLab._id,
          serviceIds: selectedTests.map((t) => t._id),
          replaceCart: true,
        });

        if (!batchRes.data?.success) {
          throw new Error(batchRes.data?.message || 'Failed to initialize lab cart.');
        }

        // 2. Checkout cart to create consolidated booking
        const checkoutRes = await api.post('/cart/checkout', {
          serviceAddress: {
            addressLine1: fullAddress,
            city: city.trim() || 'Indore',
            state: state.trim() || 'Madhya Pradesh',
            pincode: pincode.trim(),
            country: 'India',
            ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
          },
          bookingDate: chosenDate,
          timeSlot: {
            startTime: selectedSlot.startTime,
            endTime: selectedSlot.endTime,
          },
          notes: notes.trim(),
        });

        if (checkoutRes.data?.success && checkoutRes.data.booking) {
          const bookingId = checkoutRes.data.booking._id;
          const labLabel = selectedLab.labName || 'the diagnostic centre';
          toast.success('Sample collection booking placed.');
          setBookingSuccessModal({
            title: 'Sample Collection Booked',
            message: `Your consolidated booking for ${selectedTests.length} ${selectedTests.length === 1 ? 'test' : 'tests'} has been placed with ${labLabel}. A certified phlebotomist will arrive during your scheduled time slot.`,
            primaryLabel: 'View Booking',
            onProceed: () => {
              setBookingSuccessModal(null);
              allowExitRef.current = true;
              navigation.navigate('MyBookingsTab', {
                screen: 'BookingDetail',
                params: { bookingId },
              });
            },
          });
        }
      } else {
        // Non-Lab Single Service Booking
        const catId =
          typeof selectedService?.categoryId === 'object'
            ? (selectedService.categoryId as ServiceCategory)._id
            : (selectedService?.categoryId || selectedCategory?._id);

        const payload: any = {
          serviceId: selectedService?._id,
          serviceCategoryId: catId,
          serviceMode: 'HOME_VISIT',
          engagementType: 'ONE_TIME',
          bookingPlan,
          bookingDate: chosenDate,
          timeSlot: {
            startTime: selectedSlot.startTime,
            endTime: selectedSlot.endTime,
          },
          serviceAddress: {
            addressLine1: fullAddress,
            city: city.trim() || 'Indore',
            state: state.trim() || 'Madhya Pradesh',
            pincode: pincode.trim(),
            ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
          },
          bookingFor,
          patientType,
          notes: notes.trim(),
        };

        if (selectedProvider) {
          payload.providerId = selectedProvider.providerId;
        }

        const res = await api.post('/bookings', payload);
        if (res.data?.success && res.data.booking) {
          const created = res.data.booking;
          toast.success('Booking request submitted.');
          setBookingSuccessModal({
            title: 'Booking Request Submitted',
            message: 'Your booking request has been submitted to nearby verified specialists in Indore.',
            primaryLabel: 'Track Appointment',
            onProceed: () => {
              setBookingSuccessModal(null);
              allowExitRef.current = true;
              navigation.replace('FindingProvider', {
                bookingId: created._id,
                initialNearbyCount: created.nearbyProviderCount || 8,
                serviceName: selectedService?.name,
                categoryName: selectedCategory?.name,
                addressText: fullAddress,
                city: city.trim(),
                totalAmount: created.pricing?.totalAmount || nonLabPricing.total,
              });
            },
          });
        }
      }
    } catch (err: any) {
      if (err.response?.data?.outsideIndore) {
        toast.error(INDORE_UNAVAILABLE_MESSAGE);
      } else {
        toast.error(
          err.response?.data?.message || 'Could not place booking request. Please check details and try again.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const chosenSummaryLabel = isLab
    ? selectedTests.length > 0
      ? `${selectedTests.length} ${selectedTests.length === 1 ? 'Test' : 'Tests'}`
      : 'Laboratory Tests'
    : selectedService?.name || (selectedCategory ? formatCategoryName(selectedCategory.name) : 'Select Service');

  const activeTotalPrice = isLab ? labPricing.total : selectedService ? nonLabPricing.total : null;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: Palette.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      {...edgeSwipeResponder.panHandlers}
    >
      {/* 4-Step Header Indicator */}
      <View style={[styles.topHeader, { paddingTop: Math.max(insets.top, Spacing[3]) }]}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            onPress={handleGoBack}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={20} color={Palette.primary} />
            <Text style={styles.backBtnText}>Back</Text>
          </TouchableOpacity>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.stepCounterText}>Step {step} of 4</Text>
            <Text style={styles.stepTitleText}>
              {step === 1 && (isLab ? 'Select Blood Tests' : 'Select Service')}
              {step === 2 && 'Confirm Location'}
              {step === 3 && (isLab ? 'Select Lab & Slot' : 'Specialist & Slot')}
              {step === 4 && 'Review & Confirm'}
            </Text>
          </View>
        </View>

        {/* Progress Bar */}
        <View style={styles.progressBarTrack}>
          <View style={[styles.progressBarFill, { width: `${(step / 4) * 100}%` }]} />
        </View>

        {(selectedTests.length > 0 || Boolean(selectedService)) && (
          <View style={styles.contextStrip}>
            <Text style={styles.contextStripText} numberOfLines={1}>
              {chosenSummaryLabel}
              {step >= 3 ? ` · ${dateOptions[selectedDateIndex]?.subtitle}, ${selectedSlot.startTime}` : ''}
            </Text>
            {activeTotalPrice !== null && (
              <Text style={styles.contextStripPrice}>₹{activeTotalPrice}</Text>
            )}
          </View>
        )}
      </View>

      <OfflineBanner visible={Boolean(catalogError && services.length === 0 && !loadingCatalog)} onRetry={loadCatalog} />

      <ScrollView
        ref={scrollViewRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: Spacing[4],
          paddingBottom: Math.max(insets.bottom + 96, 120),
        }}
      >
        {/* =========================================================================
            STEP 1: SELECT SERVICE / BLOOD TESTS (TEST SELECTION FIRST)
            ========================================================================= */}
        {step === 1 && (
          <View>
            <Text style={styles.sectionHeading}>Choose Healthcare Category</Text>

            {/* Category Filter Pills */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
              {categories.map((cat) => {
                const isSelected = selectedCategory?._id === cat._id;
                return (
                  <TouchableOpacity
                    key={cat._id}
                    onPress={() => {
                      setSelectedCategory(cat);
                      setSelectedService(null);
                      setSelectedLab(null);
                      setServiceSearch('');
                      setTestSearch('');
                      setTestCategoryFilter('ALL');
                    }}
                    style={[styles.categoryPill, isSelected && styles.categoryPillActive]}
                  >
                    <Text style={[styles.categoryPillText, isSelected && styles.categoryPillTextActive]}>
                      {formatCategoryName(cat.name)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {!loadingCatalog && catalogError && services.length === 0 ? (
              <EmptyState
                icon="cloud-offline-outline"
                title="Unable to Load Services"
                description={catalogError}
                actionLabel="Retry Loading Services"
                onAction={loadCatalog}
              />
            ) : loadingCatalog && services.length === 0 ? (
              <View style={{ gap: Spacing[3], marginVertical: Spacing[2] }}>
                <SkeletonCard />
                <SkeletonCard />
              </View>
            ) : isLab ? (
              /* ===================================================================
                 LAB TESTS: BLOOD TEST SELECTION FIRST (MULTI-TEST CART)
                 =================================================================== */
              <View>
                {/* COMPACT TOP ACTION BAR & TEST SUMMARY */}
                <View style={styles.topActionBarCard}>
                  <View style={styles.topActionBarHeaderRow}>
                    <View style={{ flex: 1, paddingRight: Spacing[2] }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[1], flexWrap: 'wrap' }}>
                        <Text style={styles.topActionBarCountText}>
                          {selectedTests.length} {selectedTests.length === 1 ? 'Test' : 'Tests'} Selected
                        </Text>
                        <Text style={styles.topActionBarSubtotalText}>
                          • ₹{labPricing.subtotal}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.topActionBarVisitText,
                          labPricing.isFreeVisit ? styles.topActionBarVisitTextFree : styles.topActionBarVisitTextPaid,
                        ]}
                      >
                        {selectedTests.length === 0
                          ? 'Select tests below to continue'
                          : labPricing.isFreeVisit
                          ? 'FREE Home Collection'
                          : `+₹${labPricing.visitingCharge} Visit (FREE > ₹${labPricing.threshold})`}
                      </Text>
                    </View>

                    {/* PROMINENT TOP CONTINUE BUTTON */}
                    <TouchableOpacity
                      disabled={selectedTests.length === 0}
                      onPress={() => goToStep(2)}
                      accessibilityRole="button"
                      accessibilityLabel={selectedTests.length === 0 ? 'Select tests first' : 'Continue to location step'}
                      style={[
                        styles.topContinueBtn,
                        selectedTests.length === 0 && styles.topContinueBtnDisabled,
                      ]}
                      activeOpacity={0.85}
                    >
                      <Text
                        style={[
                          styles.topContinueBtnText,
                          selectedTests.length === 0 && styles.topContinueBtnTextDisabled,
                        ]}
                      >
                        {selectedTests.length === 0 ? 'Select Tests' : 'Continue'}
                      </Text>
                      {selectedTests.length > 0 && (
                        <Ionicons name="arrow-forward" size={16} color={Palette.textInverse} style={{ marginLeft: Spacing[1] }} />
                      )}
                    </TouchableOpacity>
                  </View>

                  {/* Selected Tests Preview Chips (Instant Remove directly at top) */}
                  {selectedTests.length > 0 && (
                    <View style={{ marginTop: Spacing[2], paddingTop: Spacing[2], borderTopWidth: 1, borderTopColor: Palette.border }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing[1] }}>
                        <Text style={styles.chipHelpText}>
                          Selected tests (tap remove icon to edit):
                        </Text>
                        <TouchableOpacity
                          onPress={() => setSelectedTests([])}
                          style={styles.clearAllBtn}
                          accessibilityRole="button"
                          accessibilityLabel="Clear all selected tests"
                        >
                          <Text style={styles.clearAllText}>Clear All</Text>
                        </TouchableOpacity>
                      </View>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        {selectedTests.map((t) => (
                          <View key={t._id} style={styles.selectedTestChip}>
                            <Text style={styles.selectedTestChipText} numberOfLines={1}>
                              {t.name} (₹{t.basePrice})
                            </Text>
                            <TouchableOpacity
                              onPress={() => handleRemoveTest(t._id)}
                              accessibilityRole="button"
                              accessibilityLabel={`Remove ${t.name}`}
                              style={styles.chipRemoveBtn}
                            >
                              <Ionicons name="close-circle" size={18} color={Palette.danger} />
                            </TouchableOpacity>
                          </View>
                        ))}
                      </ScrollView>
                    </View>
                  )}

                  {/* Search Bar for Blood Tests */}
                  <View style={[styles.searchBoxRow, { marginTop: Spacing[2], marginBottom: 0 }]}>
                    <Ionicons name="search" size={18} color={Palette.textSubtle} />
                    <TextInput
                      style={styles.searchBoxInput}
                      placeholder="Search blood tests (CBC, Sugar, Lipid, Thyroid)..."
                      placeholderTextColor={Palette.textSubtle}
                      value={testSearch}
                      onChangeText={setTestSearch}
                      accessibilityLabel="Search blood tests"
                      returnKeyType="search"
                    />
                    {testSearch.length > 0 && (
                      <TouchableOpacity
                        onPress={() => setTestSearch('')}
                        accessibilityRole="button"
                        accessibilityLabel="Clear blood test search"
                        style={styles.iconClearBtn}
                      >
                        <Ionicons name="close-circle" size={20} color={Palette.textSubtle} />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {/* Available Blood Tests List */}
                <Text style={[styles.sectionHeading, { marginTop: Spacing[2] }]}>
                  Available Blood Tests ({filteredBloodTests.length})
                </Text>

                {filteredBloodTests.length === 0 ? (
                  <EmptyState
                    icon="flask-outline"
                    title="No matching tests found"
                    description="Try clearing or adjusting your search query."
                    actionLabel={testSearch ? 'Clear Search' : undefined}
                    onAction={testSearch ? () => setTestSearch('') : undefined}
                  />
                ) : (
                  filteredBloodTests.map((t) => {
                    const isSelected = selectedTests.some((item) => item._id === t._id);
                    const isPaidVisit = t.visitChargeType === 'PAID' && (t.visitChargeAmount || 0) > 0;

                    return (
                      <View key={t._id} style={[styles.bloodTestCard, isSelected && styles.bloodTestCardSelected]}>
                        <View style={{ flex: 1, paddingRight: Spacing[2] }}>
                          <Text style={styles.bloodTestTitle}>{t.name}</Text>
                          {t.description ? (
                            <Text style={styles.bloodTestDesc} numberOfLines={2}>
                              {t.description}
                            </Text>
                          ) : null}

                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2], marginTop: Spacing[2], flexWrap: 'wrap' }}>
                            <Text style={styles.bloodTestPrice}>₹{t.basePrice}</Text>
                            <Badge
                              label={isPaidVisit ? `₹${t.visitChargeAmount} visit (FREE > ₹${selectedLab?.visitingChargeThreshold || 350})` : 'FREE Home Collection'}
                              variant={isPaidVisit ? 'warning' : 'success'}
                            />
                          </View>
                        </View>

                        {/* Add/Remove Action Button */}
                        <TouchableOpacity
                          onPress={() => handleToggleTest(t)}
                          accessibilityRole="button"
                          accessibilityLabel={isSelected ? `Remove ${t.name}` : `Add ${t.name}`}
                          style={[styles.testActionToggleBtn, isSelected && styles.testActionToggleBtnActive]}
                        >
                          <Ionicons
                            name={isSelected ? 'checkmark-circle' : 'add-circle-outline'}
                            size={18}
                            color={isSelected ? Palette.textInverse : Palette.primary}
                          />
                          <Text
                            style={[
                              styles.testActionToggleBtnText,
                              isSelected && styles.testActionToggleBtnTextActive,
                            ]}
                          >
                            {isSelected ? 'Added' : 'Add Test'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })
                )}
              </View>
            ) : (
              /* ===================================================================
                 NON-LAB SERVICES: PHYSIO, OT, ELDER CARE
                 =================================================================== */
              <View>
                <View style={styles.searchBoxRow}>
                  <Ionicons name="search" size={18} color={Palette.textSubtle} />
                  <TextInput
                    style={styles.searchBoxInput}
                    placeholder={`Search ${selectedCategory?.name ? formatCategoryName(selectedCategory.name) : 'services'}...`}
                    placeholderTextColor={Palette.textSubtle}
                    value={serviceSearch}
                    onChangeText={setServiceSearch}
                    accessibilityLabel="Search healthcare services"
                    returnKeyType="search"
                  />
                  {serviceSearch.length > 0 && (
                    <TouchableOpacity
                      onPress={() => setServiceSearch('')}
                      accessibilityRole="button"
                      accessibilityLabel="Clear service search"
                      style={styles.iconClearBtn}
                    >
                      <Ionicons name="close-circle" size={20} color={Palette.textSubtle} />
                    </TouchableOpacity>
                  )}
                </View>

                {filteredServices.length === 0 ? (
                  <EmptyState
                    icon="medkit-outline"
                    title="No services found"
                    description="No services match your current filter in this category."
                    actionLabel={serviceSearch ? 'Clear Search' : undefined}
                    onAction={serviceSearch ? () => setServiceSearch('') : undefined}
                  />
                ) : (
                  filteredServices.map((srv) => {
                    const isSelected = selectedService?._id === srv._id;
                    return (
                      <TouchableOpacity
                        key={srv._id}
                        accessibilityRole="button"
                        onPress={() => {
                          setSelectedService(srv);
                          goToStep(2); // Proceed to Step 2 Location
                        }}
                        style={[styles.serviceCard, isSelected && styles.serviceCardActive]}
                      >
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing[2] }}>
                            <Text style={[styles.serviceTitle, { flex: 1 }]}>{srv.name}</Text>
                            <Text style={styles.serviceDuration}>{srv.durationMinutes} mins</Text>
                          </View>
                          <Text style={styles.serviceDesc} numberOfLines={2}>
                            {srv.description}
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2], marginTop: Spacing[2], flexWrap: 'wrap' }}>
                            <Text style={styles.servicePrice}>₹{srv.basePrice}</Text>
                            {srv.originalPrice && srv.originalPrice > srv.basePrice && (
                              <Text style={styles.serviceOrigPrice}>₹{srv.originalPrice}</Text>
                            )}
                            {srv.discountPercent ? (
                              <Badge label={`${srv.discountPercent}% OFF`} variant="success" />
                            ) : null}
                          </View>
                        </View>
                        <Ionicons name="chevron-forward" size={20} color={Palette.primary} style={{ marginLeft: Spacing[2] }} />
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            )}
          </View>
        )}

        {/* =========================================================================
            STEP 2: LOCATION & INDORE VALIDATION
            ========================================================================= */}
        {step === 2 && (
          <View>
            <View style={styles.cardBox}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing[3], gap: Spacing[2] }}>
                <Text style={[styles.sectionHeadingNoMargin, { flex: 1 }]}>Confirm Service Location</Text>
                <TouchableOpacity
                  onPress={handleUseCurrentLocation}
                  disabled={locLoading}
                  accessibilityRole="button"
                  accessibilityLabel="Detect current GPS location"
                  style={styles.gpsBtn}
                >
                  <Ionicons name="navigate" size={16} color={Palette.primary} />
                  <Text style={styles.gpsBtnText}>{locLoading ? 'Locating...' : 'Use GPS'}</Text>
                </TouchableOpacity>
              </View>

              {locStatusMsg ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[1], marginBottom: Spacing[3] }}>
                  <Ionicons name="location-outline" size={16} color={Palette.infoText} />
                  <Text style={{ fontSize: FontSize.sm, color: Palette.infoText, fontWeight: '600', flex: 1 }}>
                    {locStatusMsg}
                  </Text>
                </View>
              ) : null}

              {/* Form Inputs */}
              <Text style={styles.inputLabel}>House / Flat / Building No. *</Text>
              <TextInput
                ref={houseRef}
                style={[styles.textInputBox, fieldErrors.houseNumber && styles.textInputBoxError]}
                placeholder="e.g. Flat 304, Royal Heights"
                placeholderTextColor={Palette.textSubtle}
                value={houseNumber}
                onChangeText={(val) => {
                  setHouseNumber(val);
                  if (fieldErrors.houseNumber) handleFieldBlur('houseNumber', val);
                }}
                onBlur={() => handleFieldBlur('houseNumber', houseNumber)}
                autoComplete="street-address"
                returnKeyType="next"
                onSubmitEditing={() => streetRef.current?.focus()}
              />
              {fieldErrors.houseNumber ? <Text style={styles.fieldErrorText}>{fieldErrors.houseNumber}</Text> : null}

              <Text style={styles.inputLabel}>Street / Road / Lane</Text>
              <TextInput
                ref={streetRef}
                style={styles.textInputBox}
                placeholder="e.g. Ring Road, MG Road"
                placeholderTextColor={Palette.textSubtle}
                value={street}
                onChangeText={setStreet}
                autoComplete="street-address"
                returnKeyType="next"
                onSubmitEditing={() => areaRef.current?.focus()}
              />

              <Text style={styles.inputLabel}>Area / Locality in Indore *</Text>
              <TextInput
                ref={areaRef}
                style={[styles.textInputBox, fieldErrors.area && styles.textInputBoxError]}
                placeholder="e.g. Vijay Nagar, Palasia, Rajwada"
                placeholderTextColor={Palette.textSubtle}
                value={area}
                onChangeText={(val) => {
                  setArea(val);
                  if (fieldErrors.area) handleFieldBlur('area', val);
                }}
                onBlur={() => handleFieldBlur('area', area)}
                returnKeyType="next"
                onSubmitEditing={() => cityRef.current?.focus()}
              />
              {fieldErrors.area ? <Text style={styles.fieldErrorText}>{fieldErrors.area}</Text> : null}

              <View style={{ flexDirection: 'row', gap: Spacing[3] }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>City *</Text>
                  <TextInput
                    ref={cityRef}
                    style={[styles.textInputBox, fieldErrors.city && styles.textInputBoxError]}
                    placeholder="Indore"
                    placeholderTextColor={Palette.textSubtle}
                    value={city}
                    onChangeText={(val) => {
                      setCity(val);
                      if (fieldErrors.city) handleFieldBlur('city', val);
                    }}
                    onBlur={() => handleFieldBlur('city', city)}
                    returnKeyType="next"
                    onSubmitEditing={() => pincodeRef.current?.focus()}
                  />
                  {fieldErrors.city ? <Text style={styles.fieldErrorText}>{fieldErrors.city}</Text> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>6-Digit PIN Code *</Text>
                  <TextInput
                    ref={pincodeRef}
                    style={[styles.textInputBox, fieldErrors.pincode && styles.textInputBoxError]}
                    placeholder="452001"
                    placeholderTextColor={Palette.textSubtle}
                    keyboardType="number-pad"
                    maxLength={6}
                    autoComplete="postal-code"
                    value={pincode}
                    onChangeText={(val) => {
                      setPincode(val);
                      if (fieldErrors.pincode) handleFieldBlur('pincode', val);
                    }}
                    onBlur={() => handleFieldBlur('pincode', pincode)}
                  />
                  {fieldErrors.pincode ? <Text style={styles.fieldErrorText}>{fieldErrors.pincode}</Text> : null}
                </View>
              </View>

              {/* Address Preview */}
              <View style={styles.addressPreviewBox}>
                <Text style={styles.addressPreviewLabel}>CONFIRMED ADDRESS</Text>
                <Text style={styles.addressPreviewValue}>
                  {`${houseNumber} ${street} ${area}`.trim() || 'Enter address above'}, {city} ({pincode})
                </Text>
              </View>

              {/* INDORE AVAILABILITY VALIDATION CARD */}
              {!indoreCheck.isIndore ? (
                <View style={styles.indoreUnavailableCard}>
                  <Ionicons name="location-outline" size={28} color={Palette.warningText} style={{ alignSelf: 'center', marginBottom: Spacing[1] }} />
                  <Text style={styles.indoreUnavailableTitle}>Service Not Available in Your Area</Text>
                  <Text style={styles.indoreUnavailableText}>{INDORE_UNAVAILABLE_MESSAGE}</Text>
                </View>
              ) : (
                <View style={styles.indoreAvailableBadge}>
                  <Ionicons name="checkmark-circle" size={18} color={Palette.successText} />
                  <Text style={styles.indoreAvailableText}>
                    Service is available in Indore. Verified specialists operate in your area.
                  </Text>
                </View>
              )}

              <Button
                title={isLab ? 'Continue to Select Laboratory' : 'Continue to Schedule'}
                onPress={handleContinueFromLocation}
                fullWidth
                size="lg"
                rightIcon="arrow-forward"
                style={{ marginTop: Spacing[4] }}
              />
            </View>
          </View>
        )}

        {/* =========================================================================
            STEP 3: SELECT LABORATORY (LABS) OR SPECIALIST & SLOT (NON-LAB)
            ========================================================================= */}
        {step === 3 && (
          <View>
            <View style={styles.cardBox}>
              {!loadingCatalog && catalogError && services.length === 0 ? (
              <EmptyState
                icon="cloud-offline-outline"
                title="Unable to Load Services"
                description={catalogError}
                actionLabel="Retry Loading Services"
                onAction={loadCatalog}
              />
            ) : loadingCatalog && services.length === 0 ? (
              <SkeletonCard />
            ) : isLab ? (
                /* ===================================================================
                   LAB TESTS: DIAGNOSTIC DISCOVERY (NEARBY <= 5KM + SEARCH OUTSIDE)
                   =================================================================== */
                <View>
                  <Text style={styles.sectionHeadingNoMargin}>Select Diagnostic Centre</Text>
                  <Text style={styles.cardHeaderSub}>
                    Showing verified Indore laboratories offering all {selectedTests.length} selected tests
                  </Text>

                  {/* Search Bar for Laboratories */}
                  <View style={[styles.searchBoxRow, { marginTop: Spacing[3], marginBottom: Spacing[2] }]}>
                    <Ionicons name="search" size={18} color={Palette.textSubtle} />
                    <TextInput
                      style={styles.searchBoxInput}
                      placeholder="Search laboratories by name or area..."
                      placeholderTextColor={Palette.textSubtle}
                      value={labSearch}
                      onChangeText={setLabSearch}
                      accessibilityLabel="Search laboratories"
                    />
                    {labSearch.length > 0 && (
                      <TouchableOpacity
                        onPress={() => setLabSearch('')}
                        accessibilityRole="button"
                        accessibilityLabel="Clear lab search"
                        style={styles.iconClearBtn}
                      >
                        <Ionicons name="close-circle" size={20} color={Palette.textSubtle} />
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* Filter & Sort Controls */}
                  <View style={{ flexDirection: 'row', gap: Spacing[2], marginBottom: Spacing[3], flexWrap: 'wrap' }}>
                    <TouchableOpacity
                      onPress={() => setNearbyOnly(!nearbyOnly)}
                      accessibilityRole="button"
                      style={[styles.filterToggleBtn, nearbyOnly && styles.filterToggleBtnActive]}
                    >
                      <Text style={[styles.filterToggleBtnText, nearbyOnly && styles.filterToggleBtnTextActive]}>
                        {nearbyOnly ? 'Nearby (<= 5 KM) Active' : 'All Indore'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => setLabSort(labSort === 'nearest' ? 'rating' : 'nearest')}
                      accessibilityRole="button"
                      style={styles.filterToggleBtn}
                    >
                      <Text style={styles.filterToggleBtnText}>
                        Sort: {labSort === 'nearest' ? 'Nearest First' : 'Highest Rating'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {labSwitchNotice ? (
                    <View style={styles.switchNoticeBox}>
                      <Ionicons name="information-circle" size={16} color={Palette.infoText} />
                      <Text style={styles.switchNoticeText}>{labSwitchNotice}</Text>
                    </View>
                  ) : null}

                  {/* Loading Indicator */}
                  {loadingLabs ? (
                    <View style={{ paddingVertical: Spacing[3], gap: Spacing[2] }}>
                      <SkeletonCard />
                      <Text style={{ fontSize: FontSize.xs, color: Palette.textMuted, textAlign: 'center' }}>
                        Searching verified diagnostic centres offering your tests...
                      </Text>
                    </View>
                  ) : labs.length === 0 ? (
                    <EmptyState
                      icon="flask-outline"
                      title="No Diagnostic Centres Found"
                      description={`No laboratory in this radius offers all ${selectedTests.length} selected tests.`}
                      actionLabel="Search Across All Indore"
                      onAction={() => {
                        setNearbyOnly(false);
                        setLabSearch('');
                      }}
                    />
                  ) : (
                    /* Eligible Laboratories Cards */
                    labs.map((l) => {
                      const isSelected = selectedLab?._id === l._id;
                      const hasRealRating = typeof l.rating === 'number' && l.rating > 0;
                      return (
                        <TouchableOpacity
                          key={l._id}
                          accessibilityRole="button"
                          onPress={() => {
                            setSelectedLab(l);
                            setLabSwitchNotice(
                              `Selected ${l.labName}. Availability and pricing confirmed for your tests.`
                            );
                          }}
                          style={[styles.labItemCard, isSelected && styles.labItemCardActive]}
                        >
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing[2] }}>
                            <Text style={[styles.labNameText, { flex: 1 }]}>{l.labName}</Text>
                            <Badge label="Verified" variant="success" />
                          </View>

                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[3], marginVertical: Spacing[1], alignItems: 'center' }}>
                            {hasRealRating ? (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[1] }}>
                                <Ionicons name="star" size={14} color={Palette.warningText} />
                                <Text style={styles.ratingText}>
                                  {Number(l.rating).toFixed(1)} ({l.totalReviews || 0} reviews)
                                </Text>
                              </View>
                            ) : null}
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[1] }}>
                              <Ionicons name="navigate-outline" size={14} color={Palette.infoText} />
                              <Text style={styles.distanceText}>
                                {l.formattedDistance || (l.distanceKm ? `${l.distanceKm} KM away` : 'Indore')}
                              </Text>
                            </View>
                          </View>

                          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: Spacing[1], marginBottom: Spacing[1] }}>
                            <Ionicons name="location-outline" size={14} color={Palette.textMuted} style={{ marginTop: 2 }} />
                            <Text style={[styles.labAddressText, { flex: 1 }]}>
                              {l.addressLine1}, {l.city}
                            </Text>
                          </View>

                          {/* Home Collection Rule Notice */}
                          <View style={styles.visitFeeNotice}>
                            <Text style={styles.visitFeeNoticeText}>
                              Home Collection: FREE above ₹350 (else ₹{l.visitingChargeAmount || 50})
                            </Text>
                          </View>

                          {/* All Tests Availability Badge */}
                          <View style={styles.testsAvailableBadge}>
                            <Ionicons name="checkmark-done" size={16} color={Palette.successText} />
                            <Text style={styles.testsAvailableBadgeText}>
                              All {selectedTests.length} selected tests available here
                            </Text>
                          </View>

                          <View
                            style={[
                              styles.selectLabActionBtn,
                              isSelected && styles.selectLabActionBtnActive,
                            ]}
                          >
                            {isSelected && <Ionicons name="checkmark" size={16} color={Palette.textInverse} style={{ marginRight: Spacing[1] }} />}
                            <Text
                              style={[
                                styles.selectLabActionBtnText,
                                isSelected && styles.selectLabActionBtnTextActive,
                              ]}
                            >
                              {isSelected ? 'Selected Laboratory' : 'Select This Laboratory'}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })
                  )}
                </View>
              ) : (
                /* ===================================================================
                   NON-LAB: CARE PLAN & SPECIALIST PREFERENCE
                   =================================================================== */
                <View>
                  <Text style={styles.sectionHeadingNoMargin}>Care Plan & Specialist</Text>
                  <View style={{ marginTop: 12 }}>
                    <Text style={styles.inputLabel}>Select Care Plan</Text>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                      <TouchableOpacity
                        onPress={() => setBookingPlan('SINGLE')}
                        style={[styles.planCard, bookingPlan === 'SINGLE' && styles.planCardActive]}
                      >
                        <Text style={styles.planCardTitle}>Single</Text>
                        <Text style={styles.planCardPrice}>₹{selectedService?.basePrice || 450}</Text>
                        <Text style={styles.planCardSub}>1 Visit</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => setBookingPlan('WEEKLY')}
                        style={[styles.planCard, bookingPlan === 'WEEKLY' && styles.planCardActive]}
                      >
                        <Text style={styles.planCardTitle}>Weekly</Text>
                        <Text style={styles.planCardPrice}>₹{selectedCategory?.slug?.includes('physio') ? 440 : 540}</Text>
                        <Text style={styles.planCardSub}>5 Visits</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => setBookingPlan('MONTHLY')}
                        style={[styles.planCard, bookingPlan === 'MONTHLY' && styles.planCardActive]}
                      >
                        <Text style={styles.planCardTitle}>Monthly</Text>
                        <Text style={styles.planCardPrice}>₹{selectedCategory?.slug?.includes('physio') ? 430 : 530}</Text>
                        <Text style={styles.planCardSub}>20 Visits</Text>
                      </TouchableOpacity>
                    </View>

                    {/* Specialist Preference */}
                    <Text style={[styles.inputLabel, { marginTop: 14 }]}>Specialist Assignment</Text>
                    <TouchableOpacity
                      onPress={() => setSelectedProvider(null)}
                      style={[styles.providerAutoCard, selectedProvider === null && styles.providerAutoCardActive]}
                    >
                      <Ionicons name="shield-checkmark" size={20} color={selectedProvider === null ? '#0284c7' : '#64748b'} />
                      <View style={{ flex: 1, marginLeft: 8 }}>
                        <Text style={{ fontWeight: '800', fontSize: 13, color: '#0f172a' }}>
                          Any Available Verified Specialist (Auto-Match)
                        </Text>
                        <Text style={{ fontSize: 11, color: '#64748b' }}>
                          Recommended • Fast dispatch to verified professionals nearby in Indore
                        </Text>
                      </View>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* Date Selection */}
              <Text style={[styles.inputLabel, { marginTop: 16 }]}>
                {isLab ? 'Select Sample Collection Date' : 'Select Appointment Date'}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
                {dateOptions.map((opt, idx) => {
                  const isSelected = selectedDateIndex === idx;
                  return (
                    <TouchableOpacity
                      key={opt.dateStr}
                      onPress={() => setSelectedDateIndex(idx)}
                      style={[styles.dateOptionPill, isSelected && styles.dateOptionPillActive]}
                    >
                      <Text style={[styles.dateOptionTitle, isSelected && styles.dateOptionTitleActive]}>
                        {opt.title}
                      </Text>
                      <Text style={[styles.dateOptionSub, isSelected && styles.dateOptionSubActive]}>
                        {opt.subtitle}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Slot Selection */}
              <Text style={[styles.inputLabel, { marginTop: 10 }]}>Select 1-Hour Time Slot</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                {STANDARD_TIME_SLOTS.map((slot) => {
                  const isSelected = selectedSlot.id === slot.id;
                  return (
                    <TouchableOpacity
                      key={slot.id}
                      onPress={() => setSelectedSlot(slot)}
                      style={[styles.slotPill, isSelected && styles.slotPillActive]}
                    >
                      <Text style={[styles.slotPillText, isSelected && styles.slotPillTextActive]}>
                        {slot.label}
                      </Text>
                      {slot.badge && (
                        <Text style={[styles.slotBadgeText, isSelected && styles.slotBadgeTextActive]}>
                          • Fasting
                        </Text>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Button
                title={isLab && !selectedLab ? 'Select a Laboratory to Continue' : 'Review Booking'}
                disabled={isLab && !selectedLab}
                onPress={() => goToStep(4)}
                fullWidth
                size="lg"
                rightIcon={!(isLab && !selectedLab) ? 'arrow-forward' : undefined}
                style={{ marginTop: Spacing[6] }}
              />
            </View>
          </View>
        )}

        {/* =========================================================================
            STEP 4: REVIEW & CONFIRM (CONSOLIDATED ORDER & ASSURANCE)
            ========================================================================= */}
        {step === 4 && (
          <View>
            <View style={styles.cardBox}>
              <Text style={styles.sectionHeadingNoMargin}>Review Booking Summary</Text>

              {/* Summary Header */}
              <View style={styles.summaryItemBox}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing[2] }}>
                  <Text style={{ fontFamily: FontFamily, fontWeight: '700', fontSize: FontSize.base, color: Palette.text, flex: 1 }}>
                    {isLab ? selectedLab?.labName || 'Diagnostic Centre' : selectedService?.name || 'Healthcare Visit'}
                  </Text>
                  {isLab && <Badge label="Verified Lab" variant="success" />}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[1], marginTop: Spacing[2] }}>
                  <Ionicons name="calendar-outline" size={15} color={Palette.textMuted} />
                  <Text style={{ fontSize: FontSize.sm, color: Palette.textMuted, flex: 1 }}>
                    Scheduled: {dateOptions[selectedDateIndex]?.dateStr} ({selectedSlot.label})
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: Spacing[1], marginTop: Spacing[1] }}>
                  <Ionicons name="location-outline" size={15} color={Palette.textMuted} style={{ marginTop: 2 }} />
                  <Text style={{ fontSize: FontSize.sm, color: Palette.textMuted, flex: 1 }}>
                    Service Address: {houseNumber} {street} {area}, {city} ({pincode})
                  </Text>
                </View>
              </View>

              {/* Itemized Price Breakdown */}
              <View style={styles.priceBreakdownBox}>
                <Text style={{ fontWeight: '700', fontSize: FontSize.sm, color: Palette.text, marginBottom: Spacing[2] }}>
                  {isLab ? `Selected Blood Tests (${selectedTests.length})` : 'Service Breakdown'}
                </Text>

                {!loadingCatalog && catalogError && services.length === 0 ? (
              <EmptyState
                icon="cloud-offline-outline"
                title="Unable to Load Services"
                description={catalogError}
                actionLabel="Retry Loading Services"
                onAction={loadCatalog}
              />
            ) : loadingCatalog && services.length === 0 ? (
              <SkeletonCard />
            ) : isLab ? (
                  /* Itemized list of all selected tests */
                  <View style={{ marginBottom: Spacing[2] }}>
                    {selectedTests.map((t) => (
                      <View key={t._id} style={styles.itemizedTestRow}>
                        <Text style={styles.itemizedTestName}>{t.name}</Text>
                        <Text style={styles.itemizedTestPrice}>₹{t.basePrice}</Text>
                      </View>
                    ))}
                    <View style={styles.itemizedDivider} />
                    <View style={styles.priceRow}>
                      <Text style={styles.priceRowLabel}>Tests Subtotal</Text>
                      <Text style={styles.priceRowVal}>₹{labPricing.subtotal}</Text>
                    </View>
                    <View style={styles.priceRow}>
                      <Text style={styles.priceRowLabel}>Home Visiting Charges</Text>
                      <Text
                        style={[
                          styles.priceRowVal,
                          labPricing.isFreeVisit && { color: Palette.successText, fontWeight: '700' },
                        ]}
                      >
                        {labPricing.isFreeVisit ? `FREE (Orders > ₹${labPricing.threshold})` : `₹${labPricing.visitingCharge}`}
                      </Text>
                    </View>
                    {!labPricing.isFreeVisit && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[1], marginTop: Spacing[1] }}>
                        <Ionicons name="information-circle-outline" size={16} color={Palette.infoText} />
                        <Text style={{ fontSize: FontSize.xs, color: Palette.infoText, flex: 1 }}>
                          Tip: Add ₹{Math.max(1, labPricing.threshold + 1 - labPricing.subtotal)} more in blood tests to get FREE home collection.
                        </Text>
                      </View>
                    )}
                    <View style={[styles.priceRow, styles.totalRow]}>
                      <Text style={styles.totalRowLabel}>Total Amount Payable</Text>
                      <Text style={styles.totalRowVal}>₹{labPricing.total}</Text>
                    </View>
                  </View>
                ) : (
                  /* Non-lab service pricing */
                  <View>
                    <View style={styles.priceRow}>
                      <Text style={styles.priceRowLabel}>
                        {selectedService?.name} ({nonLabPricing.visitCount} {nonLabPricing.visitCount === 1 ? 'Visit' : 'Visits'})
                      </Text>
                      <Text style={styles.priceRowVal}>₹{nonLabPricing.subtotal}</Text>
                    </View>
                    {nonLabPricing.discountStr ? (
                      <View style={styles.priceRow}>
                        <Text style={[styles.priceRowLabel, { color: Palette.successText }]}>Plan Discount</Text>
                        <Text style={[styles.priceRowVal, { color: Palette.successText }]}>{nonLabPricing.discountStr}</Text>
                      </View>
                    ) : null}
                    <View style={[styles.priceRow, styles.totalRow]}>
                      <Text style={styles.totalRowLabel}>Total Amount Payable</Text>
                      <Text style={styles.totalRowVal}>₹{nonLabPricing.total}</Text>
                    </View>
                  </View>
                )}
              </View>

              {/* POST-SERVICE PAYMENT ASSURANCE (NO ADVANCE COLLECTION) */}
              <View style={styles.postServiceAssuranceBox}>
                <Ionicons name="shield-checkmark" size={22} color={Palette.successText} />
                <View style={{ flex: 1, marginLeft: Spacing[2] }}>
                  <Text style={{ fontSize: FontSize.sm, fontWeight: '700', color: Palette.successText }}>
                    Payment is collected only after service completion.
                  </Text>
                  <Text style={{ fontSize: FontSize.xs, color: Palette.successText, marginTop: Spacing[1] }}>
                    No advance payment required. You pay securely once the appointment or sample collection is complete.
                  </Text>
                </View>
              </View>

              {/* Optional Notes */}
              <Text style={[styles.inputLabel, { marginTop: Spacing[3] }]}>
                {isLab ? 'Notes for Phlebotomist (Optional)' : 'Special Instructions (Optional)'}
              </Text>
              <TextInput
                style={[styles.textInputBox, { minHeight: TouchTarget.minHeight }]}
                placeholder="e.g. Ring doorbell twice, patient is elderly, fasting confirmed..."
                placeholderTextColor={Palette.textSubtle}
                value={notes}
                onChangeText={setNotes}
              />

              {/* Final Submit Button */}
              <Button
                title={isLab ? 'Confirm Consolidated Booking' : 'Confirm Booking'}
                loading={submitting}
                disabled={submitting}
                onPress={handleConfirmBooking}
                fullWidth
                size="lg"
                leftIcon="checkmark-circle-outline"
                style={{ marginTop: Spacing[4] }}
              />
            </View>
          </View>
        )}
      </ScrollView>

      {/* Floating Persistent Cart Bar (Step 1 Lab Tests) */}
      {step === 1 && isLab && selectedTests.length > 0 && (
        <View style={[styles.floatingCartBar, { bottom: Math.max(insets.bottom, Spacing[3]) }]}>
          <View style={{ flex: 1, paddingRight: Spacing[2] }}>
            <Text style={{ color: Palette.textInverse, fontWeight: '700', fontSize: FontSize.sm }}>
              {selectedTests.length} {selectedTests.length === 1 ? 'Test' : 'Tests'} • ₹{labPricing.subtotal}
            </Text>
            <Text
              style={{
                color: labPricing.isFreeVisit ? Palette.brandNeon : Palette.warning,
                fontSize: FontSize.xs,
                fontWeight: '600',
              }}
            >
              Visiting Charges: {labPricing.isFreeVisit ? 'FREE (₹0)' : `₹${labPricing.visitingCharge}`}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => goToStep(2)}
            accessibilityRole="button"
            accessibilityLabel="Proceed to step 2 location"
            style={styles.floatingCartBtn}
          >
            <Text style={styles.floatingCartBtnText}>Continue</Text>
            <Ionicons name="arrow-forward" size={16} color={Palette.textInverse} style={{ marginLeft: Spacing[1] }} />
          </TouchableOpacity>
        </View>
      )}

      {/* Booking Confirmation Modal */}
      <Modal
        open={Boolean(bookingSuccessModal)}
        onClose={() => bookingSuccessModal?.onProceed()}
        title={bookingSuccessModal?.title || 'Booking Confirmed'}
        closeOnBackdrop={false}
        footer={
          bookingSuccessModal ? (
            <Button
              title={bookingSuccessModal.primaryLabel}
              onPress={bookingSuccessModal.onProceed}
              fullWidth
            />
          ) : null
        }
      >
        <Text style={{ fontSize: FontSize.base, color: Palette.textSecondary, lineHeight: 22 }}>
          {bookingSuccessModal?.message}
        </Text>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  topHeader: {
    backgroundColor: Palette.surface,
    paddingHorizontal: Spacing[4],
    paddingTop: Spacing[3],
    paddingBottom: Spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing[2],
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    minHeight: TouchTarget.minHeight,
    minWidth: TouchTarget.minWidth,
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.surface,
  },
  backBtnText: {
    fontFamily: FontFamily,
    color: Palette.primary,
    fontWeight: '700',
    fontSize: FontSize.sm,
  },
  stepCounterText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.primary,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  stepTitleText: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  progressBarTrack: {
    height: 4,
    backgroundColor: Palette.border,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: Palette.primary,
  },
  contextStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing[2],
    paddingTop: Spacing[2],
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    gap: Spacing[2],
  },
  contextStripText: {
    fontFamily: FontFamily,
    flex: 1,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.textSecondary,
  },
  contextStripPrice: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.primary,
  },
  sectionHeading: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: Spacing[2],
  },
  sectionHeadingNoMargin: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  categoryPill: {
    paddingHorizontal: Spacing[4],
    minHeight: TouchTarget.minHeight,
    justifyContent: 'center',
    borderRadius: Radius.full,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    marginRight: Spacing[2],
  },
  categoryPillActive: {
    backgroundColor: Palette.primary,
    borderColor: Palette.primary,
  },
  categoryPillText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.textSecondary,
  },
  categoryPillTextActive: {
    color: Palette.textInverse,
    fontWeight: '700',
  },
  searchBoxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing[3],
    marginBottom: Spacing[3],
    minHeight: TouchTarget.minHeight,
  },
  searchBoxInput: {
    fontFamily: FontFamily,
    flex: 1,
    minHeight: TouchTarget.minHeight,
    marginLeft: Spacing[2],
    fontSize: FontSize.base,
    color: Palette.text,
  },
  iconClearBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -Spacing[2],
  },
  topActionBarCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.border,
    marginBottom: Spacing[3],
  },
  topActionBarHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topActionBarCountText: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  topActionBarSubtotalText: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.primary,
  },
  topActionBarVisitText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    marginTop: Spacing[1],
  },
  topActionBarVisitTextFree: {
    color: Palette.successText,
  },
  topActionBarVisitTextPaid: {
    color: Palette.warningText,
  },
  topContinueBtn: {
    backgroundColor: Palette.primary,
    paddingHorizontal: Spacing[4],
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topContinueBtnDisabled: {
    backgroundColor: Palette.borderStrong,
  },
  topContinueBtnText: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontSize: FontSize.sm,
    fontWeight: '700',
  },
  topContinueBtnTextDisabled: {
    color: Palette.textMuted,
  },
  chipHelpText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.textMuted,
  },
  clearAllBtn: {
    minHeight: TouchTarget.minHeight,
    justifyContent: 'center',
    paddingHorizontal: Spacing[2],
  },
  clearAllText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.dangerText,
    fontWeight: '700',
  },
  selectedTestChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.infoBg,
    borderWidth: 1,
    borderColor: Palette.infoBorder,
    borderRadius: Radius.full,
    paddingLeft: Spacing[3],
    paddingRight: Spacing[1],
    minHeight: 36,
    marginRight: Spacing[2],
  },
  selectedTestChipText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.text,
    maxWidth: 160,
  },
  chipRemoveBtn: {
    minWidth: 32,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bloodTestCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[3],
    marginBottom: Spacing[2],
    borderWidth: 1,
    borderColor: Palette.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bloodTestCardSelected: {
    borderColor: Palette.primary,
    backgroundColor: Palette.primaryLight,
  },
  bloodTestTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  bloodTestDesc: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
    marginTop: Spacing[1],
  },
  bloodTestPrice: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.primary,
  },
  testActionToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    paddingHorizontal: Spacing[3],
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.primary,
    backgroundColor: Palette.surface,
  },
  testActionToggleBtnActive: {
    backgroundColor: Palette.primary,
  },
  testActionToggleBtnText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.primary,
  },
  testActionToggleBtnTextActive: {
    color: Palette.textInverse,
  },
  serviceCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    marginBottom: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.border,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TouchTarget.minHeight,
  },
  serviceCardActive: {
    borderColor: Palette.primary,
    backgroundColor: Palette.primaryLight,
  },
  serviceTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  serviceDuration: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    fontWeight: '600',
  },
  serviceDesc: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
    marginTop: Spacing[1],
  },
  servicePrice: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.primary,
  },
  serviceOrigPrice: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSubtle,
    textDecorationLine: 'line-through',
  },
  cardBox: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
  },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    paddingHorizontal: Spacing[3],
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.sm,
    backgroundColor: Palette.primaryLight,
    borderWidth: 1,
    borderColor: Palette.primaryBorder,
  },
  gpsBtnText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.primary,
  },
  inputLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.textSecondary,
    marginTop: Spacing[3],
    marginBottom: Spacing[1],
  },
  textInputBox: {
    fontFamily: FontFamily,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing[3],
    minHeight: TouchTarget.minHeight,
    fontSize: FontSize.base,
    color: Palette.text,
  },
  textInputBoxError: {
    borderColor: Palette.danger,
  },
  fieldErrorText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.dangerText,
    marginTop: Spacing[1],
    fontWeight: '600',
  },
  addressPreviewBox: {
    backgroundColor: Palette.surfaceSubtle,
    padding: Spacing[3],
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.border,
    marginTop: Spacing[3],
  },
  addressPreviewLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    fontWeight: '700',
  },
  addressPreviewValue: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
    marginTop: Spacing[1],
  },
  indoreUnavailableCard: {
    backgroundColor: Palette.warningBg,
    borderWidth: 1,
    borderColor: Palette.warningBorder,
    borderRadius: Radius.md,
    padding: Spacing[3],
    marginTop: Spacing[3],
  },
  indoreUnavailableTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.warningText,
    textAlign: 'center',
    marginBottom: Spacing[1],
  },
  indoreUnavailableText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.warningText,
    textAlign: 'center',
    lineHeight: 20,
  },
  indoreAvailableBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    backgroundColor: Palette.successBg,
    borderWidth: 1,
    borderColor: Palette.successBorder,
    borderRadius: Radius.sm,
    padding: Spacing[3],
    marginTop: Spacing[3],
  },
  indoreAvailableText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.successText,
    flex: 1,
  },
  cardHeaderSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: Spacing[1],
  },
  filterToggleBtn: {
    paddingHorizontal: Spacing[3],
    minHeight: TouchTarget.minHeight,
    justifyContent: 'center',
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.surfaceSubtle,
  },
  filterToggleBtnActive: {
    backgroundColor: Palette.primary,
    borderColor: Palette.primary,
  },
  filterToggleBtnText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.textSecondary,
  },
  filterToggleBtnTextActive: {
    color: Palette.textInverse,
    fontWeight: '700',
  },
  switchNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    backgroundColor: Palette.infoBg,
    borderWidth: 1,
    borderColor: Palette.infoBorder,
    borderRadius: Radius.sm,
    padding: Spacing[2],
    marginBottom: Spacing[3],
  },
  switchNoticeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.infoText,
    fontWeight: '600',
    flex: 1,
  },
  labItemCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[3],
    marginBottom: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.border,
  },
  labItemCardActive: {
    borderColor: Palette.primary,
    backgroundColor: Palette.primaryLight,
  },
  labNameText: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  ratingText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.warningText,
  },
  distanceText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.infoText,
  },
  labAddressText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
  },
  visitFeeNotice: {
    backgroundColor: Palette.surfaceSubtle,
    padding: Spacing[2],
    borderRadius: Radius.xs,
    borderWidth: 1,
    borderColor: Palette.border,
    marginVertical: Spacing[2],
  },
  visitFeeNoticeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.infoText,
  },
  testsAvailableBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    backgroundColor: Palette.successBg,
    paddingHorizontal: Spacing[2],
    paddingVertical: Spacing[1],
    borderRadius: Radius.xs,
    marginTop: Spacing[1],
  },
  testsAvailableBadgeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.successText,
  },
  selectLabActionBtn: {
    marginTop: Spacing[2],
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  selectLabActionBtnActive: {
    backgroundColor: Palette.primary,
    borderColor: Palette.primary,
  },
  selectLabActionBtnText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.textSecondary,
  },
  selectLabActionBtnTextActive: {
    color: Palette.textInverse,
  },
  planCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    borderRadius: Radius.sm,
    padding: Spacing[2],
    minHeight: 72,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Palette.surface,
  },
  planCardActive: {
    borderColor: Palette.primary,
    backgroundColor: Palette.primaryLight,
  },
  planCardTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  planCardPrice: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.primary,
    marginVertical: Spacing[1],
  },
  planCardSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  providerAutoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing[3],
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    backgroundColor: Palette.surface,
  },
  providerAutoCardActive: {
    borderColor: Palette.primary,
    backgroundColor: Palette.primaryLight,
  },
  dateOptionPill: {
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
    minHeight: TouchTarget.minHeight,
    justifyContent: 'center',
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    backgroundColor: Palette.surface,
    marginRight: Spacing[2],
    alignItems: 'center',
  },
  dateOptionPillActive: {
    borderColor: Palette.primary,
    backgroundColor: Palette.primary,
  },
  dateOptionTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  dateOptionTitleActive: {
    color: Palette.textInverse,
  },
  dateOptionSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  dateOptionSubActive: {
    color: Palette.textInverse,
  },
  slotPill: {
    paddingHorizontal: Spacing[3],
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    backgroundColor: Palette.surface,
    flexDirection: 'row',
    alignItems: 'center',
  },
  slotPillActive: {
    backgroundColor: Palette.primary,
    borderColor: Palette.primary,
  },
  slotPillText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.textSecondary,
  },
  slotPillTextActive: {
    color: Palette.textInverse,
    fontWeight: '700',
  },
  slotBadgeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.infoText,
    fontWeight: '600',
    marginLeft: Spacing[1],
  },
  slotBadgeTextActive: {
    color: Palette.infoBg,
  },
  summaryItemBox: {
    backgroundColor: Palette.surfaceSubtle,
    padding: Spacing[3],
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.border,
    marginVertical: Spacing[3],
  },
  priceBreakdownBox: {
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.sm,
    padding: Spacing[3],
    marginBottom: Spacing[3],
  },
  itemizedTestRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing[1],
  },
  itemizedTestName: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textSecondary,
    fontWeight: '600',
    flex: 1,
  },
  itemizedTestPrice: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  itemizedDivider: {
    height: 1,
    backgroundColor: Palette.border,
    marginVertical: Spacing[2],
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Spacing[1],
  },
  priceRowLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
  },
  priceRowVal: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    paddingTop: Spacing[2],
    marginTop: Spacing[1],
  },
  totalRowLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  totalRowVal: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Palette.primary,
  },
  postServiceAssuranceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.successBg,
    borderWidth: 1,
    borderColor: Palette.successBorder,
    borderRadius: Radius.sm,
    padding: Spacing[3],
  },
  floatingCartBar: {
    position: 'absolute',
    bottom: Spacing[3],
    left: Spacing[4],
    right: Spacing[4],
    backgroundColor: Palette.brandObsidian,
    borderRadius: Radius.md,
    padding: Spacing[3],
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  floatingCartBtn: {
    backgroundColor: Palette.primary,
    paddingHorizontal: Spacing[4],
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingCartBtnText: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontSize: FontSize.sm,
    fontWeight: '700',
  },
});
