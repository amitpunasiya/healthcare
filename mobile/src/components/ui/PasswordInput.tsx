import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Palette, TouchTarget } from '../../theme/tokens';
import { Input, InputProps, MobileInputRef } from './Input';

export type PasswordInputProps = Omit<InputProps, 'secureTextEntry' | 'rightAdornment'>;

export const PasswordInput = React.forwardRef<MobileInputRef, PasswordInputProps>((props, ref) => {
  const [visible, setVisible] = useState(false);

  return (
    <Input
      ref={ref}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      rightAdornment={
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={visible ? 'Hide password' : 'Show password'}
          accessibilityState={{ checked: visible }}
          onPress={() => setVisible((prev) => !prev)}
          style={styles.toggleBtn}
        >
          <Ionicons
            name={visible ? 'eye-off-outline' : 'eye-outline'}
            size={20}
            color={Palette.textMuted}
          />
        </TouchableOpacity>
      }
      {...props}
    />
  );
});

PasswordInput.displayName = 'PasswordInput';

const styles = StyleSheet.create({
  toggleBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
