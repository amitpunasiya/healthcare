import React, { useState, useEffect, useCallback } from 'react';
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
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Location from 'expo-location';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import api from '../../api/client';
import { Service, ServiceCategory, PreviousProvider, Review } from '../../types';
import { Ionicons } from '@expo/vector-icons';
import { formatDuration } from '../../utils/formatters';
import { formatProviderName, formatCategoryName } from '../../utils/nameUtils';
import { getProviderPhotoUrl } from '../../utils/photoUtils';

interface TimeSlotOption {
  id: string;
  label: string;
  startTime: string; // HH:MM 24h format for backend validation
  endTime: string;   // HH:MM 24h format
  period: 'morning' | 'afternoon' | 'evening';
  badge?: string;
}

// Standard 1-hour slots spanning 06:00 AM to 11:00 PM (17 one-hour slots)
const STANDARD_TIME_SLOTS: TimeSlotOption[] = [
  // Morning: 06:00 AM - 12:00 PM
  { id: '1', label: '06:00 AM - 07:00 AM', startTime: '06:00', endTime: '07:00', period: 'morning' },
  { id: '2', label: '07:00 AM - 08:00 AM', startTime: '07:00', endTime: '08:00', period: 'morning' },
  { id: '3', label: '08:00 AM - 09:00 AM', startTime: '08:00', endTime: '09:00', period: 'morning' },
  { id: '4', label: '09:00 AM - 10:00 AM', startTime: '09:00', endTime: '10:00', period: 'morning' },
  { id: '5', label: '10:00 AM - 11:00 AM', startTime: '10:00', endTime: '11:00', period: 'morning' },
  { id: '6', label: '11:00 AM - 12:00 PM', startTime: '11:00', endTime: '12:00', period: 'morning' },

  // Afternoon: 12:00 PM - 05:00 PM
  { id: '7', label: '12:00 PM - 01:00 PM', startTime: '12:00', endTime: '13:00', period: 'afternoon' },
  { id: '8', label: '01:00 PM - 02:00 PM', startTime: '13:00', endTime: '14:00', period: 'afternoon' },
  { id: '9', label: '02:00 PM - 03:00 PM', startTime: '14:00', endTime: '15:00', period: 'afternoon' },
  { id: '10', label: '03:00 PM - 04:00 PM', startTime: '15:00', endTime: '16:00', period: 'afternoon' },
  { id: '11', label: '04:00 PM - 05:00 PM', startTime: '16:00', endTime: '17:00', period: 'afternoon' },

  // Evening & Night: 05:00 PM - 11:00 PM
  { id: '12', label: '05:00 PM - 06:00 PM', startTime: '17:00', endTime: '18:00', period: 'evening' },
  { id: '13', label: '06:00 PM - 07:00 PM', startTime: '18:00', endTime: '19:00', period: 'evening' },
  { id: '14', label: '07:00 PM - 08:00 PM', startTime: '19:00', endTime: '20:00', period: 'evening' },
  { id: '15', label: '08:00 PM - 09:00 PM', startTime: '20:00', endTime: '21:00', period: 'evening' },
  { id: '16', label: '09:00 PM - 10:00 PM', startTime: '21:00', endTime: '22:00', period: 'evening' },
  { id: '17', label: '10:00 PM - 11:00 PM', startTime: '22:00', endTime: '23:00', period: 'evening' },
];

// 10-Hour Slots for Elder Care & Long-Duration Services
const TEN_HOUR_SLOTS: TimeSlotOption[] = [
  // Day / Morning Shifts (starts 6 AM - 11 AM)
  { id: '10h-1', label: '06:00 AM - 04:00 PM (10 Hours)', startTime: '06:00', endTime: '16:00', period: 'morning', badge: 'Early Morning Shift' },
  { id: '10h-2', label: '07:00 AM - 05:00 PM (10 Hours)', startTime: '07:00', endTime: '17:00', period: 'morning', badge: 'Morning Shift' },
  { id: '10h-3', label: '08:00 AM - 06:00 PM (10 Hours)', startTime: '08:00', endTime: '18:00', period: 'morning', badge: 'Day Shift (Recommended)' },
  { id: '10h-4', label: '09:00 AM - 07:00 PM (10 Hours)', startTime: '09:00', endTime: '19:00', period: 'morning', badge: 'General Day Shift' },
  { id: '10h-5', label: '10:00 AM - 08:00 PM (10 Hours)', startTime: '10:00', endTime: '20:00', period: 'morning', badge: 'Mid-Day Shift' },
  { id: '10h-6', label: '11:00 AM - 09:00 PM (10 Hours)', startTime: '11:00', endTime: '21:00', period: 'morning', badge: 'Late Morning Shift' },

  // Afternoon Shifts (starts 12 PM - 1 PM)
  { id: '10h-7', label: '12:00 PM - 10:00 PM (10 Hours)', startTime: '12:00', endTime: '22:00', period: 'afternoon', badge: 'Afternoon Shift' },
  { id: '10h-8', label: '01:00 PM - 11:00 PM (10 Hours)', startTime: '13:00', endTime: '23:00', period: 'afternoon', badge: 'Evening Shift' },

  // Night Shifts
  { id: '10h-9', label: '08:00 PM - 06:00 AM (10 Hours)', startTime: '20:00', endTime: '06:00', period: 'evening', badge: 'Night Care Shift' },
  { id: '10h-10', label: '09:00 PM - 07:00 AM (10 Hours)', startTime: '21:00', endTime: '07:00', period: 'evening', badge: 'Night Care Shift' },
  { id: '10h-11', label: '10:00 PM - 08:00 AM (10 Hours)', startTime: '22:00', endTime: '08:00', period: 'evening', badge: 'Overnight Shift' },
];

export const BookServiceScreen: React.FC<{ route?: any; navigation: any }> = ({
  route,
  navigation,
}) => {
  const { user } = useAuth();
  const initialService: Service | undefined = route?.params?.service;

  const [services, setServices] = useState<Service[]>([]);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [selectedService, setSelectedService] = useState<Service | null>(initialService || null);
  const [servicePickerVisible, setServicePickerVisible] = useState(route?.params?.openPicker || false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCatFilter, setSelectedCatFilter] = useState<string>('all');

  const isLab = Boolean(
    selectedService?.name?.toLowerCase().includes('lab') ||
      (typeof selectedService?.categoryId === 'object' &&
        (selectedService?.categoryId as ServiceCategory)?.name?.toLowerCase().includes('lab'))
  );

  const [patientName, setPatientName] = useState(user?.fullName || '');
  const [patientPhone, setPatientPhone] = useState(user?.phone || '');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('Indore');
  const [state, setState] = useState('Madhya Pradesh');
  const [pincode, setPincode] = useState('452001');
  const [notes, setNotes] = useState('');

  // Booking For & Patient Gender Selection for Safe Matching
  const [bookingFor, setBookingFor] = useState<'SELF' | 'SOMEONE_ELSE' | null>(
    route?.params?.bookingFor || null
  );
  const [patientType, setPatientType] = useState<'MALE' | 'FEMALE' | 'CHILD' | null>(
    route?.params?.patientType || null
  );
  const [childProviderPreference, setChildProviderPreference] = useState<'MALE' | 'FEMALE' | 'NO_PREFERENCE'>(
    route?.params?.preferredProviderGender || 'NO_PREFERENCE'
  );

  // Booking Plan State (Single Visit, Weekly Plan, Monthly Plan)
  const [bookingPlan, setBookingPlan] = useState<'SINGLE' | 'WEEKLY' | 'MONTHLY'>('SINGLE');

  // GPS Coordinates state
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locLoading, setLocLoading] = useState(false);

  // Plan Pricing & Rules Memo
  const planDetails = React.useMemo(() => {
    const srvName = (selectedService?.name || '').toLowerCase();
    const catName = (typeof selectedService?.categoryId === 'object' ? (selectedService?.categoryId as ServiceCategory)?.name : '').toLowerCase();
    const isPhysio = srvName.includes('physio') || catName.includes('physio');
    const isOT = srvName.includes('occupational') || catName.includes('occupational') || srvName.includes('ot');
    const isElder = srvName.includes('elder') || catName.includes('elder') || srvName.includes('geriatric') || srvName.includes('companion');
    const isLabService = isLab;

    const effectivePlan = isLabService ? 'SINGLE' : bookingPlan;
    const baseP = selectedService?.basePrice || (isPhysio ? 450 : isOT ? 550 : 1100);

    let pricePerVisit = baseP;
    let provEarning = 400;
    let commAmount = 50;
    let discountStr = '';

    if (isPhysio) {
      if (effectivePlan === 'SINGLE') {
        pricePerVisit = 450; provEarning = 400; commAmount = 50;
      } else if (effectivePlan === 'WEEKLY') {
        pricePerVisit = 440; provEarning = 410; commAmount = 30; discountStr = '₹10 OFF/visit';
      } else {
        pricePerVisit = 430; provEarning = 410; commAmount = 20; discountStr = '₹20 OFF/visit';
      }
    } else if (isOT) {
      if (effectivePlan === 'SINGLE') {
        pricePerVisit = 550; provEarning = 500; commAmount = 50;
      } else if (effectivePlan === 'WEEKLY') {
        pricePerVisit = 540; provEarning = 510; commAmount = 30; discountStr = '₹10 OFF/visit';
      } else {
        pricePerVisit = 530; provEarning = 510; commAmount = 20; discountStr = '₹20 OFF/visit';
      }
    } else if (isElder) {
      if (effectivePlan === 'SINGLE') {
        pricePerVisit = baseP; commAmount = Math.round(baseP * 0.20); provEarning = baseP - commAmount;
      } else if (effectivePlan === 'WEEKLY') {
        pricePerVisit = Math.round(baseP * 0.95); commAmount = Math.round(baseP * 0.15); provEarning = pricePerVisit - commAmount; discountStr = '5% OFF';
      } else {
        pricePerVisit = Math.round(baseP * 0.92); commAmount = Math.round(baseP * 0.12); provEarning = pricePerVisit - commAmount; discountStr = '8% OFF';
      }
    }

    const visitsCount = effectivePlan === 'SINGLE' ? 1 : effectivePlan === 'WEEKLY' ? 5 : 20;
    const totalPrice = pricePerVisit * visitsCount;

    return {
      effectivePlan,
      isLabService,
      pricePerVisit,
      provEarning,
      commAmount,
      discountStr,
      visitsCount,
      totalPrice,
    };
  }, [selectedService, isLab, bookingPlan]);

  // Date selection
  const [selectedDateIndex, setSelectedDateIndex] = useState(0);

  // Helper for next 4 days
  const dateOptions = [0, 1, 2, 3].map((offset) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    const dateStr = d.toISOString().split('T')[0];
    let title = offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short' });
    let subtitle = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    return { dateStr, title, subtitle };
  });

  // Time slot selection
  const [periodFilter, setPeriodFilter] = useState<'all' | 'morning' | 'afternoon' | 'evening'>('all');
  const [selectedSlot, setSelectedSlot] = useState<TimeSlotOption>(() => {
    if (
      initialService &&
      !initialService.name?.toLowerCase().includes('physio') &&
      initialService.durationMinutes &&
      initialService.durationMinutes >= 600
    ) {
      return TEN_HOUR_SLOTS[2]; // 08:00 AM - 06:00 PM (10 Hours)
    }
    return STANDARD_TIME_SLOTS[4]; // default 10:00 - 11:00
  });

  // Previously Booked Providers / Rebook State
  const [previousProviders, setPreviousProviders] = useState<PreviousProvider[]>([]);
  const [loadingPreviousProviders, setLoadingPreviousProviders] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<PreviousProvider | null>(null);
  const [existingActiveBooking, setExistingActiveBooking] = useState<any | null>(null);

  // Provider Reviews Modal State
  const [viewingProviderReviews, setViewingProviderReviews] = useState<PreviousProvider | null>(null);
  const [providerReviewsList, setProviderReviewsList] = useState<Review[]>([]);
  const [loadingProviderReviews, setLoadingProviderReviews] = useState(false);

  const handleOpenProviderReviews = async (prov: PreviousProvider) => {
    setViewingProviderReviews(prov);
    setLoadingProviderReviews(true);
    setProviderReviewsList([]);
    try {
      const res = await api.get(`/reviews/provider/${prov.providerId}`);
      if (res.data?.success && Array.isArray(res.data.reviews)) {
        setProviderReviewsList(res.data.reviews);
      }
    } catch (e) {
      // ignore
    } finally {
      setLoadingProviderReviews(false);
    }
  };

  const [loading, setLoading] = useState(false);
  const [fetchingServices, setFetchingServices] = useState(!initialService);

  // Fetch customer's previously booked providers for currently selected category/service
  const fetchPreviousProviders = useCallback(async () => {
    if (!selectedService) return;
    setLoadingPreviousProviders(true);
    try {
      const catId =
        typeof selectedService.categoryId === 'object'
          ? (selectedService.categoryId as ServiceCategory)._id
          : selectedService.categoryId;

      const params: any = {
        categoryId: catId,
        serviceId: selectedService._id,
      };
      if (coords?.latitude && coords?.longitude) {
        params.latitude = coords.latitude;
        params.longitude = coords.longitude;
      }
      if (city) {
        params.city = city;
      }
      if (route?.params?.excludeProviderIds && route.params.excludeProviderIds.length > 0) {
        params.excludeProviderIds = route.params.excludeProviderIds.join(',');
      }

      const isCurrentLab = Boolean(
        selectedService?.name?.toLowerCase().includes('lab') ||
          (typeof selectedService?.categoryId === 'object' &&
            (selectedService?.categoryId as ServiceCategory)?.name?.toLowerCase().includes('lab'))
      );

      if (!isCurrentLab && patientType) {
        const prefGender =
          patientType === 'CHILD'
            ? childProviderPreference
            : patientType === 'MALE'
            ? 'MALE'
            : 'FEMALE';
        if (prefGender !== 'NO_PREFERENCE') {
          params.preferredProviderGender = prefGender;
        }
      }

      const res = await api.get('/bookings/previously-booked-providers', { params });
      if (res.data?.success && Array.isArray(res.data.providers)) {
        setPreviousProviders(res.data.providers);

        // Auto-select if providerId or preferredProvider was passed via navigation
        const targetProvId = route?.params?.providerId || route?.params?.preselectedProviderId;
        if (targetProvId) {
          const match = res.data.providers.find(
            (p: PreviousProvider) => p.providerId === targetProvId
          );
          if (match && match.isAvailable) {
            setSelectedProvider(match);
          } else if (route?.params?.preferredProvider) {
            setSelectedProvider(route.params.preferredProvider);
          }
        } else if (route?.params?.preferredProvider) {
          setSelectedProvider(route.params.preferredProvider);
        }
      } else {
        setPreviousProviders([]);
        if (route?.params?.preferredProvider) {
          setSelectedProvider(route.params.preferredProvider);
        }
      }
    } catch (e) {
      setPreviousProviders([]);
      if (route?.params?.preferredProvider) {
        setSelectedProvider(route.params.preferredProvider);
      }
    } finally {
      setLoadingPreviousProviders(false);
    }
  }, [selectedService, coords, city, route?.params?.providerId, route?.params?.preselectedProviderId, route?.params?.preferredProvider, route?.params?.excludeProviderIds]);

  useEffect(() => {
    fetchPreviousProviders();
    const targetProvId = route?.params?.providerId || route?.params?.preselectedProviderId;
    if (!targetProvId && !route?.params?.preferredProvider) {
      setSelectedProvider(null);
    }
  }, [fetchPreviousProviders, route?.params?.providerId, route?.params?.preselectedProviderId, route?.params?.preferredProvider]);

  // Address pre-fill from navigation params (e.g. from Book Again or Rebook flows)
  useEffect(() => {
    if (route?.params?.prefilledAddress) {
      const pAddr = route.params.prefilledAddress;
      if (pAddr.addressLine1) setAddressLine1(pAddr.addressLine1);
      if (pAddr.city) setCity(pAddr.city);
      if (pAddr.state) setState(pAddr.state);
      if (pAddr.pincode) setPincode(pAddr.pincode);
      if (pAddr.latitude && pAddr.longitude) {
        setCoords({ latitude: pAddr.latitude, longitude: pAddr.longitude });
      }
    }
  }, [route?.params?.prefilledAddress]);

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [srvRes, catRes] = await Promise.all([
          api.get('/services'),
          api.get('/services/categories'),
        ]);
        if (srvRes.data.success && srvRes.data.services) {
          setServices(srvRes.data.services);
          if (!selectedService && !route?.params?.service && srvRes.data.services.length > 0) {
            // Default to Physiotherapy if available or first service
            const physio = srvRes.data.services.find((s: Service) =>
              s.name.toLowerCase().includes('physio')
            );
            setSelectedService(physio || srvRes.data.services[0]);
          }
        }
        if (catRes.data.success && catRes.data.categories) {
          const rawCats: ServiceCategory[] = catRes.data.categories;
          const seen = new Set<string>();
          const dedupedCats = rawCats
            .map((c) => ({ ...c, name: formatCategoryName(c.name) }))
            .filter((c) => {
              const key = c.name.toLowerCase();
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            });
          setCategories(dedupedCats);
        }
      } catch (err) {
        console.warn('Failed to fetch services/categories:', err);
      } finally {
        setFetchingServices(false);
      }
    };
    fetchAll();
  }, []);

  useEffect(() => {
    if (route?.params?.service) {
      setSelectedService(route.params.service);
    }
    if (route?.params?.openPicker) {
      setServicePickerVisible(true);
    }
  }, [route?.params]);

  // Active Booking Guard: If customer already has an active booking, set state and redirect appropriately
  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      const checkActiveBooking = async () => {
        try {
          const res = await api.get('/bookings/active');
          if (isMounted && res.data.success && res.data.hasActive && res.data.booking) {
            const b = res.data.booking;
            setExistingActiveBooking(b);
            if (['REQUESTED', 'SEARCHING', 'PENDING'].includes(b.status)) {
              navigation.replace('FindingProvider', {
                bookingId: b._id,
                initialNearbyCount: b.nearbyProviderCount || 8,
                serviceName: b.serviceId?.name,
                categoryName: b.serviceCategoryId?.name,
                addressText: b.serviceAddress?.addressLine1,
                city: b.serviceAddress?.city,
                totalAmount: b.pricing?.totalAmount,
              });
            } else if (['ACCEPTED', 'IN_PROGRESS', 'PAYMENT_PENDING'].includes(b.status)) {
              navigation.replace('MyBookingsTab', {
                screen: 'BookingDetail',
                params: { bookingId: b._id },
              });
            }
          } else if (isMounted) {
            setExistingActiveBooking(null);
          }
        } catch (e) {
          // ignore
        }
      };
      checkActiveBooking();
      return () => {
        isMounted = false;
      };
    }, [navigation])
  );

  // Determine whether current service is 10 hours (strictly durationMinutes >= 600 and not physiotherapy)
  const isTenHourService = Boolean(
    !selectedService?.name?.toLowerCase().includes('physio') &&
      selectedService?.durationMinutes &&
      selectedService.durationMinutes >= 600
  );

  // Switch selected slot whenever service changes
  useEffect(() => {
    if (isTenHourService) {
      if (!TEN_HOUR_SLOTS.some((s) => s.id === selectedSlot?.id)) {
        setSelectedSlot(TEN_HOUR_SLOTS[2]); // 08:00 AM - 06:00 PM
      }
    } else {
      if (!STANDARD_TIME_SLOTS.some((s) => s.id === selectedSlot?.id)) {
        setSelectedSlot(STANDARD_TIME_SLOTS[4]); // 10:00 AM - 11:00 AM
      }
    }
  }, [selectedService, isTenHourService]);

  // Use My Current Location Handler
  const handleUseCurrentLocation = async () => {
    setLocLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Location Permission Required',
          'Please allow location access in your device settings to auto-detect your home address.'
        );
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const { latitude, longitude } = location.coords;
      setCoords({ latitude, longitude });

      // Reverse geocoding to address text
      const geocoded = await Location.reverseGeocodeAsync({ latitude, longitude });
      if (geocoded && geocoded.length > 0) {
        const info = geocoded[0];
        const addressPieces = [
          info.name,
          info.street,
          info.district,
          info.subregion,
        ].filter(Boolean);

        const resolvedAddress = addressPieces.join(', ') || `GPS Location (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
        setAddressLine1(resolvedAddress);
        if (info.city) setCity(info.city);
        if (info.region) setState(info.region);
        if (info.postalCode && /^[1-9][0-9]{5}$/.test(info.postalCode)) {
          setPincode(info.postalCode);
        }
        Alert.alert('GPS Location Set 📍', `${resolvedAddress}\n${info.city || 'Indore'} - ${info.postalCode || pincode}`);
      } else {
        setAddressLine1(`Near Lat: ${latitude.toFixed(5)}, Lng: ${longitude.toFixed(5)}`);
      }
    } catch (err: any) {
      console.warn('GPS location error:', err);
      Alert.alert('GPS Notice', 'Could not detect current location. Please type your address manually.');
    } finally {
      setLocLoading(false);
    }
  };

  const handleCreateBooking = async () => {
    if (existingActiveBooking) {
      Alert.alert(
        'Active Request In Progress',
        'You already have an active healthcare appointment. Please complete or track your existing request before creating a new booking.',
        [
          {
            text: 'Track Active Appointment',
            onPress: () => {
              if (['REQUESTED', 'SEARCHING', 'PENDING'].includes(existingActiveBooking.status)) {
                navigation.replace('FindingProvider', {
                  bookingId: existingActiveBooking._id,
                  initialNearbyCount: existingActiveBooking.nearbyProviderCount || 8,
                  serviceName: existingActiveBooking.serviceId?.name,
                  categoryName: existingActiveBooking.serviceCategoryId?.name,
                  addressText: existingActiveBooking.serviceAddress?.addressLine1,
                  city: existingActiveBooking.serviceAddress?.city,
                  totalAmount: existingActiveBooking.pricing?.totalAmount,
                });
              } else {
                navigation.navigate('MyBookingsTab', {
                  screen: 'BookingDetail',
                  params: { bookingId: existingActiveBooking._id },
                });
              }
            },
          },
        ]
      );
      return;
    }

    if (!selectedService) {
      Alert.alert('Error', 'Please select a healthcare service');
      return;
    }
    if (!addressLine1.trim() || addressLine1.trim().length < 3) {
      Alert.alert('Missing Address', 'Please provide a valid home address (at least 3 characters).');
      return;
    }
    const cleanPin = pincode.trim();
    if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
      Alert.alert('Invalid PIN Code', 'Please enter a valid 6-digit Indian PIN code (e.g. 452001).');
      return;
    }

    const isLab = Boolean(
      selectedService?.name?.toLowerCase().includes('lab') ||
        (typeof selectedService?.categoryId === 'object' &&
          (selectedService?.categoryId as ServiceCategory)?.name?.toLowerCase().includes('lab'))
    );

    if (!bookingFor) {
      Alert.alert(
        'Booking Details Required',
        'Please select who you are booking this service for (Myself or Someone Else).'
      );
      return;
    }

    if (!patientType) {
      Alert.alert(
        'Patient Gender Required',
        "Please select the patient's gender before proceeding."
      );
      return;
    }

    if (!isLab && patientType === 'CHILD' && !childProviderPreference) {
      Alert.alert(
        'Provider Preference Required',
        'Please select your preferred provider gender for the child.'
      );
      return;
    }

    setLoading(true);
    try {
      const catId =
        typeof selectedService.categoryId === 'object'
          ? (selectedService.categoryId as ServiceCategory)._id
          : selectedService.categoryId;

      const chosenDate = dateOptions[selectedDateIndex].dateStr;

      // Backend Schema Compatible Payload
      const payload: any = {
        serviceId: selectedService._id,
        serviceCategoryId: catId,
        serviceMode: 'HOME_VISIT',
        engagementType: 'ONE_TIME',
        bookingDate: chosenDate,
        timeSlot: {
          startTime: selectedSlot.startTime, // 24-hour format "HH:MM" e.g. "09:00"
          endTime: selectedSlot.endTime,     // 24-hour format "HH:MM" e.g. "10:00"
        },
        serviceAddress: {
          addressLine1: addressLine1.trim(),
          city: city.trim() || 'Indore',
          state: state.trim() || 'Madhya Pradesh',
          pincode: cleanPin,
          ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
        },
        bookingFor,
        patientType,
        bookingPlan: planDetails.effectivePlan,
        scheduledVisitsCount: planDetails.visitsCount,
      };

      if (!isLab && patientType) {
        payload.preferredProviderGender =
          patientType === 'CHILD'
            ? childProviderPreference
            : patientType === 'MALE'
            ? 'MALE'
            : 'FEMALE';
      }

      if (selectedProvider) {
        payload.providerId = selectedProvider.providerId;
      }

      if (route?.params?.rebookedFromBookingId) {
        payload.rebookedFromBookingId = route.params.rebookedFromBookingId;
      }

      if (notes.trim()) {
        payload.notes = notes.trim();
      }

      const res = await api.post('/bookings', payload);
      if (res.data.success && res.data.booking) {
        // Immediately navigate to FindingProvider waiting screen (NO dismissible alert that traps user on form)
        navigation.replace('FindingProvider', {
          bookingId: res.data.booking._id,
          initialNearbyCount: res.data.booking.nearbyProviderCount || 8,
          serviceName: selectedService.name,
          categoryName:
            typeof selectedService.categoryId === 'object'
              ? (selectedService.categoryId as ServiceCategory).name
              : undefined,
          addressText: addressLine1.trim(),
          city: city.trim() || 'Indore',
          totalAmount: res.data.booking.pricing?.totalAmount || selectedService.basePrice,
        });
      } else {
        Alert.alert('Booking Notice', res.data.message || 'Could not complete booking.');
      }
    } catch (err: any) {
      if (err.response?.data?.alreadyActive) {
        const actBooking = err.response.data.booking;
        const actId = err.response.data.activeBookingId || actBooking?._id;
        Alert.alert(
          'Active Request Found',
          'You already have an active healthcare request in progress. Returning to your live search radar.',
          [
            {
              text: 'View Search Radar',
              onPress: () => {
                navigation.replace('FindingProvider', {
                  bookingId: actId,
                  initialNearbyCount: actBooking?.nearbyProviderCount || 8,
                  serviceName: actBooking?.serviceId?.name,
                });
              },
            },
          ]
        );
      } else {
        const errorMsg =
          err.response?.data?.message ||
          err.response?.data?.errors?.[0]?.message ||
          'Failed to create appointment. Please verify details.';
        Alert.alert('Booking Failed', errorMsg);
      }
    } finally {
      setLoading(false);
    }
  };

  const availableSlots = isTenHourService ? TEN_HOUR_SLOTS : STANDARD_TIME_SLOTS;

  const filteredSlots = availableSlots.filter(
    (slot) => periodFilter === 'all' || slot.period === periodFilter
  );

  const periodTabs = isTenHourService
    ? [
        { key: 'all', label: 'All Shifts' },
        { key: 'morning', label: 'Day (6 AM-6 PM)' },
        { key: 'afternoon', label: 'Afternoon (12-11 PM)' },
        { key: 'evening', label: 'Night Shift' },
      ]
    : [
        { key: 'all', label: 'All Slots' },
        { key: 'morning', label: 'Morning (6-12)' },
        { key: 'afternoon', label: 'Afternoon (12-5)' },
        { key: 'evening', label: 'Night (5-11)' },
      ];

  const filteredServices = services.filter((srv) => {
    if (selectedCatFilter !== 'all') {
      const catId = typeof srv.categoryId === 'object' ? srv.categoryId?._id : srv.categoryId;
      if (catId !== selectedCatFilter) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      return (
        srv.name?.toLowerCase().includes(q) ||
        (srv.description && srv.description.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scrollBody} keyboardShouldPersistTaps="handled">
        {/* Selected Service Card Header with Change Button */}
        <View style={styles.headerWithBtn}>
          <Text style={styles.sectionTitleNoMargin}>Selected Healthcare Service</Text>
          <TouchableOpacity
            style={styles.changeSrvBtn}
            onPress={() => setServicePickerVisible(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="search" size={13} color={Colors.primary} />
            <Text style={styles.changeSrvBtnText}>Search / Change</Text>
          </TouchableOpacity>
        </View>

        {fetchingServices ? (
          <ActivityIndicator color={Colors.primary} style={{ marginVertical: 14 }} />
        ) : (
          <TouchableOpacity
            style={styles.servicePickerCard}
            onPress={() => setServicePickerVisible(true)}
            activeOpacity={0.85}
          >
            <View style={styles.srvIconCircle}>
              <Ionicons name="medkit" size={24} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.srvName}>{selectedService?.name || 'Tap to Select Service'}</Text>
              <Text style={styles.srvPrice}>
                ₹{selectedService?.basePrice || 450}
                {selectedService?.durationMinutes ? ` • ${formatDuration(selectedService.durationMinutes)}` : ''}
              </Text>
            </View>
            <View style={styles.changeActionBadge}>
              <Text style={styles.changeActionText}>Change</Text>
              <Ionicons name="chevron-forward" size={14} color={Colors.primary} />
            </View>
          </TouchableOpacity>
        )}

        {/* Care Plan Selector (Single Visit, Weekly Plan, Monthly Plan) */}
        {!planDetails.isLabService && (
          <View style={{ marginHorizontal: 16, marginTop: 14 }}>
            <Text style={styles.sectionTitleNoMargin}>Care Plan Selection</Text>
            <Text style={styles.patientTypeSubtitle}>
              Select Single visit or save with weekly/monthly packages
            </Text>

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              {/* Single Visit */}
              <TouchableOpacity
                style={[
                  styles.bookingForCard,
                  bookingPlan === 'SINGLE' && styles.bookingForCardActive,
                  { flex: 1, padding: 10 },
                ]}
                onPress={() => setBookingPlan('SINGLE')}
                activeOpacity={0.8}
              >
                <Text style={{ fontWeight: '800', fontSize: 13, color: bookingPlan === 'SINGLE' ? Colors.primary : Colors.textMain }}>
                  Single Visit
                </Text>
                <Text style={{ fontSize: 16, fontWeight: '900', color: Colors.primary, marginVertical: 3 }}>
                  ₹{planDetails.effectivePlan === 'SINGLE' ? planDetails.pricePerVisit : 450}
                </Text>
                <Text style={{ fontSize: 10, color: Colors.textMuted }}>1 Visit Scheduled</Text>
                <Text style={{ fontSize: 9, color: Colors.textLight, marginTop: 4 }}>Free cancel before visit</Text>
              </TouchableOpacity>

              {/* Weekly Plan */}
              <TouchableOpacity
                style={[
                  styles.bookingForCard,
                  bookingPlan === 'WEEKLY' && styles.bookingForCardActive,
                  { flex: 1, padding: 10 },
                ]}
                onPress={() => setBookingPlan('WEEKLY')}
                activeOpacity={0.8}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontWeight: '800', fontSize: 13, color: bookingPlan === 'WEEKLY' ? Colors.primary : Colors.textMain }}>
                    Weekly
                  </Text>
                  {planDetails.discountStr ? (
                    <Text style={{ fontSize: 9, backgroundColor: '#dcfce7', color: '#166534', fontWeight: '800', paddingHorizontal: 4, borderRadius: 4 }}>
                      {planDetails.discountStr}
                    </Text>
                  ) : null}
                </View>
                <Text style={{ fontSize: 16, fontWeight: '900', color: Colors.primary, marginVertical: 3 }}>
                  ₹{planDetails.effectivePlan === 'WEEKLY' ? planDetails.pricePerVisit : 440}
                  <Text style={{ fontSize: 10, color: Colors.textMuted }}>/visit</Text>
                </Text>
                <Text style={{ fontSize: 10, color: Colors.textMuted }}>5 Visits Package</Text>
                <Text style={{ fontSize: 9, color: Colors.textLight, marginTop: 4 }}>Per-visit reschedule</Text>
              </TouchableOpacity>

              {/* Monthly Plan */}
              <TouchableOpacity
                style={[
                  styles.bookingForCard,
                  bookingPlan === 'MONTHLY' && styles.bookingForCardActive,
                  { flex: 1, padding: 10 },
                ]}
                onPress={() => setBookingPlan('MONTHLY')}
                activeOpacity={0.8}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontWeight: '800', fontSize: 13, color: bookingPlan === 'MONTHLY' ? Colors.primary : Colors.textMain }}>
                    Monthly
                  </Text>
                  {planDetails.discountStr ? (
                    <Text style={{ fontSize: 9, backgroundColor: '#fef3c7', color: '#92400e', fontWeight: '800', paddingHorizontal: 4, borderRadius: 4 }}>
                      Best Value
                    </Text>
                  ) : null}
                </View>
                <Text style={{ fontSize: 16, fontWeight: '900', color: Colors.primary, marginVertical: 3 }}>
                  ₹{planDetails.effectivePlan === 'MONTHLY' ? planDetails.pricePerVisit : 430}
                  <Text style={{ fontSize: 10, color: Colors.textMuted }}>/visit</Text>
                </Text>
                <Text style={{ fontSize: 10, color: Colors.textMuted }}>20 Visits Package</Text>
                <Text style={{ fontSize: 9, color: Colors.textLight, marginTop: 4 }}>Top flexibility</Text>
              </TouchableOpacity>
            </View>

            <View style={{ backgroundColor: '#f0f9ff', padding: 10, borderRadius: 10, marginTop: 8, borderWidth: 1, borderColor: '#bae6fd' }}>
              <Text style={{ fontSize: 11, color: '#0369a1', fontWeight: '700' }}>
                Plan Payout: Provider earns ₹{planDetails.provEarning} / completed visit.
              </Text>
              <Text style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>
                Rules: Individual visits can be cancelled/rescheduled anytime without affecting other sessions. Pay only after session completion.
              </Text>
            </View>
          </View>
        )}

        {/* Patient Details Step (Who is booking & Actual patient gender) */}
        <View style={styles.patientTypeContainer}>
          <Text style={styles.sectionTitleNoMargin}>Patient Details</Text>

          {/* Question 1: Who are you booking this service for? */}
          <Text style={styles.questionTitle}>1. Who are you booking this service for? *</Text>
          <Text style={styles.patientTypeSubtitle}>
            Select whether you are the patient or booking for someone else.
          </Text>

          <View style={styles.bookingForRow}>
            {[
              { id: 'SELF', label: 'Myself', sub: 'For my own care', icon: 'person' },
              { id: 'SOMEONE_ELSE', label: 'Someone Else', sub: 'Family / Other Person', icon: 'people' },
            ].map((opt) => {
              const isSelected = bookingFor === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[
                    styles.bookingForCard,
                    isSelected && styles.bookingForCardActive,
                  ]}
                  onPress={() => setBookingFor(opt.id as any)}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={opt.icon as any}
                    size={22}
                    color={isSelected ? Colors.primary : Colors.textMuted}
                  />
                  <Text
                    style={[
                      styles.bookingForLabel,
                      isSelected && styles.bookingForLabelActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                  <Text style={styles.bookingForSub}>{opt.sub}</Text>
                  {isSelected && (
                    <View style={styles.selectedBadgeMini}>
                      <Ionicons name="checkmark-circle" size={14} color={Colors.primary} />
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Question 2: What is the patient's gender? */}
          {bookingFor && (
            <View style={{ marginTop: 14 }}>
              <Text style={styles.questionTitle}>2. What is the patient's gender? *</Text>
              <Text style={styles.patientTypeSubtitle}>
                {bookingFor === 'SELF'
                  ? 'Please specify your gender (never assumed from profile).'
                  : "Please specify the actual patient's gender, not your own."}
              </Text>

              <View style={styles.patientTypeRow}>
                {[
                  { type: 'MALE', label: 'Male', icon: 'man' },
                  { type: 'FEMALE', label: 'Female', icon: 'woman' },
                  { type: 'CHILD', label: 'Child', icon: 'happy' },
                ].map((opt) => {
                  const isSelected = patientType === opt.type;
                  return (
                    <TouchableOpacity
                      key={opt.type}
                      style={[
                        styles.patientTypeCard,
                        isSelected && styles.patientTypeCardActive,
                      ]}
                      onPress={() => setPatientType(opt.type as any)}
                      activeOpacity={0.8}
                    >
                      <Ionicons
                        name={opt.icon as any}
                        size={22}
                        color={isSelected ? Colors.primary : Colors.textMuted}
                      />
                      <Text
                        style={[
                          styles.patientTypeLabel,
                          isSelected && styles.patientTypeLabelActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                      {isSelected && (
                        <View style={styles.selectedBadgeMini}>
                          <Ionicons name="checkmark-circle" size={12} color={Colors.primary} />
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {/* Question 3: Provider Gender Preference (Skipped for Lab Test) */}
          {bookingFor && patientType && !isLab && (
            <View style={{ marginTop: 12 }}>
              {patientType === 'CHILD' ? (
                <View style={styles.childPrefContainer}>
                  <Text style={styles.childPrefTitle}>3. Which provider would you prefer? *</Text>
                  <Text style={styles.patientTypeSubtitle}>
                    Parent / guardian choice for child patient:
                  </Text>
                  <View style={styles.childPrefRow}>
                    {[
                      { id: 'MALE', label: 'Male Provider' },
                      { id: 'FEMALE', label: 'Female Provider' },
                      { id: 'NO_PREFERENCE', label: 'No Preference' },
                    ].map((pOpt) => {
                      const isPref = childProviderPreference === pOpt.id;
                      return (
                        <TouchableOpacity
                          key={pOpt.id}
                          style={[
                            styles.childPrefBtn,
                            isPref && styles.childPrefBtnActive,
                          ]}
                          onPress={() => setChildProviderPreference(pOpt.id as any)}
                          activeOpacity={0.8}
                        >
                          <Text
                            style={[
                              styles.childPrefBtnText,
                              isPref && styles.childPrefBtnTextActive,
                            ]}
                          >
                            {pOpt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ) : (
                <View style={styles.sameGenderNotice}>
                  <Ionicons name="shield-checkmark" size={15} color="#166534" />
                  <Text style={styles.sameGenderNoticeText}>
                    Safe Matching: Matching only verified {patientType === 'MALE' ? 'Male' : 'Female'} specialists.
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Professional Selection Header */}
        <View style={styles.headerWithBtn}>
          <Text style={styles.sectionTitleNoMargin}>Professional Preference</Text>
          {selectedProvider && (
            <TouchableOpacity
              onPress={() => setSelectedProvider(null)}
              style={styles.resetPreferenceBtn}
            >
              <Text style={styles.resetPreferenceText}>Reset to Auto-Match</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* 1. Any Available Verified Professionals (Auto-Match within 5 KM) */}
        <TouchableOpacity
          style={[
            styles.anyAvailableCard,
            selectedProvider === null && styles.anyAvailableCardActive,
          ]}
          onPress={() => setSelectedProvider(null)}
          activeOpacity={0.85}
        >
          <View style={styles.anyAvailableIconBox}>
            <Ionicons
              name="shield-checkmark"
              size={22}
              color={selectedProvider === null ? '#0284c7' : Colors.textMuted}
            />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.anyAvailableTitle}>Any Available Verified Professional</Text>
              <View style={styles.autoMatchBadge}>
                <Text style={styles.autoMatchBadgeText}>Recommended</Text>
              </View>
            </View>
            <Text style={styles.anyAvailableSubtitle}>
              Nearby verified specialist within 5 KM • Fastest arrival & response
            </Text>
          </View>
          <View style={[styles.radioCircle, selectedProvider === null && styles.radioCircleActive]}>
            {selectedProvider === null && <View style={styles.radioDot} />}
          </View>
        </TouchableOpacity>

        {/* 2. Previously Booked Professionals Section */}
        <View style={styles.prevSectionHeaderRow}>
          <Text style={styles.sectionTitleNoMargin}>
            {(() => {
              const catName =
                typeof selectedService?.categoryId === 'object'
                  ? (selectedService.categoryId as ServiceCategory).name
                  : selectedService?.name || 'Healthcare';
              if (catName.toLowerCase().includes('physio')) {
                return 'Previously Booked Physiotherapists';
              }
              if (catName.toLowerCase().includes('occupational')) {
                return 'Previously Booked Occupational Therapists';
              }
              if (catName.toLowerCase().includes('elder') || catName.toLowerCase().includes('nurse')) {
                return 'Previously Booked Care Specialists';
              }
              return `Previously Booked ${catName}s`;
            })()}
          </Text>
          {previousProviders.length > 0 && (
            <View style={styles.prevCountBadge}>
              <Text style={styles.prevCountBadgeText}>{previousProviders.length} past staff</Text>
            </View>
          )}
        </View>

        {loadingPreviousProviders ? (
          <ActivityIndicator color={Colors.primary} style={{ marginVertical: 12 }} />
        ) : previousProviders.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.prevCardsScroll}
          >
            {previousProviders.map((prov) => {
              const isSelected = selectedProvider?.providerId === prov.providerId;
              return (
                <View
                  key={prov.providerId}
                  style={[
                    styles.prevProviderCard,
                    isSelected && styles.prevProviderCardSelected,
                    !prov.isAvailable && styles.prevProviderCardUnavailable,
                  ]}
                >
                  <View style={styles.prevCardTop}>
                    <View style={styles.prevAvatarBox}>
                      {prov.photo ? (
                        <Image
                          source={{ uri: getProviderPhotoUrl(prov.photo) }}
                          style={styles.prevAvatarImg}
                          resizeMode="cover"
                        />
                      ) : (
                        <Ionicons name="person" size={22} color={Colors.primary} />
                      )}
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={styles.prevCardName} numberOfLines={1}>
                        {formatProviderName(prov.fullName)}
                      </Text>
                      <View style={styles.prevVerifiedRow}>
                        <Ionicons name="shield-checkmark" size={12} color="#16a34a" />
                        <Text style={styles.prevVerifiedText}>Verified Specialist ✓</Text>
                      </View>
                    </View>
                  </View>

                  {/* Rating & Reviews + Experience */}
                  <View style={styles.prevStatsRow}>
                    <TouchableOpacity
                      style={styles.prevRatingPill}
                      onPress={() => handleOpenProviderReviews(prov)}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="star" size={13} color="#f59e0b" />
                      <Text style={styles.prevRatingText}>
                        {prov.rating ? prov.rating.toFixed(1) : '5.0'}
                      </Text>
                      <Text style={styles.prevReviewCountText}>
                        ({prov.reviewCount || 0})
                      </Text>
                      <Text style={styles.prevViewReviewsHint}>Reviews ›</Text>
                    </TouchableOpacity>
                    {prov.experienceText ? (
                      <Text style={styles.prevExpText}>{prov.experienceText}</Text>
                    ) : null}
                  </View>

                  {/* Category & Distance */}
                  <View style={styles.prevDistanceRow}>
                    <Text style={styles.prevCategoryLabel} numberOfLines={1}>
                      {prov.qualification || formatCategoryName(prov.category?.name, 'Healthcare')}
                    </Text>
                    <Text style={styles.prevDistanceLabel}>
                      📍 {prov.distanceText || 'Nearby (2-3 km)'}
                    </Text>
                  </View>

                  {/* Card Actions: View Profile & Book Again */}
                  <View style={styles.prevActionsRow}>
                    <TouchableOpacity
                      style={styles.viewProfileBtnSm}
                      onPress={() => handleOpenProviderReviews(prov)}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="eye-outline" size={13} color={Colors.primary} />
                      <Text style={styles.viewProfileBtnSmText}>View Profile</Text>
                    </TouchableOpacity>

                    {prov.isAvailable ? (
                      <TouchableOpacity
                        style={[
                          styles.bookAgainBtn,
                          isSelected && styles.bookAgainBtnActive,
                        ]}
                        onPress={() => setSelectedProvider(prov)}
                        activeOpacity={0.8}
                      >
                        <Ionicons
                          name={isSelected ? 'checkmark-circle' : 'repeat'}
                          size={13}
                          color={isSelected ? '#ffffff' : Colors.primary}
                        />
                        <Text
                          style={[
                            styles.bookAgainBtnText,
                            isSelected && styles.bookAgainBtnTextActive,
                          ]}
                        >
                          {isSelected ? 'Selected' : 'Book Again'}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.unavailableBadge}>
                        <Ionicons name="moon-outline" size={12} color="#64748b" />
                        <Text style={styles.unavailableBadgeText}>Unavailable</Text>
                      </View>
                    )}
                  </View>
                </View>
              );
            })}
          </ScrollView>
        ) : (
          <View style={styles.emptyPrevBanner}>
            <Ionicons name="information-circle-outline" size={16} color={Colors.textMuted} />
            <Text style={styles.emptyPrevBannerText}>
              No past bookings in this category. Any Available Verified Professional will be assigned.
            </Text>
          </View>
        )}

        {/* Date Selection */}
        <Text style={styles.sectionTitle}>Select Visit Date</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dateRow}>
          {dateOptions.map((opt, idx) => (
            <TouchableOpacity
              key={opt.dateStr}
              style={[styles.dateCard, selectedDateIndex === idx && styles.dateCardActive]}
              onPress={() => setSelectedDateIndex(idx)}
            >
              <Text style={[styles.dateTitle, selectedDateIndex === idx && styles.dateTitleActive]}>
                {opt.title}
              </Text>
              <Text style={[styles.dateSubtitle, selectedDateIndex === idx && styles.dateSubtitleActive]}>
                {opt.subtitle}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Home Visit Address with Location Button */}
        <View style={styles.headerWithBtn}>
          <Text style={styles.sectionTitleNoMargin}>Home Visit Address</Text>
          <TouchableOpacity
            style={styles.locBtn}
            onPress={handleUseCurrentLocation}
            disabled={locLoading}
          >
            {locLoading ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <>
                <Ionicons name="locate-sharp" size={15} color={Colors.primary} />
                <Text style={styles.locBtnText}>Use My Current Location</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.inputLabel}>House / Flat / Street Address *</Text>
          <TextInput
            style={[styles.input, { height: 64, textAlignVertical: 'top' }]}
            placeholder="e.g. 132 ext., Near Haripublic School, Sukhliya"
            placeholderTextColor={Colors.textLight}
            value={addressLine1}
            onChangeText={setAddressLine1}
            multiline
          />

          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>City *</Text>
              <TextInput
                style={styles.input}
                value={city}
                onChangeText={setCity}
                placeholder="Indore"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>6-Digit PIN Code *</Text>
              <TextInput
                style={styles.input}
                value={pincode}
                onChangeText={setPincode}
                placeholder="452001"
                keyboardType="numeric"
                maxLength={6}
              />
            </View>
          </View>

          {coords ? (
            <View style={styles.gpsVerifiedBadge}>
              <Ionicons name="checkmark-circle" size={14} color={Colors.success} />
              <Text style={styles.gpsVerifiedText}>
                GPS Coordinates Attached ({coords.latitude.toFixed(4)}, {coords.longitude.toFixed(4)})
              </Text>
            </View>
          ) : null}

          <Text style={styles.inputLabel}>Patient Notes / Symptoms (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Post surgery dressing, elderly patient"
            placeholderTextColor={Colors.textLight}
            value={notes}
            onChangeText={setNotes}
          />
        </View>

        {/* Time Slot Selection */}
        <View style={styles.slotHeaderRow}>
          <Text style={styles.sectionTitleNoMargin}>
            {isTenHourService ? 'Available Time Slots (10 Hours Shift)' : 'Available Time Slot (6 AM - 11 PM)'}
          </Text>
        </View>

        {/* Period Filter Tabs */}
        <View style={styles.periodFilterRow}>
          {periodTabs.map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={[styles.periodTab, periodFilter === tab.key && styles.periodTabActive]}
              onPress={() => setPeriodFilter(tab.key as any)}
            >
              <Text
                style={[
                  styles.periodTabText,
                  periodFilter === tab.key && styles.periodTabTextActive,
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Time Slot List */}
        <View style={styles.slotGrid}>
          {filteredSlots.map((slot) => {
            const isSelected = selectedSlot.id === slot.id;
            return (
              <TouchableOpacity
                key={slot.id}
                style={[styles.slotCard, isSelected && styles.slotCardActive]}
                onPress={() => setSelectedSlot(slot)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={slot.period === 'morning' ? 'sunny-outline' : slot.period === 'afternoon' ? 'partly-sunny-outline' : 'moon-outline'}
                  size={18}
                  color={isSelected ? Colors.primary : Colors.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.slotCardText, isSelected && styles.slotCardTextActive]}>
                    {slot.label}
                  </Text>
                  {slot.badge ? (
                    <Text style={[styles.slotCardBadge, isSelected && styles.slotCardBadgeActive]}>
                      {slot.badge}
                    </Text>
                  ) : null}
                </View>
                {isSelected ? (
                  <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* If Active Booking exists: show Active Booking Banner instead of submit button */}
        {existingActiveBooking ? (
          <View style={styles.activeBookingNoticeCard}>
            <View style={styles.activeBookingNoticeHeader}>
              <Ionicons name="information-circle" size={24} color="#0284c7" />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.activeBookingNoticeTitle}>Active Appointment In Progress</Text>
                <Text style={styles.activeBookingNoticeDesc}>
                  You already have an ongoing request ({existingActiveBooking.bookingNumber || 'Current Visit'}). Please track or complete your active visit before creating a new booking.
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.viewActiveNoticeBtn}
              onPress={() => {
                if (['REQUESTED', 'SEARCHING', 'PENDING'].includes(existingActiveBooking.status)) {
                  navigation.replace('FindingProvider', {
                    bookingId: existingActiveBooking._id,
                    initialNearbyCount: existingActiveBooking.nearbyProviderCount || 8,
                    serviceName: existingActiveBooking.serviceId?.name,
                    categoryName: existingActiveBooking.serviceCategoryId?.name,
                    addressText: existingActiveBooking.serviceAddress?.addressLine1,
                    city: existingActiveBooking.serviceAddress?.city,
                    totalAmount: existingActiveBooking.pricing?.totalAmount,
                  });
                } else {
                  navigation.navigate('MyBookingsTab', {
                    screen: 'BookingDetail',
                    params: { bookingId: existingActiveBooking._id },
                  });
                }
              }}
              activeOpacity={0.85}
            >
              <Text style={styles.viewActiveNoticeBtnText}>Track Active Appointment Status</Text>
              <Ionicons name="arrow-forward" size={16} color="#ffffff" />
            </TouchableOpacity>
          </View>
        ) : (
          /* Submit Booking Button */
          <TouchableOpacity
            style={[styles.confirmBtn, loading && styles.btnDisabled]}
            onPress={handleCreateBooking}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={styles.confirmBtnText}>Confirm Home Visit Appointment</Text>
                <Ionicons name="checkmark-circle" size={20} color="#ffffff" />
              </View>
            )}
          </TouchableOpacity>
        )}
      </ScrollView>

      {/* Service Search & Selection Modal */}
      <Modal
        visible={servicePickerVisible}
        animationType="slide"
        onRequestClose={() => setServicePickerVisible(false)}
      >
        <View style={styles.serviceModalContainer}>
          {/* Header */}
          <View style={styles.serviceModalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.serviceModalTitle}>Select Healthcare Service</Text>
              <Text style={styles.serviceModalSub}>
                Browse or search from {services.length} available services
              </Text>
            </View>
            <TouchableOpacity
              style={styles.serviceModalClose}
              onPress={() => setServicePickerVisible(false)}
            >
              <Ionicons name="close" size={24} color={Colors.textMain} />
            </TouchableOpacity>
          </View>

          {/* Search Input Bar */}
          <View style={styles.modalSearchBar}>
            <Ionicons name="search" size={20} color={Colors.textMuted} />
            <TextInput
              style={styles.modalSearchInput}
              placeholder="Search services (e.g. Physio, Blood, Nurse...)"
              placeholderTextColor={Colors.textLight}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>

          {/* Category Filter Pills */}
          {categories.length > 0 && (
            <View style={{ maxHeight: 44, marginBottom: 8 }}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.catPillRow}
              >
                <TouchableOpacity
                  style={[
                    styles.catFilterPill,
                    selectedCatFilter === 'all' && styles.catFilterPillActive,
                  ]}
                  onPress={() => setSelectedCatFilter('all')}
                >
                  <Text
                    style={[
                      styles.catFilterPillText,
                      selectedCatFilter === 'all' && styles.catFilterPillTextActive,
                    ]}
                  >
                    All ({services.length})
                  </Text>
                </TouchableOpacity>
                {categories.map((cat) => (
                  <TouchableOpacity
                    key={cat._id}
                    style={[
                      styles.catFilterPill,
                      selectedCatFilter === cat._id && styles.catFilterPillActive,
                    ]}
                    onPress={() => setSelectedCatFilter(cat._id)}
                  >
                    <Text
                      style={[
                        styles.catFilterPillText,
                        selectedCatFilter === cat._id && styles.catFilterPillTextActive,
                      ]}
                    >
                      {formatCategoryName(cat.name)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Service Results List */}
          <FlatList
            data={filteredServices}
            keyExtractor={(item) => item._id}
            contentContainerStyle={styles.serviceListContent}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={styles.emptySearchBox}>
                <Ionicons name="search-outline" size={48} color={Colors.textLight} />
                <Text style={styles.emptySearchTitle}>No Services Found</Text>
                <Text style={styles.emptySearchSub}>
                  No medical services match "{searchQuery}". Try another keyword.
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const isSelected = selectedService?._id === item._id;
              return (
                <TouchableOpacity
                  style={[styles.serviceOptionCard, isSelected && styles.serviceOptionCardActive]}
                  onPress={() => {
                    setSelectedService(item);
                    setServicePickerVisible(false);
                  }}
                  activeOpacity={0.75}
                >
                  <View
                    style={[
                      styles.srvIconCircle,
                      isSelected && { backgroundColor: Colors.primaryLight },
                    ]}
                  >
                    <Ionicons
                      name="medkit"
                      size={22}
                      color={isSelected ? Colors.primary : Colors.textMuted}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.optionSrvName, isSelected && { color: Colors.primary }]}
                    >
                      {item.name}
                    </Text>
                    {item.description ? (
                      <Text style={styles.optionSrvDesc} numberOfLines={2}>
                        {item.description}
                      </Text>
                    ) : null}
                    <View style={styles.optionMetaRow}>
                      <Text style={styles.optionSrvPrice}>₹{item.basePrice}</Text>
                      {item.durationMinutes ? (
                        <Text style={styles.optionSrvDuration}>
                          • {formatDuration(item.durationMinutes)}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  {isSelected ? (
                    <Ionicons name="checkmark-circle" size={24} color={Colors.primary} />
                  ) : (
                    <Ionicons name="chevron-forward" size={18} color={Colors.textLight} />
                  )}
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </Modal>

      {/* Provider Reviews & Profile Modal */}
      <Modal
        visible={viewingProviderReviews !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setViewingProviderReviews(null)}
      >
        <View style={styles.reviewModalOverlay}>
          <View style={styles.reviewModalSheet}>
            {/* Modal Header */}
            <View style={styles.reviewModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.reviewModalTitle}>Specialist Profile & Reviews</Text>
                <Text style={styles.reviewModalSub}>Verified patient ratings from completed appointments</Text>
              </View>
              <TouchableOpacity
                onPress={() => setViewingProviderReviews(null)}
                style={styles.reviewModalCloseBtn}
              >
                <Ionicons name="close" size={22} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            {viewingProviderReviews && (
              <ScrollView
                style={styles.reviewModalScroll}
                contentContainerStyle={{ paddingBottom: 24 }}
                showsVerticalScrollIndicator={false}
              >
                {/* Specialist Profile Summary Card */}
                <View style={styles.revProfileSummaryCard}>
                  <View style={styles.revProfileAvatarBox}>
                    {viewingProviderReviews.photo ? (
                      <Image
                        source={{ uri: getProviderPhotoUrl(viewingProviderReviews.photo) }}
                        style={styles.revProfileAvatarImg}
                        resizeMode="cover"
                      />
                    ) : (
                      <Ionicons name="person" size={28} color={Colors.primary} />
                    )}
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={styles.revProfileName}>{viewingProviderReviews.fullName}</Text>
                    <View style={styles.revProfileVerifiedRow}>
                      <Ionicons name="shield-checkmark" size={13} color="#16a34a" />
                      <Text style={styles.revProfileVerifiedText}>Verified Healthcare Professional ✓</Text>
                    </View>
                    <Text style={styles.revProfileQualText}>
                      {viewingProviderReviews.qualification || 'Certified Specialist'}
                      {viewingProviderReviews.experienceText ? ` • ${viewingProviderReviews.experienceText}` : ''}
                    </Text>
                  </View>
                </View>

                {/* Rating Highlight Banner */}
                <View style={styles.revRatingHighlightBanner}>
                  <View style={styles.revBigRatingCol}>
                    <Text style={styles.revBigRatingNum}>
                      {viewingProviderReviews.rating ? viewingProviderReviews.rating.toFixed(1) : '5.0'}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 2, marginVertical: 3 }}>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Ionicons key={s} name="star" size={16} color="#f59e0b" />
                      ))}
                    </View>
                    <Text style={styles.revTotalCountLabel}>
                      {viewingProviderReviews.reviewCount || providerReviewsList.length} total reviews
                    </Text>
                  </View>
                  <View style={styles.revHighlightsCol}>
                    <View style={styles.revHighlightPill}>
                      <Ionicons name="checkmark-circle" size={14} color="#16a34a" />
                      <Text style={styles.revHighlightText}>100% Completed Bookings Verified</Text>
                    </View>
                    <View style={styles.revHighlightPill}>
                      <Ionicons name="location" size={14} color="#0284c7" />
                      <Text style={styles.revHighlightText}>{viewingProviderReviews.distanceText || 'Nearby Professional'}</Text>
                    </View>
                    <View style={styles.revHighlightPill}>
                      <Ionicons
                        name={viewingProviderReviews.isAvailable ? 'flash' : 'moon'}
                        size={14}
                        color={viewingProviderReviews.isAvailable ? '#16a34a' : '#64748b'}
                      />
                      <Text style={styles.revHighlightText}>
                        {viewingProviderReviews.isAvailable ? 'Currently Active & Available' : 'Currently Offline'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Reviews Section Header */}
                <Text style={styles.revListSectionTitle}>Recent Patient Reviews</Text>

                {loadingProviderReviews ? (
                  <ActivityIndicator color={Colors.primary} style={{ marginVertical: 20 }} />
                ) : providerReviewsList.length > 0 ? (
                  providerReviewsList.map((rev, idx) => (
                    <View key={rev._id || idx} style={styles.revItemCard}>
                      <View style={styles.revItemHeader}>
                        <View style={styles.revPatientAvatar}>
                          <Text style={styles.revPatientInitial}>
                            {(rev.customerName || 'P').charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <View style={{ flex: 1, marginLeft: 8 }}>
                          <Text style={styles.revPatientName}>{rev.customerName || 'Verified Patient'}</Text>
                          <Text style={styles.revItemDate}>
                            {rev.createdAt
                              ? new Date(rev.createdAt).toLocaleDateString('en-IN', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })
                              : 'Recent visit'}
                          </Text>
                        </View>
                        <View style={styles.revStarsRow}>
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Ionicons
                              key={s}
                              name={s <= rev.rating ? 'star' : 'star-outline'}
                              size={13}
                              color="#f59e0b"
                            />
                          ))}
                        </View>
                      </View>
                      {rev.comment ? (
                        <Text style={styles.revCommentText}>"{rev.comment}"</Text>
                      ) : (
                        <Text style={styles.revCommentPlaceholder}>
                          ⭐ Rated {rev.rating} out of 5 stars for high quality care & punctual service.
                        </Text>
                      )}
                    </View>
                  ))
                ) : (
                  <View style={styles.revEmptyBox}>
                    <Ionicons name="chatbox-ellipses-outline" size={36} color={Colors.textLight} />
                    <Text style={styles.revEmptyTitle}>No Written Reviews Yet</Text>
                    <Text style={styles.revEmptySub}>
                      Rated 5.0 ⭐ by verified patients. You can leave a review after completing your visit!
                    </Text>
                  </View>
                )}
              </ScrollView>
            )}

            {/* Modal Bottom Action: Book Again */}
            {viewingProviderReviews && (
              <View style={styles.reviewModalFooter}>
                {viewingProviderReviews.isAvailable ? (
                  <TouchableOpacity
                    style={styles.modalBookAgainBtn}
                    onPress={() => {
                      setSelectedProvider(viewingProviderReviews);
                      setViewingProviderReviews(null);
                    }}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="repeat" size={17} color="#ffffff" />
                    <Text style={styles.modalBookAgainBtnText}>
                      {selectedProvider?.providerId === viewingProviderReviews.providerId
                        ? 'Selected Specialist ✓'
                        : `Book Again with ${viewingProviderReviews.fullName}`}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.modalUnavailableBox}>
                    <Ionicons name="moon-outline" size={16} color="#64748b" />
                    <Text style={styles.modalUnavailableText}>
                      Specialist is currently offline. Auto-matching will assign next available professional.
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollBody: {
    padding: 18,
    paddingBottom: 40,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
    marginTop: 14,
    marginBottom: 8,
  },
  sectionTitleNoMargin: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
  },
  headerWithBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 10,
    flexWrap: 'wrap',
    gap: 8,
  },
  locBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  locBtnText: {
    color: Colors.primary,
    fontWeight: '700',
    fontSize: 12,
  },
  servicePickerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 14,
  },
  srvIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  srvName: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textMain,
  },
  srvPrice: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.secondary,
    marginTop: 2,
  },
  dateRow: {
    gap: 10,
    paddingBottom: 4,
  },
  dateCard: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    minWidth: 84,
  },
  dateCardActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  dateTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textMain,
  },
  dateTitleActive: {
    color: '#ffffff',
  },
  dateSubtitle: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  dateSubtitleActive: {
    color: 'rgba(255,255,255,0.85)',
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMuted,
    marginBottom: 4,
    marginTop: 6,
  },
  input: {
    backgroundColor: Colors.borderLight,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    color: Colors.textMain,
    marginBottom: 8,
  },
  gpsVerifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.successLight,
    padding: 8,
    borderRadius: 8,
    marginBottom: 8,
  },
  gpsVerifiedText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.success,
  },
  slotHeaderRow: {
    marginTop: 18,
    marginBottom: 10,
  },
  periodFilterRow: {
    flexDirection: 'row',
    backgroundColor: Colors.borderLight,
    borderRadius: 10,
    padding: 3,
    marginBottom: 12,
    gap: 4,
  },
  periodTab: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodTabActive: {
    backgroundColor: Colors.surface,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  periodTabText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  periodTabTextActive: {
    color: Colors.primary,
    fontWeight: '800',
  },
  slotGrid: {
    gap: 8,
  },
  slotCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 10,
  },
  slotCardActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  slotCardText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textMain,
  },
  slotCardTextActive: {
    color: Colors.primary,
    fontWeight: '800',
  },
  slotCardBadge: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
    fontWeight: '500',
  },
  slotCardBadgeActive: {
    color: Colors.primary,
    fontWeight: '700',
  },
  confirmBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  btnDisabled: {
    opacity: 0.7,
  },
  confirmBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  // Service Change Button & Badges
  changeSrvBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 4,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  changeSrvBtnText: {
    color: Colors.primary,
    fontWeight: '700',
    fontSize: 12,
  },
  changeActionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 2,
  },
  changeActionText: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  // Service Search Modal Styles
  serviceModalContainer: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
  },
  serviceModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  serviceModalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.textMain,
  },
  serviceModalSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  serviceModalClose: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modalSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    marginHorizontal: 18,
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: Colors.border,
    gap: 10,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.textMain,
    height: '100%',
  },
  catPillRow: {
    paddingHorizontal: 18,
    gap: 8,
  },
  catFilterPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  catFilterPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  catFilterPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  catFilterPillTextActive: {
    color: '#ffffff',
  },
  serviceListContent: {
    padding: 18,
    paddingTop: 8,
    gap: 10,
    paddingBottom: 40,
  },
  serviceOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Colors.border,
    gap: 12,
  },
  serviceOptionCardActive: {
    borderColor: Colors.primary,
    backgroundColor: '#f0f9ff',
  },
  optionSrvName: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 2,
  },
  optionSrvDesc: {
    fontSize: 12,
    color: Colors.textMuted,
    lineHeight: 16,
    marginBottom: 6,
  },
  optionMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  optionSrvPrice: {
    fontSize: 15,
    fontWeight: '900',
    color: Colors.secondary,
  },
  optionSrvDuration: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  emptySearchBox: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
    marginTop: 30,
  },
  emptySearchTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textMain,
    marginTop: 12,
  },
  emptySearchSub: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },

  // Professional Preference & Previously Booked Providers Styles
  resetPreferenceBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  resetPreferenceText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  anyAvailableCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: Colors.border,
    marginBottom: 12,
    gap: 12,
  },
  anyAvailableCardActive: {
    borderColor: '#0284c7',
    backgroundColor: '#f0f9ff',
  },
  anyAvailableIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  anyAvailableTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textMain,
  },
  anyAvailableSubtitle: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
    lineHeight: 15,
  },
  autoMatchBadge: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  autoMatchBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#15803d',
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCircleActive: {
    borderColor: Colors.primary,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.primary,
  },

  // Previously Booked Providers Row & Cards
  prevSectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 10,
  },
  prevCountBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  prevCountBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  prevCardsScroll: {
    gap: 12,
    paddingBottom: 6,
    paddingRight: 16,
  },
  prevProviderCard: {
    width: 240,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  prevProviderCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: '#f0f9ff',
  },
  prevProviderCardUnavailable: {
    opacity: 0.75,
    backgroundColor: '#fafafa',
  },
  prevCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  prevAvatarBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  prevAvatarImg: {
    width: '100%',
    height: '100%',
  },
  prevCardName: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textMain,
  },
  prevVerifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  prevVerifiedText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#16a34a',
  },
  prevStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  prevRatingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  prevRatingText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#b45309',
  },
  prevReviewCountText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#b45309',
  },
  prevExpText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  prevDistanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  prevCategoryLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    flex: 1,
  },
  prevDistanceLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0284c7',
  },
  prevActionsRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  viewProfileBtnSm: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1.2,
    borderColor: Colors.primary,
    backgroundColor: '#eff6ff',
  },
  viewProfileBtnSmText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  bookAgainBtn: {
    flex: 1.2,
    backgroundColor: '#e0f2fe',
    height: 36,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  bookAgainBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  bookAgainBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primary,
  },
  bookAgainBtnTextActive: {
    color: '#ffffff',
  },
  unavailableBadge: {
    backgroundColor: '#f1f5f9',
    height: 36,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  unavailableBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
  emptyPrevBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 10,
  },
  emptyPrevBannerText: {
    fontSize: 12,
    color: Colors.textMuted,
    flex: 1,
    lineHeight: 16,
  },
  prevViewReviewsHint: {
    fontSize: 10,
    fontWeight: '700',
    color: '#b45309',
    marginLeft: 4,
  },
  reviewModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  reviewModalSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    minHeight: '55%',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 24,
  },
  reviewModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  reviewModalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textMain,
  },
  reviewModalSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  reviewModalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewModalScroll: {
    marginTop: 12,
  },
  revProfileSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
  },
  revProfileAvatarBox: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  revProfileAvatarImg: {
    width: 52,
    height: 52,
  },
  revProfileName: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textMain,
  },
  revProfileVerifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  revProfileVerifiedText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#16a34a',
  },
  revProfileQualText: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  revRatingHighlightBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fffbeb',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#fde68a',
    marginBottom: 16,
    gap: 14,
  },
  revBigRatingCol: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingRight: 14,
    borderRightWidth: 1,
    borderRightColor: '#fde68a',
  },
  revBigRatingNum: {
    fontSize: 32,
    fontWeight: '900',
    color: '#b45309',
    lineHeight: 36,
  },
  revTotalCountLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#b45309',
  },
  revHighlightsCol: {
    flex: 1,
    gap: 6,
  },
  revHighlightPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  revHighlightText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#78350f',
  },
  revListSectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 10,
  },
  revItemCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 10,
  },
  revItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  revPatientAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revPatientInitial: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primary,
  },
  revPatientName: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
  },
  revItemDate: {
    fontSize: 10,
    color: Colors.textMuted,
  },
  revStarsRow: {
    flexDirection: 'row',
    gap: 2,
  },
  revCommentText: {
    fontSize: 12,
    color: '#334155',
    lineHeight: 17,
    fontStyle: 'italic',
  },
  revCommentPlaceholder: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  revEmptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
  },
  revEmptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textMain,
    marginTop: 8,
  },
  revEmptySub: {
    fontSize: 11,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 20,
  },
  reviewModalFooter: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  modalBookAgainBtn: {
    backgroundColor: Colors.primary,
    height: 46,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modalBookAgainBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },
  modalUnavailableBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  modalUnavailableText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
    textAlign: 'center',
  },
  activeBookingNoticeCard: {
    backgroundColor: '#f0f9ff',
    borderWidth: 1.5,
    borderColor: '#7dd3fc',
    borderRadius: 16,
    padding: 16,
    marginVertical: 12,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  activeBookingNoticeHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  activeBookingNoticeTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0369a1',
    marginBottom: 3,
  },
  activeBookingNoticeDesc: {
    fontSize: 12,
    color: '#0c4a6e',
    lineHeight: 17,
  },
  viewActiveNoticeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
  },
  viewActiveNoticeBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  patientTypeContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    marginVertical: 10,
  },
  patientTypeSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
    marginBottom: 10,
    lineHeight: 16,
  },
  patientTypeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  patientTypeCard: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  patientTypeCardActive: {
    borderColor: Colors.primary,
    backgroundColor: '#f0f9ff',
  },
  patientTypeLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
    textAlign: 'center',
  },
  patientTypeLabelActive: {
    color: Colors.primary,
    fontWeight: '800',
  },
  childPrefContainer: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  childPrefTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 8,
  },
  childPrefRow: {
    flexDirection: 'row',
    gap: 6,
  },
  childPrefBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  childPrefBtnActive: {
    borderColor: '#0284c7',
    backgroundColor: '#e0f2fe',
  },
  childPrefBtnText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
  },
  childPrefBtnTextActive: {
    color: '#0369a1',
    fontWeight: '800',
  },
  questionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 8,
    marginBottom: 2,
  },
  bookingForRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  bookingForCard: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  bookingForCardActive: {
    borderColor: Colors.primary,
    backgroundColor: '#f0f9ff',
  },
  bookingForLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    textAlign: 'center',
  },
  bookingForLabelActive: {
    color: Colors.primary,
    fontWeight: '800',
  },
  bookingForSub: {
    fontSize: 10,
    color: '#64748b',
    textAlign: 'center',
  },
  selectedBadgeMini: {
    marginTop: 2,
  },
  sameGenderNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginTop: 8,
  },
  sameGenderNoticeText: {
    fontSize: 11,
    color: '#166534',
    fontWeight: '700',
    flex: 1,
  },
});
