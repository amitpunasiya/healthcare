import { Linking, Platform, Share } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import api, { getApiBaseUrl } from '../api/client';
import {
  NormalizedMobileReport,
  resolveAbsoluteReportUrl,
  sanitizeSafeFilename,
} from '../utils/labReportHelpers';

export interface DownloadedReportResult {
  localUri?: string;
  externalUrl: string;
  savedLocally: boolean;
}

export async function fetchAuthorizedReportUrl(
  reportId: string,
  inline: boolean
): Promise<string> {
  const res = await api.get(`/reports/${reportId}/signed-url`, {
    params: { inline },
  });
  const signedUrl = res.data?.signedUrl;
  if (!signedUrl) {
    throw new Error('Secure report URL was not issued.');
  }
  return resolveAbsoluteReportUrl(signedUrl, getApiBaseUrl());
}

export async function markMobileReportViewed(reportId: string): Promise<string | null> {
  try {
    const res = await api.patch(`/reports/${reportId}/viewed`);
    return res.data?.report?.viewedAt || new Date().toISOString();
  } catch {
    return null;
  }
}

export async function downloadReportToDevice(
  report: Pick<NormalizedMobileReport, 'id' | 'fileName' | 'isPdf' | 'mimeType'>,
  options: { inline?: boolean; directory?: 'document' | 'cache' } = {}
): Promise<DownloadedReportResult> {
  const externalUrl = await fetchAuthorizedReportUrl(report.id, Boolean(options.inline));

  if (Platform.OS === 'web') {
    const supported = await Linking.canOpenURL(externalUrl).catch(() => true);
    if (supported) {
      await Linking.openURL(externalUrl);
    }
    return { externalUrl, savedLocally: false };
  }

  const token = await AsyncStorage.getItem('@carepulse_token').catch(() => null);
  const safeName = sanitizeSafeFilename(
    report.fileName,
    report.isPdf,
    report.id,
    report.mimeType
  );
  const dir = options.directory === 'cache' ? Paths.cache : Paths.document;
  const destFile = new File(dir, safeName);

  const headers: Record<string, string> = {
    'bypass-tunnel-reminder': 'true',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const downloaded = await File.downloadFileAsync(externalUrl, destFile, {
    idempotent: true,
    headers,
  });

  return {
    localUri: downloaded.uri,
    externalUrl,
    savedLocally: true,
  };
}

export async function openPdfReportWithNativeViewer(
  report: Pick<NormalizedMobileReport, 'id' | 'fileName' | 'isPdf' | 'mimeType' | 'reportTitle'>,
  existingLocalUri?: string
): Promise<{ openedNatively: boolean; externalUrl: string; localUri?: string }> {
  const downloaded = existingLocalUri
    ? {
        localUri: existingLocalUri,
        externalUrl: await fetchAuthorizedReportUrl(report.id, true),
        savedLocally: true,
      }
    : await downloadReportToDevice(report, { inline: true, directory: 'cache' });

  if (Platform.OS !== 'web' && downloaded.localUri) {
    try {
      const localFile = new File(downloaded.localUri);
      const canPreview = await File.canPreview(localFile, {
        mimeType: 'application/pdf',
      });
      if (canPreview) {
        await File.preview(localFile, {
          mimeType: 'application/pdf',
          title: report.reportTitle || 'Laboratory Report',
        });
        return {
          openedNatively: true,
          externalUrl: downloaded.externalUrl,
          localUri: downloaded.localUri,
        };
      }
    } catch {
      // Fallback below to Linking / external browser or PDF reader
    }
  }

  const canOpen = await Linking.canOpenURL(downloaded.externalUrl).catch(() => false);
  if (canOpen) {
    await Linking.openURL(downloaded.externalUrl);
    return {
      openedNatively: true,
      externalUrl: downloaded.externalUrl,
      localUri: downloaded.localUri,
    };
  }

  return {
    openedNatively: false,
    externalUrl: downloaded.externalUrl,
    localUri: downloaded.localUri,
  };
}

export async function shareDownloadedReport(
  report: Pick<NormalizedMobileReport, 'id' | 'fileName' | 'isPdf' | 'mimeType' | 'reportTitle' | 'labName'>,
  existingLocalUri?: string
): Promise<{ shared: boolean; localUri?: string; externalUrl?: string }> {
  if (Platform.OS === 'web') {
    const externalUrl = await fetchAuthorizedReportUrl(report.id, false);
    await Share.share({
      title: report.reportTitle,
      message: `${report.reportTitle} (${report.labName})`,
      url: externalUrl,
    });
    return { shared: true, externalUrl };
  }

  const downloaded = existingLocalUri
    ? { localUri: existingLocalUri, externalUrl: '', savedLocally: true }
    : await downloadReportToDevice(report, { inline: false, directory: 'cache' });

  if (downloaded.localUri && (await Sharing.isAvailableAsync())) {
    const mimeType = report.isPdf
      ? 'application/pdf'
      : report.mimeType || 'image/jpeg';
    await Sharing.shareAsync(downloaded.localUri, {
      mimeType,
      dialogTitle: `Share ${report.reportTitle}`,
      UTI: report.isPdf ? 'com.adobe.pdf' : undefined,
    });
    return { shared: true, localUri: downloaded.localUri };
  }

  const externalUrl = downloaded.externalUrl || (await fetchAuthorizedReportUrl(report.id, false));
  await Share.share({
    title: report.reportTitle,
    message: `${report.reportTitle} - ${report.labName}: ${externalUrl}`,
  });
  return { shared: true, externalUrl, localUri: downloaded.localUri };
}
