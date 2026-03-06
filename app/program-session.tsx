import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
  Vibration,
  ScrollView,
  Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { MaterialIcons, Ionicons } from '@expo/vector-icons';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeInUp,
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSequence,
  Easing,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import Svg, { Line, Circle as SvgCircle } from 'react-native-svg';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Colors } from '@/constants/colors';
import { useFitness, ProgramExercise, WorkoutSession, RepData, MuscleActivation } from '@/context/FitnessContext';
import { FormFeedbackBanner } from '@/components/FormFeedbackBanner';
import { ProgressRing } from '@/components/ProgressRing';
import { usePoseDetection, type DetectedKeypoint } from '@/hooks/usePoseDetection';
import { compareToReference, generateComparisonFeedback } from '@/utils/poseComparison';
import {
  detectMovementPhase,
  computeROMPercent,
  computeSymmetryScore,
  computeTempo,
  getMuscleActivation,
  detectFormErrors,
  type FormError,
} from '@/utils/realTimeAnalysis';

// ─── Cue pools ────────────────────────────────────────────────────────────────

type Phase = 'overview' | 'ready' | 'active' | 'paused' | 'rest' | 'exercise-complete' | 'day-complete';

const GENERIC_GOOD_CUES = [
  '좋아요, 자세 유지!',
  '훌륭해요! 안정적인 폼이에요.',
  '템포가 일정해요, 잘하고 있어요!',
  'ROM이 충분해요!',
  '균형이 좋아요, 계속!',
  '호흡 잘 맞추고 있어요!',
  '코어에 힘 잘 들어가 있어요!',
];

const GENERIC_WARN_CUES = [
  '무게 중심이 조금 흔들려요. 코어에 힘!',
  '속도를 조금 늦춰보세요.',
  '가동범위를 조금 더 넓혀보세요.',
  '호흡을 잊지 마세요!',
  '마지막 구간까지 천천히!',
  '어깨가 올라가고 있어요. 내려주세요.',
];

const GENERIC_DANGER_CUES = [
  '자세를 멈추고 점검하세요!',
  '허리가 과도하게 굽었어요!',
  '무게가 과한 것 같아요. 줄여보세요.',
];

// ─── Pure math helpers ────────────────────────────────────────────────────────

function distPts(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

function angleOf(
  a: { x: number; y: number },
  vertex: { x: number; y: number },
  c: { x: number; y: number },
): number {
  const ax = a.x - vertex.x, ay = a.y - vertex.y;
  const cx = c.x - vertex.x, cy = c.y - vertex.y;
  const dot = ax * cx + ay * cy;
  const mag = Math.sqrt(ax ** 2 + ay ** 2) * Math.sqrt(cx ** 2 + cy ** 2);
  if (mag < 1e-10) return 0;
  return (Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180) / Math.PI;
}

// ─── COCO connections (MoveNet 17-keypoint) ───────────────────────────────────

const COCO_CONNECTIONS: [number, number][] = [
  [0, 1], [0, 2], [1, 3], [2, 4],
  [5, 6], [5, 7], [7, 9], [6, 8], [8, 10],
  [5, 11], [6, 12], [11, 12],
  [11, 13], [13, 15], [12, 14], [14, 16],
];

// ─── Pose analysis ────────────────────────────────────────────────────────────

interface PoseAnalysisResult {
  score: number;
  message: string;
  severity: 'good' | 'warning' | 'danger';
}

type KpGetter = (idx: number) => { x: number; y: number } | null;

function analyzeSquatPose(kp: KpGetter, phase: string): PoseAnalysisResult {
  const lHip = kp(11), rHip = kp(12);
  const lKnee = kp(13), rKnee = kp(14);
  const lAnkle = kp(15), rAnkle = kp(16);
  const lShoulder = kp(5), rShoulder = kp(6);

  let score = 92;
  let worstMsg = '';
  let worstSev: 'good' | 'warning' | 'danger' = 'good';

  const flag = (msg: string, sev: 'good' | 'warning' | 'danger', pen: number) => {
    score -= pen;
    if (sev === 'danger' || (sev === 'warning' && worstSev !== 'danger')) {
      worstMsg = msg; worstSev = sev;
    } else if (!worstMsg) {
      worstMsg = msg; worstSev = sev;
    }
  };

  // Knee cave — right knee should not be more medial than right ankle
  if (rKnee && rAnkle && rKnee.x < rAnkle.x - 0.04)
    flag('오른쪽 무릎이 안으로 무너져요! 발끝 방향으로 밀어내세요.', 'danger', 25);
  if (lKnee && lAnkle && lKnee.x > lAnkle.x + 0.04)
    flag('왼쪽 무릎이 안으로 무너져요! 발끝 방향으로 밀어내세요.', 'danger', 25);

  // Depth check at bottom
  if (phase === '하단' || phase === '하강') {
    const angles: number[] = [];
    if (lHip && lKnee && lAnkle) angles.push(angleOf(lHip, lKnee, lAnkle));
    if (rHip && rKnee && rAnkle) angles.push(angleOf(rHip, rKnee, rAnkle));
    if (angles.length > 0) {
      const avg = angles.reduce((a, b) => a + b, 0) / angles.length;
      if (avg > 135) flag('더 깊게 앉아보세요! 허벅지가 수평이 될 때까지!', 'warning', 15);
      else if (avg > 110) flag('조금 더 내려갈 수 있어요.', 'warning', 5);
      else if (avg < 80) flag('완벽한 깊이예요! 자세 유지!', 'good', 0);
      else flag('좋은 깊이예요!', 'good', 0);
    }
  }

  // Back lean
  if (lShoulder && rShoulder && lHip && rHip) {
    const mS = { x: (lShoulder.x + rShoulder.x) / 2, y: (lShoulder.y + rShoulder.y) / 2 };
    const mH = { x: (lHip.x + rHip.x) / 2, y: (lHip.y + rHip.y) / 2 };
    const lean = Math.abs(mS.x - mH.x) / (Math.abs(mS.y - mH.y) + 0.01);
    if (lean > 0.45) flag('상체가 앞으로 기울었어요. 가슴 들고 코어에 힘!', 'warning', 12);
  }

  // Left-right asymmetry
  const leftAngle = (lHip && lKnee && lAnkle) ? angleOf(lHip, lKnee, lAnkle) : null;
  const rightAngle = (rHip && rKnee && rAnkle) ? angleOf(rHip, rKnee, rAnkle) : null;
  if (leftAngle !== null && rightAngle !== null && Math.abs(leftAngle - rightAngle) > 20)
    flag('좌우 불균형이 감지돼요. 양쪽 균등하게 힘을 실어보세요.', 'warning', 10);

  if (!worstMsg) worstMsg = '훌륭한 스쿼트 폼이에요!';
  return { score: Math.max(40, Math.min(98, score)), message: worstMsg, severity: worstSev };
}

function analyzeHingePose(kp: KpGetter): PoseAnalysisResult {
  const lShoulder = kp(5), rShoulder = kp(6);
  const lHip = kp(11), rHip = kp(12);
  const lKnee = kp(13), rKnee = kp(14);
  let score = 90; let msg = ''; let sev: 'good' | 'warning' | 'danger' = 'good';

  if (lShoulder && rShoulder && lHip && rHip) {
    const mS = { x: (lShoulder.x + rShoulder.x) / 2, y: (lShoulder.y + rShoulder.y) / 2 };
    const mH = { x: (lHip.x + rHip.x) / 2, y: (lHip.y + rHip.y) / 2 };
    const lean = (mS.x - mH.x) / (Math.abs(mS.y - mH.y) + 0.01);
    if (lean > 0.65) { score -= 20; msg = '등이 너무 둥글게 말렸어요! 가슴 들고 등을 곧게 펴세요.'; sev = 'danger'; }
    else if (lean > 0.45) { score -= 10; msg = '등을 조금 더 편 상태에서 당겨주세요.'; sev = 'warning'; }
    else { msg = '좋은 힙힌지 포지션이에요!'; sev = 'good'; }
  }

  if (lHip && rHip && lKnee && rKnee && !msg) {
    const mH = (lHip.y + rHip.y) / 2;
    const mK = (lKnee.y + rKnee.y) / 2;
    if (mH < mK - 0.05) { score -= 8; msg = '힙을 더 내려 힌지 포지션을 만들어보세요.'; sev = 'warning'; }
  }

  if (!msg) msg = '훌륭한 데드리프트 폼이에요!';
  return { score: Math.max(40, Math.min(98, score)), message: msg, severity: sev };
}

function analyzeOverheadPose(kp: KpGetter, phase: string): PoseAnalysisResult {
  const lShoulder = kp(5), rShoulder = kp(6);
  const lElbow = kp(7), rElbow = kp(8);
  const lWrist = kp(9), rWrist = kp(10);
  const lHip = kp(11), rHip = kp(12);
  let score = 90; let msg = ''; let sev: 'good' | 'warning' | 'danger' = 'good';

  if (phase === '상단' || phase === '상승') {
    const wristAbove =
      (lWrist && lShoulder && lWrist.y < lShoulder.y - 0.05) ||
      (rWrist && rShoulder && rWrist.y < rShoulder.y - 0.05);

    if (!wristAbove && (lWrist || rWrist)) {
      score -= 15; msg = '팔을 끝까지 뻗어주세요! 머리 위로 완전히!'; sev = 'warning';
    } else {
      const angles: number[] = [];
      if (lShoulder && lElbow && lWrist) angles.push(angleOf(lShoulder, lElbow, lWrist));
      if (rShoulder && rElbow && rWrist) angles.push(angleOf(rShoulder, rElbow, rWrist));
      if (angles.length > 0) {
        const avg = angles.reduce((a, b) => a + b, 0) / angles.length;
        if (avg < 155) { score -= 10; msg = '팔꿈치를 완전히 펴주세요.'; sev = 'warning'; }
        else { msg = '완벽한 오버헤드 익스텐션이에요!'; sev = 'good'; }
      }
    }
  }

  // Lumbar hyperextension check
  if (lHip && rHip && lShoulder && rShoulder) {
    const mH = { x: (lHip.x + rHip.x) / 2, y: (lHip.y + rHip.y) / 2 };
    const mS = { x: (lShoulder.x + rShoulder.x) / 2, y: (lShoulder.y + rShoulder.y) / 2 };
    const lean = Math.abs(mH.x - mS.x) / (Math.abs(mH.y - mS.y) + 0.01);
    if (lean > 0.4) { score -= 12; msg = '허리가 과도하게 꺾였어요. 코어에 힘 주고 갈비뼈 닫아주세요!'; sev = 'warning'; }
  }

  if (!msg) { msg = '오버헤드 자세가 안정적이에요!'; sev = 'good'; }
  return { score: Math.max(40, Math.min(98, score)), message: msg, severity: sev };
}

function analyzePushPose(kp: KpGetter, phase: string): PoseAnalysisResult {
  const lShoulder = kp(5), rShoulder = kp(6);
  const lElbow = kp(7), rElbow = kp(8);
  const lWrist = kp(9), rWrist = kp(10);
  let score = 90; let msg = ''; let sev: 'good' | 'warning' | 'danger' = 'good';

  if (phase === '하단' || phase === '하강') {
    const angles: number[] = [];
    if (lShoulder && lElbow && lWrist) angles.push(angleOf(lShoulder, lElbow, lWrist));
    if (rShoulder && rElbow && rWrist) angles.push(angleOf(rShoulder, rElbow, rWrist));
    if (angles.length > 0) {
      const avg = angles.reduce((a, b) => a + b, 0) / angles.length;
      if (avg < 70) { msg = '완전한 ROM이에요! 가슴이 바에 닿는 느낌!'; sev = 'good'; }
      else if (avg < 105) { msg = '좋은 자세예요!'; sev = 'good'; }
      else { score -= 12; msg = '조금 더 내려주세요. 완전한 가동범위를 써보세요.'; sev = 'warning'; }
    }
  }

  if (!msg) { msg = '프레스 자세가 안정적이에요!'; sev = 'good'; }
  return { score: Math.max(40, Math.min(98, score)), message: msg, severity: sev };
}

function analyzePullPose(kp: KpGetter, phase: string): PoseAnalysisResult {
  const lShoulder = kp(5), rShoulder = kp(6);
  const lElbow = kp(7), rElbow = kp(8);
  const lWrist = kp(9), rWrist = kp(10);
  let score = 88; let msg = ''; let sev: 'good' | 'warning' | 'danger' = 'good';

  if (phase === '상단' || phase === '상승') {
    const angles: number[] = [];
    if (lShoulder && lElbow && lWrist) angles.push(angleOf(lShoulder, lElbow, lWrist));
    if (rShoulder && rElbow && rWrist) angles.push(angleOf(rShoulder, rElbow, rWrist));
    if (angles.length > 0) {
      const avg = angles.reduce((a, b) => a + b, 0) / angles.length;
      if (avg < 85) { msg = '완전한 당김 동작! 날개뼈를 조여주세요.'; sev = 'good'; }
      else if (avg < 120) { msg = '좋아요! 팔꿈치를 몸통 쪽으로 더 당겨주세요.'; sev = 'good'; }
      else { score -= 10; msg = '더 당겨주세요. 날개뼈가 조여지는 느낌!'; sev = 'warning'; }
    }
  }

  if (!msg) { msg = '풀 동작이 안정적이에요!'; sev = 'good'; }
  return { score: Math.max(40, Math.min(98, score)), message: msg, severity: sev };
}

function analyzeGenericPosture(kp: KpGetter): PoseAnalysisResult {
  const lShoulder = kp(5), rShoulder = kp(6);
  const lHip = kp(11), rHip = kp(12);

  if (lShoulder && rShoulder && lHip && rHip) {
    const shoulderDiff = Math.abs(lShoulder.y - rShoulder.y);
    const hipDiff = Math.abs(lHip.y - rHip.y);
    if (shoulderDiff > 0.06 || hipDiff > 0.06)
      return { score: 78, message: '좌우 균형을 맞춰주세요.', severity: 'warning' };
  }

  return { score: 88, message: '자세가 안정적으로 감지돼요!', severity: 'good' };
}

function analyzeExercisePose(
  exerciseName: string,
  exerciseNameKo: string,
  kps: DetectedKeypoint[],
  phase: string,
): PoseAnalysisResult | null {
  const visible = kps.filter(k => k.score > 0.3).length;
  if (visible < 7) return null;

  const kp = (idx: number): { x: number; y: number } | null => {
    const k = kps[idx];
    return k && k.score > 0.3 ? { x: k.x, y: k.y } : null;
  };

  const name = (exerciseName + ' ' + exerciseNameKo).toLowerCase();

  if (name.includes('squat') || name.includes('스쿼트') || name.includes('goblet') || name.includes('lunge') || name.includes('런지') || name.includes('split squat') || name.includes('불가리안'))
    return analyzeSquatPose(kp, phase);

  if (name.includes('deadlift') || name.includes('데드') || name.includes('rdl') || name.includes('good morning') || name.includes('hip thrust') || name.includes('힙 스러스트'))
    return analyzeHingePose(kp);

  if (name.includes('overhead') || name.includes('shoulder press') || name.includes('ohp') || name.includes('military') || name.includes('오버헤드') || name.includes('숄더 프레스'))
    return analyzeOverheadPose(kp, phase);

  if (name.includes('bench') || name.includes('chest') || name.includes('벤치') || name.includes('체스트') || name.includes('push') || name.includes('푸쉬'))
    return analyzePushPose(kp, phase);

  if (name.includes('row') || name.includes('pulldown') || name.includes('pull') || name.includes('lat') || name.includes('로우') || name.includes('풀다운') || name.includes('풀업') || name.includes('친업'))
    return analyzePullPose(kp, phase);

  return analyzeGenericPosture(kp);
}

// ─── SessionSkeletonOverlay ───────────────────────────────────────────────────

interface SessionSkeletonOverlayProps {
  keypoints: DetectedKeypoint[];
  width: number;
  height: number;
}

function SessionSkeletonOverlay({ keypoints, width, height }: SessionSkeletonOverlayProps) {
  const pts = keypoints.map(kp => ({ x: kp.x * width, y: kp.y * height, score: kp.score }));
  if (pts.filter(p => p.score >= 0.35).length < 5) return null;

  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      {COCO_CONNECTIONS.map(([f, t], i) => {
        const a = pts[f], b = pts[t];
        if (!a || !b || a.score < 0.35 || b.score < 0.35) return null;
        return (
          <Line
            key={`sk-${i}`}
            x1={a.x} y1={a.y} x2={b.x} y2={b.y}
            stroke={Colors.primary}
            strokeWidth={2.5}
            strokeOpacity={0.7}
          />
        );
      })}
      {pts.map((pt, i) =>
        pt.score >= 0.35 ? (
          <React.Fragment key={`kp-${i}`}>
            <SvgCircle cx={pt.x} cy={pt.y} r={5} fill={Colors.primary} fillOpacity={0.25} />
            <SvgCircle cx={pt.x} cy={pt.y} r={3} fill={Colors.primary} />
          </React.Fragment>
        ) : null,
      )}
    </Svg>
  );
}

// ─── Misc helpers ─────────────────────────────────────────────────────────────

function parseReps(repsStr: string): number {
  const match = repsStr.match(/\d+/);
  return match ? parseInt(match[0]) : 10;
}

function parseSets(setsStr: string): number {
  const match = setsStr.match(/\d+/);
  return match ? parseInt(match[0]) : 3;
}

function parseRestSeconds(restStr: string): number {
  const match = restStr.match(/\d+/);
  return match ? parseInt(match[0]) : 60;
}

interface ExerciseResult {
  name: string;
  nameKo: string;
  formScore: number;
  totalReps: number;
  sets: number;
  duration: number;
}

// ─── ProgramSessionScreen ─────────────────────────────────────────────────────

export default function ProgramSessionScreen() {
  const { programId, dayLabel } = useLocalSearchParams<{ programId: string; dayLabel: string }>();
  const insets = useSafeAreaInsets();
  const { programs, completeDay, activeProgram, addSession, exercises: exerciseTemplates, getDefaultReferenceForExercise } = useFitness();
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);
  const webBottomInset = Platform.OS === 'web' ? 34 : 0;
  const bottomPad = Math.max(insets.bottom, webBottomInset, 16);

  const program = programs.find(p => p.id === programId);
  const day = program?.days.find(d => d.dayLabel === dayLabel);
  const dayExercises = day?.exercises || [];

  const [currentExIndex, setCurrentExIndex] = useState(0);
  const [completedExResults, setCompletedExResults] = useState<ExerciseResult[]>([]);
  const [phase, setPhase] = useState<Phase>('overview');

  const [currentSet, setCurrentSet] = useState(1);
  const [currentRep, setCurrentRep] = useState(0);
  const [restTimer, setRestTimer] = useState(60);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [formScore, setFormScore] = useState(85);
  const [currentCue, setCurrentCue] = useState({ message: '', severity: 'good' as 'good' | 'warning' | 'danger' });
  const [showCue, setShowCue] = useState(false);
  const [breathePhase, setBreathePhase] = useState<'in' | 'out'>('in');
  const [dangerPaused, setDangerPaused] = useState(false);
  const [movementPhase, setMovementPhase] = useState('준비');
  const [showQuitModal, setShowQuitModal] = useState(false);
  const [allReps, setAllReps] = useState<RepData[][]>([[]]);

  // Camera + pose state
  const [liveKeypoints, setLiveKeypoints] = useState<DetectedKeypoint[] | null>(null);
  const [cameraLayout, setCameraLayout] = useState({ width: 350, height: 400 });

  // Refs
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cueRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const frameIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<string>(new Date().toISOString());
  const exStartTimeRef = useRef<number>(Date.now());
  const isMountedRef = useRef(true);
  const isCapturingRef = useRef(false);
  const liveKeypointsRef = useRef<DetectedKeypoint[] | null>(null);
  const movementPhaseRef = useRef('준비');
  const cameraRef = useRef<CameraView>(null);

  // Rep detection state: track vertical movement cycle of hips/shoulders
  const repPhaseRef = useRef<'up' | 'down' | 'none'>('none');
  const prevAvgYRef = useRef<number | null>(null);
  const repCooldownRef = useRef(false);

  // Real-time analysis tracking refs
  const repTimestampsRef = useRef<number[]>([]);
  const symmetryAccRef = useRef<number[]>([]);
  const phaseIndexRef = useRef<number>(0);
  const repErrorsRef = useRef<FormError[][]>([]);

  // Camera permission + pose detection
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const { isModelLoaded, detectFromBase64 } = usePoseDetection();

  const pulseValue = useSharedValue(1);

  useEffect(() => {
    pulseValue.value = withRepeat(
      withSequence(
        withTiming(1.08, { duration: 800, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 800, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      true,
    );
  }, []);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseValue.value }],
  }));

  const currentExercise = dayExercises[currentExIndex];
  const targetReps = currentExercise ? parseReps(currentExercise.reps) : 10;
  const targetSets = currentExercise ? parseSets(currentExercise.sets) : 3;
  const restSeconds = currentExercise ? parseRestSeconds(currentExercise.rest) : 60;

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearAllIntervals();
    };
  }, []);

  const clearAllIntervals = () => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (cueRef.current) { clearInterval(cueRef.current); cueRef.current = null; }
    if (frameIntervalRef.current) { clearInterval(frameIntervalRef.current); frameIntervalRef.current = null; }
  };

  // Ref to track current rep count for use in callbacks
  const currentRepRef = useRef(0);
  useEffect(() => { currentRepRef.current = currentRep; }, [currentRep]);

  // Pose-based rep detection: detects up/down movement cycles
  const detectRepFromKeypoints = useCallback((kps: DetectedKeypoint[]) => {
    if (phase !== 'active' || repCooldownRef.current) return;

    const visibleCount = kps.filter(k => k.score > 0.3).length;
    if (visibleCount < 7) return;

    // Get average Y of hips and shoulders (primary movement indicators)
    const indices = [5, 6, 11, 12]; // L/R shoulders + L/R hips
    let sumY = 0;
    let count = 0;
    for (const idx of indices) {
      const kp = kps[idx];
      if (kp && kp.score > 0.3) {
        sumY += kp.y;
        count++;
      }
    }
    if (count < 2) return;
    const avgY = sumY / count;

    const prev = prevAvgYRef.current;
    if (prev === null) {
      prevAvgYRef.current = avgY;
      return;
    }

    const delta = avgY - prev;
    const threshold = 0.015; // minimum movement to register phase change

    if (delta > threshold && repPhaseRef.current !== 'down') {
      // Moving down (Y increases = moving down in screen coords)
      repPhaseRef.current = 'down';
    } else if (delta < -threshold && repPhaseRef.current === 'down') {
      // Moving up after being down = one rep completed
      repPhaseRef.current = 'up';
      repCooldownRef.current = true;

      const newRep = currentRepRef.current + 1;
      if (newRep <= targetReps) {
        setCurrentRep(newRep);
        generateRepFeedback(newRep);

        if (newRep === targetReps) {
          // All reps completed with pose detection — auto complete set
          setTimeout(() => handleSetComplete(), 500);
        }
      }

      // Cooldown to prevent double-counting
      setTimeout(() => {
        repCooldownRef.current = false;
        repPhaseRef.current = 'none';
      }, 1200);
    }

    prevAvgYRef.current = avgY;
  }, [phase, targetReps]);

  // Frame capture: runs when phase=active AND model is loaded
  useEffect(() => {
    if (phase !== 'active' || !isModelLoaded || !cameraPermission?.granted) {
      if (frameIntervalRef.current) {
        clearInterval(frameIntervalRef.current);
        frameIntervalRef.current = null;
      }
      return;
    }

    frameIntervalRef.current = setInterval(() => {
      if (isCapturingRef.current || !cameraRef.current || !isMountedRef.current) return;
      isCapturingRef.current = true;
      void (async () => {
        try {
          const photo = await cameraRef.current!.takePictureAsync({
            base64: true, quality: 0.2, skipProcessing: true,
          });
          if (!photo?.base64 || !isMountedRef.current) return;
          const kps = await detectFromBase64(photo.base64, photo.width, photo.height);
          if (kps && isMountedRef.current) {
            setLiveKeypoints(kps);
            liveKeypointsRef.current = kps;
            // Collect real symmetry data per frame
            symmetryAccRef.current.push(computeSymmetryScore(kps));
            // Pose-based rep detection: track vertical movement of hips/shoulders
            detectRepFromKeypoints(kps);
          }
        } catch { /* ignore per-frame errors */ }
        finally { isCapturingRef.current = false; }
      })();
    }, 200);

    return () => {
      if (frameIntervalRef.current) {
        clearInterval(frameIntervalRef.current);
        frameIntervalRef.current = null;
      }
    };
  }, [phase, isModelLoaded, cameraPermission?.granted, detectFromBase64]);

  // Main active/rest phase logic
  useEffect(() => {
    if (phase === 'active') {
      timerRef.current = setInterval(() => {
        setElapsedSeconds(prev => prev + 1);
      }, 1000);

      // Reset rep detection state for new set
      repPhaseRef.current = 'none';
      prevAvgYRef.current = null;
      repCooldownRef.current = false;

      let cueIndex = 0;
      cueRef.current = setInterval(() => {
        const currentKps = liveKeypointsRef.current;
        const visibleCount = currentKps?.filter(k => k.score > 0.3).length ?? 0;

        if (visibleCount >= 7 && currentKps && currentExercise) {
          // Priority 1: Compare against reference video if available
          const matchedTemplate = exerciseTemplates.find(t =>
            t.name.toLowerCase().includes(currentExercise.name.toLowerCase().split(' ')[0]) ||
            currentExercise.name.toLowerCase().includes(t.name.toLowerCase().split(' ')[0]),
          );
          const refVideo = getDefaultReferenceForExercise(
            matchedTemplate?.id || currentExercise.name.toLowerCase().replace(/\s+/g, '_')
          );

          if (refVideo && refVideo.keypointFrames.length > 0) {
            // PRD: 3축 비교 (각도 40% + 좌표 60%, 단일 프레임)
            const comparison = compareToReference(currentKps, refVideo.keypointFrames);
            if (comparison) {
              const feedback = generateComparisonFeedback(comparison.score);
              // 등급 정보 포함 메시지
              const gradeMsg = `[${comparison.grade}] ${feedback.message}`;
              setCurrentCue({ message: gradeMsg, severity: feedback.severity });
              setFormScore(prev => Math.round(prev * 0.75 + comparison.score * 0.25));
              if (feedback.severity === 'danger') {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                Vibration.vibrate([0, 200, 100, 200]);
                setDangerPaused(true);
                setTimeout(() => setDangerPaused(false), 3000);
              } else if (feedback.severity === 'warning') {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              } else {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              }
              setShowCue(true);
              setTimeout(() => setShowCue(false), 3500);
              cueIndex++;
              return;
            }
          }

          // Priority 2: Hardcoded pose analysis (existing)
          const analysis = analyzeExercisePose(
            currentExercise.name,
            currentExercise.nameKo,
            currentKps,
            movementPhaseRef.current,
          );
          if (analysis) {
            setCurrentCue({ message: analysis.message, severity: analysis.severity });
            setFormScore(prev => Math.round(prev * 0.75 + analysis.score * 0.25));
            if (analysis.severity === 'danger') {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              Vibration.vibrate([0, 200, 100, 200]);
              setDangerPaused(true);
              setTimeout(() => setDangerPaused(false), 3000);
            } else if (analysis.severity === 'warning') {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            } else {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }
            setShowCue(true);
            setTimeout(() => setShowCue(false), 3500);
            cueIndex++;
            return;
          }
        }

        // Priority 3: No pose detected — show honest message
        if (visibleCount < 7) {
          setCurrentCue({ message: '포즈를 감지할 수 없습니다. 카메라 위치를 확인하세요.', severity: 'warning' });
          setShowCue(true);
          setTimeout(() => setShowCue(false), 3500);
        }
        cueIndex++;
      }, 5000);

      const breatheInterval = setInterval(() => {
        setBreathePhase(prev => prev === 'in' ? 'out' : 'in');
      }, 3000);

      return () => {
        clearAllIntervals();
        clearInterval(breatheInterval);
      };
    }

    if (phase === 'rest') {
      const restInterval = setInterval(() => {
        setRestTimer(prev => {
          if (prev <= 1) {
            clearInterval(restInterval);
            startNextSet();
            return restSeconds;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(restInterval);
    }
  }, [phase]);

  // Aggregate most frequent errors across all reps
  const aggregateTopErrors = (allErrors: FormError[][]): { label: string; count: number }[] => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const repErrs of allErrors) {
      for (const err of repErrs) {
        const existing = counts.get(err.id);
        if (existing) {
          existing.count++;
        } else {
          counts.set(err.id, { label: err.label, count: 1 });
        }
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count).slice(0, 3);
  };

  const generateRepFeedback = (repNum: number) => {
    const currentKps = liveKeypointsRef.current;
    const visibleCount = currentKps?.filter(k => k.score > 0.3).length ?? 0;

    // Match exercise to template for real analysis
    const matchedTemplate = currentExercise ? exerciseTemplates.find(t =>
      t.name.toLowerCase().includes(currentExercise.name.toLowerCase().split(' ')[0]) ||
      currentExercise.name.toLowerCase().includes(t.name.toLowerCase().split(' ')[0]),
    ) : undefined;

    // Real phase detection from joint angles
    let newPhase: string;
    if (visibleCount >= 7 && currentKps && matchedTemplate) {
      const phaseResult = detectMovementPhase(currentKps, matchedTemplate, phaseIndexRef.current);
      phaseIndexRef.current = phaseResult.phaseIndex;
      newPhase = phaseResult.phaseName;
    } else {
      newPhase = matchedTemplate?.phases?.[0] || '준비';
    }
    movementPhaseRef.current = newPhase;
    setMovementPhase(newPhase);

    // Record rep timestamp for tempo analysis
    repTimestampsRef.current.push(Date.now());

    // Try to get a real score from reference comparison or pose analysis
    let score = 0;
    if (visibleCount >= 7 && currentKps && currentExercise) {
      const refVideo = getDefaultReferenceForExercise(
        matchedTemplate?.id || currentExercise.name.toLowerCase().replace(/\s+/g, '_')
      );

      if (refVideo && refVideo.keypointFrames.length > 0) {
        const comparison = compareToReference(currentKps, refVideo.keypointFrames);
        if (comparison) {
          score = comparison.score;
        }
      }

      if (score === 0) {
        const analysis = analyzeExercisePose(
          currentExercise.name,
          currentExercise.nameKo,
          currentKps,
          newPhase,
        );
        if (analysis) {
          score = analysis.score;
        }
      }
    }

    // If no real score available, use a neutral base
    if (score === 0) {
      score = formScore; // maintain current score when no data
    }

    setFormScore(prev => Math.round((prev * 0.8) + (score * 0.2)));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    // Real muscle activation from template
    const muscleLoad = getMuscleActivation(matchedTemplate);

    // Real ROM from joint angles
    const romPercent = (visibleCount >= 7 && currentKps && matchedTemplate)
      ? computeROMPercent(currentKps, matchedTemplate)
      : 50;

    // Real tempo from timestamps
    const tempoResult = computeTempo(repTimestampsRef.current);

    // Real error detection from joint angle bounds
    const repErrors: string[] = [];
    if (visibleCount >= 7 && currentKps && matchedTemplate) {
      const detected = detectFormErrors(currentKps, matchedTemplate);
      for (const err of detected) repErrors.push(err.id);
      repErrorsRef.current.push(detected);
    } else if (score < 65) {
      repErrors.push('low_score');
    }

    const repData: RepData = {
      repNumber: repNum,
      formScore: score,
      romPercent,
      tempoSeconds: tempoResult.avgTempo || (matchedTemplate?.repDuration ?? 3),
      phase: newPhase,
      errors: repErrors,
      timestamp: Date.now(),
      muscleLoad,
    };

    setAllReps(prev => {
      const updated = [...prev];
      if (!updated[currentSet - 1]) updated[currentSet - 1] = [];
      updated[currentSet - 1] = [...updated[currentSet - 1], repData];
      return updated;
    });
  };

  const handleSetComplete = useCallback(() => {
    clearAllIntervals();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (currentSet >= targetSets) {
      finishExercise();
    } else {
      setPhase('rest');
      setRestTimer(restSeconds);
    }
  }, [currentSet, targetSets, restSeconds]);

  const startNextSet = () => {
    setCurrentSet(prev => prev + 1);
    setCurrentRep(0);
    setAllReps(prev => [...prev, []]);
    setPhase('active');
  };

  const finishExercise = () => {
    clearAllIntervals();
    const allRepData = allReps.flat();
    const avgScore = allRepData.length > 0
      ? Math.round(allRepData.reduce((a, r) => a + r.formScore, 0) / allRepData.length)
      : formScore;

    const exDuration = Math.round((Date.now() - exStartTimeRef.current) / 1000);

    const result: ExerciseResult = {
      name: currentExercise.name,
      nameKo: currentExercise.nameKo,
      formScore: avgScore,
      totalReps: allRepData.length,
      sets: currentSet,
      duration: exDuration,
    };

    const matchedTemplate = exerciseTemplates.find(t =>
      t.name.toLowerCase().includes(currentExercise.name.toLowerCase().split(' ')[0]) ||
      currentExercise.name.toLowerCase().includes(t.name.toLowerCase().split(' ')[0]),
    );

    const session: WorkoutSession = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      exerciseId: matchedTemplate?.id || currentExercise.name.toLowerCase().replace(/\s+/g, '_'),
      exerciseName: currentExercise.nameKo,
      startedAt: new Date(exStartTimeRef.current).toISOString(),
      completedAt: new Date().toISOString(),
      sets: allReps.map((reps, i) => ({
        setNumber: i + 1,
        reps,
        restSeconds: restSeconds,
      })),
      overallFormScore: avgScore,
      totalReps: allRepData.length,
      duration: exDuration,
      topErrors: aggregateTopErrors(repErrorsRef.current),
      romTrend: allRepData.map(r => r.romPercent),
      symmetryScore: symmetryAccRef.current.length > 0
        ? Math.round(symmetryAccRef.current.reduce((a, b) => a + b, 0) / symmetryAccRef.current.length)
        : 85,
      tempoConsistency: computeTempo(repTimestampsRef.current).consistency,
      topImprovement: avgScore >= 85 ? '전체적으로 우수한 폼' : '가동범위 개선',
      nextMission: avgScore >= 85 ? '깊이 5% 더 도전하기' : '템포 일정하게 유지하기',
      avgMuscleActivation: getMuscleActivation(matchedTemplate),
    };
    addSession(session);
    setCompletedExResults(prev => [...prev, result]);

    if (currentExIndex < dayExercises.length - 1) {
      setPhase('exercise-complete');
    } else {
      completeDay(dayLabel!);
      setPhase('day-complete');
    }
  };

  const startNextExercise = () => {
    const nextIdx = currentExIndex + 1;
    setCurrentExIndex(nextIdx);
    setPhase('ready');
    resetExerciseState();
  };

  const resetExerciseState = () => {
    setCurrentSet(1);
    setCurrentRep(0);
    setFormScore(85);
    setElapsedSeconds(0);
    setAllReps([[]]);
    movementPhaseRef.current = '준비';
    setMovementPhase('준비');
    setDangerPaused(false);
    setShowCue(false);
    setLiveKeypoints(null);
    liveKeypointsRef.current = null;
    repPhaseRef.current = 'none';
    prevAvgYRef.current = null;
    repCooldownRef.current = false;
    repTimestampsRef.current = [];
    symmetryAccRef.current = [];
    phaseIndexRef.current = 0;
    repErrorsRef.current = [];
    exStartTimeRef.current = Date.now();
  };

  const startExercise = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    resetExerciseState();
    setPhase('active');
  };

  const handleQuit = () => setShowQuitModal(true);

  const confirmQuit = () => {
    setShowQuitModal(false);
    clearAllIntervals();
    if (completedExResults.length > 0 && completedExResults.length === dayExercises.length) {
      completeDay(dayLabel!);
    }
    router.back();
  };

  const renderQuitModal = () => (
    <Modal visible={showQuitModal} transparent animationType="fade" onRequestClose={() => setShowQuitModal(false)}>
      <Pressable style={styles.quitOverlay} onPress={() => setShowQuitModal(false)}>
        <View style={styles.quitDialog}>
          <View style={styles.quitIconWrap}>
            <MaterialIcons name="pause-circle-outline" size={40} color={Colors.secondary} />
          </View>
          <Text style={styles.quitTitle}>운동 종료</Text>
          <Text style={styles.quitMessage}>
            {completedExResults.length}/{dayExercises.length} 종목 완료{'\n'}정말 종료할까요?
          </Text>
          <View style={styles.quitButtons}>
            <Pressable
              onPress={() => setShowQuitModal(false)}
              style={({ pressed }) => [styles.quitBtnContinue, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.quitBtnContinueText}>계속하기</Text>
            </Pressable>
            <Pressable
              onPress={confirmQuit}
              style={({ pressed }) => [styles.quitBtnExit, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.quitBtnExitText}>종료</Text>
            </Pressable>
          </View>
        </View>
      </Pressable>
    </Modal>
  );

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  if (!program || !day) {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <Text style={styles.errorText}>프로그램을 찾을 수 없어요</Text>
      </View>
    );
  }

  // ── Overview ────────────────────────────────────────────────────────────────

  if (phase === 'overview') {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} accessibilityLabel="운동 종료" accessibilityRole="button" style={styles.closeBtn}>
            <Ionicons name="close" size={24} color={Colors.textPrimary} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.overviewContent} showsVerticalScrollIndicator={false}>
          <Animated.View entering={FadeInDown.duration(400)} style={styles.overviewCenter}>
            <View style={styles.dayCircle}>
              <Text style={styles.dayCircleText}>{day.dayLabel}</Text>
            </View>
            <Text style={styles.overviewTitle}>{day.title}</Text>
            <Text style={styles.overviewFocus}>{day.focus}</Text>
            <Text style={styles.overviewCount}>{dayExercises.length}종목 순서대로 코칭</Text>
          </Animated.View>

          <View style={styles.exerciseSequence}>
            {dayExercises.map((ex, i) => (
              <Animated.View key={i} entering={FadeInDown.delay(100 + i * 60).duration(400)}>
                <View style={styles.seqItem}>
                  <View style={styles.seqIndex}>
                    <Text style={styles.seqIndexText}>{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.seqName}>{ex.nameKo}</Text>
                    <Text style={styles.seqDetail}>{ex.sets}세트 x {ex.reps} | 휴식 {ex.rest}</Text>
                  </View>
                  <View style={styles.seqEquipBadge}>
                    <Text style={styles.seqEquipText}>
                      {ex.equipmentType === 'machine' ? '머신' :
                       ex.equipmentType === 'barbell' ? '바벨' :
                       ex.equipmentType === 'dumbbell' ? '덤벨' :
                       ex.equipmentType === 'cable' ? '케이블' :
                       ex.equipmentType === 'bodyweight' ? '맨몸' : '기타'}
                    </Text>
                  </View>
                </View>
                {i < dayExercises.length - 1 && <View style={styles.seqLine} />}
              </Animated.View>
            ))}
          </View>

          <View style={styles.coachTip}>
            <MaterialIcons name="record-voice-over" size={20} color={Colors.primary} />
            <Text style={styles.coachTipText}>각 운동마다 카메라로 자세를 분석하고{'\n'}실시간 코칭을 제공합니다</Text>
          </View>
        </ScrollView>

        <Animated.View
          entering={FadeInUp.delay(300).duration(400)}
          style={[styles.overviewBottom, { paddingBottom: bottomPad }]}
        >
          <Pressable
            onPress={() => { setPhase('ready'); resetExerciseState(); }}
            accessibilityLabel="운동 시작"
            accessibilityRole="button"
            style={({ pressed }) => [styles.startAllBtn, pressed && { opacity: 0.9, transform: [{ scale: 0.97 }] }]}
          >
            <MaterialIcons name="play-arrow" size={28} color={Colors.textInverse} />
            <Text style={styles.startAllText}>운동 시작</Text>
          </Pressable>
        </Animated.View>
      </View>
    );
  }

  // ── Ready ───────────────────────────────────────────────────────────────────

  if (phase === 'ready') {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.topBar}>
          <Pressable onPress={handleQuit} accessibilityLabel="운동 종료" accessibilityRole="button" style={styles.closeBtn}>
            <Ionicons name="close" size={24} color={Colors.textPrimary} />
          </Pressable>
          <View style={styles.exProgressBadge}>
            <Text style={styles.exProgressText}>{currentExIndex + 1} / {dayExercises.length}</Text>
          </View>
        </View>

        <View style={styles.readyContent}>
          <Animated.View entering={FadeInDown.duration(500)} style={styles.readyCenter}>
            <Animated.View style={pulseStyle}>
              <View style={styles.readyCircle}>
                <MaterialIcons name="fitness-center" size={40} color={Colors.primary} />
              </View>
            </Animated.View>
            <Text style={styles.readyExName}>{currentExercise.nameKo}</Text>
            <Text style={styles.readyExInfo}>{targetSets}세트 x {targetReps}회 | 휴식 {restSeconds}초</Text>
            {currentExercise.note && (
              <Text style={styles.readyNote}>{currentExercise.note}</Text>
            )}

            <View style={styles.readyChecklist}>
              <View style={styles.checkItem}>
                <MaterialIcons name="videocam" size={18} color={Colors.primary} />
                <Text style={styles.checkText}>카메라 위치 확인</Text>
              </View>
              <View style={styles.checkItem}>
                <MaterialIcons name="accessibility-new" size={18} color={Colors.primary} />
                <Text style={styles.checkText}>전신이 보이는지 확인</Text>
              </View>
              <View style={styles.checkItem}>
                <MaterialIcons name="volume-up" size={18} color={Colors.primary} />
                <Text style={styles.checkText}>음성 코칭 (핸즈프리)</Text>
              </View>
            </View>
          </Animated.View>

          <Animated.View
            entering={FadeInUp.delay(300).duration(400)}
            style={[styles.readyBottom, { paddingBottom: bottomPad }]}
          >
            <Pressable
              onPress={startExercise}
              style={({ pressed }) => [styles.goBtn, pressed && { opacity: 0.9, transform: [{ scale: 0.97 }] }]}
            >
              <MaterialIcons name="play-arrow" size={36} color={Colors.textInverse} />
            </Pressable>
            <Text style={styles.goLabel}>탭하여 시작</Text>
          </Animated.View>
        </View>
        {renderQuitModal()}
      </View>
    );
  }

  // ── Rest ────────────────────────────────────────────────────────────────────

  if (phase === 'rest') {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.topBar}>
          <Pressable onPress={handleQuit} accessibilityLabel="운동 종료" accessibilityRole="button" style={styles.closeBtn}>
            <Ionicons name="close" size={24} color={Colors.textPrimary} />
          </Pressable>
          <View style={styles.exProgressBadge}>
            <Text style={styles.exProgressText}>{currentExIndex + 1} / {dayExercises.length}</Text>
          </View>
        </View>
        <View style={styles.restContent}>
          <Animated.View entering={FadeIn.duration(400)} style={styles.restCenter}>
            <Text style={styles.restExName}>{currentExercise.nameKo}</Text>
            <Text style={styles.restTitle}>휴식</Text>
            <ProgressRing
              size={160}
              strokeWidth={10}
              progress={(restTimer / restSeconds) * 100}
              color={Colors.info}
            >
              <Text style={styles.restTimer}>{restTimer}</Text>
              <Text style={styles.restTimerLabel}>초</Text>
            </ProgressRing>
            <Text style={styles.restInfo}>세트 {currentSet} 완료</Text>
            <Text style={styles.restNext}>다음: 세트 {currentSet + 1} / {targetSets}</Text>

            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                startNextSet();
              }}
              style={styles.skipBtn}
            >
              <Text style={styles.skipBtnText}>휴식 건너뛰기</Text>
              <MaterialIcons name="skip-next" size={20} color={Colors.primary} />
            </Pressable>
          </Animated.View>
        </View>
        {renderQuitModal()}
      </View>
    );
  }

  // ── Exercise complete ────────────────────────────────────────────────────────

  if (phase === 'exercise-complete') {
    const lastResult = completedExResults[completedExResults.length - 1];
    const nextEx = dayExercises[currentExIndex + 1];
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.topBar}>
          <Pressable onPress={handleQuit} accessibilityLabel="운동 종료" accessibilityRole="button" style={styles.closeBtn}>
            <Ionicons name="close" size={24} color={Colors.textPrimary} />
          </Pressable>
          <View style={styles.exProgressBadge}>
            <Text style={styles.exProgressText}>{currentExIndex + 1} / {dayExercises.length}</Text>
          </View>
        </View>
        <Animated.View entering={FadeIn.duration(400)} style={styles.exCompleteContent}>
          <MaterialIcons name="check-circle" size={56} color={Colors.primary} />
          <Text style={styles.exCompleteTitle}>{lastResult?.nameKo} 완료!</Text>
          <Text style={styles.exCompleteScore}>{lastResult?.formScore}%</Text>
          <Text style={styles.exCompleteScoreLabel}>폼 점수</Text>
          <Text style={styles.exCompleteSummary}>
            {lastResult?.totalReps}회 x {lastResult?.sets}세트 | {formatTime(lastResult?.duration || 0)}
          </Text>

          <View style={styles.exProgressSummary}>
            {dayExercises.map((_, i) => (
              <View
                key={i}
                style={[
                  styles.exProgressDot,
                  i <= currentExIndex && styles.exProgressDotDone,
                  i === currentExIndex + 1 && styles.exProgressDotNext,
                ]}
              />
            ))}
          </View>
          <Text style={styles.exProgressLabel}>
            {currentExIndex + 1}/{dayExercises.length} 종목 완료
          </Text>

          {nextEx && (
            <View style={styles.nextExCard}>
              <Text style={styles.nextExLabel}>다음 운동</Text>
              <Text style={styles.nextExName}>{nextEx.nameKo}</Text>
              <Text style={styles.nextExDetail}>{nextEx.sets}세트 x {nextEx.reps} | 휴식 {nextEx.rest}</Text>
            </View>
          )}
        </Animated.View>

        <Animated.View
          entering={FadeInUp.delay(300).duration(400)}
          style={[styles.overviewBottom, { paddingBottom: bottomPad }]}
        >
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
              startNextExercise();
            }}
            style={({ pressed }) => [styles.nextExBtn, pressed && { opacity: 0.9, transform: [{ scale: 0.97 }] }]}
          >
            <Text style={styles.nextExBtnText}>다음 운동</Text>
            <MaterialIcons name="arrow-forward" size={22} color={Colors.textInverse} />
          </Pressable>
        </Animated.View>
        {renderQuitModal()}
      </View>
    );
  }

  // ── Day complete ─────────────────────────────────────────────────────────────

  if (phase === 'day-complete') {
    const totalDuration = completedExResults.reduce((a, r) => a + r.duration, 0);
    const avgFormScore = completedExResults.length > 0
      ? Math.round(completedExResults.reduce((a, r) => a + r.formScore, 0) / completedExResults.length)
      : 0;
    const totalReps = completedExResults.reduce((a, r) => a + r.totalReps, 0);

    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <ScrollView contentContainerStyle={styles.dayCompleteScroll} showsVerticalScrollIndicator={false}>
          <Animated.View entering={FadeIn.duration(500)} style={styles.dayCompleteContent}>
            <MaterialIcons name="emoji-events" size={64} color={Colors.accent} />
            <Text style={styles.dayCompleteTitle}>오늘 운동 완료!</Text>
            <Text style={styles.dayCompleteDay}>{day.dayLabel} - {day.title}</Text>

            <View style={styles.daySummaryRow}>
              <View style={styles.daySummaryItem}>
                <Text style={styles.daySummaryValue}>{avgFormScore}%</Text>
                <Text style={styles.daySummaryLabel}>평균 폼</Text>
              </View>
              <View style={styles.daySummaryItem}>
                <Text style={styles.daySummaryValue}>{completedExResults.length}</Text>
                <Text style={styles.daySummaryLabel}>종목</Text>
              </View>
              <View style={styles.daySummaryItem}>
                <Text style={styles.daySummaryValue}>{totalReps}</Text>
                <Text style={styles.daySummaryLabel}>총 반복</Text>
              </View>
              <View style={styles.daySummaryItem}>
                <Text style={styles.daySummaryValue}>{formatTime(totalDuration)}</Text>
                <Text style={styles.daySummaryLabel}>시간</Text>
              </View>
            </View>

            <Text style={styles.exResultsTitle}>종목별 결과</Text>
            {completedExResults.map((r, i) => (
              <Animated.View key={i} entering={FadeInDown.delay(200 + i * 80).duration(400)}>
                <View style={styles.exResultRow}>
                  <View style={styles.exResultIdx}>
                    <Ionicons name="checkmark" size={14} color={Colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.exResultName}>{r.nameKo}</Text>
                    <Text style={styles.exResultDetail}>
                      {r.totalReps}회 x {r.sets}세트 | {formatTime(r.duration)}
                    </Text>
                  </View>
                  <View style={[
                    styles.exScoreBadge,
                    { backgroundColor: r.formScore >= 85 ? `${Colors.formGood}20` : r.formScore >= 65 ? `${Colors.formWarning}20` : `${Colors.formDanger}20` },
                  ]}>
                    <Text style={[
                      styles.exScoreText,
                      { color: r.formScore >= 85 ? Colors.formGood : r.formScore >= 65 ? Colors.formWarning : Colors.formDanger },
                    ]}>{r.formScore}%</Text>
                  </View>
                </View>
              </Animated.View>
            ))}
          </Animated.View>
          <View style={{ height: 100 }} />
        </ScrollView>

        <View style={[styles.overviewBottom, { paddingBottom: bottomPad }]}>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              router.back();
            }}
            style={({ pressed }) => [styles.doneBtn, pressed && { opacity: 0.9, transform: [{ scale: 0.97 }] }]}
          >
            <Ionicons name="checkmark" size={24} color={Colors.textInverse} />
            <Text style={styles.doneBtnText}>완료</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // ── Active session ───────────────────────────────────────────────────────────

  const hasCamera = cameraPermission?.granted ?? false;

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.sessionHeader}>
        <Pressable onPress={handleQuit} accessibilityLabel="운동 종료" accessibilityRole="button" style={styles.closeBtn}>
          <Ionicons name="close" size={24} color={Colors.textPrimary} />
        </Pressable>
        <View style={styles.sessionHeaderCenter}>
          <Text style={styles.sessionExName} numberOfLines={1}>{currentExercise?.nameKo}</Text>
          <View style={styles.exProgressBadgeSmall}>
            <Text style={styles.exProgressTextSmall}>{currentExIndex + 1}/{dayExercises.length}</Text>
          </View>
        </View>
        <View style={styles.timerBadge}>
          <MaterialIcons name="timer" size={16} color={Colors.textSecondary} />
          <Text style={styles.timerText}>{formatTime(elapsedSeconds)}</Text>
        </View>
      </View>

      {/* Camera view */}
      <View
        style={styles.cameraView}
        onLayout={e => {
          const { width, height } = e.nativeEvent.layout;
          setCameraLayout({ width, height });
        }}
      >
        {hasCamera ? (
          <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="front" />
        ) : (
          <View style={styles.cameraPlaceholder}>
            <MaterialIcons name="videocam-off" size={36} color={Colors.textTertiary} />
            <Text style={styles.cameraLabel}>카메라 권한 없음</Text>
            <Pressable
              onPress={requestCameraPermission}
              style={({ pressed }) => [styles.permBtn, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.permBtnText}>권한 허용</Text>
            </Pressable>
          </View>
        )}

        {/* Skeleton overlay */}
        {hasCamera && liveKeypoints && (
          <SessionSkeletonOverlay
            keypoints={liveKeypoints}
            width={cameraLayout.width}
            height={cameraLayout.height}
          />
        )}

        {/* Movement phase badge */}
        <View style={styles.phaseBadge}>
          <View style={[styles.phaseDot, { backgroundColor: Colors.primary }]} />
          <Text style={styles.phaseText}>{movementPhase}</Text>
        </View>

        {/* Form score ring */}
        <View style={styles.formScoreFloat}>
          <ProgressRing
            size={56}
            strokeWidth={4}
            progress={formScore}
            color={formScore >= 85 ? Colors.formGood : formScore >= 65 ? Colors.formWarning : Colors.formDanger}
          >
            <Text style={styles.formScoreText}>{formScore}</Text>
          </ProgressRing>
        </View>

        {/* Danger overlay */}
        {dangerPaused && (
          <Animated.View entering={FadeIn.duration(200)} style={styles.dangerOverlay}>
            <MaterialIcons name="pause-circle-filled" size={48} color={Colors.formDanger} />
            <Text style={styles.dangerText}>자세를 점검하세요</Text>
          </Animated.View>
        )}

        {/* Breathe cue */}
        <View style={styles.breatheIndicator}>
          <View style={[styles.breatheDot, { backgroundColor: breathePhase === 'in' ? Colors.breatheIn : Colors.breatheOut }]} />
          <Text style={[styles.breatheText, { color: breathePhase === 'in' ? Colors.breatheIn : Colors.breatheOut }]}>
            {breathePhase === 'in' ? '들이쉬기' : '내쉬기'}
          </Text>
        </View>

        {/* AI model status badge */}
        {hasCamera && !isModelLoaded && (
          <View style={styles.modelBadge}>
            <Text style={styles.modelBadgeText}>AI 분석 로딩 중...</Text>
          </View>
        )}
        {hasCamera && isModelLoaded && liveKeypoints && liveKeypoints.filter(k => k.score > 0.3).length >= 7 && (
          <View style={[styles.modelBadge, { backgroundColor: `${Colors.formGood}22` }]}>
            <View style={[styles.modelBadgeDot, { backgroundColor: Colors.formGood }]} />
            <Text style={[styles.modelBadgeText, { color: Colors.formGood }]}>포즈 분석 활성</Text>
          </View>
        )}
      </View>

      {/* Session bottom controls */}
      <View style={styles.sessionBottom}>
        <View style={styles.repDisplay}>
          <Text style={styles.repCount}>{currentRep}</Text>
          <Text style={styles.repLabel}>/ {targetReps}회</Text>
        </View>

        <View style={styles.setIndicator}>
          {Array.from({ length: targetSets }).map((_, i) => (
            <View
              key={i}
              style={[
                styles.setDot,
                i < currentSet - 1 && styles.setDotComplete,
                i === currentSet - 1 && styles.setDotActive,
              ]}
            />
          ))}
          <Text style={styles.setText}>세트 {currentSet}/{targetSets}</Text>
        </View>

        <View style={styles.statusRow}>
          <View style={[styles.statusItem, { backgroundColor: `${Colors.formGood}12` }]}>
            <View style={[styles.statusDot, { backgroundColor: Colors.formGood }]} />
            <Text style={[styles.statusLabel, { color: Colors.formGood }]}>폼</Text>
          </View>
          <View style={[styles.statusItem, { backgroundColor: `${breathePhase === 'in' ? Colors.breatheIn : Colors.breatheOut}12` }]}>
            <View style={[styles.statusDot, { backgroundColor: breathePhase === 'in' ? Colors.breatheIn : Colors.breatheOut }]} />
            <Text style={[styles.statusLabel, { color: breathePhase === 'in' ? Colors.breatheIn : Colors.breatheOut }]}>호흡</Text>
          </View>
          <View style={[styles.statusItem, { backgroundColor: `${Colors.rhythmGood}12` }]}>
            <View style={[styles.statusDot, { backgroundColor: Colors.rhythmGood }]} />
            <Text style={[styles.statusLabel, { color: Colors.rhythmGood }]}>리듬</Text>
          </View>
        </View>

        <FormFeedbackBanner
          message={currentCue.message}
          severity={currentCue.severity}
          visible={showCue}
        />

        {/* Manual set control buttons */}
        <View style={styles.setControlRow}>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
              handleSetComplete();
            }}
            style={({ pressed }) => [styles.completeSetBtn, pressed && { opacity: 0.85 }]}
          >
            <MaterialIcons name="check" size={20} color={Colors.textInverse} />
            <Text style={styles.completeSetBtnText}>세트 완료</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              handleSetComplete();
            }}
            style={({ pressed }) => [styles.skipSetBtn, pressed && { opacity: 0.85 }]}
          >
            <MaterialIcons name="skip-next" size={20} color={Colors.secondary} />
            <Text style={styles.skipSetBtnText}>건너뛰기</Text>
          </Pressable>
        </View>
      </View>
      {renderQuitModal()}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  errorText: { fontSize: 16, color: Colors.textSecondary, textAlign: 'center', marginTop: 40 },
  topBar: { paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 10 },
  closeBtn: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.bgCard,
    alignItems: 'center', justifyContent: 'center', zIndex: 10,
  },
  exProgressBadge: {
    backgroundColor: `${Colors.primary}20`, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16,
  },
  exProgressText: { fontSize: 13, fontWeight: '700' as const, color: Colors.primary },

  overviewContent: { paddingHorizontal: 24, paddingBottom: 100 },
  overviewCenter: { alignItems: 'center', paddingTop: 20, marginBottom: 24 },
  dayCircle: {
    width: 70, height: 70, borderRadius: 35, backgroundColor: `${Colors.primary}15`,
    alignItems: 'center', justifyContent: 'center', marginBottom: 16,
  },
  dayCircleText: { fontSize: 18, fontWeight: '700' as const, color: Colors.primary },
  overviewTitle: { fontSize: 24, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 6 },
  overviewFocus: { fontSize: 14, color: Colors.textSecondary, marginBottom: 4 },
  overviewCount: { fontSize: 14, color: Colors.primary, fontWeight: '600' as const },

  exerciseSequence: { marginBottom: 20 },
  seqItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.bgCard, padding: 14, borderRadius: 12,
    borderWidth: 1, borderColor: Colors.border,
  },
  seqIndex: {
    width: 28, height: 28, borderRadius: 14, backgroundColor: `${Colors.primary}15`,
    alignItems: 'center', justifyContent: 'center',
  },
  seqIndexText: { fontSize: 13, fontWeight: '700' as const, color: Colors.primary },
  seqName: { fontSize: 15, fontWeight: '600' as const, color: Colors.textPrimary },
  seqDetail: { fontSize: 12, color: Colors.textTertiary, marginTop: 2 },
  seqEquipBadge: { backgroundColor: Colors.bgElevated, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  seqEquipText: { fontSize: 10, fontWeight: '600' as const, color: Colors.textSecondary },
  seqLine: { width: 2, height: 12, backgroundColor: Colors.border, marginLeft: 25 },

  coachTip: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    backgroundColor: `${Colors.primary}10`, borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: `${Colors.primary}30`,
  },
  coachTipText: { fontSize: 13, color: Colors.textSecondary, flex: 1, lineHeight: 19 },

  overviewBottom: { paddingHorizontal: 20, paddingTop: 12, backgroundColor: Colors.bg },
  startAllBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: Colors.primary, paddingVertical: 16, borderRadius: 14,
  },
  startAllText: { fontSize: 17, fontWeight: '700' as const, color: Colors.textInverse },

  readyContent: { flex: 1, justifyContent: 'space-between' },
  readyCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  readyCircle: {
    width: 100, height: 100, borderRadius: 50, backgroundColor: `${Colors.primary}15`,
    alignItems: 'center', justifyContent: 'center', marginBottom: 20,
  },
  readyExName: { fontSize: 24, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 6, textAlign: 'center' },
  readyExInfo: { fontSize: 16, color: Colors.textSecondary, marginBottom: 4 },
  readyNote: { fontSize: 13, color: Colors.primary, fontWeight: '500' as const, marginBottom: 24, fontStyle: 'italic' },
  readyChecklist: { gap: 12, width: '100%', maxWidth: 260 },
  checkItem: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkText: { fontSize: 15, color: Colors.textSecondary },
  readyBottom: { alignItems: 'center', paddingHorizontal: 20, gap: 12 },
  goBtn: {
    width: 80, height: 80, borderRadius: 40, backgroundColor: Colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  goLabel: { fontSize: 14, color: Colors.textTertiary },

  sessionHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 8,
  },
  sessionHeaderCenter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sessionExName: { fontSize: 15, fontWeight: '600' as const, color: Colors.textPrimary, maxWidth: 140 },
  exProgressBadgeSmall: {
    backgroundColor: `${Colors.primary}15`, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10,
  },
  exProgressTextSmall: { fontSize: 11, fontWeight: '600' as const, color: Colors.primary },
  timerBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.bgCard,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
  },
  timerText: { fontSize: 15, fontWeight: '600' as const, color: Colors.textPrimary },

  cameraView: {
    flex: 1, marginHorizontal: 16, marginBottom: 8, borderRadius: 20,
    overflow: 'hidden', position: 'relative',
  },
  cameraPlaceholder: {
    flex: 1, backgroundColor: Colors.bgCard, alignItems: 'center', justifyContent: 'center',
    borderRadius: 20, borderWidth: 1, borderColor: Colors.border, gap: 10,
  },
  cameraLabel: { fontSize: 14, color: Colors.textTertiary },

  permBtn: {
    marginTop: 4, backgroundColor: `${Colors.primary}20`, paddingHorizontal: 20,
    paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: `${Colors.primary}40`,
  },
  permBtnText: { fontSize: 13, fontWeight: '600' as const, color: Colors.primary },

  phaseBadge: {
    position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center',
    gap: 6, backgroundColor: 'rgba(8,8,14,0.8)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16,
  },
  phaseDot: { width: 8, height: 8, borderRadius: 4 },
  phaseText: { fontSize: 13, color: Colors.textPrimary, fontWeight: '500' as const },
  formScoreFloat: { position: 'absolute', top: 12, right: 12 },
  formScoreText: { fontSize: 16, fontWeight: '700' as const, color: Colors.textPrimary },
  dangerOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(255,107,107,0.15)', borderRadius: 20,
    alignItems: 'center', justifyContent: 'center',
  },
  dangerText: { fontSize: 18, fontWeight: '700' as const, color: Colors.formDanger, marginTop: 8 },
  breatheIndicator: {
    position: 'absolute', bottom: 12, left: 12, flexDirection: 'row', alignItems: 'center',
    gap: 6, backgroundColor: 'rgba(8,8,14,0.8)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16,
  },
  breatheDot: { width: 8, height: 8, borderRadius: 4 },
  breatheText: { fontSize: 12, fontWeight: '500' as const },

  modelBadge: {
    position: 'absolute', bottom: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: 'rgba(8,8,14,0.75)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12,
  },
  modelBadgeDot: { width: 6, height: 6, borderRadius: 3 },
  modelBadgeText: { fontSize: 10, color: Colors.textTertiary, fontWeight: '500' as const },

  sessionBottom: { paddingHorizontal: 20, paddingBottom: 20, gap: 12 },
  repDisplay: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 4 },
  repCount: { fontSize: 48, fontWeight: '700' as const, color: Colors.textPrimary },
  repLabel: { fontSize: 18, color: Colors.textSecondary, fontWeight: '500' as const },
  setIndicator: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  setDot: {
    width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.bgCard,
    borderWidth: 1, borderColor: Colors.border,
  },
  setDotComplete: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  setDotActive: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  setText: { fontSize: 13, color: Colors.textSecondary, marginLeft: 4 },
  statusRow: { flexDirection: 'row', gap: 8 },
  statusItem: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 8, borderRadius: 10, gap: 6,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusLabel: { fontSize: 13, fontWeight: '600' as const },

  restContent: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  restCenter: { alignItems: 'center', gap: 16 },
  restExName: { fontSize: 14, color: Colors.textSecondary, fontWeight: '500' as const },
  restTitle: { fontSize: 22, fontWeight: '700' as const, color: Colors.textSecondary },
  restTimer: { fontSize: 36, fontWeight: '700' as const, color: Colors.textPrimary },
  restTimerLabel: { fontSize: 12, color: Colors.textTertiary },
  restInfo: { fontSize: 16, fontWeight: '600' as const, color: Colors.textPrimary },
  restNext: { fontSize: 14, color: Colors.textSecondary },
  skipBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20,
    paddingVertical: 10, borderRadius: 20, borderWidth: 1, borderColor: Colors.primary, marginTop: 8,
  },
  skipBtnText: { fontSize: 14, fontWeight: '600' as const, color: Colors.primary },

  exCompleteContent: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 8 },
  exCompleteTitle: { fontSize: 22, fontWeight: '700' as const, color: Colors.textPrimary, marginTop: 8 },
  exCompleteScore: { fontSize: 48, fontWeight: '700' as const, color: Colors.formGood },
  exCompleteScoreLabel: { fontSize: 14, color: Colors.textSecondary },
  exCompleteSummary: { fontSize: 13, color: Colors.textTertiary },
  exProgressSummary: { flexDirection: 'row', gap: 8, marginTop: 16 },
  exProgressDot: {
    width: 12, height: 12, borderRadius: 6, backgroundColor: Colors.bgCard,
    borderWidth: 1, borderColor: Colors.border,
  },
  exProgressDotDone: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  exProgressDotNext: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  exProgressLabel: { fontSize: 12, color: Colors.textTertiary, marginTop: 4 },
  nextExCard: {
    backgroundColor: Colors.bgCard, borderRadius: 12, padding: 16, marginTop: 20,
    width: '100%', borderWidth: 1, borderColor: Colors.border,
  },
  nextExLabel: { fontSize: 11, fontWeight: '600' as const, color: Colors.primary, marginBottom: 4 },
  nextExName: { fontSize: 17, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 2 },
  nextExDetail: { fontSize: 13, color: Colors.textSecondary },
  nextExBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: Colors.primary, paddingVertical: 16, borderRadius: 14,
  },
  nextExBtnText: { fontSize: 17, fontWeight: '700' as const, color: Colors.textInverse },

  dayCompleteScroll: { paddingHorizontal: 24, paddingTop: 20 },
  dayCompleteContent: { alignItems: 'center', gap: 8 },
  dayCompleteTitle: { fontSize: 26, fontWeight: '700' as const, color: Colors.textPrimary, marginTop: 8 },
  dayCompleteDay: { fontSize: 14, color: Colors.textSecondary },
  daySummaryRow: {
    flexDirection: 'row', backgroundColor: Colors.bgCard, borderRadius: 14, padding: 16,
    borderWidth: 1, borderColor: Colors.border, marginTop: 16, width: '100%', justifyContent: 'space-around',
  },
  daySummaryItem: { alignItems: 'center', gap: 4 },
  daySummaryValue: { fontSize: 20, fontWeight: '700' as const, color: Colors.textPrimary },
  daySummaryLabel: { fontSize: 11, color: Colors.textTertiary },
  exResultsTitle: { fontSize: 16, fontWeight: '700' as const, color: Colors.textPrimary, alignSelf: 'flex-start', marginTop: 20, marginBottom: 4 },
  exResultRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.bgCard, padding: 12, borderRadius: 10,
    borderWidth: 1, borderColor: Colors.border, marginTop: 8, width: '100%',
  },
  exResultIdx: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: `${Colors.primary}20`,
    alignItems: 'center', justifyContent: 'center',
  },
  exResultName: { fontSize: 14, fontWeight: '600' as const, color: Colors.textPrimary },
  exResultDetail: { fontSize: 12, color: Colors.textTertiary, marginTop: 2 },
  exScoreBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  exScoreText: { fontSize: 14, fontWeight: '700' as const },
  doneBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: Colors.primary, paddingVertical: 16, borderRadius: 14,
  },
  doneBtnText: { fontSize: 17, fontWeight: '700' as const, color: Colors.textInverse },

  setControlRow: {
    flexDirection: 'row', gap: 10, marginTop: 4,
  },
  completeSetBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: Colors.primary, paddingVertical: 14, borderRadius: 12,
  },
  completeSetBtnText: { fontSize: 15, fontWeight: '700' as const, color: Colors.textInverse },
  skipSetBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
    paddingHorizontal: 18, paddingVertical: 14, borderRadius: 12,
    backgroundColor: `${Colors.secondary}12`, borderWidth: 1, borderColor: `${Colors.secondary}30`,
  },
  skipSetBtnText: { fontSize: 14, fontWeight: '600' as const, color: Colors.secondary },

  quitOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center',
    padding: 24,
  },
  quitDialog: {
    backgroundColor: Colors.bgCard, borderRadius: 20, padding: 28, width: '100%', maxWidth: 320,
    alignItems: 'center', borderWidth: 1, borderColor: Colors.border,
  },
  quitIconWrap: { marginBottom: 12 },
  quitTitle: { fontSize: 18, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 8 },
  quitMessage: { fontSize: 14, color: Colors.textSecondary, textAlign: 'center', lineHeight: 20, marginBottom: 20 },
  quitButtons: { flexDirection: 'row', gap: 12, width: '100%' },
  quitBtnContinue: {
    flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: Colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  quitBtnContinueText: { fontSize: 15, fontWeight: '700' as const, color: Colors.textInverse },
  quitBtnExit: {
    flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: `${Colors.secondary}15`,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: `${Colors.secondary}30`,
  },
  quitBtnExitText: { fontSize: 15, fontWeight: '600' as const, color: Colors.secondary },
});
