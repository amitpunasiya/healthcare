import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PreviousProvider } from '../../types';
import { formatProviderName, formatCategoryName } from '../../utils/nameUtils';
import { getProviderPhotoUrl } from '../../utils/photoUtils';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { Badge, Button } from '../ui';

interface ProviderProfileModalProps {
  provider: PreviousProvider | null;
  visible: boolean;
  onClose: () => void;
  onSelectProvider?: (provider: PreviousProvider) => void;
  currentServicePrice?: number;
  showSelectButton?: boolean;
}

export const ProviderProfileModal: React.FC<ProviderProfileModalProps> = ({
  provider,
  visible,
  onClose,
  onSelectProvider,
  currentServicePrice,
  showSelectButton = true,
}) => {
  const insets = useSafeAreaInsets();
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [provider?.providerId]);

  if (!visible || !provider) return null;

  const photoUri = !imgError ? getProviderPhotoUrl(provider.photo) : null;
  const isAvailable = Boolean(provider.isAvailable);
  const hasRating = typeof provider.rating === 'number' && provider.rating > 0;
  const ratingVal = hasRating ? Number(provider.rating).toFixed(1) : null;
  const reviewCount = provider.reviewCount || 0;
  const displayPrice =
    currentServicePrice || provider.chargesPerSession || provider.lastService?.basePrice || 450;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, Spacing[3]) }]}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>Specialist Profile Details</Text>
              <Text style={styles.headerSub}>Verified healthcare credentials</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Close specialist details"
            >
              <Ionicons name="close" size={22} color={Palette.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Top Profile Hero Card */}
            <View style={styles.heroCard}>
              <View style={styles.avatarContainer}>
                {photoUri ? (
                  <Image
                    source={{ uri: photoUri }}
                    style={styles.avatarImg}
                    onError={() => setImgError(true)}
                  />
                ) : (
                  <View style={styles.avatarPlaceholder}>
                    <Ionicons name="person" size={40} color={Palette.primary} />
                  </View>
                )}
                {provider.isVerified && (
                  <View style={styles.verifiedIconBadge}>
                    <Ionicons name="checkmark-circle" size={20} color={Palette.successText} />
                  </View>
                )}
              </View>

              <Text style={styles.providerName}>{formatProviderName(provider.fullName)}</Text>

              {provider.isVerified ? (
                <View style={styles.verifiedBadgeRow}>
                  <Ionicons name="shield-checkmark" size={14} color={Palette.successText} />
                  <Text style={styles.verifiedBadgeText}>VERIFIED SPECIALIST</Text>
                </View>
              ) : null}

              <Text style={styles.categoryText}>
                {formatCategoryName(provider.category?.name, 'Healthcare Specialist')}
              </Text>

              {provider.qualification ? (
                <View style={styles.degreeRow}>
                  <Ionicons name="school-outline" size={14} color={Palette.textMuted} />
                  <Text style={styles.degreeText}>{provider.qualification}</Text>
                </View>
              ) : null}

              <View style={styles.pillsRow}>
                {ratingVal ? (
                  <View style={styles.ratingPill}>
                    <Ionicons name="star" size={14} color={Palette.warningText} />
                    <Text style={styles.ratingText}>
                      {ratingVal} <Text style={styles.reviewSubText}>({reviewCount} reviews)</Text>
                    </Text>
                  </View>
                ) : (
                  <Badge label="Newly Listed" variant="neutral" />
                )}

                <View
                  style={[
                    styles.availabilityPill,
                    isAvailable ? styles.availGreen : styles.availGray,
                  ]}
                >
                  <View
                    style={[
                      styles.availDot,
                      { backgroundColor: isAvailable ? Palette.success : Palette.textSubtle },
                    ]}
                  />
                  <Text
                    style={[
                      styles.availText,
                      { color: isAvailable ? Palette.successText : Palette.textMuted },
                    ]}
                  >
                    {isAvailable ? 'Available Now' : 'Offline'}
                  </Text>
                </View>

                {provider.distanceKm !== undefined ? (
                  <View style={styles.distancePill}>
                    <Ionicons name="location-outline" size={13} color={Palette.infoText} />
                    <Text style={styles.distanceText}>{provider.distanceKm} km away</Text>
                  </View>
                ) : null}
              </View>
            </View>

            {/* Highlights Grid */}
            <View style={styles.highlightsRow}>
              <View style={styles.highlightCard}>
                <Ionicons name="briefcase-outline" size={20} color={Palette.primary} />
                <Text style={styles.highlightLabel}>Experience</Text>
                <Text style={styles.highlightVal}>
                  {provider.experienceYears ? `${provider.experienceYears}+ Years` : 'Specialist'}
                </Text>
              </View>

              <View style={styles.highlightCard}>
                <Ionicons name="ribbon-outline" size={20} color={Palette.successText} />
                <Text style={styles.highlightLabel}>Background</Text>
                <Text style={[styles.highlightVal, { color: Palette.successText }]}>ID Checked</Text>
              </View>

              <View style={styles.highlightCard}>
                <Ionicons name="time-outline" size={20} color={Palette.warningText} />
                <Text style={styles.highlightLabel}>Session</Text>
                <Text style={styles.highlightVal}>45-60 Mins</Text>
              </View>
            </View>

            {/* About / Professional Bio */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>About Specialist</Text>
              <Text style={styles.bioText}>
                {provider.bio ||
                  `Certified healthcare practitioner in ${formatCategoryName(
                    provider.category?.name
                  )}. Clinical background, identity credentials, and professional licensing verified by Vitlojas.`}
              </Text>
            </View>

            {/* Services Offered */}
            {provider.servicesOffered && provider.servicesOffered.length > 0 ? (
              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>Specializations & Services</Text>
                {provider.servicesOffered.map((srv: any, idx: number) => {
                  const sName = typeof srv === 'object' ? srv.name : srv;
                  const sPrice = typeof srv === 'object' ? srv.basePrice : provider.chargesPerSession;
                  return (
                    <View key={idx} style={styles.serviceItem}>
                      <Ionicons name="checkmark-circle-outline" size={18} color={Palette.successText} />
                      <Text style={styles.serviceItemName}>{sName}</Text>
                      {sPrice ? <Text style={styles.serviceItemPrice}>₹{sPrice}</Text> : null}
                    </View>
                  );
                })}
              </View>
            ) : null}

            {/* Trust and Safety Banner */}
            <View style={styles.safetyBox}>
              <Ionicons name="shield-checkmark" size={20} color={Palette.successText} />
              <View style={{ flex: 1, marginLeft: Spacing[2] }}>
                <Text style={styles.safetyTitle}>Vitlojas Verified Matching</Text>
                <Text style={styles.safetySub}>
                  Payment is due only after service completion. Identity verified and privacy safeguarded.
                </Text>
              </View>
            </View>
          </ScrollView>

          {/* Footer Action Bar */}
          <View style={styles.footer}>
            <View>
              <Text style={styles.footerFeeLabel}>Standard Fee</Text>
              <Text style={styles.footerFeeVal}>₹{displayPrice}</Text>
            </View>

            <View style={styles.footerButtons}>
              <Button title="Back" variant="secondary" size="md" onPress={onClose} />

              {showSelectButton && onSelectProvider && (
                <Button
                  title={isAvailable ? 'Select Provider' : 'Offline'}
                  variant="primary"
                  size="md"
                  disabled={!isAvailable}
                  leftIcon={<Ionicons name="checkmark-circle" size={18} color={Palette.textInverse} />}
                  onPress={() => {
                    onClose();
                    onSelectProvider(provider);
                  }}
                />
              )}
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Palette.surface,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    maxHeight: '92%',
    minHeight: '70%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing[4],
    paddingVertical: Spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  headerTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  headerSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  closeBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing[4],
    paddingBottom: Spacing[6],
  },
  heroCard: {
    alignItems: 'center',
    backgroundColor: Palette.surfaceSubtle,
    borderRadius: Radius.lg,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
    marginBottom: Spacing[4],
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: Spacing[3],
  },
  avatarImg: {
    width: 88,
    height: 88,
    borderRadius: Radius.full,
    borderWidth: 2,
    borderColor: Palette.primary,
  },
  avatarPlaceholder: {
    width: 88,
    height: 88,
    borderRadius: Radius.full,
    backgroundColor: Palette.primaryLight,
    borderWidth: 2,
    borderColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedIconBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: Palette.surface,
    borderRadius: Radius.full,
  },
  providerName: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: Palette.text,
    textAlign: 'center',
  },
  verifiedBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.successBg,
    paddingHorizontal: Spacing[2],
    paddingVertical: Spacing[1],
    borderRadius: Radius.xs,
    marginTop: Spacing[1],
    gap: Spacing[1],
  },
  verifiedBadgeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.successText,
  },
  categoryText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.primary,
    marginTop: Spacing[2],
  },
  degreeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    marginTop: Spacing[1],
  },
  degreeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  pillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: Spacing[2],
    marginTop: Spacing[3],
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.warningBg,
    paddingHorizontal: Spacing[2],
    paddingVertical: Spacing[1],
    borderRadius: Radius.xs,
    gap: Spacing[1],
  },
  ratingText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '800',
    color: Palette.warningText,
  },
  reviewSubText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.warningText,
    fontWeight: '600',
  },
  availabilityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing[2],
    paddingVertical: Spacing[1],
    borderRadius: Radius.xs,
    gap: Spacing[1],
  },
  availGreen: {
    backgroundColor: Palette.successBg,
  },
  availGray: {
    backgroundColor: Palette.surfaceSubtle,
  },
  availDot: {
    width: 6,
    height: 6,
    borderRadius: Radius.full,
  },
  availText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  distancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.infoBg,
    paddingHorizontal: Spacing[2],
    paddingVertical: Spacing[1],
    borderRadius: Radius.xs,
    gap: Spacing[1],
  },
  distanceText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.infoText,
  },
  highlightsRow: {
    flexDirection: 'row',
    gap: Spacing[2],
    marginBottom: Spacing[4],
  },
  highlightCard: {
    flex: 1,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    padding: Spacing[3],
    alignItems: 'center',
  },
  highlightLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: Spacing[1],
  },
  highlightVal: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '800',
    color: Palette.text,
    marginTop: 2,
    textAlign: 'center',
  },
  sectionCard: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    padding: Spacing[4],
    marginBottom: Spacing[3],
  },
  sectionTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: Spacing[2],
  },
  bioText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textSecondary,
    lineHeight: 20,
  },
  serviceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.surfaceSubtle,
    borderRadius: Radius.sm,
    padding: Spacing[3],
    marginBottom: Spacing[2],
  },
  serviceItemName: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.text,
    marginLeft: Spacing[2],
  },
  serviceItemPrice: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '800',
    color: Palette.primary,
  },
  safetyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.successBg,
    borderWidth: 1,
    borderColor: Palette.successBorder,
    borderRadius: Radius.md,
    padding: Spacing[3],
    marginTop: Spacing[1],
  },
  safetyTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.successText,
  },
  safetySub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.successText,
    marginTop: 2,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing[4],
    paddingVertical: Spacing[3],
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    backgroundColor: Palette.surface,
  },
  footerFeeLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    fontWeight: '600',
  },
  footerFeeVal: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: Palette.primary,
  },
  footerButtons: {
    flexDirection: 'row',
    gap: Spacing[2],
  },
});
