import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import api from '../../api/client';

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
  const [complaints, setComplaints] = useState<SupportComplaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<SupportComplaint | null>(null);

  useEffect(() => {
    fetchMyComplaints();
  }, []);

  const fetchMyComplaints = async () => {
    try {
      const res = await api.get('/support/complaints');
      if (res.data?.success && Array.isArray(res.data.complaints)) {
        setComplaints(res.data.complaints);
      }
    } catch (e) {
      console.log('Failed to fetch user complaints:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchMyComplaints();
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'OPEN':
        return { label: 'OPEN', bg: '#fef3c7', text: '#d97706', icon: 'time-outline' };
      case 'UNDER_REVIEW':
        return { label: 'UNDER REVIEW', bg: '#e0f2fe', text: '#0284c7', icon: 'eye-outline' };
      case 'INVESTIGATING':
        return { label: 'INVESTIGATING', bg: '#f3e8ff', text: '#9333ea', icon: 'search-outline' };
      case 'RESOLVED':
        return { label: 'RESOLVED', bg: '#dcfce7', text: '#16a34a', icon: 'checkmark-circle-outline' };
      case 'REJECTED':
        return { label: 'REJECTED', bg: '#fee2e2', text: '#dc2626', icon: 'close-circle-outline' };
      default:
        return { label: status, bg: '#f1f5f9', text: '#64748b', icon: 'help-circle-outline' };
    }
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'CRITICAL':
        return { bg: '#fee2e2', text: '#dc2626' };
      case 'HIGH':
        return { bg: '#ffedd5', text: '#ea580c' };
      case 'MEDIUM':
        return { bg: '#e0f2fe', text: '#0284c7' };
      default:
        return { bg: '#f1f5f9', text: '#64748b' };
    }
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.textMain} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>My Support Requests</Text>
          <Text style={styles.headerSubtitle}>Track complaints & ticket resolution</Text>
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => navigation.navigate('HelpCenter')}
        >
          <Ionicons name="add" size={22} color="#ffffff" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Fetching your support requests...</Text>
        </View>
      ) : complaints.length === 0 ? (
        <ScrollView
          contentContainerStyle={styles.emptyContainer}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
        >
          <View style={styles.emptyIconCircle}>
            <Ionicons name="shield-checkmark-outline" size={48} color={Colors.textLight} />
          </View>
          <Text style={styles.emptyTitle}>No Support Requests</Text>
          <Text style={styles.emptySub}>
            You haven't filed any complaints or support tickets yet. If you have an issue, we're here to help.
          </Text>
          <TouchableOpacity
            style={styles.createTicketBtn}
            onPress={() => navigation.navigate('ReportIssue', { reportType: 'GENERAL_TICKET' })}
          >
            <Ionicons name="document-text-outline" size={18} color="#ffffff" />
            <Text style={styles.createTicketBtnText}>Create Support Ticket</Text>
          </TouchableOpacity>
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
        >
          <Text style={styles.countBanner}>
            Showing {complaints.length} support ticket{complaints.length === 1 ? '' : 's'}
          </Text>

          {complaints.map((item) => {
            const statusInfo = getStatusBadge(item.status);
            const prioInfo = getPriorityBadge(item.priority);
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
              >
                <View style={styles.cardTopRow}>
                  <View style={styles.ticketIdPill}>
                    <Text style={styles.ticketIdText}>{item.complaintNumber}</Text>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: statusInfo.bg }]}>
                    <Ionicons name={statusInfo.icon as any} size={13} color={statusInfo.text} />
                    <Text style={[styles.statusPillText, { color: statusInfo.text }]}>
                      {statusInfo.label}
                    </Text>
                  </View>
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

                  <View style={[styles.prioBadge, { backgroundColor: prioInfo.bg }]}>
                    <Text style={[styles.prioText, { color: prioInfo.text }]}>
                      {item.priority}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
          <View style={{ height: 40 }} />
        </ScrollView>
      )}

      {/* Detail Modal */}
      <Modal
        visible={!!selectedTicket}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedTicket(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTicketId}>{selectedTicket?.complaintNumber}</Text>
                <Text style={styles.modalDate}>
                  {selectedTicket?.createdAt ? new Date(selectedTicket.createdAt).toLocaleString() : ''}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setSelectedTicket(null)}
              >
                <Ionicons name="close" size={22} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalScrollContent}>
              {/* Status and Priority Row */}
              {selectedTicket && (
                <View style={styles.modalBadgeRow}>
                  <View
                    style={[
                      styles.statusPill,
                      { backgroundColor: getStatusBadge(selectedTicket.status).bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        { color: getStatusBadge(selectedTicket.status).text },
                      ]}
                    >
                      {getStatusBadge(selectedTicket.status).label}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.prioBadge,
                      { backgroundColor: getPriorityBadge(selectedTicket.priority).bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.prioText,
                        { color: getPriorityBadge(selectedTicket.priority).text },
                      ]}
                    >
                      Priority: {selectedTicket.priority}
                    </Text>
                  </View>
                </View>
              )}

              {/* Category */}
              <View style={styles.detailSection}>
                <Text style={styles.detailLabel}>Category</Text>
                <Text style={styles.detailValue}>{selectedTicket?.category}</Text>
              </View>

              {/* Linked Booking */}
              {selectedTicket?.bookingId && (
                <View style={styles.detailSection}>
                  <Text style={styles.detailLabel}>Linked Booking</Text>
                  <Text style={styles.detailValue}>
                    #{selectedTicket.bookingId?.bookingNumber || selectedTicket.bookingId}
                  </Text>
                </View>
              )}

              {/* Description */}
              <View style={styles.detailSection}>
                <Text style={styles.detailLabel}>Complaint Description</Text>
                <Text style={styles.detailDescText}>{selectedTicket?.description}</Text>
              </View>

              {/* Admin Resolution Notes */}
              {selectedTicket?.resolutionNotes && (
                <View style={styles.resolutionBox}>
                  <View style={styles.resolutionHeader}>
                    <Ionicons name="checkmark-done-circle" size={18} color="#16a34a" />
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
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 54,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    padding: 6,
    marginRight: 6,
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
  },
  headerSubtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    color: Colors.textMuted,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  createTicketBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  createTicketBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  countBanner: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMuted,
    marginBottom: 4,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 5,
    elevation: 2,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  ticketIdPill: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  ticketIdText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textMain,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  categoryTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 6,
  },
  descriptionSnippet: {
    fontSize: 13,
    color: Colors.textMuted,
    lineHeight: 18,
    marginBottom: 12,
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginBottom: 10,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metaText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  dateText: {
    fontSize: 11,
    color: Colors.textLight,
  },
  prioBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  prioText: {
    fontSize: 10,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  modalTicketId: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
  },
  modalDate: {
    fontSize: 11,
    color: Colors.textLight,
    marginTop: 2,
  },
  modalCloseBtn: {
    padding: 6,
  },
  modalScroll: {
    padding: 20,
  },
  modalScrollContent: {
    gap: 16,
    paddingBottom: 40,
  },
  modalBadgeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  detailSection: {
    gap: 4,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMuted,
    textTransform: 'uppercase',
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textMain,
  },
  detailDescText: {
    fontSize: 13,
    color: Colors.textMain,
    lineHeight: 20,
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  resolutionBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 12,
    padding: 14,
    gap: 6,
  },
  resolutionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  resolutionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#16a34a',
  },
  resolutionText: {
    fontSize: 13,
    color: '#14532d',
    lineHeight: 18,
  },
  resolvedAtDate: {
    fontSize: 11,
    color: '#166534',
    marginTop: 4,
  },
});
