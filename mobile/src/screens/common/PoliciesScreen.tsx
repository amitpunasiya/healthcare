import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { Badge, Button, EmptyState, OfflineBanner, SkeletonCard, useToast } from '../../components/ui';

interface PolicyItem {
  _id: string;
  audience: 'PATIENT' | 'PROVIDER' | 'LAB';
  slug: string;
  title: string;
  category: string;
  icon: string;
  summary: string;
  content: string;
  bulletPoints: string[];
  order: number;
  version: string;
  effectiveDate: string;
  lastUpdatedAt: string;
  isActive: boolean;
  requiresReacceptance: boolean;
  acceptance?: {
    isAccepted: boolean;
    acceptedVersion: string | null;
    acceptedAt: string | null;
    needsReacceptance: boolean;
  };
}

interface PolicySummary {
  audience: 'PATIENT' | 'PROVIDER' | 'LAB';
  totalPolicies: number;
  acceptedCount: number;
  unacceptedCount: number;
  pendingReacceptanceCount: number;
  needsReacceptance: boolean;
}

const formatDate = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const mapIonicon = (iconName: string): keyof typeof Ionicons.glyphMap => {
  switch (iconName) {
    case 'x-circle':
      return 'close-circle-outline';
    case 'refresh-cw':
      return 'refresh-circle-outline';
    case 'calendar':
      return 'calendar-outline';
    case 'credit-card':
      return 'card-outline';
    case 'home':
      return 'home-outline';
    case 'user-check':
      return 'person-circle-outline';
    case 'clock':
      return 'time-outline';
    case 'lock':
      return 'lock-closed-outline';
    case 'shield':
      return 'shield-checkmark-outline';
    case 'message-square':
      return 'chatbubble-ellipses-outline';
    case 'check-circle':
      return 'checkmark-circle-outline';
    case 'wallet':
      return 'wallet-outline';
    case 'award':
      return 'ribbon-outline';
    case 'file-check':
      return 'document-text-outline';
    case 'alert-triangle':
      return 'warning-outline';
    case 'clipboard':
      return 'clipboard-outline';
    case 'banknote':
      return 'cash-outline';
    default:
      return 'document-text-outline';
  }
};

export const PoliciesScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();
  const routeAudience = route?.params?.audience;
  const userRole = String(user?.role || '').toUpperCase();
  const audience: 'PATIENT' | 'PROVIDER' | 'LAB' =
    routeAudience === 'LAB' || userRole === 'LAB'
      ? 'LAB'
      : routeAudience === 'PROVIDER' || userRole === 'PROVIDER'
      ? 'PROVIDER'
      : 'PATIENT';
  const isPatient = audience === 'PATIENT';
  const isLab = audience === 'LAB';

  const [policies, setPolicies] = useState<PolicyItem[]>([]);
  const [summary, setSummary] = useState<PolicySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [acceptingAll, setAcceptingAll] = useState(false);

  const fetchPolicies = useCallback(async () => {
    setErrorMsg(null);
    try {
      const endpoint = isPatient ? '/policies/patient' : isLab ? '/policies/lab' : '/policies/provider';
      const res = await api.get(endpoint);
      if (res.data?.success) {
        const list: PolicyItem[] = res.data.policies || [];
        setPolicies(list);
        setSummary(res.data.summary || null);
        if (list.length > 0 && !expandedId) {
          setExpandedId(list[0]._id);
        }
      }
    } catch (err: any) {
      console.warn('Failed to load policies on mobile:', err?.response?.data || err?.message);
      setErrorMsg(err?.response?.data?.message || 'Unable to load policies. Check your connection.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isPatient, isLab]);

  useEffect(() => {
    fetchPolicies();
  }, [fetchPolicies]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchPolicies();
  };

  const handleAcceptSingle = async (policy: PolicyItem) => {
    setAcceptingId(policy._id);
    try {
      const res = await api.post(`/policies/${policy._id}/accept`);
      if (res.data?.success) {
        toast.success(`${policy.title} (v${policy.version}) accepted.`);
        fetchPolicies();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to record acceptance.');
    } finally {
      setAcceptingId(null);
    }
  };

  const handleAcceptAll = async () => {
    setAcceptingAll(true);
    try {
      const res = await api.post('/policies/accept-all', { audience });
      if (res.data?.success) {
        const roleLabel = isPatient ? 'Patient' : isLab ? 'Lab Owner' : 'Provider';
        toast.success(`Accepted all ${policies.length} ${roleLabel} policies.`);
        fetchPolicies();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to accept policies.');
    } finally {
      setAcceptingAll(false);
    }
  };

  const filteredPolicies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return policies;
    return policies.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        (p.bulletPoints || []).some((b) => b.toLowerCase().includes(q))
    );
  }, [policies, searchQuery]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <OfflineBanner visible={Boolean(errorMsg)} onRetry={fetchPolicies} />
      <View style={styles.topHeader}>
        <TouchableOpacity
          testID="mobile-policies-back-btn"
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>

        <View style={styles.headerTitleBox}>
          <Text style={styles.headerTitle}>
            {isPatient ? 'Patient Policies' : isLab ? 'Lab Owner Policies' : 'Provider Policies'}
          </Text>
          <Text style={styles.headerSubtitle}>VITLOJAS Policies &amp; Terms</Text>
        </View>

        <Badge label="VITLOJAS" variant="info" />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Palette.primary]} />
        }
      >
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.shieldIconBox}>
              <Ionicons name="shield-checkmark" size={22} color={Palette.textInverse} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTitle}>
                {isPatient
                  ? 'Patient Policies'
                  : isLab
                  ? 'Diagnostic Laboratory Rules'
                  : 'Healthcare Partner Rules'}
              </Text>
              <Text style={styles.heroDesc}>
                {isPatient
                  ? 'Plain-language rules for cancellations, refunds, rescheduling, doorstep visits, and safety.'
                  : isLab
                  ? 'Official Vitlojas standards for home sample collection, phlebotomist fleet, pricing, and report uploads.'
                  : 'Official Vitlojas standards for booking acceptance, payouts, conduct, and cash settlements.'}
              </Text>
            </View>
          </View>

          {summary && summary.totalPolicies > 0 && (
            <View style={styles.acceptanceBox}>
              <View style={{ flex: 1, paddingRight: Spacing[2] }}>
                <Text style={styles.acceptanceStat}>
                  {summary.acceptedCount} of {summary.totalPolicies} Accepted
                </Text>
                <Text style={styles.acceptanceNote}>
                  {summary.unacceptedCount === 0
                    ? 'All current policy terms are accepted.'
                    : `${summary.unacceptedCount} unaccepted policy terms.`}
                </Text>
              </View>

              {summary.unacceptedCount > 0 && (
                <Button
                  title={acceptingAll ? 'Accepting...' : 'Accept All'}
                  variant="primary"
                  size="sm"
                  loading={acceptingAll}
                  onPress={handleAcceptAll}
                  testID="mobile-accept-all-policies-btn"
                />
              )}
            </View>
          )}

          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={Palette.textMuted} style={{ marginRight: Spacing[2] }} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={`Search ${isPatient ? 'patient' : 'provider'} policies...`}
              placeholderTextColor={Palette.textSubtle}
              style={styles.searchInput}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                style={styles.clearSearchBtn}
                onPress={() => setSearchQuery('')}
                accessibilityRole="button"
                accessibilityLabel="Clear policy search"
              >
                <Ionicons name="close-circle" size={18} color={Palette.textSubtle} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {summary?.needsReacceptance && (
          <View style={styles.reacceptBanner}>
            <Ionicons name="alert-circle-outline" size={20} color={Palette.warningText} style={{ marginRight: Spacing[2] }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.reacceptTitle}>Updated Policy Confirmation Required</Text>
              <Text style={styles.reacceptText}>
                {summary.pendingReacceptanceCount} policy has been updated. Tap Accept All above to confirm the latest terms.
              </Text>
            </View>
          </View>
        )}

        {loading ? (
          <View style={{ gap: Spacing[3] }}>
            <SkeletonCard />
            <SkeletonCard />
          </View>
        ) : errorMsg && policies.length === 0 ? (
          <EmptyState
            icon="cloud-offline-outline"
            title="Could not load policies"
            description={errorMsg}
            actionLabel="Try again"
            onAction={fetchPolicies}
          />
        ) : filteredPolicies.length === 0 ? (
          <EmptyState
            icon="document-text-outline"
            title="No policies match"
            description="No policies match your search."
          />
        ) : (
          filteredPolicies.map((policy, idx) => {
            const isExpanded = expandedId === policy._id;
            const isAccepted = Boolean(policy.acceptance?.isAccepted);
            const needsReaccept = Boolean(policy.acceptance?.needsReacceptance);

            return (
              <View
                key={policy._id}
                style={[
                  styles.policyCard,
                  isExpanded && styles.policyCardExpanded,
                  needsReaccept && styles.policyCardNeedsReaccept,
                ]}
              >
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setExpandedId(isExpanded ? null : policy._id)}
                  style={styles.cardHeader}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isExpanded }}
                >
                  <View style={[styles.cardIconBox, isExpanded && styles.cardIconBoxExpanded]}>
                    <Ionicons
                      name={mapIonicon(policy.icon)}
                      size={20}
                      color={isExpanded ? Palette.primary : Palette.textSecondary}
                    />
                  </View>

                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.titleRow}>
                      <Text style={styles.orderNumber}>{String(idx + 1).padStart(2, '0')}</Text>
                      <Text style={styles.cardTitle}>{policy.title}</Text>
                      <Badge label={`v${policy.version}`} variant="info" />
                    </View>

                    <Text style={styles.cardSummary} numberOfLines={isExpanded ? undefined : 2}>
                      {policy.summary}
                    </Text>
                  </View>

                  <Ionicons
                    name={isExpanded ? 'chevron-up' : 'chevron-down'}
                    size={20}
                    color={Palette.textMuted}
                    style={{ marginLeft: Spacing[2] }}
                  />
                </TouchableOpacity>

                {isExpanded && (
                  <View style={styles.cardBody}>
                    <View style={styles.metaRow}>
                      <Text style={styles.metaText}>
                        Effective: <Text style={{ fontWeight: '700' }}>{formatDate(policy.effectiveDate)}</Text>
                      </Text>
                      <Text style={styles.metaText}>•</Text>
                      <Text style={styles.metaText}>
                        Updated: <Text style={{ fontWeight: '700' }}>{formatDate(policy.lastUpdatedAt)}</Text>
                      </Text>
                      {isAccepted && <Badge label="Accepted" variant="success" />}
                    </View>

                    <Text style={styles.cardContent}>{policy.content}</Text>

                    {policy.bulletPoints && policy.bulletPoints.length > 0 && (
                      <View style={styles.bulletList}>
                        {policy.bulletPoints.map((pt, i) => (
                          <View key={i} style={styles.bulletRow}>
                            <Text style={styles.bulletDot}>•</Text>
                            <Text style={styles.bulletText}>{pt}</Text>
                          </View>
                        ))}
                      </View>
                    )}

                    {!isAccepted && (
                      <View style={{ marginTop: Spacing[2], alignSelf: 'flex-start' }}>
                        <Button
                          title={acceptingId === policy._id ? 'Accepting...' : `Accept v${policy.version}`}
                          variant="primary"
                          size="sm"
                          loading={acceptingId === policy._id}
                          leftIcon={<Ionicons name="checkmark-circle-outline" size={16} color={Palette.textInverse} />}
                          onPress={() => handleAcceptSingle(policy)}
                        />
                      </View>
                    )}
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Palette.bg,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing[4],
    paddingVertical: Spacing[3],
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  backBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing[3],
  },
  headerTitleBox: {
    flex: 1,
  },
  headerTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  headerSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    fontWeight: '600',
  },
  scrollContent: {
    padding: Spacing[4],
  },
  heroCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    marginBottom: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.border,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: Spacing[3],
  },
  shieldIconBox: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing[3],
  },
  heroTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: 2,
  },
  heroDesc: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSecondary,
    lineHeight: 18,
  },
  acceptanceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Palette.successBg,
    borderWidth: 1,
    borderColor: Palette.successBorder,
    borderRadius: Radius.md,
    padding: Spacing[3],
    marginBottom: Spacing[3],
  },
  acceptanceStat: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.successText,
  },
  acceptanceNote: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.successText,
    marginTop: 2,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing[3],
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    color: Palette.text,
    paddingVertical: Spacing[2],
  },
  clearSearchBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reacceptBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.warningBg,
    borderWidth: 1,
    borderColor: Palette.warningBorder,
    borderRadius: Radius.md,
    padding: Spacing[3],
    marginBottom: Spacing[3],
  },
  reacceptTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.warningText,
  },
  reacceptText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.warningText,
    marginTop: 2,
    lineHeight: 18,
  },
  policyCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.border,
    marginBottom: Spacing[3],
    overflow: 'hidden',
  },
  policyCardExpanded: {
    borderColor: Palette.primary,
    borderWidth: 1.5,
  },
  policyCardNeedsReaccept: {
    borderColor: Palette.warning,
    borderWidth: 1.5,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TouchTarget.minHeight,
    padding: Spacing[3],
  },
  cardIconBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    backgroundColor: Palette.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing[3],
  },
  cardIconBoxExpanded: {
    backgroundColor: Palette.infoBg,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing[1],
  },
  orderNumber: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textSubtle,
    marginRight: Spacing[1],
  },
  cardTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  cardSummary: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
    lineHeight: 18,
  },
  cardBody: {
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    padding: Spacing[3],
    backgroundColor: Palette.surfaceSubtle,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing[2],
    paddingBottom: Spacing[2],
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
    marginBottom: Spacing[2],
  },
  metaText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  cardContent: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.text,
    lineHeight: 20,
    marginBottom: Spacing[2],
  },
  bulletList: {
    marginTop: Spacing[1],
    marginBottom: Spacing[2],
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: Spacing[1],
  },
  bulletDot: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.primary,
    marginRight: Spacing[2],
    lineHeight: 18,
  },
  bulletText: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSecondary,
    lineHeight: 18,
  },
});
