import React from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useAppSelector } from '@/store/hooks';

interface NeonButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}

export function NeonButton({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  className = '',
}: NeonButtonProps) {
  const hapticsEnabled = useAppSelector((s) => s.preferences.hapticsEnabled);

  const bgClass =
    variant === 'danger'
      ? 'bg-danger'
      : variant === 'secondary'
        ? 'border border-white/15 bg-elevated'
        : 'bg-primary';

  const handlePress = () => {
    if (disabled || loading) return;
    if (hapticsEnabled) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress();
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={disabled || loading}
      className={`flex-row items-center justify-center rounded-xl px-5 py-3.5 ${bgClass} ${
        disabled ? 'opacity-50' : 'active:opacity-85'
      } ${className}`}
    >
      {loading ? <ActivityIndicator size="small" color="#FFFFFF" className="mr-2" /> : null}
      <Text className="text-sm font-semibold text-white">{title}</Text>
    </Pressable>
  );
}
