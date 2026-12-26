import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { uploadDocument } from '../../api/client';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { Badge, useToast } from '../ui';

interface DocumentUploaderProps {
  label: string;
  sublabel?: string;
  required?: boolean;
  documentType: string;
  docId?: string;
  initialUri?: string;
  onDocumentUploaded: (docId: string, uri: string) => void;
  onDocumentRemoved: () => void;
  disabled?: boolean;
}

export const DocumentUploader: React.FC<DocumentUploaderProps> = ({
  label,
  sublabel,
  required = false,
  documentType,
  docId,
  initialUri,
  onDocumentUploaded,
  onDocumentRemoved,
  disabled = false,
}) => {
  const toast = useToast();
  const [fileUri, setFileUri] = useState<string | null>(initialUri || null);
  const [thumbFailed, setThumbFailed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const requestCameraPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        const msg = 'Camera permission is required to photograph documents. Enable access in device settings.';
        setErrorMessage(msg);
        toast.error(msg);
        return false;
      }
    }
    return true;
  };

  const requestGalleryPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        const msg = 'Photo library permission is required to upload document images. Enable access in device settings.';
        setErrorMessage(msg);
        toast.error(msg);
        return false;
      }
    }
    return true;
  };

  const processAndUpload = async (asset: ImagePicker.ImagePickerAsset) => {
    setErrorMessage(null);
    setThumbFailed(false);

    if (asset.fileSize && asset.fileSize > 10 * 1024 * 1024) {
      setErrorMessage('File size exceeds 10MB limit. Please choose a smaller file.');
      return;
    }

    setFileUri(asset.uri);
    setUploading(true);
    setProgress(10);

    try {
      const extension = asset.uri.split('.').pop()?.toLowerCase() || 'jpg';
      const cleanExt = ['jpg', 'jpeg', 'png', 'pdf'].includes(extension) ? extension : 'jpg';
      const mimeType =
        asset.mimeType || (cleanExt === 'pdf' ? 'application/pdf' : `image/${cleanExt === 'jpg' ? 'jpeg' : cleanExt}`);
      const fileName = asset.fileName || `${documentType.toLowerCase()}_${Date.now()}.${cleanExt}`;

      const res = await uploadDocument(
        asset.uri,
        fileName,
        mimeType,
        documentType,
        (pct) => setProgress(Math.max(10, Math.min(pct, 95)))
      );

      if (res.success && res.document?.docId) {
        setProgress(100);
        onDocumentUploaded(res.document.docId, asset.uri);
      } else {
        throw new Error(res.message || 'Server rejected document upload.');
      }
    } catch (err: any) {
      console.warn(`[DocumentUploader] Upload error for ${documentType}:`, err);
      const msg = err.response?.data?.message || err.message || 'Failed to upload document. Please retry.';
      setErrorMessage(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleCapturePhoto = async () => {
    if (disabled || uploading) return;
    const ok = await requestCameraPermission();
    if (!ok) return;

    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.85,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        await processAndUpload(result.assets[0]);
      }
    } catch {
      setErrorMessage('Could not open camera.');
    }
  };

  const handleSelectGallery = async () => {
    if (disabled || uploading) return;
    const ok = await requestGalleryPermission();
    if (!ok) return;

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.85,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        await processAndUpload(result.assets[0]);
      }
    } catch {
      setErrorMessage('Could not open photo library.');
    }
  };

  const handleRemove = () => {
    if (uploading || disabled) return;
    setFileUri(null);
    setThumbFailed(false);
    setErrorMessage(null);
    setProgress(0);
    onDocumentRemoved();
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.label}>
          {label} {required && <Text style={styles.requiredStar}>*</Text>}
        </Text>
        {docId ? (
          <Badge label="Attached" variant="success" />
        ) : (
          <Text style={styles.pendingText}>{required ? 'Required' : 'Optional'}</Text>
        )}
      </View>
      {sublabel ? <Text style={styles.sublabel}>{sublabel}</Text> : null}

      <View style={[styles.card, docId ? styles.cardUploaded : null]}>
        <View style={styles.contentRow}>
          {fileUri && !thumbFailed ? (
            <View style={styles.thumbWrapper}>
              <Image
                source={{ uri: fileUri }}
                style={styles.thumbImage}
                resizeMode="cover"
                onError={() => setThumbFailed(true)}
              />
              {uploading && (
                <View style={styles.uploadOverlay}>
                  <ActivityIndicator size="small" color={Palette.textInverse} />
                </View>
              )}
            </View>
          ) : (
            <View style={styles.placeholderIcon}>
              <Ionicons name="document-text-outline" size={24} color={Palette.textMuted} />
            </View>
          )}

          <View style={styles.actionsBox}>
            <View style={styles.btnRow}>
              <TouchableOpacity
                style={[styles.smallBtn, styles.primaryBtn, (uploading || disabled) && styles.btnDisabled]}
                onPress={handleCapturePhoto}
                disabled={uploading || disabled}
                accessibilityRole="button"
                accessibilityLabel={`Scan or take photo for ${label}`}
              >
                <Ionicons name="camera-outline" size={16} color={Palette.textInverse} />
                <Text style={styles.primaryBtnText}>Camera</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.smallBtn, styles.secondaryBtn, (uploading || disabled) && styles.btnDisabled]}
                onPress={handleSelectGallery}
                disabled={uploading || disabled}
                accessibilityRole="button"
                accessibilityLabel={`Choose gallery file for ${label}`}
              >
                <Ionicons name="image-outline" size={16} color={Palette.primary} />
                <Text style={styles.secondaryBtnText}>Gallery</Text>
              </TouchableOpacity>
            </View>

            {fileUri && !uploading && (
              <TouchableOpacity
                style={styles.removeBtn}
                onPress={handleRemove}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${label}`}
              >
                <Ionicons name="trash-outline" size={14} color={Palette.dangerText} />
                <Text style={styles.removeBtnText}>Remove</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {uploading && (
          <View style={styles.progressSection}>
            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { width: `${progress}%` }]} />
            </View>
            <Text style={styles.progressPercent}>{progress}% uploaded</Text>
          </View>
        )}

        {errorMessage ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={14} color={Palette.dangerText} />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: Spacing[2],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing[1],
    gap: Spacing[2],
  },
  label: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
    flex: 1,
  },
  requiredStar: {
    color: Palette.dangerText,
    fontWeight: '800',
  },
  sublabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginBottom: Spacing[2],
    lineHeight: 16,
  },
  pendingText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    fontWeight: '600',
  },
  card: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    padding: Spacing[3],
  },
  cardUploaded: {
    borderColor: Palette.successBorder,
    backgroundColor: Palette.successBg,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
  },
  thumbWrapper: {
    width: 52,
    height: 52,
    borderRadius: Radius.sm,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: Palette.border,
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  uploadOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderIcon: {
    width: 52,
    height: 52,
    borderRadius: Radius.sm,
    backgroundColor: Palette.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    borderStyle: 'dashed',
  },
  actionsBox: {
    flex: 1,
    gap: Spacing[2],
  },
  btnRow: {
    flexDirection: 'row',
    gap: Spacing[2],
  },
  smallBtn: {
    flex: 1,
    minHeight: TouchTarget.minHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing[1],
    paddingHorizontal: Spacing[2],
    borderRadius: Radius.sm,
  },
  primaryBtn: {
    backgroundColor: Palette.primary,
  },
  primaryBtnText: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  secondaryBtn: {
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
  },
  secondaryBtnText: {
    fontFamily: FontFamily,
    color: Palette.primary,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    alignSelf: 'flex-start',
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[2],
  },
  removeBtnText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.dangerText,
    fontWeight: '700',
  },
  progressSection: {
    marginTop: Spacing[2],
  },
  progressBar: {
    height: 4,
    backgroundColor: Palette.border,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Palette.primary,
  },
  progressPercent: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: Spacing[1],
    textAlign: 'right',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    backgroundColor: Palette.dangerBg,
    padding: Spacing[2],
    borderRadius: Radius.sm,
    marginTop: Spacing[2],
  },
  errorText: {
    fontFamily: FontFamily,
    color: Palette.dangerText,
    fontSize: FontSize.xs,
    fontWeight: '600',
    flex: 1,
  },
});
