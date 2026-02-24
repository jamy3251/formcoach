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
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Colors } from '@/constants/colors';
import { useFitness, CalibrationData } from '@/context/FitnessContext';
import { usePoseDetection, type DetectedKeypoint } from '@/hooks/usePoseDetection';

const { width: SCREEN_W } = Dimensions.get('window');

// ─── Pure math helpers (component-external) ───────────────────────────────────

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

function angleBetweenPoints(
  a: { x: number; y: number },
  vertex: { x: number; y: number },
  c: { x: number; y: number },
): number {
  const abx = a.x - vertex.x;
  const aby = a.y - vertex.y;
  const cbx = c.x - vertex.x;
  const cby = c.y - vertex.y;
  const dot = abx * cbx + aby * cby;
  const mag = Math.sqrt(abx ** 2 + aby ** 2) * Math.sqrt(cbx ** 2 + cby ** 2);
  if (mag < 1e-10) return 0;
  return (Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180) / Math.PI;
}

// ─── Step definitions ─────────────────────────────────────────────────────────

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

// ─── Types ────────────────────────────────────────────────────────────────────

interface CalibrationMeasurements {
  height?: number;
  armSpan?: number;
  squat1?: number;
  squat2?: number;
  squatConsistency?: number;
  shoulderFlexion?: number;
  hipFlexion?: number;
}

// COCO 17 keypoint connection pairs (MoveNet)
const COCO_CONNECTIONS: [number, number][] = [
  [0,1],[0,2],[1,3],[2,4],[5,6],
  [5,7],[7,9],[6,8],[8,10],
  [5,11],[6,12],[11,12],
  [11,13],[13,15],[12,14],[14,16],
];

// ─── SkeletonOverlay ──────────────────────────────────────────────────────────

interface SkeletonOverlayProps {
  step: number;
  progress: number;
  realKeypoints?: DetectedKeypoint[] | null;
}

function SkeletonOverlay({ step, progress, realKeypoints }: SkeletonOverlayProps) {
  const visibleCount = realKeypoints?.filter(kp => kp.score > 0.3).length ?? 0;

  if (visibleCount >= 5 && realKeypoints) {
    const pts = realKeypoints.map(kp => ({ x: kp.x * 280, y: kp.y * 260, score: kp.score }));
    return (
      <Svg width={280} height={260} style={StyleSheet.absoluteFill}>
        {COCO_CONNECTIONS.map(([f, t], i) => {
          const a = pts[f];
          const b = pts[t];
          if (!a || !b || a.score < 0.3 || b.score < 0.3) return null;
          return (
            <Line
              key={`rl-${i}`}
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={Colors.primary}
              strokeWidth={2.5}
              strokeOpacity={0.7}
            />
          );
        })}
        {pts.map((pt, i) =>
          pt.score >= 0.3 ? (
            <React.Fragment key={`rj-${i}`}>
              <SvgCircle cx={pt.x} cy={pt.y} r={6} fill={Colors.primary} fillOpacity={0.3} />
              <SvgCircle cx={pt.x} cy={pt.y} r={3.5} fill={Colors.primary} />
            </React.Fragment>
          ) : null,
        )}
        <SvgText x={10} y={250} fill={Colors.primary} fontSize={11} fontWeight="600">
          {`${visibleCount}/17 joints`}
        </SvgText>
      </Svg>
    );
  }

  // No detection — show guidance message
  return (
    <Svg width={280} height={260} style={StyleSheet.absoluteFill}>
      <SvgText x={140} y={120} fill={Colors.formWarning} fontSize={13} fontWeight="600" textAnchor="middle">
        포즈를 감지할 수 없습니다
      </SvgText>
      <SvgText x={140} y={140} fill={Colors.textTertiary} fontSize={11} textAnchor="middle">
        전신이 카메라에 보이게 서주세요
      </SvgText>
    </Svg>
  );
}

// ─── MeasurementValue ─────────────────────────────────────────────────────────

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

// ─── CalibrationScreen ────────────────────────────────────────────────────────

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
  const [allMeasurements, setAllMeasurements] = useState<CalibrationMeasurements>({});
  const [liveKeypoints, setLiveKeypoints] = useState<DetectedKeypoint[] | null>(null);
  const [stepFailed, setStepFailed] = useState(false);
  const [bestKeypoints, setBestKeypoints] = useState<DetectedKeypoint[] | null>(null);
  const [skippedSteps, setSkippedSteps] = useState<number[]>([]);
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);

  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const progressRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cameraRef = useRef<CameraView>(null);
  const frameIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isMountedRef = useRef(true);

  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const { isModelLoaded, modelError, detectFromBase64 } = usePoseDetection();

  const pulseAnim = useSharedValue(1);
  const scanLineY = useSharedValue(0);

  useEffect(() => {
    pulseAnim.value = withRepeat(
      withSequence(
        withTiming(1.15, { duration: 800, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 800, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      true,
    );
    scanLineY.value = withRepeat(
      withSequence(
        withTiming(240, { duration: 2000, easing: Easing.linear }),
        withTiming(0, { duration: 2000, easing: Easing.linear }),
      ),
      -1,
      false,
    );
  }, []);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseAnim.value }],
  }));

  const scanStyle = useAnimatedStyle(() => ({
    top: scanLineY.value,
  }));

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (countdownRef.current) clearInterval(countdownRef.current);
      if (progressRef.current) clearInterval(progressRef.current);
      if (frameIntervalRef.current) clearInterval(frameIntervalRef.current);
    };
  }, []);

  const overallProgress = ((currentStep + (measuring ? measureProgress : 0)) / STEPS.length) * 100;

  // ── Measurement generation ────────────────────────────────────────────────

  const generateStepMeasurement = (stepIndex: number, kps: DetectedKeypoint[] | null): { label: string; value: number; unit: string }[] | null => {
    const kp = (idx: number) => {
      const k = kps?.[idx];
      return k && k.score > 0.3 ? { x: k.x, y: k.y } : null;
    };

    switch (stepIndex) {
      case 0: {
        const nose = kp(0);
        const lAnkle = kp(15);
        const rAnkle = kp(16);
        if (!nose || !lAnkle || !rAnkle) return null;
        const ankleY = (lAnkle.y + rAnkle.y) / 2;
        const spanRatio = ankleY - nose.y;
        let h = Math.round(spanRatio * 200 * 1.08);
        h = Math.max(150, Math.min(210, h));
        const lSh = kp(5); const rSh = kp(6);
        const lHp = kp(11); const rHp = kp(12);
        let ratioVal = 97;
        if (lSh && rSh && lHp && rHp) {
          const torso = ((lSh.y + rSh.y) / 2 - nose.y);
          const legs = (ankleY - (lHp.y + rHp.y) / 2);
          ratioVal = torso > 0 && legs > 0 ? Math.round((legs / (torso + legs)) * 100) : 97;
        }
        setAllMeasurements((prev: CalibrationMeasurements) => ({ ...prev, height: h }));
        return [
          { label: '추정 키', value: h, unit: 'cm' },
          { label: '상하체 비율', value: ratioVal, unit: '%' },
        ];
      }
      case 1: {
        const lWrist = kp(9); const rWrist = kp(10);
        const lShoulder = kp(5); const rShoulder = kp(6);
        if (!lWrist || !rWrist || !lShoulder || !rShoulder) return null;
        const shoulderDist = dist(lShoulder, rShoulder);
        const wristDist = dist(lWrist, rWrist);
        let armSpan = Math.round((wristDist / shoulderDist) * 40);
        armSpan = Math.max(140, Math.min(210, armSpan));
        const shoulderW = Math.round(shoulderDist * 100);
        setAllMeasurements((prev: CalibrationMeasurements) => ({ ...prev, armSpan }));
        return [
          { label: '팔 길이', value: armSpan, unit: 'cm' },
          { label: '어깨 너비', value: Math.max(30, Math.min(55, shoulderW)), unit: 'cm' },
        ];
      }
      case 2: {
        const lHip = kp(11); const lKnee = kp(13); const lAnkleS = kp(15);
        const rHip = kp(12); const rKnee = kp(14); const rAnkleS = kp(16);
        if (!lHip || !lKnee || !lAnkleS || !rHip || !rKnee || !rAnkleS) return null;
        const lAngle = angleBetweenPoints(lHip, lKnee, lAnkleS);
        const rAngle = angleBetweenPoints(rHip, rKnee, rAnkleS);
        let sqAngle = Math.round((lAngle + rAngle) / 2);
        sqAngle = Math.max(60, Math.min(170, sqAngle));
        const kneeAngle = Math.round(Math.min(lAngle, rAngle));
        setAllMeasurements((prev: CalibrationMeasurements) => ({ ...prev, squat1: sqAngle }));
        return [
          { label: '스쿼트 깊이', value: sqAngle, unit: '°' },
          { label: '무릎 각도', value: kneeAngle, unit: '°' },
        ];
      }
      case 3: {
        const lHip2 = kp(11); const lKnee2 = kp(13); const lAnkle2 = kp(15);
        const rHip2 = kp(12); const rKnee2 = kp(14); const rAnkle2 = kp(16);
        if (!lHip2 || !lKnee2 || !lAnkle2 || !rHip2 || !rKnee2 || !rAnkle2) return null;
        const lAngle = angleBetweenPoints(lHip2, lKnee2, lAnkle2);
        const rAngle = angleBetweenPoints(rHip2, rKnee2, rAnkle2);
        let sqAngle2 = Math.round((lAngle + rAngle) / 2);
        sqAngle2 = Math.max(60, Math.min(170, sqAngle2));
        const consistency = allMeasurements.squat1
          ? 100 - Math.abs(allMeasurements.squat1 - sqAngle2) * 3
          : 90;
        setAllMeasurements((prev: CalibrationMeasurements) => ({ ...prev, squat2: sqAngle2, squatConsistency: Math.max(50, consistency) }));
        return [
          { label: '스쿼트 깊이 (2회)', value: sqAngle2, unit: '°' },
          { label: '일관성 점수', value: Math.max(50, Math.round(consistency)), unit: '%' },
        ];
      }
      case 4: {
        const lHipS = kp(11); const lShoulderS = kp(5); const lWristS = kp(9);
        const rHipS = kp(12); const rShoulderS = kp(6); const rWristS = kp(10);
        if (!lHipS || !lShoulderS || !lWristS || !rHipS || !rShoulderS || !rWristS) return null;
        const lAngle = angleBetweenPoints(lHipS, lShoulderS, lWristS);
        const rAngle = angleBetweenPoints(rHipS, rShoulderS, rWristS);
        let shoulderROM = Math.round((lAngle + rAngle) / 2);
        shoulderROM = Math.max(90, Math.min(180, shoulderROM));
        const hipAngle = angleBetweenPoints(lShoulderS, lHipS, { x: lHipS.x, y: lHipS.y + 0.2 });
        const hipFlex = Math.round(Math.max(80, Math.min(170, hipAngle)));
        setAllMeasurements((prev: CalibrationMeasurements) => ({ ...prev, shoulderFlexion: shoulderROM, hipFlexion: hipFlex }));
        return [
          { label: '어깨 ROM', value: shoulderROM, unit: '°' },
          { label: '골반 가동범위', value: hipFlex, unit: '°' },
        ];
      }
      default:
        return null;
    }
  };

  // ── startMeasurement ──────────────────────────────────────────────────────

  const startMeasurement = () => {
    const step = STEPS[currentStep];
    setMeasuring(true);
    setPoseDetected(false);
    setStepFailed(false);
    setMeasureProgress(0);
    setStepMeasurements([]);
    setLiveKeypoints(null);
    setBestKeypoints(null);
    setCountdown(step.duration);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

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

    // Frame capture loop — only when model is loaded and camera is ready
    if (isModelLoaded && cameraRef.current) {
      frameIntervalRef.current = setInterval(() => {
        void (async () => {
          if (!cameraRef.current || !isMountedRef.current) return;
          try {
            const photo = await cameraRef.current.takePictureAsync({
              base64: true,
              quality: 0.2,
              skipProcessing: true,
            });
            if (!photo?.base64) return;
            const kps = await detectFromBase64(photo.base64, photo.width, photo.height);
            if (kps && isMountedRef.current) {
              setLiveKeypoints(kps);
              const visibleCount = kps.filter(kp => kp.score > 0.3).length;
              if (visibleCount >= 5) {
                setPoseDetected(true);
                setBestKeypoints(prev => {
                  const prevCount = prev?.filter(kp => kp.score > 0.3).length ?? 0;
                  return visibleCount > prevCount ? kps : prev;
                });
              }
            }
          } catch { /* ignore per-frame errors */ }
        })();
      }, 150);
    }
  };

  // ── finishMeasurement ─────────────────────────────────────────────────────

  const advanceToNextStep = () => {
    if (currentStep < STEPS.length - 1) {
      setCurrentStep(prev => prev + 1);
      setMeasuring(false);
      setPoseDetected(false);
      setStepFailed(false);
      setMeasureProgress(0);
      setStepMeasurements([]);
      setLiveKeypoints(null);
      setBestKeypoints(null);
    } else {
      completeCalibration();
    }
  };

  const completeCalibration = () => {
    const avgSquat = allMeasurements.squat1
      ? Math.round((allMeasurements.squat1 + (allMeasurements.squat2 || allMeasurements.squat1)) / 2)
      : 0;
    const targetSquatROM = avgSquat > 0 ? Math.min(avgSquat + 5, 95) : 0;
    const hasAllData = allMeasurements.height && allMeasurements.armSpan && allMeasurements.squat1 && allMeasurements.shoulderFlexion;

    const calibration: CalibrationData = {
      height: allMeasurements.height || 0,
      armSpan: allMeasurements.armSpan || 0,
      squatDepthAngle: avgSquat,
      shoulderFlexion: allMeasurements.shoulderFlexion || 0,
      hipFlexion: allMeasurements.hipFlexion || 0,
      targetSquatROM,
      cameraDistance: 2.5,
      calibratedAt: new Date().toISOString(),
      skippedSteps: skippedSteps.length > 0 ? skippedSteps : undefined,
      detectionQuality: hasAllData && skippedSteps.length === 0 ? 'full' : 'partial',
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
  };

  const skipCurrentStep = () => {
    setSkippedSteps(prev => [...prev, currentStep]);
    setStepFailed(false);
    setMeasuring(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTimeout(() => advanceToNextStep(), 300);
  };

  const finishMeasurement = () => {
    if (frameIntervalRef.current) {
      clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
    if (progressRef.current) clearInterval(progressRef.current);
    setMeasureProgress(1);

    // Use bestKeypoints (highest quality frame) or fall back to liveKeypoints
    const kpsToUse = bestKeypoints || liveKeypoints;
    const results = generateStepMeasurement(currentStep, kpsToUse);

    if (results === null) {
      // Step FAILED — show failure UI
      setStepFailed(true);
      setMeasuring(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    setStepMeasurements(results);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTimeout(() => advanceToNextStep(), 1800);
  };

  // ── Camera permission gates ───────────────────────────────────────────────

  if (!cameraPermission) {
    return (
      <View style={[styles.container, { paddingTop: topPad, alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={{ color: Colors.textSecondary, fontSize: 14 }}>카메라 권한 확인 중...</Text>
      </View>
    );
  }

  if (!cameraPermission.granted) {
    return (
      <View style={[styles.container, { paddingTop: topPad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }]}>
        <MaterialIcons name="camera-alt" size={48} color={Colors.primary} />
        <Text style={{ color: Colors.textPrimary, fontSize: 18, fontWeight: '700', marginTop: 16, marginBottom: 8, textAlign: 'center' }}>
          카메라 권한 필요
        </Text>
        <Text style={{ color: Colors.textSecondary, fontSize: 14, textAlign: 'center', marginBottom: 24 }}>
          캘리브레이션을 위해 카메라 접근이 필요합니다.
        </Text>
        <Pressable onPress={requestCameraPermission} style={({ pressed }) => [pressed && { opacity: 0.9 }]}>
          <LinearGradient colors={[Colors.primary, Colors.primaryDim]} style={styles.doneBtn}>
            <Text style={styles.doneBtnText}>권한 허용</Text>
          </LinearGradient>
        </Pressable>
      </View>
    );
  }

  // ── Completed screen ──────────────────────────────────────────────────────

  if (completed) {
    const cal = profile?.calibration;
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <Animated.View entering={FadeIn.duration(500)} style={styles.completeContainer}>
          <View style={styles.completeIcon}>
            <MaterialIcons
              name={cal?.detectionQuality === 'partial' ? 'warning' : 'check-circle'}
              size={64}
              color={cal?.detectionQuality === 'partial' ? Colors.formWarning : Colors.formGood}
            />
          </View>
          <Text style={styles.completeTitle}>
            {cal?.detectionQuality === 'partial' ? '캘리브레이션 부분 완료' : '캘리브레이션 완료'}
          </Text>
          <Text style={styles.completeDesc}>
            {cal?.detectionQuality === 'partial'
              ? `일부 단계를 건너뛰었습니다.\n나중에 다시 캘리브레이션을 진행할 수 있어요.`
              : `체형과 가동범위를 분석했어요.\n맞춤 폼 기준이 자동 설정되었습니다.`}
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
            accessibilityLabel="메인으로 이동"
            accessibilityRole="button"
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

  // ── Main calibration UI ───────────────────────────────────────────────────

  const step = STEPS[currentStep];
  const showResults = stepMeasurements.length > 0;

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} accessibilityLabel="캘리브레이션 닫기" accessibilityRole="button" style={styles.closeBtn}>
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
              {/* Real camera feed */}
              <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="front" />

              {/* Pre-measurement guide */}
              {!measuring && !showResults && (
                <View style={styles.poseGuide}>
                  <Animated.View style={pulseStyle}>
                    <MaterialIcons name={step.icon as any} size={56} color={Colors.primary} />
                  </Animated.View>
                  <Text style={styles.poseGuideText}>준비되면 아래 버튼을 누르세요</Text>
                </View>
              )}

              {/* Measuring — real skeleton overlay */}
              {measuring && (
                <>
                  <SkeletonOverlay step={currentStep} progress={measureProgress} realKeypoints={liveKeypoints} />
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

              {/* AI model status badge */}
              {!isModelLoaded && !modelError && (
                <View style={styles.modelLoadBadge}>
                  <Text style={styles.modelLoadText}>AI 모델 로딩 중...</Text>
                </View>
              )}
              {modelError !== null && (
                <View style={styles.modelLoadBadge}>
                  <Text style={styles.modelLoadText}>시뮬레이션 모드</Text>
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

          {stepFailed && (
            <Animated.View entering={FadeInUp.duration(400)} style={styles.failCard}>
              <MaterialIcons name="error-outline" size={36} color={Colors.formDanger} />
              <Text style={styles.failTitle}>포즈 감지 실패</Text>
              <Text style={styles.failDesc}>
                카메라에 전신이 보이는지 확인하고 다시 시도하세요.{'\n'}
                조명이 충분한지 확인해주세요.
              </Text>
              <View style={styles.failActions}>
                <Pressable
                  onPress={() => { setStepFailed(false); startMeasurement(); }}
                  style={({ pressed }) => [styles.retryBtn, pressed && { opacity: 0.8 }]}
                >
                  <MaterialIcons name="refresh" size={18} color={Colors.textInverse} />
                  <Text style={styles.retryBtnText}>다시 측정하기</Text>
                </Pressable>
                <Pressable
                  onPress={skipCurrentStep}
                  style={({ pressed }) => [styles.skipBtn, pressed && { opacity: 0.8 }]}
                >
                  <Text style={styles.skipBtnText}>이 단계 건너뛰기</Text>
                </Pressable>
              </View>
            </Animated.View>
          )}

          {showResults && !stepFailed && (
            <Animated.View entering={FadeInUp.duration(400)} style={styles.liveMeasureCard}>
              {stepMeasurements.map((m, i) => (
                <MeasurementValue key={i} label={m.label} value={m.value} unit={m.unit} delay={i * 400} />
              ))}
            </Animated.View>
          )}

          {!showResults && !stepFailed && (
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
          {!measuring && !showResults && !stepFailed && (
            <Pressable
              onPress={startMeasurement}
              accessibilityLabel="측정 시작"
              accessibilityRole="button"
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
          {showResults && !measuring && !stepFailed && (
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

// ─── Styles ───────────────────────────────────────────────────────────────────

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

  modelLoadBadge: {
    position: 'absolute', top: 12, left: 12,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12,
  },
  modelLoadText: { fontSize: 10, color: Colors.textSecondary, fontWeight: '500' as const },

  failCard: {
    backgroundColor: Colors.bgCard, borderRadius: 14, padding: 20, width: '100%',
    borderWidth: 1, borderColor: Colors.formDanger + '40', marginTop: 12,
    alignItems: 'center', gap: 8,
  },
  failTitle: { fontSize: 17, fontWeight: '700' as const, color: Colors.formDanger },
  failDesc: { fontSize: 13, color: Colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  failActions: { flexDirection: 'row', gap: 10, marginTop: 8, width: '100%' },
  retryBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: Colors.primary, paddingVertical: 12, borderRadius: 10, gap: 6,
  },
  retryBtnText: { fontSize: 14, fontWeight: '600' as const, color: Colors.textInverse },
  skipBtn: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    backgroundColor: Colors.bgCard, paddingVertical: 12, borderRadius: 10,
    borderWidth: 1, borderColor: Colors.border,
  },
  skipBtnText: { fontSize: 14, fontWeight: '600' as const, color: Colors.textSecondary },
});
