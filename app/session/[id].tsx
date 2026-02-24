import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
  Alert,
  Vibration,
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
import { Colors } from '@/constants/colors';
import { useFitness, RepData, WorkoutSession, MuscleActivation } from '@/context/FitnessContext';
import { FormFeedbackBanner } from '@/components/FormFeedbackBanner';
import { ProgressRing } from '@/components/ProgressRing';
import { compareToReference, generateComparisonFeedback } from '@/utils/poseComparison';

type Phase = 'ready' | 'active' | 'paused' | 'rest' | 'complete';

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { exercises, addSession, profile, getDefaultReferenceForExercise } = useFitness();
  const exercise = exercises.find(e => e.id === id);
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);

  const [phase, setPhase] = useState<Phase>('ready');
  const [currentSet, setCurrentSet] = useState(1);
  const [currentRep, setCurrentRep] = useState(0);
  const [targetReps] = useState(10);
  const [targetSets] = useState(3);
  const [restTimer, setRestTimer] = useState(60);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [currentCue, setCurrentCue] = useState({ message: '', severity: 'good' as 'good' | 'warning' | 'danger' });
  const [showCue, setShowCue] = useState(false);
  const [formScore, setFormScore] = useState(88);
  const [allReps, setAllReps] = useState<RepData[][]>([[]]);
  const [movementPhase, setMovementPhase] = useState('준비');
  const [dangerPaused, setDangerPaused] = useState(false);
  const [breathePhase, setBreathePhase] = useState<'in' | 'out'>('in');
  const [lastPraise, setLastPraise] = useState('');

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cueRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<string>(new Date().toISOString());
  const prevErrorRef = useRef<string>('');

  const pulseValue = useSharedValue(1);

  useEffect(() => {
    pulseValue.value = withRepeat(
      withSequence(
        withTiming(1.08, { duration: 800, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 800, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      true
    );
  }, []);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseValue.value }],
  }));

  useEffect(() => {
    if (phase === 'active') {
      timerRef.current = setInterval(() => {
        setElapsedSeconds(prev => prev + 1);
      }, 1000);

      // No auto rep counting — user must manually count reps or use pose detection

      let cueIndex = 0;
      cueRef.current = setInterval(() => {
        if (!exercise) return;

        // Check if reference video exists for this exercise
        const refVideo = getDefaultReferenceForExercise(exercise.id);
        if (refVideo && refVideo.keypointFrames.length > 0) {
          // When reference exists, show reference-based guidance
          const cueMessages = [
            '레퍼런스 폼을 참고하여 자세를 유지하세요.',
            '레퍼런스 영상의 동작을 따라해보세요.',
            '모범 자세와 비교하며 운동하세요.',
          ];
          setCurrentCue({ message: cueMessages[cueIndex % cueMessages.length], severity: 'good' });
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        } else {
          // No reference: show exercise-specific tips from commonErrors
          const errorPool = exercise.commonErrors;
          const tipMessages = [
            '카메라로 자세를 확인하세요.',
            '기록실에서 모범 영상을 등록하면 더 정확한 코칭을 받을 수 있어요.',
            ...errorPool.filter(e => e.severity === 'warning').map(e => e.cueKo),
          ];
          const msg = tipMessages[cueIndex % tipMessages.length];
          setCurrentCue({ message: msg, severity: 'warning' });
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }

        setShowCue(true);
        setTimeout(() => setShowCue(false), 3500);
        cueIndex++;
      }, 5000);

      const breatheInterval = setInterval(() => {
        setBreathePhase(prev => prev === 'in' ? 'out' : 'in');
      }, 3000);

      return () => {
        if (timerRef.current) clearInterval(timerRef.current);
        if (cueRef.current) clearInterval(cueRef.current);
        clearInterval(breatheInterval);
      };
    }

    if (phase === 'rest') {
      const restInterval = setInterval(() => {
        setRestTimer(prev => {
          if (prev <= 1) {
            clearInterval(restInterval);
            startNextSet();
            return 60;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(restInterval);
    }
  }, [phase]);

  const generateRepFeedback = (repNum: number) => {
    const phases = exercise?.phases || ['준비'];
    const phaseIdx = repNum % phases.length;
    setMovementPhase(phases[phaseIdx]);

    // Use current form score as baseline (no random generation)
    const score = formScore;
    setFormScore(prev => Math.round((prev * 0.8) + (score * 0.2)));

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const errors: string[] = [];
    if (score < 65 && exercise) {
      errors.push('폼 보정 필요');
    }

    const muscleLoad: MuscleActivation[] = exercise?.muscleActivationMap.map(m => ({
      muscle: m.muscle,
      estimatedLoad: m.estimatedLoad,
    })) || [];

    const repData: RepData = {
      repNumber: repNum,
      formScore: score,
      romPercent: 80,
      tempoSeconds: exercise?.repDuration || 3,
      phase: phases[phaseIdx],
      errors,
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
    if (timerRef.current) clearInterval(timerRef.current);
    if (cueRef.current) clearInterval(cueRef.current);

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    if (currentSet >= targetSets) {
      finishWorkout();
    } else {
      setPhase('rest');
      setRestTimer(60);
    }
  }, [currentSet, targetSets, allReps, elapsedSeconds]);

  const startNextSet = () => {
    setCurrentSet(prev => prev + 1);
    setCurrentRep(0);
    setAllReps(prev => [...prev, []]);
    setPhase('active');
  };

  const finishWorkout = () => {
    setPhase('complete');

    const allRepData = allReps.flat();
    const avgFormScore = allRepData.length > 0
      ? Math.round(allRepData.reduce((a, r) => a + r.formScore, 0) / allRepData.length)
      : formScore;

    const errorCounts: { [key: string]: number } = {};
    allRepData.forEach(r => r.errors.forEach(e => {
      errorCounts[e] = (errorCounts[e] || 0) + 1;
    }));
    const topErrors = Object.entries(errorCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([label, count]) => ({ label, count }));

    const topImprovement = topErrors.length > 0 ? topErrors[0].label : '전체적으로 우수한 폼';
    const nextMission = avgFormScore >= 85
      ? '깊이 5% 더 도전하기'
      : avgFormScore >= 70
        ? '템포 일정하게 유지하기'
        : '가벼운 무게로 폼 완성하기';

    const avgMuscleActivation: MuscleActivation[] = exercise?.muscleActivationMap.map(m => {
      const loads = allRepData.flatMap(r => r.muscleLoad.filter(ml => ml.muscle === m.muscle).map(ml => ml.estimatedLoad));
      return {
        muscle: m.muscle,
        estimatedLoad: loads.length > 0 ? Math.round(loads.reduce((a, b) => a + b, 0) / loads.length) : m.estimatedLoad,
      };
    }) || [];

    const session: WorkoutSession = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      exerciseId: exercise?.id || '',
      exerciseName: exercise?.nameKo || '',
      startedAt: startTimeRef.current,
      completedAt: new Date().toISOString(),
      sets: allReps.map((reps, i) => ({
        setNumber: i + 1,
        reps,
        restSeconds: 60,
      })),
      overallFormScore: avgFormScore,
      totalReps: allRepData.length,
      duration: elapsedSeconds,
      topErrors,
      romTrend: allRepData.map(r => r.romPercent),
      symmetryScore: 82 + Math.floor(Math.random() * 15),
      tempoConsistency: 78 + Math.floor(Math.random() * 20),
      topImprovement,
      nextMission,
      avgMuscleActivation,
    };

    addSession(session);

    setTimeout(() => {
      router.replace({ pathname: '/report/[id]', params: { id: session.id } });
    }, 2000);
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  if (!exercise) {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <Text style={{ color: Colors.textSecondary, textAlign: 'center', marginTop: 40 }}>
          운동을 찾을 수 없어요
        </Text>
      </View>
    );
  }

  if (phase === 'ready') {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} accessibilityLabel="세션 종료" accessibilityRole="button" style={styles.closeBtn}>
            <Ionicons name="close" size={24} color={Colors.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.readyContent}>
          <Animated.View entering={FadeInDown.duration(500)} style={styles.readyCenter}>
            <Animated.View style={pulseStyle}>
              <View style={styles.readyCircle}>
                <MaterialIcons name={exercise.iconName as any} size={48} color={Colors.primary} />
              </View>
            </Animated.View>
            <Text style={styles.readyTitle}>{exercise.nameKo}</Text>
            <Text style={styles.readyInfo}>{targetSets}세트 x {targetReps}회</Text>
            <Text style={styles.demoText}>{exercise.demoSeconds}초 데모 후 시작</Text>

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
                <MaterialIcons name="wb-sunny" size={18} color={Colors.primary} />
                <Text style={styles.checkText}>충분한 조명</Text>
              </View>
              <View style={styles.checkItem}>
                <MaterialIcons name="volume-up" size={18} color={Colors.primary} />
                <Text style={styles.checkText}>음성 코칭 (핸즈프리)</Text>
              </View>
            </View>
          </Animated.View>

          <Animated.View
            entering={FadeInUp.delay(300).duration(400)}
            style={[styles.readyBottom, { paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 34 : 20) }]}
          >
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                setPhase('active');
                setCurrentRep(0);
              }}
              accessibilityLabel="운동 시작"
              accessibilityRole="button"
              style={({ pressed }) => [styles.goBtn, pressed && { opacity: 0.9, transform: [{ scale: 0.97 }] }]}
            >
              <MaterialIcons name="play-arrow" size={36} color={Colors.textInverse} />
            </Pressable>
            <Text style={styles.goLabel}>탭하여 시작</Text>
          </Animated.View>
        </View>
      </View>
    );
  }

  if (phase === 'rest') {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.restContent}>
          <Animated.View entering={FadeIn.duration(400)} style={styles.restCenter}>
            <Text style={styles.restTitle}>휴식</Text>
            <ProgressRing
              size={160}
              strokeWidth={10}
              progress={(restTimer / 60) * 100}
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
              accessibilityLabel="휴식 건너뛰기"
              accessibilityRole="button"
              style={styles.skipBtn}
            >
              <Text style={styles.skipBtnText}>휴식 건너뛰기</Text>
              <MaterialIcons name="skip-next" size={20} color={Colors.primary} />
            </Pressable>
          </Animated.View>
        </View>
      </View>
    );
  }

  if (phase === 'complete') {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <Animated.View entering={FadeIn.duration(500)} style={styles.completeContent}>
          <MaterialIcons name="emoji-events" size={64} color={Colors.accent} />
          <Text style={styles.completeTitle}>운동 완료!</Text>
          <Text style={styles.completeScore}>{formScore}%</Text>
          <Text style={styles.completeScoreLabel}>전체 폼 점수</Text>
          <Text style={styles.completeSummary}>
            {allReps.flat().length}회 x {currentSet}세트
          </Text>
          <Text style={styles.completeSummary}>상세 리포트 로딩 중...</Text>
        </Animated.View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.sessionHeader}>
        <Pressable
          onPress={() => {
            Alert.alert(
              '운동 종료',
              '진행 상황이 저장됩니다.',
              [
                { text: '계속', style: 'cancel' },
                { text: '종료', style: 'destructive', onPress: finishWorkout },
              ]
            );
          }}
          accessibilityLabel="세션 종료"
          accessibilityRole="button"
          style={styles.closeBtn}
        >
          <Ionicons name="close" size={24} color={Colors.textPrimary} />
        </Pressable>
        <View style={styles.timerBadge}>
          <MaterialIcons name="timer" size={16} color={Colors.textSecondary} />
          <Text style={styles.timerText}>{formatTime(elapsedSeconds)}</Text>
        </View>
        <View style={styles.voiceBadge}>
          <MaterialIcons name="record-voice-over" size={16} color={Colors.primary} />
        </View>
      </View>

      <View style={styles.cameraView}>
        <View style={styles.cameraPlaceholder}>
          <MaterialIcons name="videocam" size={40} color={Colors.textTertiary} />
          <Text style={styles.cameraLabel}>실시간 카메라 피드</Text>
          <Text style={styles.cameraSubLabel}>포즈 추출 활성화됨</Text>
        </View>

        <View style={styles.phaseBadge}>
          <View style={[styles.phaseDot, { backgroundColor: Colors.primary }]} />
          <Text style={styles.phaseText}>{movementPhase}</Text>
        </View>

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

        {dangerPaused && (
          <Animated.View entering={FadeIn.duration(200)} style={styles.dangerOverlay}>
            <MaterialIcons name="pause-circle-filled" size={48} color={Colors.formDanger} />
            <Text style={styles.dangerText}>자세를 점검하세요</Text>
          </Animated.View>
        )}

        <View style={styles.breatheIndicator}>
          <View style={[styles.breatheDot, { backgroundColor: breathePhase === 'in' ? Colors.breatheIn : Colors.breatheOut }]} />
          <Text style={[styles.breatheText, { color: breathePhase === 'in' ? Colors.breatheIn : Colors.breatheOut }]}>
            {breathePhase === 'in' ? '들이쉬기' : '내쉬기'}
          </Text>
        </View>
      </View>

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

        {/* Manual rep count + set control buttons */}
        <View style={styles.manualRepRow}>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              const newRep = currentRep + 1;
              if (newRep <= targetReps) {
                setCurrentRep(newRep);
                generateRepFeedback(newRep);
              }
            }}
            style={({ pressed }) => [styles.addRepBtn, pressed && { opacity: 0.85 }]}
          >
            <MaterialIcons name="add" size={24} color={Colors.textInverse} />
            <Text style={styles.addRepBtnText}>횟수 +1</Text>
          </Pressable>
        </View>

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
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  topBar: { paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row' },
  closeBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.bgCard,
    alignItems: 'center', justifyContent: 'center',
  },
  readyContent: { flex: 1, justifyContent: 'space-between' },
  readyCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  readyCircle: {
    width: 100, height: 100, borderRadius: 50, backgroundColor: `${Colors.primary}15`,
    alignItems: 'center', justifyContent: 'center', marginBottom: 20,
  },
  readyTitle: { fontSize: 26, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 6 },
  readyInfo: { fontSize: 16, color: Colors.textSecondary, marginBottom: 4 },
  demoText: { fontSize: 13, color: Colors.primary, fontWeight: '500' as const, marginBottom: 28 },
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
  timerBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.bgCard,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
  },
  timerText: { fontSize: 15, fontWeight: '600' as const, color: Colors.textPrimary },
  voiceBadge: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: `${Colors.primary}15`,
    alignItems: 'center', justifyContent: 'center',
  },
  cameraView: {
    flex: 1, marginHorizontal: 16, marginBottom: 8, borderRadius: 20,
    overflow: 'hidden', position: 'relative',
  },
  cameraPlaceholder: {
    flex: 1, backgroundColor: Colors.bgCard, alignItems: 'center', justifyContent: 'center',
    borderRadius: 20, borderWidth: 1, borderColor: Colors.border,
  },
  cameraLabel: { fontSize: 14, color: Colors.textTertiary, marginTop: 8 },
  cameraSubLabel: { fontSize: 12, color: Colors.textTertiary, marginTop: 2 },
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
  dangerText: {
    fontSize: 18, fontWeight: '700' as const, color: Colors.formDanger, marginTop: 8,
  },
  breatheIndicator: {
    position: 'absolute', bottom: 12, left: 12, flexDirection: 'row', alignItems: 'center',
    gap: 6, backgroundColor: 'rgba(8,8,14,0.8)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16,
  },
  breatheDot: { width: 8, height: 8, borderRadius: 4 },
  breatheText: { fontSize: 12, fontWeight: '500' as const },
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
  completeContent: {
    flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 12,
  },
  completeTitle: { fontSize: 26, fontWeight: '700' as const, color: Colors.textPrimary },
  completeScore: { fontSize: 56, fontWeight: '700' as const, color: Colors.formGood },
  completeScoreLabel: { fontSize: 16, color: Colors.textSecondary },
  completeSummary: { fontSize: 14, color: Colors.textTertiary },
  manualRepRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 4 },
  addRepBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: Colors.accent, paddingVertical: 12, paddingHorizontal: 32, borderRadius: 12,
  },
  addRepBtnText: { fontSize: 16, fontWeight: '700' as const, color: Colors.textInverse },
  setControlRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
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
});
