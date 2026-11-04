import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Linking,
  Animated,
  Easing,
  Alert,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { SocketConnectionStatus } from '../../api/socket';
import { getProviderPhotoUrl } from '../../utils/photoUtils';

export interface LiveLocationCoord {
  latitude: number;
  longitude: number;
  accuracy?: number;
  heading?: number;
  speed?: number;
  updatedAt?: string | Date;
}

export interface LiveTrackingMapProps {
  userRole: 'CUSTOMER' | 'PROVIDER';
  bookingId: string;
  bookingStatus: string;
  providerLocation?: LiveLocationCoord | null;
  customerLocation?: LiveLocationCoord | null;
  destinationAddress?: any;
  distanceFormatted?: string;
  distanceMeters?: number;
  connectionStatus?: SocketConnectionStatus;
  lastUpdatedAt?: string | Date | null;
  isStale?: boolean;
  contactName?: string;
  contactPhone?: string;
  contactCarePulseId?: string;
  contactPhoto?: string | null;
  contactRating?: number;
  locationPermissionDenied?: boolean;
  onRequestPermission?: () => void;
}

export const LiveTrackingMap: React.FC<LiveTrackingMapProps> = ({
  userRole,
  bookingStatus,
  providerLocation,
  customerLocation,
  destinationAddress,
  distanceFormatted,
  distanceMeters,
  connectionStatus = 'CONNECTED',
  lastUpdatedAt,
  isStale = false,
  contactName,
  contactPhone,
  contactCarePulseId,
  contactPhoto,
  contactRating,
  locationPermissionDenied = false,
  onRequestPermission,
}) => {
  const isCustomer = userRole === 'CUSTOMER';

  // Animation values for radar sweep and pulsing marker
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const carDriveAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Subtle pulsating effect on live specialist indicator
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.25,
          duration: 1400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();

    // Gentle vehicle motion simulation on progress route
    const carLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(carDriveAnim, {
          toValue: 1,
          duration: 3600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(carDriveAnim, {
          toValue: 0,
          duration: 3600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    carLoop.start();

    return () => {
      pulse.stop();
      carLoop.stop();
    };
  }, []);

  // Format last updated seconds ago
  const [secondsAgo, setSecondsAgo] = useState<number>(0);
  useEffect(() => {
    if (!lastUpdatedAt) return;
    const updateDiff = () => {
      const ms = Date.now() - new Date(lastUpdatedAt).getTime();
      setSecondsAgo(Math.max(0, Math.floor(ms / 1000)));
    };
    updateDiff();
    const interval = setInterval(updateDiff, 2000);
    return () => clearInterval(interval);
  }, [lastUpdatedAt]);

  // Open native dialer
  const handleCall = () => {
    if (!contactPhone) {
      Alert.alert('Phone Unavailable', 'Phone number is not available yet.');
      return;
    }
    const cleanPhone = contactPhone.replace(/[^\d+]/g, '');
    Linking.openURL(`tel:${cleanPhone}`).catch(() => {
      Alert.alert('Unable to Call', 'Please verify your device phone application.');
    });
  };

  // Open Google Maps Navigation
  const handleOpenGoogleMaps = () => {
    const targetCoord = isCustomer
      ? providerLocation
      : customerLocation || destinationAddress;

    if (targetCoord?.latitude && targetCoord?.longitude) {
      Linking.openURL(
        `https://www.google.com/maps/dir/?api=1&destination=${targetCoord.latitude},${targetCoord.longitude}`
      );
      return;
    }

    if (destinationAddress) {
      const fullText = [
        destinationAddress.houseNumber,
        destinationAddress.flatNumber,
        destinationAddress.street,
        destinationAddress.area,
        destinationAddress.addressLine1,
        destinationAddress.city,
      ]
        .filter(Boolean)
        .join(', ');
      Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(fullText || 'Indore')}`);
      return;
    }

    Alert.alert('Navigation', 'GPS destination coordinates are not available.');
  };

  // Open Device App Settings
  const handleOpenSettings = () => {
    Linking.openSettings().catch(() => {
      Alert.alert('Notice', 'Please enable location permissions in device settings.');
    });
  };

  const statusLabel =
    bookingStatus === 'IN_PROGRESS'
      ? 'Specialist In Session'
      : isCustomer
      ? 'Provider is on the way'
      : 'Navigate to customer';

  const displayDistance = distanceFormatted || (distanceMeters ? `${distanceMeters} m away` : 'Connecting GPS...');

  return (
    <View style={styles.container}>
      {/* Location Permission Denied Warning Banner */}
      {locationPermissionDenied && (
        <View style={styles.permissionBanner}>
          <Ionicons name="warning" size={18} color="#92400e" />
          <Text style={styles.permissionText}>
            Live location share karne ke liye location permission allow karein.
          </Text>
          <TouchableOpacity
            style={styles.settingsBtn}
            onPress={onRequestPermission || handleOpenSettings}
            activeOpacity={0.8}
          >
            <Text style={styles.settingsBtnText}>Settings</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Connection State Bar (Shows reconnecting if socket is temporarily lost) */}
      {connectionStatus === 'RECONNECTING' && (
        <View style={styles.reconnectingBar}>
          <Ionicons name="sync" size={13} color="#b45309" />
          <Text style={styles.reconnectingText}>
            Reconnecting real-time stream... (Using backup GPS polling)
          </Text>
        </View>
      )}

      {/* Main Interactive Visual Map Canvas */}
      <View style={styles.mapCanvas}>
        {/* Background Grid Pattern */}
        <View style={styles.gridOverlay}>
          <View style={styles.gridLineHorizontal} />
          <View style={[styles.gridLineHorizontal, { top: '50%' }]} />
          <View style={[styles.gridLineHorizontal, { top: '75%' }]} />
          <View style={styles.gridLineVertical} />
          <View style={[styles.gridLineVertical, { left: '50%' }]} />
          <View style={[styles.gridLineVertical, { left: '75%' }]} />
        </View>

        {/* Dynamic Route Line */}
        <View style={styles.routeTrack}>
          <View style={styles.routeLine} />
        </View>

        {/* Marker 1: Customer Destination (Visit Address) */}
        <View style={[styles.markerContainer, styles.customerMarkerPos]}>
          <View style={styles.customerMarkerPin}>
            <Ionicons name="location" size={24} color="#dc2626" />
          </View>
          <View style={styles.markerBadge}>
            <Text style={styles.markerBadgeText}>
              {isCustomer ? 'Your Location' : 'Patient Destination'}
            </Text>
          </View>
        </View>

        {/* Marker 2: Moving Specialist / Provider */}
        <Animated.View
          style={[
            styles.markerContainer,
            styles.providerMarkerPos,
            {
              transform: [
                {
                  translateY: carDriveAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -12],
                  }),
                },
                {
                  translateX: carDriveAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 8],
                  }),
                },
              ],
            },
          ]}
        >
          <Animated.View
            style={[
              styles.pulseGlow,
              {
                transform: [{ scale: pulseAnim }],
                opacity: pulseAnim.interpolate({
                  inputRange: [1, 1.25],
                  outputRange: [0.6, 0],
                }),
              },
            ]}
          />
          <View style={styles.providerMarkerPin}>
            <Ionicons name="car" size={20} color="#ffffff" />
          </View>
          <View style={[styles.markerBadge, { backgroundColor: Colors.primary }]}>
            <Text style={[styles.markerBadgeText, { color: '#ffffff' }]}>
              {isCustomer ? '🚗 Provider is moving' : 'Your Position'}
            </Text>
          </View>
        </Animated.View>

        {/* Floating Top Distance Pill */}
        <View style={styles.topStatusPill}>
          <View style={styles.liveGreenDot} />
          <Text style={styles.topStatusText}>{statusLabel}</Text>
          <View style={styles.distanceDivider} />
          <Ionicons name="navigate-outline" size={13} color={Colors.primary} />
          <Text style={styles.topDistanceText}>{displayDistance}</Text>
        </View>

        {/* Bottom Floating Navigation Action */}
        <TouchableOpacity
          style={styles.openMapsBtn}
          onPress={handleOpenGoogleMaps}
          activeOpacity={0.85}
        >
          <Ionicons name="navigate" size={14} color="#ffffff" />
          <Text style={styles.openMapsBtnText}>Turn-by-turn Navigation</Text>
        </TouchableOpacity>

        {/* Stale / Timestamp Indicator */}
        <View style={styles.staleNoticePill}>
          <Ionicons
            name={isStale || secondsAgo > 90 ? 'alert-circle' : 'time-outline'}
            size={12}
            color={isStale || secondsAgo > 90 ? '#d97706' : Colors.textMuted}
          />
          <Text
            style={[
              styles.staleNoticeText,
              (isStale || secondsAgo > 90) && { color: '#b45309' },
            ]}
          >
            {isStale || secondsAgo > 120
              ? 'Location temporarily unavailable'
              : secondsAgo > 0
              ? `Last updated ${secondsAgo}s ago`
              : 'Live stream active'}
          </Text>
        </View>
      </View>

      {/* Participant Connected Contact Card */}
      <View style={styles.contactCard}>
        <View style={styles.contactAvatarCircle}>
          {contactPhoto ? (
            <Image
              source={{ uri: getProviderPhotoUrl(contactPhoto) }}
              style={{ width: '100%', height: '100%', borderRadius: 22 }}
              resizeMode="cover"
            />
          ) : (
            <Ionicons
              name={isCustomer ? 'medkit' : 'person'}
              size={24}
              color={Colors.primary}
            />
          )}
        </View>

        <View style={styles.contactInfoCol}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={styles.contactName} numberOfLines={1}>
              {contactName || (isCustomer ? 'Vitlojas Specialist' : 'Patient')}
            </Text>
            {contactRating ? (
              <View style={styles.ratingBadge}>
                <Ionicons name="star" size={11} color="#eab308" />
                <Text style={styles.ratingText}>{contactRating.toFixed(1)}</Text>
              </View>
            ) : null}
          </View>

          {contactCarePulseId ? (
            <Text style={styles.carePulseIdText}>ID: {contactCarePulseId}</Text>
          ) : null}

          <Text style={styles.contactRoleSub}>
            {isCustomer ? 'Specialist Assigned' : 'Home Visit Customer'}
          </Text>
        </View>

        {/* Native Call Button */}
        {contactPhone ? (
          <TouchableOpacity
            style={styles.callButton}
            onPress={handleCall}
            activeOpacity={0.85}
          >
            <Ionicons name="call" size={18} color="#ffffff" />
            <Text style={styles.callButtonText}>Call</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
    marginVertical: 10,
  },
  permissionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef3c7',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#fde68a',
  },
  permissionText: {
    flex: 1,
    fontSize: 12,
    color: '#92400e',
    fontWeight: '600',
    marginLeft: 8,
  },
  settingsBtn: {
    backgroundColor: '#b45309',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    marginLeft: 6,
  },
  settingsBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  reconnectingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fffbeb',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#fef3c7',
  },
  reconnectingText: {
    fontSize: 11,
    color: '#b45309',
    marginLeft: 6,
    fontWeight: '600',
  },
  mapCanvas: {
    height: 220,
    backgroundColor: '#f8fafc',
    position: 'relative',
    overflow: 'hidden',
  },
  gridOverlay: {
    ...StyleSheet.absoluteFill,
  },
  gridLineHorizontal: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '25%',
    height: 1,
    backgroundColor: '#e2e8f0',
    opacity: 0.7,
  },
  gridLineVertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '25%',
    width: 1,
    backgroundColor: '#e2e8f0',
    opacity: 0.7,
  },
  routeTrack: {
    position: 'absolute',
    top: 70,
    left: 60,
    right: 70,
    height: 40,
    justifyContent: 'center',
  },
  routeLine: {
    height: 4,
    backgroundColor: '#cbd5e1',
    borderRadius: 2,
    borderStyle: 'dashed',
  },
  markerContainer: {
    position: 'absolute',
    alignItems: 'center',
  },
  customerMarkerPos: {
    bottom: 35,
    right: 35,
  },
  customerMarkerPin: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fee2e2',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#ef4444',
  },
  providerMarkerPos: {
    top: 45,
    left: 45,
  },
  pulseGlow: {
    position: 'absolute',
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.primary,
    top: -8,
    left: -8,
  },
  providerMarkerPin: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 6,
  },
  markerBadge: {
    marginTop: 4,
    backgroundColor: '#ffffff',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  markerBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textMain,
  },
  topStatusPill: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  liveGreenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10b981',
    marginRight: 6,
  },
  topStatusText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMain,
    flex: 1,
  },
  distanceDivider: {
    width: 1,
    height: 14,
    backgroundColor: '#cbd5e1',
    marginHorizontal: 8,
  },
  topDistanceText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.primary,
    marginLeft: 4,
  },
  openMapsBtn: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    backgroundColor: '#1e293b',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  openMapsBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  staleNoticePill: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  staleNoticeText: {
    fontSize: 10,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    backgroundColor: '#ffffff',
  },
  contactAvatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ecfdf5',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  contactInfoCol: {
    flex: 1,
    marginLeft: 12,
  },
  contactName: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
    maxWidth: 160,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef9c3',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
    marginLeft: 6,
    gap: 2,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#854d0e',
  },
  carePulseIdText: {
    fontSize: 11,
    color: Colors.primary,
    fontWeight: '700',
    marginTop: 1,
  },
  contactRoleSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  callButton: {
    backgroundColor: '#16a34a',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
    shadowColor: '#16a34a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  callButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
});
