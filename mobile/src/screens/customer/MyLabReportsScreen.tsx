import React, { useCallback, useMemo, useState } from 'react';
import {
  Image,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import {
  Badge,
  Button,
  EmptyState,
  Modal,
  OfflineBanner,
  SkeletonCard,
  useToast,
} from '../../components/ui';
import {
  filterAndSortMobileReports,
  normalizeMobileReport,
  NormalizedMobileReport,
  ReportFilterMode,
} from '../../utils/labReportHelpers';
import {
  downloadReportToDevice,
  fetchAuthorizedReportUrl,
  markMobileReportViewed,
  openPdfReportWithNativeViewer,
  shareDownloadedReport,
} from '../../services/reportFileService';

export const MyLabReportsScreen: React.FC<{ navigation: any; route?: any }> = ({
  navigation,
  route,
}) => {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();

  const focusReportId: string | null = route?.params?.reportId
    ? String(route.params.reportId)
    : null;
  const bookingIdFilter: string | null = route?.params?.bookingId
    ? String(route.params.bookingId)
    : null;

  const [rawReports, setRawReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<ReportFilterMode>('ALL');
  const [busyAction, setBusyAction] = useState<{
    id: string;
    action: 'view' | 'download' | 'share';
  } | null>(null);
  const [downloadedUris, setDownloadedUris] = useState<Record<string, string>>({});

  const [imagePreview, setImagePreview] = useState<{
    report: NormalizedMobileReport;
    uri: string;
  } | null>(null);
  const [historyState, setHistoryState] = useState<{
    report: NormalizedMobileReport;
    versions: NormalizedMobileReport[];
    loading: boolean;
  } | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);

  const fetchReports = useCallback(async (isPull = false) => {
    if (isPull) setRefreshing(true);
    else setLoading(true);
    setErrorMsg(null);

    try {
      const res = await api.get('/reports/my-reports');
      if (res.data?.success) {
        setRawReports(Array.isArray(res.data.reports) ? res.data.reports : []);
      }
    } catch (err: any) {
      console.warn('Failed to load lab reports', err);
      setErrorMsg(
        err?.response?.data?.message ||
          'Unable to load lab reports. Check your connection and retry.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchReports();
    }, [fetchReports])
  );

  const applyLocalViewed = useCallback((reportId: string, viewedAtIso?: string | null) => {
    const stamp = viewedAtIso || new Date().toISOString();
    setRawReports((prev) =>
      prev.map((item) => {
        const itemId = String(item?.id || item?._id || '');
        if (itemId !== reportId) return item;
        return {
          ...item,
          viewedAt: item?.viewedAt || stamp,
          isViewed: true,
        };
      })
    );
  }, []);

  const allNormalized = useMemo(
    () =>
      filterAndSortMobileReports(rawReports, {
        focusReportId,
        bookingId: bookingIdFilter,
      }),
    [rawReports, focusReportId, bookingIdFilter]
  );

  const visibleReports = useMemo(
    () =>
      filterAndSortMobileReports(rawReports, {
        search: searchQuery,
        filter: filterMode,
        focusReportId,
        bookingId: bookingIdFilter,
      }),
    [rawReports, searchQuery, filterMode, focusReportId, bookingIdFilter]
  );

  const newCount = useMemo(
    () => allNormalized.filter((r) => !r.isViewed).length,
    [allNormalized]
  );
  const viewedCount = useMemo(
    () => allNormalized.filter((r) => r.isViewed).length,
    [allNormalized]
  );

  const handleBookLabTest = () => {
    if (String(user?.role || '').toUpperCase() === 'CUSTOMER') {
      navigation.navigate('CustomerTabs', { screen: 'BookTab' });
      return;
    }
    navigation.navigate('BookService');
  };

  const handleViewReport = async (rep: NormalizedMobileReport) => {
    setBusyAction({ id: rep.id, action: 'view' });
    try {
      const viewedStamp = await markMobileReportViewed(rep.id);
      applyLocalViewed(rep.id, viewedStamp);

      if (rep.isImage) {
        const url = await fetchAuthorizedReportUrl(rep.id, true);
        setImagePreview({ report: { ...rep, isViewed: true }, uri: url });
        return;
      }

      const result = await openPdfReportWithNativeViewer(rep, downloadedUris[rep.id]);
      if (result.localUri) {
        setDownloadedUris((prev) => ({ ...prev, [rep.id]: result.localUri! }));
      }
      if (!result.openedNatively) {
        setFallbackUrl(result.externalUrl);
      }
    } catch (e: any) {
      toast.error(e?.response?.data?.message || e?.message || 'Unable to open report.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadReport = async (rep: NormalizedMobileReport) => {
    setBusyAction({ id: rep.id, action: 'download' });
    try {
      const res = await downloadReportToDevice(rep, {
        inline: false,
        directory: 'document',
      });
      if (res.localUri) {
        setDownloadedUris((prev) => ({ ...prev, [rep.id]: res.localUri! }));
        toast.success('Report downloaded to device.');
      } else {
        toast.info('Opened secure report download.');
      }
      const viewedStamp = await markMobileReportViewed(rep.id);
      applyLocalViewed(rep.id, viewedStamp);
    } catch (e: any) {
      toast.error(
        e?.response?.data?.message || e?.message || 'Unable to download report.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleShareReport = async (rep: NormalizedMobileReport) => {
    setBusyAction({ id: rep.id, action: 'share' });
    try {
      const res = await shareDownloadedReport(rep, downloadedUris[rep.id]);
      if (res.localUri) {
        setDownloadedUris((prev) => ({ ...prev, [rep.id]: res.localUri! }));
      }
    } catch (e: any) {
      toast.error(e?.response?.data?.message || e?.message || 'Unable to share report.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenHistory = async (rep: NormalizedMobileReport) => {
    setHistoryState({ report: rep, versions: [rep], loading: true });
    try {
      const res = await api.get(`/reports/${rep.id}/history`);
      const items = Array.isArray(res.data?.versions)
        ? res.data.versions
        : Array.isArray(res.data?.history)
          ? res.data.history
          : Array.isArray(res.data?.reports)
            ? res.data.reports
            : [rep];
      setHistoryState({
        report: rep,
        versions: items.map(normalizeMobileReport),
        loading: false,
      });
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'Unable to load report version history.');
      setHistoryState({ report: rep, versions: [rep], loading: false });
    }
  };

  if (loading && rawReports.length === 0) {
    return (
      <View style={[styles.container, { padding: Spacing[4], paddingTop: Spacing[4] }]}>
        <OfflineBanner visible={false} />
        <View style={{ gap: Spacing[3] }}>
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </View>
      </View>
    );
  }

  if (errorMsg && rawReports.length === 0) {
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

  if (allNormalized.length === 0) {
    return (
      <View style={styles.centerContainer}>
        <EmptyState
          icon="document-text-outline"
          title="No Lab Reports Yet"
          description="Your accredited laboratory test reports will appear here as soon as your diagnostic centre uploads them."
          actionLabel="Book Laboratory Test"
          onAction={handleBookLabTest}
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
          <Text style={styles.headerTitle}>My Lab Reports</Text>
          <Text style={styles.headerSubtitle}>
            View, download, and securely share your diagnostic reports
          </Text>
        </View>

        {/* Search */}
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={Palette.textSubtle} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search by test name, lab, or booking ID"
            placeholderTextColor={Palette.textSubtle}
            style={styles.searchInput}
            returnKeyType="search"
          />
          {searchQuery ? (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              style={styles.clearBtn}
            >
              <Ionicons name="close-circle" size={18} color={Palette.textSubtle} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Filter Chips */}
        <View style={styles.filterRow}>
          {(
            [
              { key: 'ALL', label: `All (${allNormalized.length})` },
              { key: 'NEW', label: `New (${newCount})` },
              { key: 'VIEWED', label: `Viewed (${viewedCount})` },
            ] as const
          ).map((tab) => {
            const active = filterMode === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setFilterMode(tab.key)}
                style={[styles.filterChip, active && styles.filterChipActive]}
                accessibilityRole="button"
              >
                <Text
                  style={[styles.filterChipText, active && styles.filterChipTextActive]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {visibleReports.length === 0 ? (
          <View style={styles.emptyFilterBox}>
            <EmptyState
              icon="filter-outline"
              title="No matching reports"
              description="Try clearing your search or switching to All reports."
              actionLabel="Reset Filters"
              onAction={() => {
                setSearchQuery('');
                setFilterMode('ALL');
              }}
            />
          </View>
        ) : (
          visibleReports.map((rep) => {
            const isHighlighted = Boolean(focusReportId && rep.id === focusReportId);
            const isViewing =
              busyAction?.id === rep.id && busyAction?.action === 'view';
            const isDownloading =
              busyAction?.id === rep.id && busyAction?.action === 'download';
            const isSharing =
              busyAction?.id === rep.id && busyAction?.action === 'share';
            const savedLocal = Boolean(downloadedUris[rep.id]);
            const uploadDate = rep.uploadedAt
              ? new Date(rep.uploadedAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })
              : 'Recently uploaded';

            return (
              <View
                key={rep.id}
                style={[
                  styles.reportCard,
                  isHighlighted && styles.reportCardHighlighted,
                ]}
              >
                <View style={styles.reportTopRow}>
                  <View
                    style={[
                      styles.fileTypeBadge,
                      rep.isPdf ? styles.pdfBadge : styles.imgBadge,
                    ]}
                  >
                    <Ionicons
                      name={rep.isPdf ? 'document-text' : 'image'}
                      size={20}
                      color={rep.isPdf ? Palette.danger : Palette.info}
                    />
                  </View>

                  <View style={{ flex: 1, gap: Spacing[1] }}>
                    <View style={styles.titleRow}>
                      <Text style={styles.reportName} numberOfLines={2}>
                        {rep.reportTitle}
                      </Text>
                      <Badge
                        label={rep.isViewed ? 'Viewed' : 'New'}
                        variant={rep.isViewed ? 'success' : 'info'}
                        hideIcon
                      />
                    </View>

                    {rep.testName !== rep.reportTitle ? (
                      <Text style={styles.testSubtitle} numberOfLines={1}>
                        Test: {rep.testName}
                      </Text>
                    ) : null}

                    <View style={styles.metaRow}>
                      <Ionicons
                        name="business-outline"
                        size={14}
                        color={Palette.primary}
                      />
                      <Text style={styles.labName} numberOfLines={1}>
                        {rep.labName}
                      </Text>
                    </View>

                    <View style={styles.metaChipsRow}>
                      <View style={styles.metaRow}>
                        <Ionicons
                          name="calendar-outline"
                          size={13}
                          color={Palette.textMuted}
                        />
                        <Text style={styles.reportDate}>{uploadDate}</Text>
                      </View>
                      <View style={styles.metaRow}>
                        <Ionicons
                          name="receipt-outline"
                          size={13}
                          color={Palette.textMuted}
                        />
                        <Text style={styles.reportDate}>#{rep.bookingNumber}</Text>
                      </View>
                      <Text style={styles.reportDate}>
                        {rep.isPdf ? 'PDF' : 'Image'}
                        {rep.fileSizeLabel ? ` • ${rep.fileSizeLabel}` : ''} • v
                        {rep.version}
                      </Text>
                    </View>

                    <View style={styles.statusRow}>
                      <Badge
                        label={rep.deliveryStatusLabel}
                        variant={rep.status === 'SUPERSEDED' ? 'warning' : 'neutral'}
                      />
                      {savedLocal ? (
                        <Badge label="Saved on device" variant="success" />
                      ) : null}
                      {isHighlighted ? (
                        <Badge label="Selected" variant="info" hideIcon />
                      ) : null}
                    </View>
                  </View>
                </View>

                {rep.description ? (
                  <View style={styles.notesBox}>
                    <Ionicons
                      name="information-circle-outline"
                      size={16}
                      color={Palette.primary}
                    />
                    <Text style={styles.notesText}>{rep.description}</Text>
                  </View>
                ) : null}

                <View style={styles.reportActionsGrid}>
                  <View style={{ flex: 1 }}>
                    <Button
                      title={rep.isImage ? 'View Image' : 'View PDF'}
                      variant="primary"
                      size="sm"
                      loading={isViewing}
                      disabled={Boolean(busyAction)}
                      leftIcon={
                        <Ionicons
                          name="eye-outline"
                          size={15}
                          color={Palette.textInverse}
                        />
                      }
                      onPress={() => handleViewReport(rep)}
                      fullWidth
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      title={savedLocal ? 'Re-download' : 'Download'}
                      variant="secondary"
                      size="sm"
                      loading={isDownloading}
                      disabled={Boolean(busyAction)}
                      leftIcon={
                        <Ionicons
                          name="download-outline"
                          size={15}
                          color={Palette.primary}
                        />
                      }
                      onPress={() => handleDownloadReport(rep)}
                      fullWidth
                    />
                  </View>
                </View>

                <View style={styles.secondaryActionsRow}>
                  <TouchableOpacity
                    style={styles.inlineActionBtn}
                    disabled={Boolean(busyAction)}
                    onPress={() => handleShareReport(rep)}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name="share-social-outline"
                      size={16}
                      color={Palette.primary}
                    />
                    <Text style={styles.inlineActionText}>
                      {isSharing ? 'Preparing share...' : 'Share Report'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.inlineActionBtn}
                    disabled={Boolean(busyAction)}
                    onPress={() => handleOpenHistory(rep)}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name="time-outline"
                      size={16}
                      color={Palette.textSecondary}
                    />
                    <Text style={styles.inlineActionTextMuted}>
                      History (v{rep.version})
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* In-App Image Report Preview Modal */}
      <Modal
        open={Boolean(imagePreview)}
        onClose={() => setImagePreview(null)}
        title={imagePreview?.report.reportTitle || 'Lab Report Preview'}
        description={
          imagePreview
            ? `${imagePreview.report.labName} • #${imagePreview.report.bookingNumber}`
            : undefined
        }
        footer={
          imagePreview ? (
            <View style={{ flexDirection: 'row', gap: Spacing[2] }}>
              <View style={{ flex: 1 }}>
                <Button
                  title="Download"
                  variant="secondary"
                  loading={
                    busyAction?.id === imagePreview.report.id &&
                    busyAction?.action === 'download'
                  }
                  onPress={() => handleDownloadReport(imagePreview.report)}
                  fullWidth
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Share"
                  variant="primary"
                  loading={
                    busyAction?.id === imagePreview.report.id &&
                    busyAction?.action === 'share'
                  }
                  onPress={() => handleShareReport(imagePreview.report)}
                  fullWidth
                />
              </View>
            </View>
          ) : null
        }
      >
        {imagePreview ? (
          <View style={styles.previewImageWrapper}>
            <Image
              source={{ uri: imagePreview.uri }}
              style={styles.previewImage}
              resizeMode="contain"
            />
          </View>
        ) : null}
      </Modal>

      {/* Upload & Version History Modal */}
      <Modal
        open={Boolean(historyState)}
        onClose={() => setHistoryState(null)}
        title="Report Version History"
        description={
          historyState
            ? `${historyState.report.reportTitle} (#${historyState.report.bookingNumber})`
            : undefined
        }
        footer={
          <Button
            title="Close"
            variant="secondary"
            onPress={() => setHistoryState(null)}
            fullWidth
          />
        }
      >
        {historyState?.loading ? (
          <View style={{ gap: Spacing[2] }}>
            <SkeletonCard />
          </View>
        ) : (
          <ScrollView style={{ maxHeight: 320 }}>
            {(historyState?.versions || []).map((ver) => {
              const dt = ver.uploadedAt
                ? new Date(ver.uploadedAt).toLocaleString('en-IN')
                : 'Unknown date';
              return (
                <View key={ver.id} style={styles.historyItem}>
                  <View style={styles.historyTopRow}>
                    <Text style={styles.historyVersionTitle}>
                      Version {ver.version} • {ver.reportTitle}
                    </Text>
                    <Badge
                      label={ver.status === 'ACTIVE' ? 'Active' : 'Previous'}
                      variant={ver.status === 'ACTIVE' ? 'success' : 'neutral'}
                      hideIcon
                    />
                  </View>
                  <Text style={styles.historyMeta}>Uploaded: {dt}</Text>
                  {ver.replacementReason ? (
                    <Text style={styles.historyMeta}>
                      Correction note: {ver.replacementReason}
                    </Text>
                  ) : null}
                  <View style={styles.historyBtnRow}>
                    <Button
                      title="Open"
                      variant="secondary"
                      size="sm"
                      onPress={() => {
                        setHistoryState(null);
                        handleViewReport(ver);
                      }}
                    />
                    <Button
                      title="Download"
                      variant="ghost"
                      size="sm"
                      onPress={() => handleDownloadReport(ver)}
                    />
                  </View>
                </View>
              );
            })}
          </ScrollView>
        )}
      </Modal>

      {/* External Fallback Link Modal */}
      <Modal
        open={Boolean(fallbackUrl)}
        onClose={() => setFallbackUrl(null)}
        title="Open Secure Report"
        description="Copy or open this short-lived authorized link if no viewer app handled it directly."
        footer={
          <View style={{ flexDirection: 'row', gap: Spacing[2] }}>
            <View style={{ flex: 1 }}>
              <Button
                title="Copy Link"
                variant="secondary"
                onPress={async () => {
                  if (fallbackUrl) {
                    await Clipboard.setStringAsync(fallbackUrl);
                    toast.success('Authorized link copied.');
                  }
                }}
                fullWidth
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title="Open Browser"
                variant="primary"
                onPress={() => {
                  if (fallbackUrl) {
                    Linking.openURL(fallbackUrl).catch(() => {});
                  }
                }}
                fullWidth
              />
            </View>
          </View>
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
    marginBottom: Spacing[3],
  },
  headerTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '700',
    color: Palette.text,
  },
  headerSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
    marginTop: Spacing[1],
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing[3],
    minHeight: TouchTarget.minHeight,
    gap: Spacing[2],
    marginBottom: Spacing[3],
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    color: Palette.text,
    paddingVertical: Spacing[2],
  },
  clearBtn: {
    padding: Spacing[1],
  },
  filterRow: {
    flexDirection: 'row',
    gap: Spacing[2],
    marginBottom: Spacing[4],
  },
  filterChip: {
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    backgroundColor: Palette.surface,
  },
  filterChipActive: {
    backgroundColor: Palette.primary,
    borderColor: Palette.primary,
  },
  filterChipText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textSecondary,
  },
  filterChipTextActive: {
    color: Palette.textInverse,
  },
  emptyFilterBox: {
    paddingVertical: Spacing[6],
  },
  reportCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
    marginBottom: Spacing[3],
  },
  reportCardHighlighted: {
    borderColor: Palette.primary,
    borderWidth: 2,
    backgroundColor: Palette.surface,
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing[2],
  },
  reportName: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  testSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSecondary,
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
  },
  metaChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing[3],
    marginTop: Spacing[1],
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing[2],
    marginTop: Spacing[1],
  },
  labName: {
    flex: 1,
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
  reportActionsGrid: {
    flexDirection: 'row',
    gap: Spacing[2],
    marginTop: Spacing[3],
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    paddingTop: Spacing[3],
  },
  secondaryActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing[2],
    paddingTop: Spacing[2],
    borderTopWidth: 1,
    borderTopColor: Palette.surfaceSubtle,
  },
  inlineActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    minHeight: 36,
    paddingHorizontal: Spacing[2],
  },
  inlineActionText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
  },
  inlineActionTextMuted: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.textSecondary,
  },
  previewImageWrapper: {
    width: '100%',
    height: 360,
    backgroundColor: Palette.surfaceSubtle,
    borderRadius: Radius.sm,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Palette.border,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  historyItem: {
    paddingVertical: Spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
    gap: Spacing[1],
  },
  historyTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing[2],
  },
  historyVersionTitle: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  historyMeta: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  historyBtnRow: {
    flexDirection: 'row',
    gap: Spacing[2],
    marginTop: Spacing[1],
  },
  linkText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.primary,
    lineHeight: 20,
  },
});
