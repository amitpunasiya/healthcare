import React, { useState } from 'react';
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
import { Colors } from '../../theme/colors';
import { PreviousProvider } from '../../types';
import { formatProviderName, formatCategoryName } from '../../utils/nameUtils';
import { getProviderPhotoUrl } from '../../utils/photoUtils';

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
  const [imgError, setImgError] = useState(false);

  if (!visible || !provider) return null;

  const photoUri = !imgError ? getProviderPhotoUrl(provider.photo) : null;
  const isAvailable = Boolean(provider.isAvailable);
  const ratingVal = provider.rating ? provider.rating.toFixed(1) : '5.0';
  const reviewCount = provider.reviewCount || 0;
  const displayPrice = currentServicePrice || provider.chargesPerSession || provider.lastService?.basePrice || 450;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>Specialist Profile Details</Text>
              <Text style={styles.headerSub}>Verified healthcare credentials</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
              <Ionicons name="close" size={22} color={Colors.textMuted} />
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
                    <Ionicons name="person" size={44} color={Colors.primary} />
                  </View>
                )}
                {provider.isVerified && (
                  <View style={styles.verifiedIconBadge}>
                    <Ionicons name="checkmark-circle" size={20} color="#15803d" />
                  </View>
                )}
              </View>

              <Text style={styles.providerName}>{formatProviderName(provider.fullName)}</Text>

              <View style={styles.verifiedBadgeRow}>
                <Ionicons name="shield-checkmark" size={14} color="#15803d" />
                <Text style={styles.verifiedBadgeText}>VERIFIED HEALTHCARE SPECIALIST ✓</Text>
              </View>

              <Text style={styles.categoryText}>
                {formatCategoryName(provider.category?.name, 'Healthcare Specialist')}
              </Text>

              {provider.qualification ? (
                <Text style={styles.degreeText}>🎓 {provider.qualification}</Text>
              ) : null}

              {/* Status and Rating Pills */}
              <View style={styles.pillsRow}>
                <View style={styles.ratingPill}>
                  <Ionicons name="star" size={14} color="#f59e0b" />
                  <Text style={styles.ratingText}>
                    {ratingVal} <Text style={styles.reviewSubText}>({reviewCount} reviews)</Text>
                  </Text>
                </View>

                <View
                  style={[
                    styles.availabilityPill,
                    isAvailable ? styles.availGreen : styles.availGray,
                  ]}
                >
                  <View
                    style={[
                      styles.availDot,
                      { backgroundColor: isAvailable ? '#16a34a' : '#94a3b8' },
                    ]}
                  />
                  <Text
                    style={[
                      styles.availText,
                      { color: isAvailable ? '#16a34a' : '#64748b' },
                    ]}
                  >
                    {isAvailable ? 'Available Now' : 'Offline'}
                  </Text>
                </View>

                {provider.distanceKm !== undefined ? (
                  <View style={styles.distancePill}>
                    <Ionicons name="location-outline" size={13} color="#0284c7" />
                    <Text style={styles.distanceText}>{provider.distanceKm} km away</Text>
                  </View>
                ) : null}
              </View>
            </View>

            {/* Highlights Grid */}
            <View style={styles.highlightsRow}>
              <View style={styles.highlightCard}>
                <Ionicons name="briefcase-outline" size={20} color={Colors.primary} />
                <Text style={styles.highlightLabel}>Experience</Text>
                <Text style={styles.highlightVal}>
                  {provider.experienceYears ? `${provider.experienceYears}+ Years` : 'Specialist'}
                </Text>
              </View>

              <View style={styles.highlightCard}>
                <Ionicons name="ribbon-outline" size={20} color="#059669" />
                <Text style={styles.highlightLabel}>Background</Text>
                <Text style={[styles.highlightVal, { color: '#059669' }]}>100% Checked</Text>
              </View>

              <View style={styles.highlightCard}>
                <Ionicons name="time-outline" size={20} color="#d97706" />
                <Text style={styles.highlightLabel}>Session</Text>
                <Text style={styles.highlightVal}>45-60 Mins</Text>
              </View>
            </View>

            {/* About / Professional Bio */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>About Specialist</Text>
              <Text style={styles.bioText}>
                {provider.bio ||
                  `Dedicated and certified healthcare practitioner in ${formatCategoryName(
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
                      <Ionicons name="checkmark-circle-outline" size={18} color="#059669" />
                      <Text style={styles.serviceItemName}>{sName}</Text>
                      {sPrice ? <Text style={styles.serviceItemPrice}>₹{sPrice}</Text> : null}
                    </View>
                  );
                })}
              </View>
            ) : null}

            {/* Trust and Safety Banner */}
            <View style={styles.safetyBox}>
              <Ionicons name="shield-checkmark" size={20} color="#059669" />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.safetyTitle}>Vitlojas Safe Matching</Text>
                <Text style={styles.safetySub}>
                  No pre-payment required. Identity verified and privacy safeguarded.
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
              <TouchableOpacity style={styles.cancelBtn} onPress={onClose} activeOpacity={0.8}>
                <Text style={styles.cancelBtnText}>Back</Text>
              </TouchableOpacity>

              {showSelectButton && onSelectProvider && (
                <TouchableOpacity
                  style={[
                    styles.selectBtn,
                    !isAvailable && styles.selectBtnDisabled,
                  ]}
                  disabled={!isAvailable}
                  onPress={() => {
                    onClose();
                    onSelectProvider(provider);
                  }}
                  activeOpacity={0.85}
                >
                  <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
                  <Text style={styles.selectBtnText}>
                    {isAvailable ? 'Select Provider' : 'Offline'}
                  </Text>
                </TouchableOpacity>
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
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    maxHeight: '92%',
    minHeight: '70%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textMain,
  },
  headerSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: '#f8fafc',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 30,
  },
  heroCard: {
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: 12,
  },
  avatarImg: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 3,
    borderColor: Colors.primary,
  },
  avatarPlaceholder: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: Colors.primaryLight,
    borderWidth: 3,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedIconBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#ffffff',
    borderRadius: 12,
  },
  providerName: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.textMain,
    textAlign: 'center',
  },
  verifiedBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 6,
    gap: 4,
  },
  verifiedBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#15803d',
  },
  categoryText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
    marginTop: 6,
  },
  degreeText: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  pillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef3c7',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  ratingText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#92400e',
  },
  reviewSubText: {
    fontSize: 10,
    color: '#b45309',
    fontWeight: '600',
  },
  availabilityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 5,
  },
  availGreen: {
    backgroundColor: '#dcfce7',
  },
  availGray: {
    backgroundColor: '#f1f5f9',
  },
  availDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  availText: {
    fontSize: 11,
    fontWeight: '700',
  },
  distancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 3,
  },
  distanceText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0369a1',
  },
  highlightsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  highlightCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    padding: 10,
    alignItems: 'center',
  },
  highlightLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 4,
  },
  highlightVal: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textMain,
    marginTop: 2,
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 8,
  },
  bioText: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 20,
  },
  serviceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
  },
  serviceItemName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
    marginLeft: 8,
  },
  serviceItemPrice: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primary,
  },
  safetyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 14,
    padding: 12,
    marginTop: 4,
  },
  safetyTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#166534',
  },
  safetySub: {
    fontSize: 11,
    color: '#15803d',
    marginTop: 2,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    backgroundColor: '#ffffff',
  },
  footerFeeLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  footerFeeVal: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.primary,
  },
  footerButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  selectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
  },
  selectBtnDisabled: {
    backgroundColor: '#94a3b8',
  },
  selectBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
  },
});
