import React, { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
  withDelay,
  FadeIn,
  FadeOut,
} from 'react-native-reanimated';
import { Colors } from '@/constants/colors';

interface FormFeedbackBannerProps {
  message: string;
  severity: 'good' | 'warning' | 'danger';
  visible: boolean;
}

export function FormFeedbackBanner({ message, severity, visible }: FormFeedbackBannerProps) {
  const scale = useSharedValue(1);

  useEffect(() => {
    if (visible) {
      scale.value = withSequence(
        withTiming(1.04, { duration: 120 }),
        withTiming(1, { duration: 120 }),
      );
    }
  }, [visible, message]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  if (!visible) return null;

  const config = {
    good: { color: Colors.formGood, bg: `${Colors.formGood}18`, icon: 'check-circle' },
    warning: { color: Colors.formWarning, bg: `${Colors.formWarning}18`, icon: 'warning' },
    danger: { color: Colors.formDanger, bg: `${Colors.formDanger}18`, icon: 'error' },
  }[severity];

  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(150)}
      style={[styles.banner, { backgroundColor: config.bg, borderColor: `${config.color}30` }, animatedStyle]}
    >
      <MaterialIcons name={config.icon as any} size={22} color={config.color} />
      <Text style={[styles.text, { color: config.color }]}>{message}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  text: {
    fontSize: 15,
    fontWeight: '600' as const,
    flex: 1,
  },
});
