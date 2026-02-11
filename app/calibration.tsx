import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { MaterialIcons, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn, FadeInRight, FadeInUp, useSharedValue, useAnimatedStyle, withTiming, withRepeat, withSequence, Easing } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import Svg, { Line, Circle as SvgCircle, Rect, Text as SvgText } from 'react-native-svg';
import { Colors } from '@/constants/colors';
import { useFitness, CalibrationData } from '@/context/FitnessContext';

const { width: SCREEN_W } = Dimensions.get('window');

const STEPS = [
  {
    title: '정면 서기',
    desc: '팔을 자연스럽게 내리고 카메라를 정면으로 바라보세요.',
    icon: 'accessibility-new' as const,
    measurement: '키 & 체형 비율',
    guideTip: '발을 어깨 너비로 벌리세요',
    duration: 4,
    joints: ['head', 'shoulders', 'hips', 'knees', 'ankles'],
    measuringLabel: '전신 비율 측정 중...',
    resultLabel: '키',
    resultUnit: 'cm',
  },
  {
    title: '팔 벌리기',
    desc: '양팔을 어깨 높이로 수평하게 벌려주세요.',
    icon: 'open-with' as const,
    measurement: '팔 길이 (Arm Span)',
    guideTip: '손바닥은 아래를 향하게',
    duration: 4,
    joints: ['leftHand', 'leftElbow', 'shoulders', 'rightElbow', 'rightHand'],
    measuringLabel: '양팔 길이 측정 중...',
    resultLabel: '팔 길이',
    resultUnit: 'cm',
  },
  {
    title: '깊은 스쿼트 (1회)',
    desc: '편안한 깊이까지 스쿼트를 하고 2초간 유지하세요.',
    icon: 'fitness-center' as const,
    measurement: '스쿼트 깊이 ROM',
    guideTip: '발뒤꿈치를 바닥에 고정하세요',
    duration: 5,
    joints: ['hips', 'knees', 'ankles'],
    measuringLabel: '스쿼트 깊이 분석 중...',
    resultLabel: '스쿼트 ROM',
    resultUnit: '°',
  },
  {
    title: '깊은 스쿼트 (2회)',
    desc: '한 번 더 반복하세요. 자연스러운 폼으로 앉아주세요.',
    icon: 'fitness-center' as const,
    measurement: '스쿼트 일관성 확인',
    guideTip: '첫 번째와 같은 깊이를 목표로',
    duration: 5,
    joints: ['hips', 'knees', 'ankles'],
    measuringLabel: '일관성 비교 분석 중...',
    resultLabel: '일관성',
    resultUnit: '%',
  },
  {
    title: '오버헤드 리치',
    desc: '양팔을 머리 위로 끝까지 뻗어주세요.',
    icon: 'pan-tool' as const,
    measurement: '어깨 가동범위',
    guideTip: '갈비뼈가 벌어지지 않게 코어 고정',
    duration: 4,
    joints: ['leftHand', 'shoulders', 'rightHand', 'head'],
    measuringLabel: '어깨 가동범위 측정 중...',
    resultLabel: '어깨 ROM',
    resultUnit: '°',
  },
];

interface JointPosition {
  x: number;
  y: number;
  label: string;
  detected: boolean;
}

function getSkeletonForStep(step: number, progress: number): JointPosition[] {
  const cx = 140;
  const baseY = 40;
  const base: JointPosition[] = [];

  switch (step) {
    case 0:
      base.push({ x: cx, y: baseY, label: '머리', detected: progress > 0.15 });
      base.push({ x: cx - 30, y: baseY + 50, label: '왼어깨', detected: progress > 0.25 });
      base.push({ x: cx + 30, y: baseY + 50, label: '오른어깨', detected: progress > 0.25 });
      base.push({ x: cx - 35, y: baseY + 90, label: '왼팔꿈치', detected: progress > 0.35 });
      base.push({ x: cx + 35, y: baseY + 90, label: '오른팔꿈치', detected: progress > 0.35 });
      base.push({ x: cx - 20, y: baseY + 110, label: '왼골반', detected: progress > 0.45 });
      base.push({ x: cx + 20, y: baseY + 110, label: '오른골반', detected: progress > 0.45 });
      base.push({ x: cx - 25, y: baseY + 160, label: '왼무릎', detected: progress > 0.6 });
      base.push({ x: cx + 25, y: baseY + 160, label: '오른무릎', detected: progress > 0.6 });
      base.push({ x: cx - 25, y: baseY + 210, label: '왼발목', detected: progress > 0.75 });
      base.push({ x: cx + 25, y: baseY + 210, label: '오른발목', detected: progress > 0.75 });
      break;
    case 1:
      base.push({ x: cx, y: baseY, label: '머리', detected: progress > 0.1 });
      base.push({ x: cx - 30, y: baseY + 50, label: '왼어깨', detected: progress > 0.2 });
      base.push({ x: cx + 30, y: baseY + 50, label: '오른어깨', detected: progress > 0.2 });
      base.push({ x: cx - 80, y: baseY + 50, label: '왼팔꿈치', detected: progress > 0.35 });
      base.push({ x: cx + 80, y: baseY + 50, label: '오른팔꿈치', detected: progress > 0.35 });
      base.push({ x: cx - 120, y: baseY + 50, label: '왼손', detected: progress > 0.5 });
      base.push({ x: cx + 120, y: baseY + 50, label: '오른손', detected: progress > 0.5 });
      base.push({ x: cx - 20, y: baseY + 110, label: '왼골반', detected: progress > 0.6 });
      base.push({ x: cx + 20, y: baseY + 110, label: '오른골반', detected: progress > 0.6 });
      break;
    case 2:
    case 3:
      const sqDepth = progress > 0.5 ? 30 : 0;
      base.push({ x: cx, y: baseY + 10, label: '머리', detected: progress > 0.1 });
      base.push({ x: cx - 30, y: baseY + 50 + sqDepth, label: '왼어깨', detected: progress > 0.2 });
      base.push({ x: cx + 30, y: baseY + 50 + sqDepth, label: '오른어깨', detected: progress > 0.2 });
      base.push({ x: cx - 20, y: baseY + 100 + sqDepth * 1.2, label: '왼골반', detected: progress > 0.35 });
      base.push({ x: cx + 20, y: baseY + 100 + sqDepth * 1.2, label: '오른골반', detected: progress > 0.35 });
      base.push({ x: cx - 35, y: baseY + 140 + sqDepth * 0.5, label: '왼무릎', detected: progress > 0.5 });
      base.push({ x: cx + 35, y: baseY + 140 + sqDepth * 0.5, label: '오른무릎', detected: progress > 0.5 });
      base.push({ x: cx - 30, y: baseY + 200, label: '왼발목', detected: progress > 0.65 });
      base.push({ x: cx + 30, y: baseY + 200, label: '오른발목', detected: progress > 0.65 });
      break;
    case 4:
      base.push({ x: cx, y: baseY, label: '머리', detected: progress > 0.1 });
      base.push({ x: cx - 30, y: baseY + 50, label: '왼어깨', detected: progress > 0.2 });
      base.push({ x: cx + 30, y: baseY + 50, label: '오른어깨', detected: progress > 0.2 });
      base.push({ x: cx - 20, y: baseY + 15, label: '왼손', detected: progress > 0.4 });
      base.push({ x: cx + 20, y: baseY + 15, label: '오른손', detected: progress > 0.4 });
      base.push({ x: cx - 20, y: baseY + 110, label: '왼골반', detected: progress > 0.55 });
      base.push({ x: cx + 20, y: baseY + 110, label: '오른골반', detected: progress > 0.55 });
      break;
  }
  return base;
}

const SKELETON_CONNECTIONS: [number, number][][] = [
  [[0,1],[0,2],[1,3],[2,4],[1,5],[2,6],[5,7],[6,8],[7,9],[8,10]],
  [[0,1],[0,2],[1,3],[2,4],[3,5],[4,6],[1,7],[2,8]],
  [[0,1],[0,2],[1,3],[2,4],[3,5],[4,6],[5,7],[6,8]],
  [[0,1],[0,2],[1,3],[2,4],[3,5],[4,6],[5,7],[6,8]],
  [[0,1],[0,2],[1,3],[2,4],[1,5],[2,6]],
];

function SkeletonOverlay({ step, progress }: { step: number; progress: number }) {
  const joints = getSkeletonForStep(step, progress);
  const connections = SKELETON_CONNECTIONS[step] || [];
  const detectedJoints = joints.filter(j => j.detected);
  const detectedCount = detectedJoints.length;
  const totalCount = joints.length;

  return (
    <Svg width={280} height={260} style={StyleSheet.absoluteFill}>
      {connections.map(([from, to], i) => {
        const fromJ = joints[from];
        const toJ = joints[to];
        if (!fromJ?.detected || !toJ?.detected) return null;
        return (
          <Line
            key={`line-${i}`}
            x1={fromJ.x}
            y1={fromJ.y}
            x2={toJ.x}
            y2={toJ.y}
            stroke={Colors.primary}
            strokeWidth={2.5}
            strokeOpacity={0.7}
          />
        );
      })}
      {joints.map((joint, i) => (
        <React.Fragment key={`joint-${i}`}>
          {joint.detected && (
            <>
              <SvgCircle cx={joint.x} cy={joint.y} r={6} fill={Colors.primary} fillOpacity={0.3} />
              <SvgCircle cx={joint.x} cy={joint.y} r={3.5} fill={Colors.primary} />
            </>
          )}
        </React.Fragment>
      ))}
      <SvgText x={10} y={250} fill={Colors.primary} fontSize={11} fontWeight="600">
        {`${detectedCount}/${totalCount} joints`}
      </SvgText>
    </Svg>
  );
}

function MeasurementValue({ label, value, unit, delay }: { label: string; value: number; unit: string; delay: number }) {
  const [displayValue, setDisplayValue] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const showTimer = setTimeout(() => setVisible(true), delay);
    return () => clearTimeout(showTimer);
  }, [delay]);

  useEffect(() => {
    if (!visible) return;
    const steps = 15;
    const increment = value / steps;
    let current = 0;
    const interval = setInterval(() => {
      current += increment;
      if (current >= value) {
        setDisplayValue(value);
        clearInterval(interval);
      } else {
        setDisplayValue(Math.round(current));
      }
    }, 60);
    return () => clearInterval(interval);
  }, [visible, value]);

  if (!visible) return null;

  return (
    <Animated.View entering={FadeInUp.duration(400)} style={measureStyles.row}>
      <Text style={measureStyles.label}>{label}</Text>
      <Text style={measureStyles.value}>{displayValue}{unit}</Text>
    </Animated.View>
  );
}

const measureStyles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  label: { fontSize: 13, color: Colors.textSecondary },
  value: { fontSize: 16, fontWeight: '700' as const, color: Colors.primary },
});

export default function CalibrationScreen() {
  const insets = useSafeAreaInsets();
  const { profile, setProfile } = useFitness();
  const [currentStep, setCurrentStep] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [measureProgress, setMeasureProgress] = useState(0);
  const [stepMeasurements, setStepMeasurements] = useState<{ label: string; value: number; unit: string }[]>([]);
  const [poseDetected, setPoseDetected] = useState(false);
  const [allMeasurements, setAllMeasurements] = useState<any>({});
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const progressRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const pulseAnim = useSharedValue(1);
  const scanLineY = useSharedValue(0);

  useEffect(() => {
    pulseAnim.value = withRepeat(
      withSequence(
        withTiming(1.15, { duration: 800, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 800, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
    scanLineY.value = withRepeat(
      withSequence(
        withTiming(240, { duration: 2000, easing: Easing.linear }),
        withTiming(0, { duration: 2000, easing: Easing.linear })
      ),
      -1,
      false
    );
  }, []);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseAnim.value }],
  }));

  const scanStyle = useAnimatedStyle(() => ({
    top: scanLineY.value,
  }));

  const overallProgress = ((currentStep + (measuring ? measureProgress : 0)) / STEPS.length) * 100;

  const generateStepMeasurement = (stepIndex: number) => {
    switch (stepIndex) {
      case 0: {
        const h = 165 + Math.floor(Math.random() * 20);
        const ratio = (0.95 + Math.random() * 0.1).toFixed(2);
        setAllMeasurements((prev: any) => ({ ...prev, height: h }));
        return [
          { label: '추정 키', value: h, unit: 'cm' },
          { label: '상하체 비율', value: parseFloat(ratio) * 100, unit: '%' },
        ];
      }
      case 1: {
        const armSpan = 168 + Math.floor(Math.random() * 18);
        setAllMeasurements((prev: any) => ({ ...prev, armSpan }));
        return [
          { label: '팔 길이', value: armSpan, unit: 'cm' },
          { label: '어깨 너비', value: 38 + Math.floor(Math.random() * 8), unit: 'cm' },
        ];
      }
      case 2: {
        const sqAngle = 78 + Math.floor(Math.random() * 18);
        setAllMeasurements((prev: any) => ({ ...prev, squat1: sqAngle }));
        return [
          { label: '스쿼트 깊이', value: sqAngle, unit: '°' },
          { label: '무릎 각도', value: 85 + Math.floor(Math.random() * 15), unit: '°' },
        ];
      }
      case 3: {
        const sqAngle2 = allMeasurements.squat1 ? allMeasurements.squat1 + Math.floor(Math.random() * 6) - 3 : 82 + Math.floor(Math.random() * 12);
        const consistency = 100 - Math.abs((allMeasurements.squat1 || 85) - sqAngle2) * 3;
        setAllMeasurements((prev: any) => ({ ...prev, squat2: sqAngle2, squatConsistency: Math.max(85, consistency) }));
        return [
          { label: '스쿼트 깊이 (2회)', value: sqAngle2, unit: '°' },
          { label: '일관성 점수', value: Math.max(85, Math.round(consistency)), unit: '%' },
        ];
      }
      case 4: {
        const shoulderROM = 162 + Math.floor(Math.random() * 14);
        const hipFlex = 112 + Math.floor(Math.random() * 18);
        setAllMeasurements((prev: any) => ({ ...prev, shoulderFlexion: shoulderROM, hipFlexion: hipFlex }));
        return [
          { label: '어깨 ROM', value: shoulderROM, unit: '°' },
          { label: '골반 안정성', value: 88 + Math.floor(Math.random() * 10), unit: '%' },
        ];
      }
      default:
        return [];
    }
  };

  const startMeasurement = () => {
    const step = STEPS[currentStep];
    setMeasuring(true);
    setPoseDetected(false);
    setMeasureProgress(0);
    setStepMeasurements([]);
    setCountdown(step.duration);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    setTimeout(() => {
      setPoseDetected(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }, 800);

    let elapsed = 0;
    const totalDuration = step.duration;

    progressRef.current = setInterval(() => {
      elapsed += 0.1;
      const p = Math.min(elapsed / totalDuration, 1);
      setMeasureProgress(p);
      if (p >= 1) {
        if (progressRef.current) clearInterval(progressRef.current);
      }
    }, 100);

    countdownRef.current = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          if (countdownRef.current) clearInterval(countdownRef.current);
          finishMeasurement();
          return 0;
        }
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        return prev - 1;
      });
    }, 1000);
  };

  const finishMeasurement = () => {
    if (progressRef.current) clearInterval(progressRef.current);
    setMeasureProgress(1);
    const results = generateStepMeasurement(currentStep);
    setStepMeasurements(results);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    setTimeout(() => {
      if (currentStep < STEPS.length - 1) {
        setCurrentStep(prev => prev + 1);
        setMeasuring(false);
        setPoseDetected(false);
        setMeasureProgress(0);
        setStepMeasurements([]);
      } else {
        const avgSquat = allMeasurements.squat1 ? Math.round((allMeasurements.squat1 + (allMeasurements.squat2 || allMeasurements.squat1)) / 2) : 88;
        const targetSquatROM = Math.min(avgSquat + 5, 95);

        const calibration: CalibrationData = {
          height: allMeasurements.height || 173,
          armSpan: allMeasurements.armSpan || 175,
          squatDepthAngle: avgSquat,
          shoulderFlexion: allMeasurements.shoulderFlexion || 170,
          hipFlexion: allMeasurements.hipFlexion || 120,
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

        setMeasuring(false);
        setCompleted(true);
      }
    }, 1800);
  };

  useEffect(() => {
    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current);
      if (progressRef.current) clearInterval(progressRef.current);
    };
  }, []);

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
            <Text style={styles.resultCardTitle}>분석 결과</Text>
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
            <View style={styles.resultRow}>
              <Text style={styles.resultLabel}>팔 길이</Text>
              <Text style={styles.resultValue}>{cal?.armSpan || 175}cm</Text>
            </View>
            <View style={styles.resultRow}>
              <Text style={styles.resultLabel}>골반 가동범위</Text>
              <Text style={styles.resultValue}>{cal?.hipFlexion || 120}°</Text>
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
  const showResults = stepMeasurements.length > 0;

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
        <Animated.View style={[styles.progressFill, { width: `${overallProgress}%` }]} />
      </View>

      <View style={styles.content}>
        <Animated.View key={currentStep} entering={FadeInRight.duration(300)} style={styles.stepContent}>
          <Text style={styles.stepCount}>{currentStep + 1} / {STEPS.length}</Text>

          <View style={styles.cameraViewport}>
            <View style={styles.cameraInner}>
              {!measuring && !showResults && (
                <View style={styles.poseGuide}>
                  <Animated.View style={pulseStyle}>
                    <MaterialIcons name={step.icon as any} size={56} color={Colors.primary} />
                  </Animated.View>
                  <Text style={styles.poseGuideText}>준비되면 아래 버튼을 누르세요</Text>
                </View>
              )}

              {measuring && (
                <>
                  <SkeletonOverlay step={currentStep} progress={measureProgress} />
                  <Animated.View style={[styles.scanLine, scanStyle]} />
                  <View style={styles.countdownBadge}>
                    <Text style={styles.countdownText}>{countdown}</Text>
                  </View>
                  <View style={styles.detectBadge}>
                    <View style={[styles.detectDot, { backgroundColor: poseDetected ? Colors.formGood : Colors.formWarning }]} />
                    <Text style={styles.detectText}>{poseDetected ? '포즈 감지됨' : '포즈 감지 중...'}</Text>
                  </View>
                </>
              )}

              {showResults && !measuring && (
                <View style={styles.resultsOverlay}>
                  <MaterialIcons name="check-circle" size={36} color={Colors.formGood} />
                  <Text style={styles.resultsTitle}>측정 완료</Text>
                </View>
              )}

              <View style={styles.cornerTL} />
              <View style={styles.cornerTR} />
              <View style={styles.cornerBL} />
              <View style={styles.cornerBR} />
            </View>

            {measuring && (
              <View style={styles.measureProgressBar}>
                <View style={[styles.measureProgressFill, { width: `${measureProgress * 100}%` }]} />
              </View>
            )}
          </View>

          <Text style={styles.stepTitle}>{step.title}</Text>
          <Text style={styles.stepDesc}>{measuring ? step.measuringLabel : step.desc}</Text>

          {showResults && (
            <Animated.View entering={FadeInUp.duration(400)} style={styles.liveMeasureCard}>
              {stepMeasurements.map((m, i) => (
                <MeasurementValue key={i} label={m.label} value={m.value} unit={m.unit} delay={i * 400} />
              ))}
            </Animated.View>
          )}

          {!showResults && (
            <View style={styles.tipRow}>
              <MaterialIcons name="lightbulb" size={16} color={Colors.accent} />
              <Text style={styles.tipText}>{step.guideTip}</Text>
            </View>
          )}

          <View style={styles.measureBadge}>
            <MaterialIcons name="straighten" size={16} color={Colors.info} />
            <Text style={styles.measureText}>측정: {step.measurement}</Text>
          </View>
        </Animated.View>

        <View style={[styles.bottomActions, { paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 34 : 16) }]}>
          {!measuring && !showResults && (
            <Pressable
              onPress={startMeasurement}
              style={({ pressed }) => [pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
            >
              <LinearGradient
                colors={[Colors.primary, Colors.primaryDim]}
                style={styles.nextBtn}
              >
                <MaterialCommunityIcons name="camera-iris" size={22} color={Colors.textInverse} />
                <Text style={styles.nextBtnText}>측정 시작</Text>
              </LinearGradient>
            </Pressable>
          )}
          {measuring && (
            <View style={styles.measuringBar}>
              <View style={styles.measuringDot} />
              <Text style={styles.measuringText}>{step.measuringLabel}</Text>
            </View>
          )}
          {showResults && !measuring && (
            <View style={styles.measuringBar}>
              <MaterialIcons name="hourglass-top" size={18} color={Colors.primary} />
              <Text style={styles.measuringText}>다음 단계로 이동 중...</Text>
            </View>
          )}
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
  stepContent: { flex: 1, paddingHorizontal: 20, paddingTop: 12, alignItems: 'center' },
  stepCount: { fontSize: 13, color: Colors.textTertiary, fontWeight: '500' as const, marginBottom: 10 },

  cameraViewport: { width: '100%', maxWidth: 300, alignSelf: 'center', marginBottom: 16 },
  cameraInner: {
    aspectRatio: 3 / 3.5, backgroundColor: '#0D0D18', borderRadius: 16,
    alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden',
    borderWidth: 1, borderColor: `${Colors.primary}30`,
  },
  poseGuide: { alignItems: 'center', gap: 12 },
  poseGuideText: { fontSize: 12, color: Colors.textTertiary },

  cornerTL: { position: 'absolute', top: 8, left: 8, width: 20, height: 20, borderTopWidth: 2, borderLeftWidth: 2, borderColor: Colors.primary, borderTopLeftRadius: 4 },
  cornerTR: { position: 'absolute', top: 8, right: 8, width: 20, height: 20, borderTopWidth: 2, borderRightWidth: 2, borderColor: Colors.primary, borderTopRightRadius: 4 },
  cornerBL: { position: 'absolute', bottom: 8, left: 8, width: 20, height: 20, borderBottomWidth: 2, borderLeftWidth: 2, borderColor: Colors.primary, borderBottomLeftRadius: 4 },
  cornerBR: { position: 'absolute', bottom: 8, right: 8, width: 20, height: 20, borderBottomWidth: 2, borderRightWidth: 2, borderColor: Colors.primary, borderBottomRightRadius: 4 },

  scanLine: {
    position: 'absolute', left: 10, right: 10, height: 2,
    backgroundColor: Colors.primary, opacity: 0.4,
  },

  countdownBadge: {
    position: 'absolute', top: 12, right: 12, width: 36, height: 36, borderRadius: 18,
    backgroundColor: `${Colors.primary}30`, alignItems: 'center', justifyContent: 'center',
  },
  countdownText: { fontSize: 18, fontWeight: '800' as const, color: Colors.primary },

  detectBadge: {
    position: 'absolute', bottom: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12,
  },
  detectDot: { width: 8, height: 8, borderRadius: 4 },
  detectText: { fontSize: 11, color: Colors.textPrimary, fontWeight: '500' as const },

  measureProgressBar: {
    height: 4, backgroundColor: Colors.bgCard, borderRadius: 2, marginTop: 8,
  },
  measureProgressFill: {
    height: '100%', backgroundColor: Colors.primary, borderRadius: 2,
  },

  resultsOverlay: { alignItems: 'center', gap: 8 },
  resultsTitle: { fontSize: 16, fontWeight: '700' as const, color: Colors.formGood },

  stepTitle: { fontSize: 20, fontWeight: '700' as const, color: Colors.textPrimary, textAlign: 'center' },
  stepDesc: { fontSize: 14, color: Colors.textSecondary, textAlign: 'center', marginTop: 6, lineHeight: 20 },

  liveMeasureCard: {
    backgroundColor: Colors.bgCard, borderRadius: 12, padding: 14, width: '100%',
    borderWidth: 1, borderColor: Colors.borderActive, marginTop: 12, gap: 4,
  },

  tipRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12,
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

  measuringBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 16, gap: 8,
  },
  measuringDot: {
    width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.secondary,
  },
  measuringText: { fontSize: 15, fontWeight: '600' as const, color: Colors.textSecondary },

  completeContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  completeIcon: { marginBottom: 16 },
  completeTitle: { fontSize: 24, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 8 },
  completeDesc: { fontSize: 15, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22, marginBottom: 24 },
  resultCard: {
    backgroundColor: Colors.bgCard, borderRadius: 16, padding: 18, width: '100%',
    borderWidth: 1, borderColor: Colors.border, marginBottom: 28, gap: 12,
  },
  resultCardTitle: { fontSize: 15, fontWeight: '600' as const, color: Colors.textSecondary },
  resultRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  resultLabel: { fontSize: 14, color: Colors.textSecondary },
  resultValue: { fontSize: 18, fontWeight: '700' as const, color: Colors.primary },
  doneBtn: { paddingVertical: 16, paddingHorizontal: 48, borderRadius: 14 },
  doneBtnText: { fontSize: 17, fontWeight: '700' as const, color: Colors.textInverse, textAlign: 'center' },
});
