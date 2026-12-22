import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  RefreshControl,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import api from '../../api/client';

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
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [acceptingAll, setAcceptingAll] = useState(false);

  const fetchPolicies = useCallback(async () => {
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
        Alert.alert('Policy Accepted', `${policy.title} (v${policy.version}) has been recorded.`);
        fetchPolicies();
      }
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.message || 'Failed to record acceptance.');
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
        Alert.alert('All Policies Accepted', `Accepted all ${policies.length} ${roleLabel} policies.`);
        fetchPolicies();
      }
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.message || 'Failed to accept policies.');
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
      {/* Top Header Bar */}
      <View style={styles.topHeader}>
        <TouchableOpacity
          testID="mobile-policies-back-btn"
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={22} color="#0f172a" />
        </TouchableOpacity>

        <View style={styles.headerTitleBox}>
          <Text style={styles.headerTitle}>
            {isPatient ? 'Patient Policies' : isLab ? 'Lab Owner Policies' : 'Provider Policies'}
          </Text>
          <Text style={styles.headerSubtitle}>VITLOJAS Policies &amp; Terms</Text>
        </View>

        <View style={styles.brandPill}>
          <Text style={styles.brandPillText}>VITLOJAS</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />}
      >
        {/* Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.shieldIconBox}>
              <Ionicons name="shield-checkmark" size={24} color="#ffffff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTitle}>
                {isPatient
                  ? 'Transparent Patient Policies'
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

          {/* Acceptance Summary / Action */}
          {summary && summary.totalPolicies > 0 && (
            <View style={styles.acceptanceBox}>
              <View style={{ flex: 1 }}>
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
                <TouchableOpacity
                  testID="mobile-accept-all-policies-btn"
                  disabled={acceptingAll}
                  onPress={handleAcceptAll}
                  style={styles.acceptAllBtn}
                >
                  <Text style={styles.acceptAllBtnText}>
                    {acceptingAll ? 'Accepting...' : 'Accept All'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Search Box */}
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color="#64748b" style={{ marginRight: 8 }} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={`Search ${isPatient ? 'patient' : 'provider'} policies...`}
              placeholderTextColor="#94a3b8"
              style={styles.searchInput}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color="#94a3b8" />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Re-acceptance Alert Banner */}
        {summary?.needsReacceptance && (
          <View style={styles.reacceptBanner}>
            <Ionicons name="sparkles" size={20} color="#d97706" style={{ marginRight: 8 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.reacceptTitle}>Updated Policy Confirmation Required</Text>
              <Text style={styles.reacceptText}>
                {summary.pendingReacceptanceCount} policy has been updated. Tap Accept All above to confirm the latest terms.
              </Text>
            </View>
          </View>
        )}

        {/* Loading Spinner */}
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadingText}>Loading policies...</Text>
          </View>
        ) : filteredPolicies.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="document-text-outline" size={40} color="#cbd5e1" />
            <Text style={styles.emptyText}>No policies match your search.</Text>
          </View>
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
                {/* Header Row */}
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setExpandedId(isExpanded ? null : policy._id)}
                  style={styles.cardHeader}
                >
                  <View style={[styles.cardIconBox, isExpanded && styles.cardIconBoxExpanded]}>
                    <Ionicons
                      name={mapIonicon(policy.icon)}
                      size={20}
                      color={isExpanded ? Colors.primary : '#475569'}
                    />
                  </View>

                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.titleRow}>
                      <Text style={styles.orderNumber}>{String(idx + 1).padStart(2, '0')}</Text>
                      <Text style={styles.cardTitle}>{policy.title}</Text>
                      <View style={styles.versionBadge}>
                        <Text style={styles.versionBadgeText}>v{policy.version}</Text>
                      </View>
                    </View>

                    <Text style={styles.cardSummary} numberOfLines={isExpanded ? undefined : 2}>
                      {policy.summary}
                    </Text>
                  </View>

                  <Ionicons
                    name={isExpanded ? 'chevron-up' : 'chevron-down'}
                    size={20}
                    color="#64748b"
                    style={{ marginLeft: 6 }}
                  />
                </TouchableOpacity>

                {/* Expanded Details */}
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
                      {isAccepted && (
                        <>
                          <Text style={styles.metaText}>•</Text>
                          <Text style={[styles.metaText, { color: '#15803d', fontWeight: '700' }]}>
                            ✓ Accepted
                          </Text>
                        </>
                      )}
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
                      <TouchableOpacity
                        disabled={acceptingId === policy._id}
                        onPress={() => handleAcceptSingle(policy)}
                        style={styles.singleAcceptBtn}
                      >
                        <Ionicons name="checkmark-circle-outline" size={16} color="#ffffff" style={{ marginRight: 6 }} />
                        <Text style={styles.singleAcceptBtnText}>
                          {acceptingId === policy._id ? 'Accepting...' : `Accept v${policy.version}`}
                        </Text>
                      </TouchableOpacity>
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
    backgroundColor: '#f8fafc',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerTitleBox: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
  },
  headerSubtitle: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  brandPill: {
    backgroundColor: '#e0f2fe',
    borderWidth: 1,
    borderColor: '#bae6fd',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  brandPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0369a1',
    letterSpacing: 0.5,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  heroCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 2,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  shieldIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#0284c7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  heroTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 2,
  },
  heroDesc: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 17,
  },
  acceptanceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  acceptanceStat: {
    fontSize: 13,
    fontWeight: '800',
    color: '#15803d',
  },
  acceptanceNote: {
    fontSize: 11,
    color: '#166534',
    marginTop: 1,
  },
  acceptAllBtn: {
    backgroundColor: '#15803d',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  acceptAllBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0f172a',
    paddingVertical: 0,
  },
  reacceptBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fcd34d',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  reacceptTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#92400e',
  },
  reacceptText: {
    fontSize: 11,
    color: '#b45309',
    marginTop: 2,
    lineHeight: 16,
  },
  loadingBox: {
    padding: 40,
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 10,
  },
  emptyBox: {
    padding: 40,
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  emptyText: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 8,
  },
  policyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10,
    overflow: 'hidden',
  },
  policyCardExpanded: {
    borderColor: '#0284c7',
    borderWidth: 1.5,
  },
  policyCardNeedsReaccept: {
    borderColor: '#f59e0b',
    borderWidth: 1.5,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
  },
  cardIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  cardIconBoxExpanded: {
    backgroundColor: '#e0f2fe',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  orderNumber: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94a3b8',
    marginRight: 4,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  versionBadge: {
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    marginLeft: 4,
  },
  versionBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0369a1',
  },
  cardSummary: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 3,
    lineHeight: 16,
  },
  cardBody: {
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    padding: 12,
    backgroundColor: '#fcfdff',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    marginBottom: 8,
  },
  metaText: {
    fontSize: 11,
    color: '#64748b',
  },
  cardContent: {
    fontSize: 13,
    color: '#1e293b',
    lineHeight: 19,
    marginBottom: 8,
  },
  bulletList: {
    marginTop: 4,
    marginBottom: 10,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  bulletDot: {
    fontSize: 14,
    color: '#0284c7',
    marginRight: 6,
    lineHeight: 18,
  },
  bulletText: {
    flex: 1,
    fontSize: 12,
    color: '#334155',
    lineHeight: 17,
  },
  singleAcceptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0284c7',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  singleAcceptBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
});
