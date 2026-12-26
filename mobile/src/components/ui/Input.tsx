import React, { useState } from 'react';
import {
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';

export interface InputProps extends TextInputProps {
  label: string;
  error?: string;
  helperText?: string;
  required?: boolean;
  leftAdornment?: React.ReactNode;
  rightAdornment?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}

export type MobileInputRef = React.ComponentRef<typeof TextInput>;

export const Input = React.forwardRef<MobileInputRef, InputProps>(
  (
    {
      label,
      error,
      helperText,
      required = false,
      leftAdornment,
      rightAdornment,
      containerStyle,
      style,
      editable = true,
      onFocus,
      onBlur,
      ...rest
    },
    ref
  ) => {
    const [focused, setFocused] = useState(false);

    return (
      <View style={[styles.container, containerStyle]}>
        <Text style={styles.label}>
          {label}
          {required ? <Text style={styles.required}> *</Text> : null}
        </Text>

        <View
          style={[
            styles.inputWrap,
            focused && styles.inputWrapFocused,
            Boolean(error) && styles.inputWrapError,
            !editable && styles.inputWrapDisabled,
          ]}
        >
          {leftAdornment ? <View style={styles.leftAdornment}>{leftAdornment}</View> : null}
          <TextInput
            ref={ref}
            editable={editable}
            placeholderTextColor={Palette.textSubtle}
            accessibilityLabel={rest.accessibilityLabel || label}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            style={[styles.input, style]}
            {...rest}
          />
          {rightAdornment ? <View style={styles.rightAdornment}>{rightAdornment}</View> : null}
        </View>

        {error ? (
          <View style={styles.errorRow} accessibilityLiveRegion="polite">
            <Ionicons name="alert-circle-outline" size={14} color={Palette.dangerText} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : helperText ? (
          <Text style={styles.helperText}>{helperText}</Text>
        ) : null}
      </View>
    );
  }
);

Input.displayName = 'Input';

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: Spacing[1],
  },
  label: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.text,
  },
  required: {
    color: Palette.dangerText,
    fontWeight: '700',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TouchTarget.minHeight,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    borderRadius: Radius.sm,
    backgroundColor: Palette.surface,
    paddingHorizontal: Spacing[3],
  },
  inputWrapFocused: {
    borderWidth: 2,
    borderColor: Palette.primary,
  },
  inputWrapError: {
    borderWidth: 2,
    borderColor: Palette.danger,
  },
  inputWrapDisabled: {
    backgroundColor: Palette.surfaceSubtle,
  },
  leftAdornment: {
    marginRight: Spacing[2],
    alignItems: 'center',
    justifyContent: 'center',
  },
  rightAdornment: {
    marginLeft: Spacing[1],
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    minHeight: TouchTarget.minHeight,
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    color: Palette.text,
    paddingVertical: Spacing[2],
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
  },
  errorText: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.dangerText,
  },
  helperText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
});
