import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontFamily, FontSize, Palette, Radius, Shadow, Spacing, TouchTarget } from '../../theme/tokens';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastInput {
  type?: ToastType;
  title?: string;
  message: string;
  durationMs?: number;
}

interface ToastItem extends Required<Pick<ToastInput, 'type' | 'message'>> {
  id: string;
  title?: string;
}

interface ToastContextValue {
  showToast: (input: ToastInput) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const TYPE_META: Record<ToastType, { border: string; color: string; icon: keyof typeof Ionicons.glyphMap }> = {
  success: { border: Palette.success, color: Palette.success, icon: 'checkmark-circle-outline' },
  error: { border: Palette.danger, color: Palette.danger, icon: 'alert-circle-outline' },
  warning: { border: Palette.warning, color: Palette.warning, icon: 'warning-outline' },
  info: { border: Palette.info, color: Palette.info, icon: 'information-circle-outline' },
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const insets = useSafeAreaInsets();
  const timersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const dismiss = useCallback((id: string) => {
    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id]);
      delete timersRef.current[id];
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    ({ type = 'info', title, message, durationMs = 4000 }: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-2), { id, type, title, message }]);
      if (durationMs > 0) {
        timersRef.current[id] = setTimeout(() => dismiss(id), durationMs);
      }
    },
    [dismiss]
  );

  const value: ToastContextValue = {
    showToast,
    success: (message, title) => showToast({ type: 'success', message, title }),
    error: (message, title) => showToast({ type: 'error', message, title }),
    warning: (message, title) => showToast({ type: 'warning', message, title }),
    info: (message, title) => showToast({ type: 'info', message, title }),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <View
        pointerEvents="box-none"
        style={[styles.region, { top: Math.max(insets.top + Spacing[2], Spacing[4]) }]}
      >
        {toasts.map((item) => {
          const meta = TYPE_META[item.type];
          return (
            <View
              key={item.id}
              accessibilityLiveRegion="polite"
              style={[styles.toast, { borderLeftColor: meta.border }]}
            >
              <Ionicons name={meta.icon} size={20} color={meta.color} style={styles.icon} />
              <View style={styles.body}>
                {item.title ? <Text style={styles.title}>{item.title}</Text> : null}
                <Text style={styles.message}>{item.message}</Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Dismiss notification"
                onPress={() => dismiss(item.id)}
                style={styles.closeBtn}
              >
                <Ionicons name="close" size={18} color={Palette.textMuted} />
              </TouchableOpacity>
            </View>
          );
        })}
      </View>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}

const styles = StyleSheet.create({
  region: {
    position: 'absolute',
    left: Spacing[4],
    right: Spacing[4],
    zIndex: 3000,
    gap: Spacing[2],
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderLeftWidth: 4,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
    gap: Spacing[2],
    ...Shadow.md,
  },
  icon: {
    marginTop: 2,
  },
  body: {
    flex: 1,
  },
  title: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  message: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textSecondary,
  },
  closeBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
