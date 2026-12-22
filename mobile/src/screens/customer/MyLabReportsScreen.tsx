import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Linking,
  Alert,
} from 'react-native';
import { Colors } from '../../theme/colors';
import api from '../../api/client';
import { Ionicons } from '@expo/vector-icons';

export const MyLabReportsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchReports = async (isPull = false) => {
    if (isPull) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await api.get('/reports/my-reports');
      if (res.data?.success) {
        setReports(res.data.reports || []);
      }
    } catch (err: any) {
      console.warn('Failed to load lab reports', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const handleDownloadReport = async (report: any) => {
    const reportId = report._id || report.id;
    try {
      const res = await api.get(`/reports/${reportId}/signed-url`, { params: { inline: false } });
      const signedUrl = res.data?.signedUrl;
      if (!signedUrl) {
        Alert.alert('Download Failed', 'Secure report URL was not issued.');
        return;
      }
      const supported = await Linking.canOpenURL(signedUrl);
      if (supported) {
        await Linking.openURL(signedUrl);
      } else {
        Alert.alert('Download Link', `Open in browser:\n${signedUrl}`);
      }
    } catch (e: any) {
      Alert.alert('Download Error', e?.response?.data?.message || 'Unable to authorize secure report download.');
    }
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Fetching your digital lab reports...</Text>
      </View>
    );
  }

  if (reports.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIconCircle}>
          <Ionicons name="document-text-outline" size={48} color={Colors.textLight} />
        </View>
        <Text style={styles.emptyTitle}>No Lab Reports Yet</Text>
        <Text style={styles.emptySubtitle}>
          Certified pathology test reports and health records will appear here as soon as your sample is analyzed.
        </Text>
        <TouchableOpacity
          style={styles.browseBtn}
          onPress={() => navigation.navigate('BookTab')}
          activeOpacity={0.8}
        >
          <Ionicons name="flask" size={18} color="#fff" />
          <Text style={styles.browseBtnText}>Book Blood Test</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => fetchReports(true)}
          colors={[Colors.primary]}
        />
      }
    >
      <View style={styles.headerBox}>
        <Text style={styles.headerTitle}>My Digital Lab Reports</Text>
        <Text style={styles.headerSubtitle}>
          Verified pathology test results with NABL accredited signatures
        </Text>
      </View>

      {reports.map((rep) => {
        const isPdf = rep.mimeType?.includes('pdf') || rep.originalFilename?.endsWith('.pdf');
        const uploadDate = new Date(rep.createdAt || Date.now()).toLocaleDateString(undefined, {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });

        return (
          <View key={rep._id} style={styles.reportCard}>
            <View style={styles.reportTopRow}>
              <View style={[styles.fileTypeBadge, isPdf ? styles.pdfBadge : styles.imgBadge]}>
                <Ionicons
                  name={isPdf ? 'document-text' : 'image'}
                  size={20}
                  color={isPdf ? '#dc2626' : '#2563eb'}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.reportName}>{rep.title || 'Diagnostic Pathology Report'}</Text>
                <Text style={styles.labName}>
                  🏥 {rep.labId?.labName || 'Certified Diagnostic Centre'}
                </Text>
                <Text style={styles.reportDate}>
                  📅 {uploadDate} • Version {rep.version || 1}
                </Text>
              </View>
            </View>

            {rep.notes ? (
              <View style={styles.notesBox}>
                <Text style={styles.notesText}>📝 {rep.notes}</Text>
              </View>
            ) : null}

            <View style={styles.reportActionsRow}>
              <TouchableOpacity
                style={styles.downloadBtn}
                onPress={() => handleDownloadReport(rep)}
                activeOpacity={0.8}
              >
                <Ionicons name="cloud-download-outline" size={18} color="#fff" />
                <Text style={styles.downloadBtnText}>View / Download Report</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#f8fafc',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: Colors.textLight,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    backgroundColor: '#f8fafc',
  },
  emptyIconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.text,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    color: Colors.textLight,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
    maxWidth: 280,
  },
  browseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 12,
  },
  browseBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
  headerBox: {
    marginBottom: 16,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.text,
  },
  headerSubtitle: {
    fontSize: 13,
    color: Colors.textLight,
    marginTop: 4,
  },
  reportCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  reportTopRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  fileTypeBadge: {
    width: 44,
    height: 44,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pdfBadge: {
    backgroundColor: '#fee2e2',
  },
  imgBadge: {
    backgroundColor: '#dbeafe',
  },
  reportName: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  labName: {
    fontSize: 13,
    color: Colors.primary,
    fontWeight: '600',
    marginTop: 3,
  },
  reportDate: {
    fontSize: 12,
    color: Colors.textLight,
    marginTop: 2,
  },
  notesBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  notesText: {
    fontSize: 12,
    color: Colors.textLight,
  },
  reportActionsRow: {
    marginTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 12,
  },
  downloadBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 10,
  },
  downloadBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
});

