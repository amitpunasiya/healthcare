import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/client';
import { FontFamily, FontSize, Palette, Radius, Spacing } from '../../theme/tokens';
import {
  Button,
  EmptyState,
  Modal,
  OfflineBanner,
  SkeletonCard,
  useToast,
} from '../../components/ui';

export const MyLabReportsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);

  const fetchReports = async (isPull = false) => {
    if (isPull) setRefreshing(true);
    else setLoading(true);
    setErrorMsg(null);

    try {
      const res = await api.get('/reports/my-reports');
      if (res.data?.success) {
        setReports(res.data.reports || []);
      }
    } catch (err: any) {
      console.warn('Failed to load lab reports', err);
      setErrorMsg(
        err?.response?.data?.message || 'Unable to load lab reports. Check your connection and retry.'
      );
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
    setDownloadingId(reportId);
    try {
      const res = await api.get(`/reports/${reportId}/signed-url`, { params: { inline: false } });
      const signedUrl = res.data?.signedUrl;
      if (!signedUrl) {
        toast.error('Secure report URL was not issued. Please try again.');
        return;
      }
      const supported = await Linking.canOpenURL(signedUrl);
      if (supported) {
        await Linking.openURL(signedUrl);
      } else {
        setFallbackUrl(signedUrl);
      }
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'Unable to authorize secure report download.');
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { padding: Spacing[4], paddingTop: Spacing[4] }]}>
        <OfflineBanner visible={false} />
        <View style={{ gap: Spacing[3] }}>
          <SkeletonCard />
          <SkeletonCard />
        </View>
      </View>
    );
  }

  if (errorMsg && reports.length === 0) {
    return (
      <View style={styles.container}>
        <OfflineBanner visible onRetry={() => fetchReports()} />
        <View style={styles.centerContainer}>
          <EmptyState
            icon="cloud-offline-outline"
            title="Could not load lab reports"
            description={errorMsg}
            actionLabel="Try again"
            onAction={() => fetchReports()}
          />
        </View>
      </View>
    );
  }

  if (reports.length === 0) {
    return (
      <View style={styles.centerContainer}>
        <EmptyState
          icon="document-text-outline"
          title="No Lab Reports Yet"
          description="Certified pathology test reports and health records will appear here after your sample is analyzed."
          actionLabel="Book Laboratory Test"
          onAction={() => navigation.navigate('BookTab')}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <OfflineBanner visible={Boolean(errorMsg)} onRetry={() => fetchReports()} />
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]) },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchReports(true)}
            colors={[Palette.primary]}
          />
        }
      >
        <View style={styles.headerBox}>
          <Text style={styles.headerTitle}>My Digital Lab Reports</Text>
          <Text style={styles.headerSubtitle}>
            Verified pathology test results from accredited laboratories
          </Text>
        </View>

        {reports.map((rep) => {
          const repId = rep._id || rep.id;
          const isPdf = rep.mimeType?.includes('pdf') || rep.originalFilename?.endsWith('.pdf');
          const uploadDate = new Date(rep.createdAt || Date.now()).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          });

          return (
            <View key={repId} style={styles.reportCard}>
              <View style={styles.reportTopRow}>
                <View style={[styles.fileTypeBadge, isPdf ? styles.pdfBadge : styles.imgBadge]}>
                  <Ionicons
                    name={isPdf ? 'document-text' : 'image'}
                    size={20}
                    color={isPdf ? Palette.danger : Palette.info}
                  />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.reportName}>{rep.title || 'Diagnostic Pathology Report'}</Text>
                  <View style={styles.metaRow}>
                    <Ionicons name="business-outline" size={14} color={Palette.primary} />
                    <Text style={styles.labName}>
                      {rep.labId?.labName || 'Certified Diagnostic Centre'}
                    </Text>
                  </View>
                  <View style={styles.metaRow}>
                    <Ionicons name="calendar-outline" size={14} color={Palette.textMuted} />
                    <Text style={styles.reportDate}>
                      {uploadDate} • Version {rep.version || 1}
                    </Text>
                  </View>
                </View>
              </View>

              {rep.notes ? (
                <View style={styles.notesBox}>
                  <Ionicons name="document-text-outline" size={14} color={Palette.textMuted} />
                  <Text style={styles.notesText}>{rep.notes}</Text>
                </View>
              ) : null}

              <View style={styles.reportActionsRow}>
                <Button
                  title="View / Download Report"
                  variant="primary"
                  size="md"
                  loading={downloadingId === repId}
                  loadingText="Opening report..."
                  leftIcon={<Ionicons name="cloud-download-outline" size={18} color={Palette.textInverse} />}
                  onPress={() => handleDownloadReport(rep)}
                  fullWidth
                />
              </View>
            </View>
          );
        })}
      </ScrollView>

      <Modal
        open={Boolean(fallbackUrl)}
        onClose={() => setFallbackUrl(null)}
        title="Report Download Link"
        description="Open this link in your browser to download your report."
        footer={
          <Button title="Close" variant="secondary" onPress={() => setFallbackUrl(null)} fullWidth />
        }
      >
        <Text selectable style={styles.linkText}>
          {fallbackUrl}
        </Text>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Palette.bg,
  },
  content: {
    padding: Spacing[4],
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing[6],
    backgroundColor: Palette.bg,
  },
  headerBox: {
    marginBottom: Spacing[4],
  },
  headerTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Palette.text,
  },
  headerSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
    marginTop: Spacing[1],
  },
  reportCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
    marginBottom: Spacing[3],
  },
  reportTopRow: {
    flexDirection: 'row',
    gap: Spacing[3],
    alignItems: 'flex-start',
  },
  fileTypeBadge: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pdfBadge: {
    backgroundColor: Palette.dangerBg,
  },
  imgBadge: {
    backgroundColor: Palette.infoBg,
  },
  reportName: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
  },
  labName: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.primary,
    fontWeight: '600',
  },
  reportDate: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  notesBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing[2],
    backgroundColor: Palette.surfaceSubtle,
    borderRadius: Radius.sm,
    padding: Spacing[3],
    marginTop: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.border,
  },
  notesText: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSecondary,
    lineHeight: 18,
  },
  reportActionsRow: {
    marginTop: Spacing[3],
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    paddingTop: Spacing[3],
  },
  linkText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.primary,
    lineHeight: 20,
  },
});

