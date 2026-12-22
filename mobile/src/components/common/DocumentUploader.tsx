import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { uploadDocument } from '../../api/client';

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
  const [fileUri, setFileUri] = useState<string | null>(initialUri || null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const requestCameraPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Camera Permission',
          'Camera access is needed to photograph documents. Please allow access in settings.'
        );
        return false;
      }
    }
    return true;
  };

  const requestGalleryPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Photo Library Permission',
          'Gallery access is needed to upload document images. Please allow access in settings.'
        );
        return false;
      }
    }
    return true;
  };

  const processAndUpload = async (asset: ImagePicker.ImagePickerAsset) => {
    setErrorMessage(null);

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
      const mimeType = asset.mimeType || (cleanExt === 'pdf' ? 'application/pdf' : `image/${cleanExt === 'jpg' ? 'jpeg' : cleanExt}`);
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
    } catch (e: any) {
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
    } catch (e: any) {
      setErrorMessage('Could not open photo library.');
    }
  };

  const handleRemove = () => {
    if (uploading || disabled) return;
    setFileUri(null);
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
          <View style={styles.uploadedBadge}>
            <Ionicons name="checkmark-circle" size={12} color="#059669" />
            <Text style={styles.uploadedBadgeText}>Attached</Text>
          </View>
        ) : (
          <Text style={styles.pendingText}>
            {required ? 'Required' : 'Optional'}
          </Text>
        )}
      </View>
      {sublabel ? <Text style={styles.sublabel}>{sublabel}</Text> : null}

      <View style={[styles.card, docId ? styles.cardUploaded : null]}>
        <View style={styles.contentRow}>
          {fileUri ? (
            <View style={styles.thumbWrapper}>
              <Image source={{ uri: fileUri }} style={styles.thumbImage} resizeMode="cover" />
              {uploading && (
                <View style={styles.uploadOverlay}>
                  <ActivityIndicator size="small" color="#ffffff" />
                </View>
              )}
            </View>
          ) : (
            <View style={styles.placeholderIcon}>
              <Ionicons name="document-text-outline" size={24} color={Colors.textMuted} />
            </View>
          )}

          <View style={styles.actionsBox}>
            <View style={styles.btnRow}>
              <TouchableOpacity
                style={[styles.smallBtn, styles.primaryBtn, (uploading || disabled) && styles.btnDisabled]}
                onPress={handleCapturePhoto}
                disabled={uploading || disabled}
              >
                <Ionicons name="camera-outline" size={14} color="#ffffff" />
                <Text style={styles.primaryBtnText}>Scan / Camera</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.smallBtn, styles.secondaryBtn, (uploading || disabled) && styles.btnDisabled]}
                onPress={handleSelectGallery}
                disabled={uploading || disabled}
              >
                <Ionicons name="image-outline" size={14} color={Colors.primary} />
                <Text style={styles.secondaryBtnText}>Gallery</Text>
              </TouchableOpacity>
            </View>

            {fileUri && !uploading && (
              <TouchableOpacity style={styles.removeBtn} onPress={handleRemove} disabled={disabled}>
                <Ionicons name="trash-outline" size={12} color={Colors.danger} />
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
            <Ionicons name="alert-circle" size={14} color={Colors.danger} />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
    flex: 1,
  },
  requiredStar: {
    color: Colors.danger,
    fontWeight: '800',
  },
  sublabel: {
    fontSize: 11,
    color: Colors.textMuted,
    marginBottom: 8,
    lineHeight: 15,
  },
  uploadedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  uploadedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  pendingText: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 12,
  },
  cardUploaded: {
    borderColor: '#a7f3d0',
    backgroundColor: '#fafefb',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  thumbWrapper: {
    width: 52,
    height: 52,
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  uploadOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderIcon: {
    width: 52,
    height: 52,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderStyle: 'dashed',
  },
  actionsBox: {
    flex: 1,
    gap: 6,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  smallBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  primaryBtn: {
    backgroundColor: Colors.primary,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  secondaryBtn: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  secondaryBtnText: {
    color: Colors.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingVertical: 2,
  },
  removeBtnText: {
    fontSize: 11,
    color: Colors.danger,
    fontWeight: '600',
  },
  progressSection: {
    marginTop: 8,
  },
  progressBar: {
    height: 3,
    backgroundColor: '#e2e8f0',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
  },
  progressPercent: {
    fontSize: 10,
    color: Colors.textMuted,
    marginTop: 2,
    textAlign: 'right',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.dangerLight,
    padding: 6,
    borderRadius: 6,
    marginTop: 8,
  },
  errorText: {
    color: Colors.danger,
    fontSize: 11,
    fontWeight: '500',
    flex: 1,
  },
});
