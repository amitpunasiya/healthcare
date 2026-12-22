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

interface ProfilePhotoUploaderProps {
  label?: string;
  sublabel?: string;
  required?: boolean;
  docId?: string;
  initialUri?: string;
  onPhotoUploaded: (docId: string, uri: string) => void;
  onPhotoRemoved: () => void;
  disabled?: boolean;
}

export const ProfilePhotoUploader: React.FC<ProfilePhotoUploaderProps> = ({
  label = 'Provider Profile Photo / Selfie',
  sublabel = 'Take a clear selfie or upload a professional headshot (1:1 square recommended, max 10MB)',
  required = true,
  docId,
  initialUri,
  onPhotoUploaded,
  onPhotoRemoved,
  disabled = false,
}) => {
  const [photoUri, setPhotoUri] = useState<string | null>(initialUri || null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const requestCameraPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Camera Permission Required',
          'Camera access is required to take a profile selfie. Please enable it in system settings.'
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
          'Photo Library Permission Required',
          'Gallery access is required to select your profile picture. Please enable it in system settings.'
        );
        return false;
      }
    }
    return true;
  };

  const processAndUploadImage = async (asset: ImagePicker.ImagePickerAsset) => {
    setErrorMessage(null);

    // Validate file size (10 MB max)
    if (asset.fileSize && asset.fileSize > 10 * 1024 * 1024) {
      setErrorMessage('Image size exceeds 10MB limit. Please choose a smaller file.');
      return;
    }

    setPhotoUri(asset.uri);
    setUploading(true);
    setProgress(10);

    try {
      const extension = asset.uri.split('.').pop()?.toLowerCase() || 'jpg';
      const cleanExt = ['jpg', 'jpeg', 'png', 'webp'].includes(extension) ? extension : 'jpg';
      const mimeType = asset.mimeType || `image/${cleanExt === 'jpg' ? 'jpeg' : cleanExt}`;
      const fileName = asset.fileName || `selfie_${Date.now()}.${cleanExt}`;

      const res = await uploadDocument(
        asset.uri,
        fileName,
        mimeType,
        'PROFILE_PHOTO',
        (pct) => setProgress(Math.max(10, Math.min(pct, 95)))
      );

      if (res.success && res.document?.docId) {
        setProgress(100);
        onPhotoUploaded(res.document.docId, asset.uri);
      } else {
        throw new Error(res.message || 'Server rejected the profile photo upload.');
      }
    } catch (err: any) {
      console.warn('[ProfilePhotoUploader] Upload error:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to upload photo. Please check your internet connection.';
      setErrorMessage(msg);
      // Retain local preview but notify failure
    } finally {
      setUploading(false);
    }
  };

  const handleCaptureSelfie = async () => {
    if (disabled || uploading) return;
    const ok = await requestCameraPermission();
    if (!ok) return;

    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
        cameraType: ImagePicker.CameraType.front,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        await processAndUploadImage(result.assets[0]);
      }
    } catch (e: any) {
      console.warn('[ProfilePhotoUploader] Camera error:', e);
      setErrorMessage('Could not open camera. Please try selecting from gallery.');
    }
  };

  const handleSelectFromGallery = async () => {
    if (disabled || uploading) return;
    const ok = await requestGalleryPermission();
    if (!ok) return;

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        await processAndUploadImage(result.assets[0]);
      }
    } catch (e: any) {
      console.warn('[ProfilePhotoUploader] Gallery error:', e);
      setErrorMessage('Could not open photo gallery.');
    }
  };

  const handleRemove = () => {
    if (uploading || disabled) return;
    setPhotoUri(null);
    setErrorMessage(null);
    setProgress(0);
    onPhotoRemoved();
  };

  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>
          {label} {required && <Text style={styles.requiredStar}>*</Text>}
        </Text>
        {docId && (
          <View style={styles.badgeSuccess}>
            <Ionicons name="checkmark-circle" size={12} color="#059669" />
            <Text style={styles.badgeSuccessText}>Uploaded</Text>
          </View>
        )}
      </View>
      {sublabel ? <Text style={styles.sublabel}>{sublabel}</Text> : null}

      <View style={styles.card}>
        <View style={styles.avatarSection}>
          {photoUri ? (
            <View style={styles.previewWrapper}>
              <Image source={{ uri: photoUri }} style={styles.avatarImage} />
              {uploading && (
                <View style={styles.overlayUploading}>
                  <ActivityIndicator size="small" color="#ffffff" />
                  <Text style={styles.overlayText}>{progress}%</Text>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.placeholderWrapper}>
              <Ionicons name="person" size={44} color="#94a3b8" />
              <View style={styles.cameraIconBadge}>
                <Ionicons name="camera" size={14} color="#ffffff" />
              </View>
            </View>
          )}

          <View style={styles.actionsContainer}>
            <View style={styles.buttonRow}>
              <TouchableOpacity
                style={[styles.actionBtn, styles.primaryActionBtn, (uploading || disabled) && styles.disabledBtn]}
                onPress={handleCaptureSelfie}
                disabled={uploading || disabled}
              >
                <Ionicons name="camera" size={15} color="#ffffff" />
                <Text style={styles.primaryActionBtnText}>
                  {photoUri ? 'Retake Selfie' : 'Take Selfie'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionBtn, styles.secondaryActionBtn, (uploading || disabled) && styles.disabledBtn]}
                onPress={handleSelectFromGallery}
                disabled={uploading || disabled}
              >
                <Ionicons name="images-outline" size={15} color={Colors.primary} />
                <Text style={styles.secondaryActionBtnText}>Choose Gallery</Text>
              </TouchableOpacity>
            </View>

            {photoUri && !uploading && (
              <TouchableOpacity
                style={styles.removeBtn}
                onPress={handleRemove}
                disabled={disabled}
              >
                <Ionicons name="trash-outline" size={13} color={Colors.danger} />
                <Text style={styles.removeBtnText}>Remove Photo</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {uploading && (
          <View style={styles.progressContainer}>
            <View style={styles.progressBarTrack}>
              <View style={[styles.progressBarFill, { width: `${progress}%` }]} />
            </View>
            <Text style={styles.progressText}>Uploading photo... {progress}%</Text>
          </View>
        )}

        {errorMessage ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={15} color={Colors.danger} />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 10,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textMain,
  },
  requiredStar: {
    color: Colors.danger,
    fontWeight: '800',
  },
  sublabel: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 10,
    lineHeight: 16,
  },
  badgeSuccess: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  badgeSuccessText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  avatarSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  placeholderWrapper: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#cbd5e1',
    borderStyle: 'dashed',
    position: 'relative',
  },
  cameraIconBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    backgroundColor: Colors.primary,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  previewWrapper: {
    width: 84,
    height: 84,
    borderRadius: 42,
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 42,
  },
  overlayUploading: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlayText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  actionsContainer: {
    flex: 1,
    gap: 8,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  actionBtn: {
    flex: 1,
    minWidth: 110,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  primaryActionBtn: {
    backgroundColor: Colors.primary,
  },
  primaryActionBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  secondaryActionBtn: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  secondaryActionBtnText: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  disabledBtn: {
    opacity: 0.6,
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  removeBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.danger,
  },
  progressContainer: {
    marginTop: 10,
  },
  progressBarTrack: {
    height: 4,
    backgroundColor: '#e2e8f0',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: Colors.primary,
  },
  progressText: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 4,
    textAlign: 'right',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.dangerLight,
    padding: 8,
    borderRadius: 8,
    marginTop: 10,
  },
  errorText: {
    color: Colors.danger,
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
  },
});
