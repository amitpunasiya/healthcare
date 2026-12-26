import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Linking,
  Animated,
  Easing,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SocketConnectionStatus } from '../../api/socket';
import { getProviderPhotoUrl } from '../../utils/photoUtils';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { useToast } from '../ui';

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
  const toast = useToast();
  const isCustomer = userRole === 'CUSTOMER';
  const [avatarFailed, setAvatarFailed] = useState(false);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const carDriveAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    setAvatarFailed(false);
  }, [contactPhoto]);

  useEffect(() => {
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
  }, [pulseAnim, carDriveAnim]);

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

  const handleCall = () => {
    if (!contactPhone) {
      toast.info('Phone number is not available yet.');
      return;
    }
    const cleanPhone = contactPhone.replace(/[^\d+]/g, '');
    Linking.openURL(`tel:${cleanPhone}`).catch(() => {
      toast.error('Unable to open phone dialer on this device.');
    });
  };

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
      Linking.openURL(
        `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(fullText || 'Indore')}`
      );
      return;
    }

    toast.info('GPS destination coordinates are not available.');
  };

  const handleOpenSettings = () => {
    Linking.openSettings().catch(() => {
      toast.info('Enable location permissions in device settings.');
    });
  };

  const statusLabel =
    bookingStatus === 'IN_PROGRESS'
      ? 'Specialist in session'
      : isCustomer
      ? 'Provider is on the way'
      : 'Navigate to customer';

  const displayDistance =
    distanceFormatted || (distanceMeters ? `${distanceMeters} m away` : 'Connecting GPS...');

  const photoUri = !avatarFailed && contactPhoto ? getProviderPhotoUrl(contactPhoto) : null;

  return (
    <View style={styles.container}>
      {locationPermissionDenied && (
        <View style={styles.permissionBanner}>
          <Ionicons name="warning" size={18} color={Palette.warningText} />
          <Text style={styles.permissionText}>
            Allow location permission to share live location updates.
          </Text>
          <TouchableOpacity
            style={styles.settingsBtn}
            onPress={onRequestPermission || handleOpenSettings}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Open location settings"
          >
            <Text style={styles.settingsBtnText}>Settings</Text>
          </TouchableOpacity>
        </View>
      )}

      {connectionStatus === 'RECONNECTING' && (
        <View style={styles.reconnectingBar}>
          <Ionicons name="sync" size={14} color={Palette.warningText} />
          <Text style={styles.reconnectingText}>
            Reconnecting live stream... Using backup GPS polling.
          </Text>
        </View>
      )}

      <View style={styles.mapCanvas}>
        <View style={styles.gridOverlay}>
          <View style={styles.gridLineHorizontal} />
          <View style={[styles.gridLineHorizontal, { top: '50%' }]} />
          <View style={[styles.gridLineHorizontal, { top: '75%' }]} />
          <View style={styles.gridLineVertical} />
          <View style={[styles.gridLineVertical, { left: '50%' }]} />
          <View style={[styles.gridLineVertical, { left: '75%' }]} />
        </View>

        <View style={styles.routeTrack}>
          <View style={styles.routeLine} />
        </View>

        <View style={[styles.markerContainer, styles.customerMarkerPos]}>
          <View style={styles.customerMarkerPin}>
            <Ionicons name="location" size={22} color={Palette.dangerText} />
          </View>
          <View style={styles.markerBadge}>
            <Text style={styles.markerBadgeText}>
              {isCustomer ? 'Your Location' : 'Patient Destination'}
            </Text>
          </View>
        </View>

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
              styles.pulseRing,
              {
                transform: [{ scale: pulseAnim }],
                opacity: pulseAnim.interpolate({
                  inputRange: [1, 1.25],
                  outputRange: [0.35, 0],
                }),
              },
            ]}
          />
          <View style={styles.providerMarkerPin}>
            <Ionicons name="car" size={20} color={Palette.textInverse} />
          </View>
          <View style={[styles.markerBadge, { backgroundColor: Palette.primary, borderColor: Palette.primary }]}>
            <Text style={[styles.markerBadgeText, { color: Palette.textInverse }]}>
              {isCustomer ? 'Provider moving' : 'Your Position'}
            </Text>
          </View>
        </Animated.View>

        <View style={styles.topStatusPill}>
          <View style={styles.liveGreenDot} />
          <Text style={styles.topStatusText} numberOfLines={1}>
            {statusLabel}
          </Text>
          <View style={styles.distanceDivider} />
          <Ionicons name="navigate-outline" size={14} color={Palette.primary} />
          <Text style={styles.topDistanceText}>{displayDistance}</Text>
        </View>

        <TouchableOpacity
          style={styles.openMapsBtn}
          onPress={handleOpenGoogleMaps}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Open turn-by-turn navigation in Maps"
        >
          <Ionicons name="navigate" size={15} color={Palette.textInverse} />
          <Text style={styles.openMapsBtnText}>Navigate</Text>
        </TouchableOpacity>

        <View style={styles.staleNoticePill}>
          <Ionicons
            name={isStale || secondsAgo > 90 ? 'alert-circle' : 'time-outline'}
            size={12}
            color={isStale || secondsAgo > 90 ? Palette.warningText : Palette.textMuted}
          />
          <Text
            style={[
              styles.staleNoticeText,
              (isStale || secondsAgo > 90) && { color: Palette.warningText },
            ]}
          >
            {isStale || secondsAgo > 120
              ? 'Location unavailable'
              : secondsAgo > 0
              ? `Updated ${secondsAgo}s ago`
              : 'Live stream active'}
          </Text>
        </View>
      </View>

      <View style={styles.contactCard}>
        <View style={styles.contactAvatarCircle}>
          {photoUri ? (
            <Image
              source={{ uri: photoUri }}
              style={styles.contactAvatarImg}
              resizeMode="cover"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            <Ionicons
              name={isCustomer ? 'medkit' : 'person'}
              size={22}
              color={Palette.primary}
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
                <Ionicons name="star" size={12} color={Palette.warningText} />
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

        {contactPhone ? (
          <TouchableOpacity
            style={styles.callButton}
            onPress={handleCall}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={`Call ${contactName || 'contact'}`}
          >
            <Ionicons name="call" size={18} color={Palette.textInverse} />
            <Text style={styles.callButtonText}>Call</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Palette.border,
    marginVertical: Spacing[2],
  },
  permissionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.warningBg,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
    borderBottomWidth: 1,
    borderBottomColor: Palette.warningBorder,
  },
  permissionText: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.warningText,
    fontWeight: '600',
    marginLeft: Spacing[2],
  },
  settingsBtn: {
    backgroundColor: Palette.warningText,
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[3],
    justifyContent: 'center',
    borderRadius: Radius.xs,
    marginLeft: Spacing[2],
  },
  settingsBtnText: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  reconnectingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.warningBg,
    paddingVertical: Spacing[1],
    borderBottomWidth: 1,
    borderBottomColor: Palette.warningBorder,
  },
  reconnectingText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.warningText,
    marginLeft: Spacing[1],
    fontWeight: '600',
  },
  mapCanvas: {
    height: 224,
    backgroundColor: Palette.surfaceSubtle,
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
    backgroundColor: Palette.border,
    opacity: 0.7,
  },
  gridLineVertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '25%',
    width: 1,
    backgroundColor: Palette.border,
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
    backgroundColor: Palette.borderStrong,
    borderRadius: Radius.full,
    borderStyle: 'dashed',
  },
  markerContainer: {
    position: 'absolute',
    alignItems: 'center',
  },
  customerMarkerPos: {
    bottom: 52,
    right: 32,
  },
  customerMarkerPin: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: Palette.dangerBg,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Palette.danger,
  },
  providerMarkerPos: {
    top: 52,
    left: 36,
  },
  pulseRing: {
    position: 'absolute',
    width: 58,
    height: 58,
    borderRadius: Radius.full,
    backgroundColor: Palette.primary,
    top: -7,
    left: -7,
  },
  providerMarkerPin: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: Palette.primary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Palette.surface,
  },
  markerBadge: {
    marginTop: Spacing[1],
    backgroundColor: Palette.surface,
    paddingHorizontal: Spacing[2],
    paddingVertical: 2,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  markerBadgeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.text,
  },
  topStatusPill: {
    position: 'absolute',
    top: Spacing[2],
    left: Spacing[2],
    right: Spacing[2],
    backgroundColor: Palette.surface,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Palette.border,
  },
  liveGreenDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.full,
    backgroundColor: Palette.success,
    marginRight: Spacing[2],
  },
  topStatusText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.text,
    flex: 1,
  },
  distanceDivider: {
    width: 1,
    height: 14,
    backgroundColor: Palette.borderStrong,
    marginHorizontal: Spacing[2],
  },
  topDistanceText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '800',
    color: Palette.primary,
    marginLeft: Spacing[1],
  },
  openMapsBtn: {
    position: 'absolute',
    bottom: Spacing[2],
    right: Spacing[2],
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.brandObsidian,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.sm,
    gap: Spacing[1],
  },
  openMapsBtnText: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  staleNoticePill: {
    position: 'absolute',
    bottom: Spacing[2],
    left: Spacing[2],
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    paddingHorizontal: Spacing[2],
    paddingVertical: Spacing[1],
    borderRadius: Radius.full,
    gap: Spacing[1],
  },
  staleNoticeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    fontWeight: '600',
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing[3],
    backgroundColor: Palette.surface,
    borderTopWidth: 1,
    borderTopColor: Palette.border,
  },
  contactAvatarCircle: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: Palette.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Palette.primaryBorder,
    overflow: 'hidden',
  },
  contactAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: Radius.full,
  },
  contactInfoCol: {
    flex: 1,
    marginLeft: Spacing[3],
  },
  contactName: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
    maxWidth: 160,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.warningBg,
    paddingHorizontal: Spacing[2],
    paddingVertical: 2,
    borderRadius: Radius.xs,
    marginLeft: Spacing[2],
    gap: 2,
  },
  ratingText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.warningText,
  },
  carePulseIdText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.primary,
    fontWeight: '700',
    marginTop: 2,
  },
  contactRoleSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  callButton: {
    backgroundColor: Palette.primary,
    minHeight: TouchTarget.minHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing[4],
    borderRadius: Radius.sm,
    gap: Spacing[1],
  },
  callButtonText: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontSize: FontSize.sm,
    fontWeight: '700',
  },
});
