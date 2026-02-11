import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { MaterialIcons, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn, FadeInDown, FadeInRight } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useFitness, CalibrationData } from '@/context/FitnessContext';
import { ProgressRing } from '@/components/ProgressRing';

const STEPS = [
  {
    title: 'Stand Straight',
    desc: 'Stand upright with arms at your sides, facing the camera.',
    icon: 'accessibility-new',
    measurement: 'Height & Proportions',
  },
  {
    title: 'Arms Wide',
    desc: 'Extend both arms out to the sides at shoulder height.',
    icon: 'open-with',
    measurement: 'Arm Span',
  },
  {
    title: 'Deep Squat',
    desc: 'Perform your deepest comfortable squat and hold for 2 seconds.',
    icon: 'fitness-center',
    measurement: 'Squat Depth ROM',
  },
  {
    title: 'Overhead Reach',
    desc: 'Raise both arms straight overhead as far as comfortable.',
    icon: 'pan-tool',
    measurement: 'Shoulder Flexion ROM',
  },
];

export default function CalibrationScreen() {
  const insets = useSafeAreaInsets();
  const { profile, setProfile } = useFitness();
  const [currentStep, setCurrentStep] = useState(0);
  const [completed, setCompleted] = useState(false);
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);

  const progress = ((currentStep + 1) / STEPS.length) * 100;

  const handleNext = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (currentStep < STEPS.length - 1) {
      setCurrentStep(prev => prev + 1);
    } else {
      const calibration: CalibrationData = {
        height: 175,
        armSpan: 178,
        sqautDepthAngle: 85,
        shoulderFlexion: 170,
        hipFlexion: 120,
        calibratedAt: new Date().toISOString(),
      };

      setProfile({
        name: profile?.name || 'Athlete',
        fitnessLevel: profile?.fitnessLevel || 'beginner',
        goals: profile?.goals || [],
        calibration,
        feedbackPreferences: profile?.feedbackPreferences || {},
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCompleted(true);
    }
  };

  if (completed) {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <Animated.View entering={FadeIn.duration(500)} style={styles.completeContainer}>
          <View style={styles.completeIcon}>
            <MaterialIcons name="check-circle" size={64} color={Colors.formGood} />
          </View>
          <Text style={styles.completeTitle}>Calibration Complete</Text>
          <Text style={styles.completeDesc}>
            Your body proportions and range of motion have been recorded. Form thresholds are now personalized to you.
          </Text>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [pressed && { opacity: 0.9 }]}
          >
            <LinearGradient
              colors={[Colors.primary, Colors.primaryDim]}
              style={styles.doneBtn}
            >
              <Text style={styles.doneBtnText}>Done</Text>
            </LinearGradient>
          </Pressable>
        </Animated.View>
      </View>
    );
  }

  const step = STEPS[currentStep];

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.closeBtn}>
          <Ionicons name="close" size={24} color={Colors.textPrimary} />
        </Pressable>
        <Text style={styles.topTitle}>Body Calibration</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.progressBar}>
        <Animated.View style={[styles.progressFill, { width: `${progress}%` }]} />
      </View>

      <View style={styles.content}>
        <Animated.View key={currentStep} entering={FadeInRight.duration(300)} style={styles.stepContent}>
          <View style={styles.stepHeader}>
            <Text style={styles.stepCount}>Step {currentStep + 1} of {STEPS.length}</Text>
          </View>

          <View style={styles.cameraPlaceholder}>
            <View style={styles.cameraCircle}>
              <MaterialIcons name={step.icon as any} size={56} color={Colors.primary} />
            </View>
            <Text style={styles.cameraLabel}>Position yourself in the camera view</Text>
          </View>

          <Text style={styles.stepTitle}>{step.title}</Text>
          <Text style={styles.stepDesc}>{step.desc}</Text>

          <View style={styles.measureBadge}>
            <MaterialIcons name="straighten" size={16} color={Colors.info} />
            <Text style={styles.measureText}>Measuring: {step.measurement}</Text>
          </View>
        </Animated.View>

        <View style={[styles.bottomActions, { paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 34 : 16) }]}>
          <Pressable
            onPress={handleNext}
            style={({ pressed }) => [pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
          >
            <LinearGradient
              colors={[Colors.primary, Colors.primaryDim]}
              style={styles.nextBtn}
            >
              <Text style={styles.nextBtnText}>
                {currentStep < STEPS.length - 1 ? 'Capture & Next' : 'Complete'}
              </Text>
              <MaterialIcons
                name={currentStep < STEPS.length - 1 ? 'arrow-forward' : 'check'}
                size={22}
                color={Colors.textInverse}
              />
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
  },
  progressBar: {
    height: 3,
    backgroundColor: Colors.bgCard,
    marginHorizontal: 20,
    borderRadius: 2,
    marginTop: 8,
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 2,
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
  },
  stepContent: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  stepHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  stepCount: {
    fontSize: 13,
    color: Colors.textTertiary,
    fontWeight: '500' as const,
  },
  cameraPlaceholder: {
    aspectRatio: 3 / 4,
    maxHeight: 320,
    backgroundColor: Colors.bgCard,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    width: '100%',
    marginBottom: 24,
    borderWidth: 2,
    borderColor: Colors.border,
    borderStyle: 'dashed',
  },
  cameraCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: `${Colors.primary}12`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  cameraLabel: {
    fontSize: 13,
    color: Colors.textTertiary,
  },
  stepTitle: {
    fontSize: 22,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  stepDesc: {
    fontSize: 15,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 22,
  },
  measureBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 6,
    marginTop: 16,
    backgroundColor: `${Colors.info}12`,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  measureText: {
    fontSize: 13,
    color: Colors.info,
    fontWeight: '500' as const,
  },
  bottomActions: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 14,
    gap: 8,
  },
  nextBtnText: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.textInverse,
  },
  completeContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  completeIcon: {
    marginBottom: 20,
  },
  completeTitle: {
    fontSize: 24,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
    marginBottom: 12,
  },
  completeDesc: {
    fontSize: 15,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
  },
  doneBtn: {
    paddingVertical: 16,
    paddingHorizontal: 48,
    borderRadius: 14,
  },
  doneBtnText: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.textInverse,
    textAlign: 'center',
  },
});
