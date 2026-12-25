import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Modal,
  FlatList,
  Image,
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
import { Colors } from '../../theme/colors';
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
        setLocStatusMsg('✓ Location detected via GPS');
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
          style={{ paddingRight: 12, paddingVertical: 4, flexDirection: 'row', alignItems: 'center' }}
        >
          <Ionicons name="arrow-back" size={24} color={tintColor || Colors.primary} />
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

  // Final Submit Handler
  const handleConfirmBooking = async () => {
    if (!indoreCheck.isIndore) {
      Alert.alert('Service Unavailable', INDORE_UNAVAILABLE_MESSAGE);
      return;
    }

    setSubmitting(true);
    try {
      const chosenDate = dateOptions[selectedDateIndex].dateStr;
      const fullAddress = `${houseNumber} ${street} ${area}`.trim();

      if (isLab) {
        if (selectedTests.length === 0) {
          Alert.alert('Notice', 'Please select at least one blood test.');
          setSubmitting(false);
          return;
        }
        if (!selectedLab) {
          Alert.alert('Notice', 'Please select a diagnostic centre.');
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
          Alert.alert(
            'Sample Collection Booked! 🩸',
            `Your consolidated booking for ${selectedTests.length} tests has been placed with ${selectedLab.labName || 'the diagnostic centre'}. A certified phlebotomist will arrive during your scheduled time slot.`,
            [
              {
                text: 'View Booking',
                onPress: () => {
                  allowExitRef.current = true;
                  navigation.navigate('MyBookingsTab', {
                    screen: 'BookingDetail',
                    params: { bookingId: checkoutRes.data.booking._id },
                  });
                },
              },
            ]
          );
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
          Alert.alert(
            'Booking Request Submitted! 🚀',
            'Your booking request has been submitted to nearby verified specialists in Indore.',
            [
              {
                text: 'Track Appointment',
                onPress: () => {
                  allowExitRef.current = true;
                  navigation.replace('FindingProvider', {
                    bookingId: res.data.booking._id,
                    initialNearbyCount: res.data.booking.nearbyProviderCount || 8,
                    serviceName: selectedService?.name,
                    categoryName: selectedCategory?.name,
                    addressText: fullAddress,
                    city: city.trim(),
                    totalAmount: res.data.booking.pricing?.totalAmount || nonLabPricing.total,
                  });
                },
              },
            ]
          );
        }
      }
    } catch (err: any) {
      if (err.response?.data?.outsideIndore) {
        Alert.alert('Service Unavailable', INDORE_UNAVAILABLE_MESSAGE);
      } else {
        Alert.alert(
          'Booking Failed',
          err.response?.data?.message || 'Could not place booking request. Please check details and try again.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: '#f8fafc' }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      {...edgeSwipeResponder.panHandlers}
    >
      {/* 4-Step Header Indicator */}
      <View style={styles.topHeader}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={handleGoBack} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={20} color={Colors.primary} />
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
      </View>

      <ScrollView ref={scrollViewRef} contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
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
              <View style={styles.catalogErrorCard}>
                <Ionicons name="cloud-offline-outline" size={26} color={Colors.danger} />
                <Text style={styles.catalogErrorTitle}>Unable to Load Services</Text>
                <Text style={styles.catalogErrorText}>{catalogError}</Text>
                <TouchableOpacity style={styles.catalogRetryBtn} onPress={loadCatalog} activeOpacity={0.85}>
                  <Ionicons name="refresh" size={16} color="#ffffff" />
                  <Text style={styles.catalogRetryBtnText}>Retry Loading Services</Text>
                </TouchableOpacity>
              </View>
            ) : loadingCatalog && services.length === 0 ? (
              <ActivityIndicator color={Colors.primary} style={{ marginVertical: 24 }} />
            ) : isLab ? (
              /* ===================================================================
                 LAB TESTS: BLOOD TEST SELECTION FIRST (MULTI-TEST CART)
                 =================================================================== */
              <View>
                {/* COMPACT TOP ACTION BAR & TEST SUMMARY (No Scrolling Required!) */}
                <View style={styles.topActionBarCard}>
                  <View style={styles.topActionBarHeaderRow}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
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
                          ? 'Select tests below to proceed'
                          : labPricing.isFreeVisit
                          ? '✓ FREE Home Collection'
                          : `+₹${labPricing.visitingCharge} Visit (FREE > ₹${labPricing.threshold})`}
                      </Text>
                    </View>

                    {/* PROMINENT TOP CONTINUE BUTTON */}
                    <TouchableOpacity
                      disabled={selectedTests.length === 0}
                      onPress={() => goToStep(2)}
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
                        {selectedTests.length === 0 ? 'Select Tests' : 'Continue (Step 2) →'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Selected Tests Preview Chips (Instant Remove directly at top) */}
                  {selectedTests.length > 0 && (
                    <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#f1f5f9' }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#64748b' }}>
                          Tap test (✕) to remove:
                        </Text>
                        <TouchableOpacity onPress={() => setSelectedTests([])}>
                          <Text style={{ fontSize: 11, color: '#ef4444', fontWeight: '700' }}>Clear All</Text>
                        </TouchableOpacity>
                      </View>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        {selectedTests.map((t) => (
                          <View key={t._id} style={styles.selectedTestChip}>
                            <Text style={styles.selectedTestChipText} numberOfLines={1}>
                              {t.name} (₹{t.basePrice})
                            </Text>
                            <TouchableOpacity onPress={() => handleRemoveTest(t._id)} style={{ marginLeft: 4 }}>
                              <Ionicons name="close-circle" size={16} color="#ef4444" />
                            </TouchableOpacity>
                          </View>
                        ))}
                      </ScrollView>
                    </View>
                  )}

                  {/* Search Bar for Blood Tests */}
                  <View style={[styles.searchBoxRow, { marginTop: 8, marginBottom: 0 }]}>
                    <Ionicons name="search" size={18} color="#94a3b8" />
                    <TextInput
                      style={styles.searchBoxInput}
                      placeholder="Search blood tests (e.g. CBC, Sugar, Lipid, Thyroid)..."
                      value={testSearch}
                      onChangeText={setTestSearch}
                    />
                    {testSearch.length > 0 && (
                      <TouchableOpacity onPress={() => setTestSearch('')}>
                        <Ionicons name="close-circle" size={18} color="#94a3b8" />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {/* Available Blood Tests List */}
                <Text style={[styles.sectionHeading, { marginTop: 10 }]}>
                  Available Blood Tests ({filteredBloodTests.length})
                </Text>

                {filteredBloodTests.map((t) => {
                  const isSelected = selectedTests.some((item) => item._id === t._id);
                  const isPaidVisit = t.visitChargeType === 'PAID' && (t.visitChargeAmount || 0) > 0;

                  return (
                    <View key={t._id} style={[styles.bloodTestCard, isSelected && styles.bloodTestCardSelected]}>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={styles.bloodTestTitle}>{t.name}</Text>
                        {t.description ? (
                          <Text style={styles.bloodTestDesc} numberOfLines={2}>
                            {t.description}
                          </Text>
                        ) : null}

                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                          <Text style={styles.bloodTestPrice}>₹{t.basePrice}</Text>

                          {/* Visiting Charges Tag */}
                          <View
                            style={[
                              styles.visitTag,
                              isPaidVisit ? styles.visitTagPaid : styles.visitTagFree,
                            ]}
                          >
                            <Text
                              style={[
                                styles.visitTagText,
                                isPaidVisit ? styles.visitTagTextPaid : styles.visitTagTextFree,
                              ]}
                            >
                              {isPaidVisit ? `₹${t.visitChargeAmount} visit (FREE > ₹${selectedLab?.visitingChargeThreshold || 350})` : 'FREE Home Collection'}
                            </Text>
                          </View>
                        </View>
                      </View>

                      {/* Add/Remove Action Button */}
                      <TouchableOpacity
                        onPress={() => handleToggleTest(t)}
                        style={[styles.testActionToggleBtn, isSelected && styles.testActionToggleBtnActive]}
                      >
                        <Ionicons
                          name={isSelected ? 'checkmark-circle' : 'add-circle-outline'}
                          size={16}
                          color={isSelected ? 'white' : Colors.primary}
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
                })}
              </View>
            ) : (
              /* ===================================================================
                 NON-LAB SERVICES: PHYSIO, OT, ELDER CARE
                 =================================================================== */
              <View>
                <View style={styles.searchBoxRow}>
                  <Ionicons name="search" size={18} color="#94a3b8" />
                  <TextInput
                    style={styles.searchBoxInput}
                    placeholder={`Search ${selectedCategory?.name || 'services'}...`}
                    value={serviceSearch}
                    onChangeText={setServiceSearch}
                  />
                </View>

                {filteredServices.map((srv) => {
                  const isSelected = selectedService?._id === srv._id;
                  return (
                    <TouchableOpacity
                      key={srv._id}
                      onPress={() => {
                        setSelectedService(srv);
                        goToStep(2); // Proceed to Step 2 Location
                      }}
                      style={[styles.serviceCard, isSelected && styles.serviceCardActive]}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={styles.serviceTitle}>{srv.name}</Text>
                          <Text style={styles.serviceDuration}>{srv.durationMinutes} mins</Text>
                        </View>
                        <Text style={styles.serviceDesc} numberOfLines={2}>
                          {srv.description}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
                          <Text style={styles.servicePrice}>₹{srv.basePrice}</Text>
                          {srv.originalPrice && srv.originalPrice > srv.basePrice && (
                            <Text style={styles.serviceOrigPrice}>₹{srv.originalPrice}</Text>
                          )}
                          {srv.discountPercent && (
                            <View style={styles.discountBadge}>
                              <Text style={styles.discountBadgeText}>{srv.discountPercent}% OFF</Text>
                            </View>
                          )}
                        </View>
                      </View>
                      <Ionicons name="chevron-forward" size={20} color={Colors.primary} />
                    </TouchableOpacity>
                  );
                })}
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
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <Text style={styles.sectionHeadingNoMargin}>Confirm Service Location</Text>
                <TouchableOpacity
                  onPress={handleUseCurrentLocation}
                  disabled={locLoading}
                  style={styles.gpsBtn}
                >
                  <Ionicons name="navigate" size={14} color="#0284c7" />
                  <Text style={styles.gpsBtnText}>{locLoading ? 'Locating...' : 'GPS Auto-Detect'}</Text>
                </TouchableOpacity>
              </View>

              {locStatusMsg ? (
                <Text style={{ fontSize: 12, color: '#0369a1', marginBottom: 10, fontWeight: '700' }}>
                  {locStatusMsg}
                </Text>
              ) : null}

              {/* Form Inputs */}
              <Text style={styles.inputLabel}>House / Flat / Building No. *</Text>
              <TextInput
                style={styles.textInputBox}
                placeholder="e.g. Flat 304, Royal Heights"
                value={houseNumber}
                onChangeText={setHouseNumber}
              />

              <Text style={styles.inputLabel}>Street / Road / Lane *</Text>
              <TextInput
                style={styles.textInputBox}
                placeholder="e.g. Ring Road, MG Road"
                value={street}
                onChangeText={setStreet}
              />

              <Text style={styles.inputLabel}>Area / Locality in Indore *</Text>
              <TextInput
                style={styles.textInputBox}
                placeholder="e.g. Vijay Nagar, Palasia, Rajwada, Rau"
                value={area}
                onChangeText={setArea}
              />

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>City *</Text>
                  <TextInput
                    style={styles.textInputBox}
                    placeholder="Indore"
                    value={city}
                    onChangeText={setCity}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>6-Digit PIN Code *</Text>
                  <TextInput
                    style={styles.textInputBox}
                    placeholder="452001"
                    keyboardType="numeric"
                    maxLength={6}
                    value={pincode}
                    onChangeText={setPincode}
                  />
                </View>
              </View>

              {/* Address Preview */}
              <View style={styles.addressPreviewBox}>
                <Text style={{ fontSize: 11, color: '#64748b', fontWeight: '800' }}>CONFIRMED ADDRESS:</Text>
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#0f172a', marginTop: 2 }}>
                  {`${houseNumber} ${street} ${area}`.trim() || 'Enter address above'}, {city} ({pincode})
                </Text>
              </View>

              {/* INDORE AVAILABILITY VALIDATION CARD */}
              {!indoreCheck.isIndore ? (
                <View style={styles.indoreUnavailableCard}>
                  <Ionicons name="location-outline" size={32} color="#d97706" style={{ alignSelf: 'center', marginBottom: 6 }} />
                  <Text style={styles.indoreUnavailableTitle}>Service Not Available in Your Area</Text>
                  <Text style={styles.indoreUnavailableText}>{INDORE_UNAVAILABLE_MESSAGE}</Text>
                </View>
              ) : (
                <View style={styles.indoreAvailableBadge}>
                  <Ionicons name="checkmark-circle" size={18} color="#16a34a" />
                  <Text style={styles.indoreAvailableText}>
                    Service is available in Indore! Our verified specialists operate here.
                  </Text>
                </View>
              )}

              <TouchableOpacity
                disabled={!indoreCheck.isIndore || !houseNumber.trim() || !area.trim()}
                onPress={() => goToStep(3)}
                style={[
                  styles.primaryActionButton,
                  (!indoreCheck.isIndore || !houseNumber.trim() || !area.trim()) && styles.disabledBtn,
                ]}
              >
                <Text style={styles.primaryActionButtonText}>
                  {isLab ? 'Continue to Step 3 (Select Laboratory) →' : 'Continue to Step 3 (Schedule) →'}
                </Text>
              </TouchableOpacity>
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
              <View style={styles.catalogErrorCard}>
                <Ionicons name="cloud-offline-outline" size={26} color={Colors.danger} />
                <Text style={styles.catalogErrorTitle}>Unable to Load Services</Text>
                <Text style={styles.catalogErrorText}>{catalogError}</Text>
                <TouchableOpacity style={styles.catalogRetryBtn} onPress={loadCatalog} activeOpacity={0.85}>
                  <Ionicons name="refresh" size={16} color="#ffffff" />
                  <Text style={styles.catalogRetryBtnText}>Retry Loading Services</Text>
                </TouchableOpacity>
              </View>
            ) : loadingCatalog && services.length === 0 ? (
              <ActivityIndicator color={Colors.primary} style={{ marginVertical: 24 }} />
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
                  <View style={[styles.searchBoxRow, { marginTop: 10, marginBottom: 8 }]}>
                    <Ionicons name="search" size={18} color="#94a3b8" />
                    <TextInput
                      style={styles.searchBoxInput}
                      placeholder="Search laboratories by name or area..."
                      value={labSearch}
                      onChangeText={setLabSearch}
                    />
                    {labSearch.length > 0 && (
                      <TouchableOpacity onPress={() => setLabSearch('')}>
                        <Ionicons name="close-circle" size={18} color="#94a3b8" />
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* Filter & Sort Controls */}
                  <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                    <TouchableOpacity
                      onPress={() => setNearbyOnly(!nearbyOnly)}
                      style={[styles.filterToggleBtn, nearbyOnly && styles.filterToggleBtnActive]}
                    >
                      <Text style={[styles.filterToggleBtnText, nearbyOnly && styles.filterToggleBtnTextActive]}>
                        {nearbyOnly ? 'Nearby (≤ 5 KM) [Active]' : 'All Indore'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => setLabSort(labSort === 'nearest' ? 'rating' : 'nearest')}
                      style={styles.filterToggleBtn}
                    >
                      <Text style={styles.filterToggleBtnText}>
                        Sort: {labSort === 'nearest' ? 'Nearest First' : 'Highest Rating'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {labSwitchNotice ? (
                    <View style={styles.switchNoticeBox}>
                      <Ionicons name="information-circle" size={16} color="#0284c7" />
                      <Text style={styles.switchNoticeText}>{labSwitchNotice}</Text>
                    </View>
                  ) : null}

                  {/* Loading Indicator */}
                  {loadingLabs ? (
                    <View style={{ paddingVertical: 20, alignItems: 'center' }}>
                      <ActivityIndicator size="small" color={Colors.primary} />
                      <Text style={{ fontSize: 12, color: '#64748b', marginTop: 6 }}>
                        Searching verified diagnostic centres offering your tests...
                      </Text>
                    </View>
                  ) : labs.length === 0 ? (
                    <View style={styles.noLabsCard}>
                      <Ionicons name="alert-circle-outline" size={32} color="#94a3b8" />
                      <Text style={styles.noLabsTitle}>No Diagnostic Centres Found</Text>
                      <Text style={styles.noLabsSub}>
                        No laboratory in this radius offers all {selectedTests.length} selected tests.
                      </Text>
                      <TouchableOpacity
                        onPress={() => {
                          setNearbyOnly(false);
                          setLabSearch('');
                        }}
                        style={styles.viewAllLabsBtn}
                      >
                        <Text style={styles.viewAllLabsBtnText}>Search Across All Indore</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    /* Eligible Laboratories Cards */
                    labs.map((l) => {
                      const isSelected = selectedLab?._id === l._id;
                      return (
                        <TouchableOpacity
                          key={l._id}
                          onPress={() => {
                            setSelectedLab(l);
                            setLabSwitchNotice(
                              `Selected ${l.labName}. Availability and pricing confirmed for your tests.`
                            );
                          }}
                          style={[styles.labItemCard, isSelected && styles.labItemCardActive]}
                        >
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text style={styles.labNameText}>{l.labName}</Text>
                            <View style={styles.verifiedBadge}>
                              <Ionicons name="shield-checkmark" size={12} color="#16a34a" />
                              <Text style={styles.verifiedBadgeText}>Verified</Text>
                            </View>
                          </View>

                          <View style={{ flexDirection: 'row', gap: 10, marginVertical: 4 }}>
                            <Text style={styles.ratingText}>
                              ⭐ {l.rating ? Number(l.rating).toFixed(1) : '4.8'} ({l.totalReviews || 120} reviews)
                            </Text>
                            <Text style={styles.distanceText}>
                              📍 {l.formattedDistance || (l.distanceKm ? `${l.distanceKm} KM away` : 'Indore')}
                            </Text>
                          </View>

                          <Text style={styles.labAddressText}>
                            📍 {l.addressLine1}, {l.city}
                          </Text>

                          {/* Home Collection Rule Notice */}
                          <View style={styles.visitFeeNotice}>
                            <Text style={styles.visitFeeNoticeText}>
                              Home Collection: FREE above ₹350 (else ₹{l.visitingChargeAmount || 50})
                            </Text>
                          </View>

                          {/* All Tests Availability Badge */}
                          <View style={styles.testsAvailableBadge}>
                            <Ionicons name="checkmark-done" size={14} color="#15803d" />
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
                            <Text
                              style={[
                                styles.selectLabActionBtnText,
                                isSelected && styles.selectLabActionBtnTextActive,
                              ]}
                            >
                              {isSelected ? '✓ Selected Laboratory' : 'Select This Laboratory'}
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

              <TouchableOpacity
                disabled={isLab && !selectedLab}
                onPress={() => goToStep(4)}
                style={[
                  styles.primaryActionButton,
                  { marginTop: 20 },
                  isLab && !selectedLab && styles.disabledBtn,
                ]}
              >
                <Text style={styles.primaryActionButtonText}>
                  {isLab && !selectedLab ? 'Select a Laboratory to Continue' : 'Review Booking (Step 4) →'}
                </Text>
              </TouchableOpacity>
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
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontWeight: '800', fontSize: 14, color: '#0f172a' }}>
                    {isLab ? selectedLab?.labName || 'Diagnostic Centre' : selectedService?.name || 'Healthcare Visit'}
                  </Text>
                  {isLab && (
                    <View style={styles.verifiedBadge}>
                      <Ionicons name="shield-checkmark" size={12} color="#16a34a" />
                      <Text style={styles.verifiedBadgeText}>Verified Lab</Text>
                    </View>
                  )}
                </View>
                <Text style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                  📅 Scheduled: {dateOptions[selectedDateIndex]?.dateStr} ({selectedSlot.label})
                </Text>
                <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                  📍 Service Address: {houseNumber} {street} {area}, {city} ({pincode})
                </Text>
              </View>

              {/* Itemized Price Breakdown */}
              <View style={styles.priceBreakdownBox}>
                <Text style={{ fontWeight: '800', fontSize: 13, color: '#0f172a', marginBottom: 8 }}>
                  {isLab ? `Selected Blood Tests (${selectedTests.length})` : 'Service Breakdown'}
                </Text>

                {!loadingCatalog && catalogError && services.length === 0 ? (
              <View style={styles.catalogErrorCard}>
                <Ionicons name="cloud-offline-outline" size={26} color={Colors.danger} />
                <Text style={styles.catalogErrorTitle}>Unable to Load Services</Text>
                <Text style={styles.catalogErrorText}>{catalogError}</Text>
                <TouchableOpacity style={styles.catalogRetryBtn} onPress={loadCatalog} activeOpacity={0.85}>
                  <Ionicons name="refresh" size={16} color="#ffffff" />
                  <Text style={styles.catalogRetryBtnText}>Retry Loading Services</Text>
                </TouchableOpacity>
              </View>
            ) : loadingCatalog && services.length === 0 ? (
              <ActivityIndicator color={Colors.primary} style={{ marginVertical: 24 }} />
            ) : isLab ? (
                  /* Itemized list of all selected tests */
                  <View style={{ marginBottom: 8 }}>
                    {selectedTests.map((t) => (
                      <View key={t._id} style={styles.itemizedTestRow}>
                        <Text style={styles.itemizedTestName}>{t.name}</Text>
                        <Text style={styles.itemizedTestPrice}>₹{t.basePrice}</Text>
                      </View>
                    ))}
                    <View style={styles.itemizedDivider} />
                    <View style={styles.priceRow}>
                      <Text style={styles.priceRowLabel}>Tests Subtotal:</Text>
                      <Text style={styles.priceRowVal}>₹{labPricing.subtotal}</Text>
                    </View>
                    <View style={styles.priceRow}>
                      <Text style={styles.priceRowLabel}>Home Visiting Charges:</Text>
                      <Text
                        style={[
                          styles.priceRowVal,
                          labPricing.isFreeVisit && { color: '#16a34a', fontWeight: '800' },
                        ]}
                      >
                        {labPricing.isFreeVisit ? `FREE (Orders > ₹${labPricing.threshold})` : `₹${labPricing.visitingCharge}`}
                      </Text>
                    </View>
                    {!labPricing.isFreeVisit && (
                      <Text style={{ fontSize: 11, color: '#0284c7', marginTop: 2 }}>
                        💡 Tip: Add ₹{Math.max(1, labPricing.threshold + 1 - labPricing.subtotal)} more in blood tests to get FREE home collection!
                      </Text>
                    )}
                    <View style={[styles.priceRow, styles.totalRow]}>
                      <Text style={styles.totalRowLabel}>Total Amount Payable:</Text>
                      <Text style={styles.totalRowVal}>₹{labPricing.total}</Text>
                    </View>
                  </View>
                ) : (
                  /* Non-lab service pricing */
                  <View>
                    <View style={styles.priceRow}>
                      <Text style={styles.priceRowLabel}>
                        {selectedService?.name} ({nonLabPricing.visitCount} {nonLabPricing.visitCount === 1 ? 'Visit' : 'Visits'}):
                      </Text>
                      <Text style={styles.priceRowVal}>₹{nonLabPricing.subtotal}</Text>
                    </View>
                    {nonLabPricing.discountStr ? (
                      <View style={styles.priceRow}>
                        <Text style={[styles.priceRowLabel, { color: '#16a34a' }]}>Plan Discount:</Text>
                        <Text style={[styles.priceRowVal, { color: '#16a34a' }]}>{nonLabPricing.discountStr}</Text>
                      </View>
                    ) : null}
                    <View style={[styles.priceRow, styles.totalRow]}>
                      <Text style={styles.totalRowLabel}>Total Amount Payable:</Text>
                      <Text style={styles.totalRowVal}>₹{nonLabPricing.total}</Text>
                    </View>
                  </View>
                )}
              </View>

              {/* POST-SERVICE PAYMENT ASSURANCE (NO ADVANCE COLLECTION) */}
              <View style={styles.postServiceAssuranceBox}>
                <Ionicons name="shield-checkmark" size={22} color="#166534" />
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#166534' }}>
                    Payment is collected only after service completion.
                  </Text>
                  <Text style={{ fontSize: 11, color: '#15803d', marginTop: 1 }}>
                    No advance payment required. You pay securely once the appointment or sample collection is complete.
                  </Text>
                </View>
              </View>

              {/* Optional Notes */}
              <Text style={[styles.inputLabel, { marginTop: 12 }]}>
                {isLab ? 'Notes for Phlebotomist (Optional)' : 'Special Instructions (Optional)'}
              </Text>
              <TextInput
                style={[styles.textInputBox, { height: 48 }]}
                placeholder="e.g. Ring doorbell twice, patient is elderly, fasting confirmed..."
                value={notes}
                onChangeText={setNotes}
              />

              {/* Final Submit Button */}
              <TouchableOpacity
                disabled={submitting}
                onPress={handleConfirmBooking}
                style={[styles.primaryActionButton, { marginTop: 16 }]}
              >
                {submitting ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text style={styles.primaryActionButtonText}>
                    {isLab ? '✓ CONFIRM CONSOLIDATED BOOKING' : '✓ CONFIRM BOOKING'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Floating Persistent Cart Bar (Step 1 Lab Tests) */}
      {step === 1 && isLab && selectedTests.length > 0 && (
        <View style={styles.floatingCartBar}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: 'white', fontWeight: '800', fontSize: 13 }}>
              {selectedTests.length} Tests Selected • ₹{labPricing.subtotal}
            </Text>
            <Text
              style={{
                color: labPricing.isFreeVisit ? '#4ade80' : '#facc15',
                fontSize: 11,
                fontWeight: '700',
              }}
            >
              Visiting Charges: {labPricing.isFreeVisit ? 'FREE (₹0)' : `₹${labPricing.visitingCharge}`}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => goToStep(2)}
            style={styles.floatingCartBtn}
          >
            <Text style={styles.floatingCartBtnText}>Step 2 (Location) →</Text>
          </TouchableOpacity>
        </View>
      )}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  topHeader: {
    backgroundColor: 'white',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  backBtnText: {
    color: Colors.primary,
    fontWeight: '700',
    fontSize: 12,
  },
  stepCounterText: {
    fontSize: 11,
    color: Colors.primary,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  stepTitleText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0f172a',
  },
  progressBarTrack: {
    height: 4,
    backgroundColor: '#e2e8f0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: Colors.primary,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 8,
  },
  sectionHeadingNoMargin: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  categoryPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginRight: 8,
  },
  categoryPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  categoryPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  categoryPillTextActive: {
    color: 'white',
    fontWeight: '800',
  },
  searchBoxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  searchBoxInput: {
    flex: 1,
    height: 40,
    marginLeft: 6,
    fontSize: 13,
    color: '#0f172a',
  },
  topActionBarCard: {
    backgroundColor: 'white',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    marginBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 3,
  },
  topActionBarHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topActionBarCountText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0f172a',
  },
  topActionBarSubtotalText: {
    fontSize: 14,
    fontWeight: '900',
    color: Colors.primary,
  },
  topActionBarVisitText: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  topActionBarVisitTextFree: {
    color: '#16a34a',
  },
  topActionBarVisitTextPaid: {
    color: '#d97706',
  },
  topContinueBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primary,
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  topContinueBtnDisabled: {
    backgroundColor: '#94a3b8',
    shadowOpacity: 0,
    elevation: 0,
  },
  topContinueBtnText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '900',
  },
  topContinueBtnTextDisabled: {
    color: '#f1f5f9',
  },
  testSelectionHeaderCard: {
    backgroundColor: 'white',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10,
  },
  testSelectionHeaderTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  testSelectionHeaderSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  selectedChipsCard: {
    backgroundColor: '#f0f9ff',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#bae6fd',
    marginBottom: 10,
  },
  selectedChipsTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0369a1',
  },
  selectedTestChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginRight: 6,
  },
  selectedTestChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0f172a',
    maxWidth: 140,
  },
  bloodTestCard: {
    backgroundColor: 'white',
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bloodTestCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: '#f0fdf4',
  },
  bloodTestTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  bloodTestDesc: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  bloodTestPrice: {
    fontSize: 14,
    fontWeight: '900',
    color: Colors.primary,
  },
  visitTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  visitTagFree: {
    backgroundColor: '#dcfce7',
  },
  visitTagPaid: {
    backgroundColor: '#fef3c7',
  },
  visitTagText: {
    fontSize: 10,
    fontWeight: '800',
  },
  visitTagTextFree: {
    color: '#166534',
  },
  visitTagTextPaid: {
    color: '#92400e',
  },
  testActionToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: 'white',
  },
  testActionToggleBtnActive: {
    backgroundColor: Colors.primary,
  },
  testActionToggleBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primary,
  },
  testActionToggleBtnTextActive: {
    color: 'white',
  },
  serviceCard: {
    backgroundColor: 'white',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
  },
  serviceCardActive: {
    borderColor: Colors.primary,
    backgroundColor: '#f0f9ff',
  },
  serviceTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  serviceDuration: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '700',
  },
  serviceDesc: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  servicePrice: {
    fontSize: 15,
    fontWeight: '900',
    color: Colors.primary,
  },
  serviceOrigPrice: {
    fontSize: 11,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
  },
  discountBadge: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  discountBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#166534',
  },
  cardBox: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  gpsBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0284c7',
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    marginTop: 8,
    marginBottom: 3,
  },
  textInputBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    fontSize: 13,
    color: '#0f172a',
  },
  addressPreviewBox: {
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 10,
  },
  indoreUnavailableCard: {
    backgroundColor: '#fffbeb',
    borderWidth: 1.5,
    borderColor: '#fde68a',
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  indoreUnavailableTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#92400e',
    textAlign: 'center',
    marginBottom: 4,
  },
  indoreUnavailableText: {
    fontSize: 12,
    color: '#78350f',
    textAlign: 'center',
    lineHeight: 16,
  },
  indoreAvailableBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 8,
    padding: 8,
    marginTop: 10,
  },
  indoreAvailableText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#166534',
    flex: 1,
  },
  primaryActionButton: {
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 14,
  },
  disabledBtn: {
    backgroundColor: '#94a3b8',
  },
  primaryActionButtonText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '800',
  },
  cardHeaderSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  filterToggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  filterToggleBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  filterToggleBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  filterToggleBtnTextActive: {
    color: 'white',
    fontWeight: '800',
  },
  switchNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: 8,
    padding: 8,
    marginBottom: 10,
  },
  switchNoticeText: {
    fontSize: 11,
    color: '#0369a1',
    fontWeight: '600',
    flex: 1,
  },
  noLabsCard: {
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  noLabsTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 6,
  },
  noLabsSub: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 10,
  },
  viewAllLabsBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  viewAllLabsBtnText: {
    color: 'white',
    fontWeight: '800',
    fontSize: 12,
  },
  labItemCard: {
    backgroundColor: 'white',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  labItemCardActive: {
    borderColor: Colors.primary,
    backgroundColor: '#f0f9ff',
  },
  labNameText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#dcfce7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  verifiedBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#166534',
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#d97706',
  },
  distanceText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0369a1',
  },
  labAddressText: {
    fontSize: 11,
    color: '#64748b',
    marginBottom: 4,
  },
  visitFeeNotice: {
    backgroundColor: '#f8fafc',
    padding: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
    marginVertical: 4,
  },
  visitFeeNoticeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0369a1',
  },
  testsAvailableBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginTop: 4,
  },
  testsAvailableBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803d',
  },
  selectLabActionBtn: {
    marginTop: 8,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
  },
  selectLabActionBtnActive: {
    backgroundColor: Colors.primary,
  },
  selectLabActionBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },
  selectLabActionBtnTextActive: {
    color: 'white',
  },
  planCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 8,
    alignItems: 'center',
    backgroundColor: 'white',
  },
  planCardActive: {
    borderColor: Colors.primary,
    backgroundColor: '#f0f9ff',
  },
  planCardTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0f172a',
  },
  planCardPrice: {
    fontSize: 14,
    fontWeight: '900',
    color: Colors.primary,
    marginVertical: 2,
  },
  planCardSub: {
    fontSize: 9,
    color: '#64748b',
  },
  providerAutoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: 'white',
  },
  providerAutoCardActive: {
    borderColor: Colors.primary,
    backgroundColor: '#f0f9ff',
  },
  dateOptionPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: 'white',
    marginRight: 6,
    alignItems: 'center',
  },
  dateOptionPillActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary,
  },
  dateOptionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0f172a',
  },
  dateOptionTitleActive: {
    color: 'white',
  },
  dateOptionSub: {
    fontSize: 10,
    color: '#64748b',
  },
  dateOptionSubActive: {
    color: 'white',
  },
  slotPill: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: 'white',
    flexDirection: 'row',
    alignItems: 'center',
  },
  slotPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  slotPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
  },
  slotPillTextActive: {
    color: 'white',
    fontWeight: '800',
  },
  slotBadgeText: {
    fontSize: 9,
    color: '#0284c7',
    fontWeight: '700',
    marginLeft: 3,
  },
  slotBadgeTextActive: {
    color: '#e0f2fe',
  },
  summaryItemBox: {
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginVertical: 10,
  },
  priceBreakdownBox: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
  },
  itemizedTestRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  itemizedTestName: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '600',
    flex: 1,
  },
  itemizedTestPrice: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
  },
  itemizedDivider: {
    height: 1,
    backgroundColor: '#e2e8f0',
    marginVertical: 6,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  priceRowLabel: {
    fontSize: 12,
    color: '#64748b',
  },
  priceRowVal: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 6,
    marginTop: 4,
  },
  totalRowLabel: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0f172a',
  },
  totalRowVal: {
    fontSize: 15,
    fontWeight: '900',
    color: Colors.primary,
  },
  postServiceAssuranceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 10,
    padding: 10,
  },
  floatingCartBar: {
    position: 'absolute',
    bottom: 12,
    left: 16,
    right: 16,
    backgroundColor: '#0f172a',
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
  },
  floatingCartBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  floatingCartBtnText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '800',
  },
  catalogErrorCard: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  catalogErrorTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#991b1b',
  },
  catalogErrorText: {
    fontSize: 12,
    color: '#7f1d1d',
    textAlign: 'center',
    lineHeight: 18,
  },
  catalogRetryBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  catalogRetryBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
});
