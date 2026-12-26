import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/client';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import {
  Badge,
  Button,
  EmptyState,
  Modal,
  OfflineBanner,
  SkeletonCard,
} from '../../components/ui';

interface SupportComplaint {
  _id: string;
  complaintNumber: string;
  type: string;
  category: string;
  description: string;
  status: 'OPEN' | 'UNDER_REVIEW' | 'INVESTIGATING' | 'RESOLVED' | 'REJECTED';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  bookingId?: any;
  reportedUserId?: any;
  resolutionNotes?: string;
  createdAt: string;
  resolvedAt?: string;
}

export const MySupportRequestsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [complaints, setComplaints] = useState<SupportComplaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<SupportComplaint | null>(null);

  useEffect(() => {
    fetchMyComplaints();
  }, []);

  const fetchMyComplaints = async () => {
    setErrorMsg(null);
    try {
      const res = await api.get('/support/complaints');
      if (res.data?.success && Array.isArray(res.data.complaints)) {
        setComplaints(res.data.complaints);
      }
    } catch (err: any) {
      console.log('Failed to fetch user complaints:', err);
      setErrorMsg(err?.response?.data?.message || 'Unable to load support requests.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchMyComplaints();
  };

  const getStatusMeta = (
    status: string
  ): { label: string; variant: 'warning' | 'info' | 'success' | 'danger' | 'neutral' } => {
    switch (status) {
      case 'OPEN':
        return { label: 'OPEN', variant: 'warning' };
      case 'UNDER_REVIEW':
        return { label: 'UNDER REVIEW', variant: 'info' };
      case 'INVESTIGATING':
        return { label: 'INVESTIGATING', variant: 'info' };
      case 'RESOLVED':
        return { label: 'RESOLVED', variant: 'success' };
      case 'REJECTED':
        return { label: 'REJECTED', variant: 'danger' };
      default:
        return { label: status, variant: 'neutral' };
    }
  };

  const getPriorityVariant = (priority: string): 'danger' | 'warning' | 'info' | 'neutral' => {
    switch (priority) {
      case 'CRITICAL':
        return 'danger';
      case 'HIGH':
        return 'warning';
      case 'MEDIUM':
        return 'info';
      default:
        return 'neutral';
    }
  };

  return (
    <View style={styles.container}>
      <OfflineBanner visible={Boolean(errorMsg)} onRetry={fetchMyComplaints} />
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top + Spacing[2], Spacing[4]) },
        ]}
      >
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>My Support Requests</Text>
          <Text style={styles.headerSubtitle}>Track complaints & ticket resolution</Text>
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => navigation.navigate('HelpCenter')}
          accessibilityRole="button"
          accessibilityLabel="Open Help Center"
        >
          <Ionicons name="add" size={22} color={Palette.textInverse} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={{ padding: Spacing[4], gap: Spacing[3] }}>
          <SkeletonCard />
          <SkeletonCard />
        </View>
      ) : errorMsg && complaints.length === 0 ? (
        <View style={styles.emptyContainer}>
          <EmptyState
            icon="cloud-offline-outline"
            title="Could not load support requests"
            description={errorMsg}
            actionLabel="Try again"
            onAction={fetchMyComplaints}
          />
        </View>
      ) : complaints.length === 0 ? (
        <ScrollView
          contentContainerStyle={styles.emptyContainer}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
        >
          <EmptyState
            icon="shield-checkmark-outline"
            title="No Support Requests"
            description="You have not filed any complaints or support tickets yet."
            actionLabel="Create Support Ticket"
            onAction={() => navigation.navigate('ReportIssue', { reportType: 'GENERAL_TICKET' })}
          />
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]) },
          ]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
        >
          <Text style={styles.countBanner}>
            Showing {complaints.length} support ticket{complaints.length === 1 ? '' : 's'}
          </Text>

          {complaints.map((item) => {
            const statusInfo = getStatusMeta(item.status);
            const prioVariant = getPriorityVariant(item.priority);
            const bookingNum =
              item.bookingId?.bookingNumber ||
              (typeof item.bookingId === 'string' ? item.bookingId.slice(-6) : null);
            const reportedName = item.reportedUserId?.fullName || null;

            return (
              <TouchableOpacity
                key={item._id}
                style={styles.card}
                activeOpacity={0.8}
                onPress={() => setSelectedTicket(item)}
                accessibilityRole="button"
              >
                <View style={styles.cardTopRow}>
                  <View style={styles.ticketIdPill}>
                    <Text style={styles.ticketIdText}>{item.complaintNumber}</Text>
                  </View>
                  <Badge label={statusInfo.label} variant={statusInfo.variant} />
                </View>

                <Text style={styles.categoryTitle}>{item.category}</Text>

                <Text style={styles.descriptionSnippet} numberOfLines={2}>
                  {item.description}
                </Text>

                <View style={styles.cardDivider} />

                <View style={styles.cardFooter}>
                  <View style={{ flex: 1, gap: 2 }}>
                    {bookingNum && (
                      <Text style={styles.metaText}>
                        Booking: #{bookingNum} {reportedName ? `• ${reportedName}` : ''}
                      </Text>
                    )}
                    <Text style={styles.dateText}>
                      Submitted: {new Date(item.createdAt).toLocaleDateString()}
                    </Text>
                  </View>

                  <Badge label={item.priority} variant={prioVariant} />
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      <Modal
        open={Boolean(selectedTicket)}
        onClose={() => setSelectedTicket(null)}
        title={selectedTicket?.complaintNumber || 'Support Request'}
        description={
          selectedTicket?.createdAt ? new Date(selectedTicket.createdAt).toLocaleString() : ''
        }
        footer={
          <Button
            title="Close"
            variant="secondary"
            onPress={() => setSelectedTicket(null)}
            fullWidth
          />
        }
      >
        {selectedTicket ? (
          <View style={styles.modalBody}>
            <View style={styles.modalBadgeRow}>
              <Badge
                label={getStatusMeta(selectedTicket.status).label}
                variant={getStatusMeta(selectedTicket.status).variant}
              />
              <Badge
                label={`Priority: ${selectedTicket.priority}`}
                variant={getPriorityVariant(selectedTicket.priority)}
              />
            </View>

            <View style={styles.detailSection}>
              <Text style={styles.detailLabel}>Category</Text>
              <Text style={styles.detailValue}>{selectedTicket.category}</Text>
            </View>

            {selectedTicket.bookingId && (
              <View style={styles.detailSection}>
                <Text style={styles.detailLabel}>Linked Booking</Text>
                <Text style={styles.detailValue}>
                  #{selectedTicket.bookingId?.bookingNumber || selectedTicket.bookingId}
                </Text>
              </View>
            )}

            <View style={styles.detailSection}>
              <Text style={styles.detailLabel}>Complaint Description</Text>
              <Text style={styles.detailDescText}>{selectedTicket.description}</Text>
            </View>

            {selectedTicket.resolutionNotes && (
              <View style={styles.resolutionBox}>
                <View style={styles.resolutionHeader}>
                  <Ionicons name="checkmark-done-circle" size={18} color={Palette.successText} />
                  <Text style={styles.resolutionTitle}>Resolution Details</Text>
                </View>
                <Text style={styles.resolutionText}>{selectedTicket.resolutionNotes}</Text>
                {selectedTicket.resolvedAt && (
                  <Text style={styles.resolvedAtDate}>
                    Resolved on: {new Date(selectedTicket.resolvedAt).toLocaleString()}
                  </Text>
                )}
              </View>
            )}
          </View>
        ) : null}
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Palette.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing[4],
    paddingBottom: Spacing[3],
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
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Palette.text,
  },
  headerSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  addBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.full,
    backgroundColor: Palette.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing[6],
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing[4],
    gap: Spacing[3],
  },
  countBanner: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textMuted,
    marginBottom: Spacing[1],
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing[2],
  },
  ticketIdPill: {
    backgroundColor: Palette.surfaceSubtle,
    paddingHorizontal: Spacing[2],
    paddingVertical: Spacing[1],
    borderRadius: Radius.sm,
  },
  ticketIdText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '800',
    color: Palette.text,
  },
  categoryTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: Spacing[1],
  },
  descriptionSnippet: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
    lineHeight: 20,
    marginBottom: Spacing[3],
  },
  cardDivider: {
    height: 1,
    backgroundColor: Palette.border,
    marginBottom: Spacing[2],
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metaText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
  },
  dateText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSubtle,
  },
  modalBody: {
    gap: Spacing[3],
  },
  modalBadgeRow: {
    flexDirection: 'row',
    gap: Spacing[2],
    flexWrap: 'wrap',
  },
  detailSection: {
    gap: Spacing[1],
  },
  detailLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textMuted,
    textTransform: 'uppercase',
  },
  detailValue: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  detailDescText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.text,
    lineHeight: 20,
    backgroundColor: Palette.surfaceSubtle,
    padding: Spacing[3],
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  resolutionBox: {
    backgroundColor: Palette.successBg,
    borderWidth: 1,
    borderColor: Palette.successBorder,
    borderRadius: Radius.md,
    padding: Spacing[3],
    gap: Spacing[1],
  },
  resolutionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
  },
  resolutionTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.successText,
  },
  resolutionText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.successText,
    lineHeight: 20,
  },
  resolvedAtDate: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.successText,
    marginTop: Spacing[1],
  },
});
