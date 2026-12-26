import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FontFamily, FontSize, Palette, Spacing } from '../../theme/tokens';
import { Button } from './Button';
import { Modal } from './Modal';

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: 'primary' | 'danger';
  loading?: boolean;
  confirmDisabled?: boolean;
  children?: React.ReactNode;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmVariant = 'danger',
  loading = false,
  confirmDisabled = false,
  children,
}) => {
  return (
    <Modal
      open={open}
      onClose={loading ? () => {} : onClose}
      title={title}
      closeOnBackdrop={!loading}
      footer={
        <View style={styles.actions}>
          <Button
            title={cancelLabel}
            variant="secondary"
            onPress={onClose}
            disabled={loading}
            style={styles.btnFlex}
          />
          <Button
            title={confirmLabel}
            variant={confirmVariant}
            onPress={onConfirm}
            loading={loading}
            disabled={confirmDisabled}
            style={styles.btnFlex}
          />
        </View>
      }
    >
      <Text style={styles.message}>{message}</Text>
      {children ? <View style={styles.extra}>{children}</View> : null}
    </Modal>
  );
};

const styles = StyleSheet.create({
  message: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    color: Palette.textSecondary,
    lineHeight: 22,
  },
  extra: {
    marginTop: Spacing[4],
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing[3],
    width: '100%',
  },
  btnFlex: {
    flex: 1,
  },
});
