import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { MaterialIcons, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn, FadeInRight } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useFitness, CalibrationData } from '@/context/FitnessContext';

const STEPS = [
  {
    title: '정면 서기',
    desc: '팔을 자연스럽게 내리고 카메라를 정면으로 바라보세요.',
    icon: 'accessibility-new',
    measurement: '키 & 체형 비율',
    guideTip: '발을 어깨 너비로 벌리세요',
  },
  {
    title: '팔 벌리기',
    desc: '양팔을 어깨 높이로 수평하게 벌려주세요.',
    icon: 'open-with',
    measurement: '팔 길이 (Arm Span)',
    guideTip: '손바닥은 아래를 향하게',
  },
  {
    title: '깊은 스쿼트 (1회)',
    desc: '편안한 깊이까지 스쿼트를 하고 2초간 유지하세요.',
    icon: 'fitness-center',
    measurement: '스쿼트 깊이 ROM',
    guideTip: '발뒤꿈치를 바닥에 고정하세요',
  },
  {
    title: '깊은 스쿼트 (2회)',
    desc: '한 번 더 반복하세요. 자연스러운 폼으로 앉아주세요.',
    icon: 'fitness-center',
    measurement: '스쿼트 일관성 확인',
    guideTip: '첫 번째와 같은 깊이를 목표로',
  },
  {
    title: '오버헤드 리치',
    desc: '양팔을 머리 위로 끝까지 뻗어주세요.',
    icon: 'pan-tool',
    measurement: '어깨 가동범위',
    guideTip: '갈비뼈가 벌어지지 않게 코어 고정',
  },
];

export default function CalibrationScreen() {
  const insets = useSafeAreaInsets();
  const { profile, setProfile } = useFitness();
  const [currentStep, setCurrentStep] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);

  const progress = ((currentStep + 1) / STEPS.length) * 100;

  const handleCapture = async () => {
    setCapturing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    await new Promise(resolve => setTimeout(resolve, 1200));
    setCapturing(false);

    if (currentStep < STEPS.length - 1) {
      setCurrentStep(prev => prev + 1);
    } else {
      const targetSquatROM = 85 + Math.floor(Math.random() * 10);
      const calibration: CalibrationData = {
        height: 170 + Math.floor(Math.random() * 15),
        armSpan: 172 + Math.floor(Math.random() * 12),
        squatDepthAngle: 82 + Math.floor(Math.random() * 12),
        shoulderFlexion: 165 + Math.floor(Math.random() * 10),
        hipFlexion: 115 + Math.floor(Math.random() * 15),
        targetSquatROM,
        cameraDistance: 2.5,
        calibratedAt: new Date().toISOString(),
      };

      setProfile({
        name: profile?.name || '사용자',
        fitnessLevel: profile?.fitnessLevel || 'beginner',
        goals: profile?.goals || [],
        concerns: profile?.concerns || [],
        calibration,
        feedbackPreferences: profile?.feedbackPreferences || {},
        onboardingComplete: true,
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCompleted(true);
    }
  };

  if (completed) {
    const cal = profile?.calibration;
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <Animated.View entering={FadeIn.duration(500)} style={styles.completeContainer}>
          <View style={styles.completeIcon}>
            <MaterialIcons name="check-circle" size={64} color={Colors.formGood} />
          </View>
          <Text style={styles.completeTitle}>캘리브레이션 완료</Text>
          <Text style={styles.completeDesc}>
            체형과 가동범위를 분석했어요.{'\n'}맞춤 폼 기준이 자동 설정되었습니다.
          </Text>

          <View style={styles.resultCard}>
            <Text style={styles.resultTitle}>분석 결과</Text>
            <View style={styles.resultRow}>
              <Text style={styles.resultLabel}>스쿼트 목표 ROM</Text>
              <Text style={styles.resultValue}>{cal?.targetSquatROM || 90}°</Text>
            </View>
            <View style={styles.resultRow}>
              <Text style={styles.resultLabel}>어깨 가동범위</Text>
              <Text style={styles.resultValue}>{cal?.shoulderFlexion || 170}°</Text>
            </View>
            <View style={styles.resultRow}>
              <Text style={styles.resultLabel}>추정 키</Text>
              <Text style={styles.resultValue}>{cal?.height || 175}cm</Text>
            </View>
          </View>

          <Pressable
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace('/(tabs)');
              }
            }}
            style={({ pressed }) => [pressed && { opacity: 0.9 }]}
          >
            <LinearGradient colors={[Colors.primary, Colors.primaryDim]} style={styles.doneBtn}>
              <Text style={styles.doneBtnText}>시작하기</Text>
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
        <Text style={styles.topTitle}>1분 캘리브레이션</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.progressBar}>
        <Animated.View style={[styles.progressFill, { width: `${progress}%` }]} />
      </View>

      <View style={styles.content}>
        <Animated.View key={currentStep} entering={FadeInRight.duration(300)} style={styles.stepContent}>
          <Text style={styles.stepCount}>{currentStep + 1} / {STEPS.length}</Text>

          <View style={styles.cameraPlaceholder}>
            <View style={styles.cameraCircle}>
              <MaterialIcons name={step.icon as any} size={56} color={Colors.primary} />
            </View>
            <Text style={styles.cameraLabel}>전신이 보이도록 카메라를 설정하세요</Text>
            {capturing && (
              <View style={styles.capturingOverlay}>
                <Text style={styles.capturingText}>측정 중...</Text>
              </View>
            )}
          </View>

          <Text style={styles.stepTitle}>{step.title}</Text>
          <Text style={styles.stepDesc}>{step.desc}</Text>

          <View style={styles.tipRow}>
            <MaterialIcons name="lightbulb" size={16} color={Colors.accent} />
            <Text style={styles.tipText}>{step.guideTip}</Text>
          </View>

          <View style={styles.measureBadge}>
            <MaterialIcons name="straighten" size={16} color={Colors.info} />
            <Text style={styles.measureText}>측정: {step.measurement}</Text>
          </View>
        </Animated.View>

        <View style={[styles.bottomActions, { paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 34 : 16) }]}>
          <Pressable
            onPress={handleCapture}
            disabled={capturing}
            style={({ pressed }) => [pressed && !capturing && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
          >
            <LinearGradient
              colors={capturing ? [Colors.bgCard, Colors.bgCard] : [Colors.primary, Colors.primaryDim]}
              style={styles.nextBtn}
            >
              {capturing ? (
                <Text style={[styles.nextBtnText, { color: Colors.textTertiary }]}>측정 중...</Text>
              ) : (
                <>
                  <Text style={styles.nextBtnText}>
                    {currentStep < STEPS.length - 1 ? '측정 & 다음' : '완료'}
                  </Text>
                  <MaterialIcons
                    name={currentStep < STEPS.length - 1 ? 'arrow-forward' : 'check'}
                    size={22}
                    color={Colors.textInverse}
                  />
                </>
              )}
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 8,
  },
  closeBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.bgCard,
    alignItems: 'center', justifyContent: 'center',
  },
  topTitle: { fontSize: 16, fontWeight: '600' as const, color: Colors.textPrimary },
  progressBar: { height: 3, backgroundColor: Colors.bgCard, marginHorizontal: 20, borderRadius: 2, marginTop: 8 },
  progressFill: { height: '100%', backgroundColor: Colors.primary, borderRadius: 2 },
  content: { flex: 1, justifyContent: 'space-between' },
  stepContent: { flex: 1, paddingHorizontal: 20, paddingTop: 20, alignItems: 'center' },
  stepCount: { fontSize: 13, color: Colors.textTertiary, fontWeight: '500' as const, marginBottom: 16 },
  cameraPlaceholder: {
    aspectRatio: 3 / 4, maxHeight: 280, backgroundColor: Colors.bgCard, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center', alignSelf: 'center', width: '100%',
    marginBottom: 20, borderWidth: 2, borderColor: Colors.border, borderStyle: 'dashed',
    position: 'relative',
  },
  cameraCircle: {
    width: 100, height: 100, borderRadius: 50, backgroundColor: `${Colors.primary}12`,
    alignItems: 'center', justifyContent: 'center', marginBottom: 12,
  },
  cameraLabel: { fontSize: 13, color: Colors.textTertiary },
  capturingOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,229,204,0.08)', borderRadius: 20,
    alignItems: 'center', justifyContent: 'center',
  },
  capturingText: { fontSize: 18, fontWeight: '700' as const, color: Colors.primary },
  stepTitle: { fontSize: 22, fontWeight: '700' as const, color: Colors.textPrimary, textAlign: 'center' },
  stepDesc: { fontSize: 15, color: Colors.textSecondary, textAlign: 'center', marginTop: 8, lineHeight: 22 },
  tipRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14,
    backgroundColor: `${Colors.accent}10`, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10,
  },
  tipText: { fontSize: 13, color: Colors.accent, fontWeight: '500' as const },
  measureBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10,
    backgroundColor: `${Colors.info}12`, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10,
  },
  measureText: { fontSize: 13, color: Colors.info, fontWeight: '500' as const },
  bottomActions: { paddingHorizontal: 20, paddingTop: 12 },
  nextBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 16, borderRadius: 14, gap: 8,
  },
  nextBtnText: { fontSize: 17, fontWeight: '700' as const, color: Colors.textInverse },
  completeContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  completeIcon: { marginBottom: 16 },
  completeTitle: { fontSize: 24, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 8 },
  completeDesc: { fontSize: 15, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22, marginBottom: 24 },
  resultCard: {
    backgroundColor: Colors.bgCard, borderRadius: 16, padding: 18, width: '100%',
    borderWidth: 1, borderColor: Colors.border, marginBottom: 28, gap: 12,
  },
  resultTitle: { fontSize: 15, fontWeight: '600' as const, color: Colors.textSecondary },
  resultRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  resultLabel: { fontSize: 14, color: Colors.textSecondary },
  resultValue: { fontSize: 18, fontWeight: '700' as const, color: Colors.primary },
  doneBtn: { paddingVertical: 16, paddingHorizontal: 48, borderRadius: 14 },
  doneBtnText: { fontSize: 17, fontWeight: '700' as const, color: Colors.textInverse, textAlign: 'center' },
});
