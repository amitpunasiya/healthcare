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
  const toast = useToast();
  const [photoUri, setPhotoUri] = useState<string | null>(initialUri || null);
  const [imgFailed, setImgFailed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const requestCameraPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        const msg = 'Camera access is required to take a profile selfie. Enable access in device settings.';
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
        const msg = 'Photo library access is required to select your profile picture. Enable access in device settings.';
        setErrorMessage(msg);
        toast.error(msg);
        return false;
      }
    }
    return true;
  };

  const processAndUploadImage = async (asset: ImagePicker.ImagePickerAsset) => {
    setErrorMessage(null);
    setImgFailed(false);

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
      const msg = err.response?.data?.message || err.message || 'Failed to upload photo. Check your connection and retry.';
      setErrorMessage(msg);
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
    } catch {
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
    } catch {
      setErrorMessage('Could not open photo gallery.');
    }
  };

  const handleRemove = () => {
    if (uploading || disabled) return;
    setPhotoUri(null);
    setImgFailed(false);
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
        {docId ? <Badge label="Uploaded" variant="success" /> : null}
      </View>
      {sublabel ? <Text style={styles.sublabel}>{sublabel}</Text> : null}

      <View style={styles.card}>
        <View style={styles.avatarSection}>
          {photoUri && !imgFailed ? (
            <View style={styles.previewWrapper}>
              <Image
                source={{ uri: photoUri }}
                style={styles.avatarImage}
                onError={() => setImgFailed(true)}
              />
              {uploading && (
                <View style={styles.overlayUploading}>
                  <ActivityIndicator size="small" color={Palette.textInverse} />
                  <Text style={styles.overlayText}>{progress}%</Text>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.placeholderWrapper}>
              <Ionicons name="person" size={40} color={Palette.textSubtle} />
              <View style={styles.cameraIconBadge}>
                <Ionicons name="camera" size={14} color={Palette.textInverse} />
              </View>
            </View>
          )}

          <View style={styles.actionsContainer}>
            <View style={styles.buttonRow}>
              <TouchableOpacity
                style={[styles.actionBtn, styles.primaryActionBtn, (uploading || disabled) && styles.disabledBtn]}
                onPress={handleCaptureSelfie}
                disabled={uploading || disabled}
                accessibilityRole="button"
                accessibilityLabel={photoUri ? 'Retake profile selfie' : 'Take profile selfie'}
              >
                <Ionicons name="camera" size={16} color={Palette.textInverse} />
                <Text style={styles.primaryActionBtnText}>
                  {photoUri ? 'Retake' : 'Take Selfie'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionBtn, styles.secondaryActionBtn, (uploading || disabled) && styles.disabledBtn]}
                onPress={handleSelectFromGallery}
                disabled={uploading || disabled}
                accessibilityRole="button"
                accessibilityLabel="Choose profile photo from gallery"
              >
                <Ionicons name="images-outline" size={16} color={Palette.primary} />
                <Text style={styles.secondaryActionBtnText}>Gallery</Text>
              </TouchableOpacity>
            </View>

            {photoUri && !uploading && (
              <TouchableOpacity
                style={styles.removeBtn}
                onPress={handleRemove}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel="Remove profile photo"
              >
                <Ionicons name="trash-outline" size={14} color={Palette.dangerText} />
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
            <Ionicons name="alert-circle" size={15} color={Palette.dangerText} />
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
  labelRow: {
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
  card: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    padding: Spacing[3],
  },
  avatarSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
  },
  placeholderWrapper: {
    width: 80,
    height: 80,
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Palette.borderStrong,
    borderStyle: 'dashed',
    position: 'relative',
  },
  cameraIconBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: Palette.primary,
    width: 24,
    height: 24,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Palette.surface,
  },
  previewWrapper: {
    width: 80,
    height: 80,
    borderRadius: Radius.full,
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: Palette.primary,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: Radius.full,
  },
  overlayUploading: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlayText: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontSize: FontSize.xs,
    fontWeight: '700',
    marginTop: 2,
  },
  actionsContainer: {
    flex: 1,
    gap: Spacing[2],
  },
  buttonRow: {
    flexDirection: 'row',
    gap: Spacing[2],
    flexWrap: 'wrap',
  },
  actionBtn: {
    flex: 1,
    minWidth: 104,
    minHeight: TouchTarget.minHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing[1],
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.sm,
  },
  primaryActionBtn: {
    backgroundColor: Palette.primary,
  },
  primaryActionBtnText: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  secondaryActionBtn: {
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
  },
  secondaryActionBtnText: {
    fontFamily: FontFamily,
    color: Palette.primary,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  disabledBtn: {
    opacity: 0.6,
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[2],
    alignSelf: 'flex-start',
  },
  removeBtnText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.dangerText,
  },
  progressContainer: {
    marginTop: Spacing[3],
  },
  progressBarTrack: {
    height: 4,
    backgroundColor: Palette.border,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: Palette.primary,
  },
  progressText: {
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
