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
import { Colors } from '@/constants/colors';
import { useFitness, ProgramExercise, WorkoutSession, RepData, MuscleActivation } from '@/context/FitnessContext';
import { FormFeedbackBanner } from '@/components/FormFeedbackBanner';
import { ProgressRing } from '@/components/ProgressRing';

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

export default function ProgramSessionScreen() {
  const { programId, dayLabel } = useLocalSearchParams<{ programId: string; dayLabel: string }>();
  const insets = useSafeAreaInsets();
  const { programs, completeDay, activeProgram, addSession, exercises: exerciseTemplates } = useFitness();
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

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cueRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const repRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<string>(new Date().toISOString());
  const exStartTimeRef = useRef<number>(Date.now());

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

  const currentExercise = dayExercises[currentExIndex];
  const targetReps = currentExercise ? parseReps(currentExercise.reps) : 10;
  const targetSets = currentExercise ? parseSets(currentExercise.sets) : 3;
  const restSeconds = currentExercise ? parseRestSeconds(currentExercise.rest) : 60;

  const clearAllIntervals = () => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (repRef.current) { clearInterval(repRef.current); repRef.current = null; }
    if (cueRef.current) { clearInterval(cueRef.current); cueRef.current = null; }
  };

  useEffect(() => {
    if (phase === 'active') {
      timerRef.current = setInterval(() => {
        setElapsedSeconds(prev => prev + 1);
      }, 1000);

      let repCounter = currentRep;
      repRef.current = setInterval(() => {
        repCounter += 1;
        if (repCounter > targetReps) {
          handleSetComplete();
          return;
        }
        setCurrentRep(repCounter);
        generateRepFeedback(repCounter);
      }, 3000);

      let cueIndex = 0;
      cueRef.current = setInterval(() => {
        const rand = Math.random();
        if (rand < 0.45) {
          const msg = GENERIC_GOOD_CUES[cueIndex % GENERIC_GOOD_CUES.length];
          setCurrentCue({ message: msg, severity: 'good' });
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        } else if (rand < 0.82) {
          const msg = GENERIC_WARN_CUES[cueIndex % GENERIC_WARN_CUES.length];
          setCurrentCue({ message: msg, severity: 'warning' });
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        } else {
          const msg = GENERIC_DANGER_CUES[cueIndex % GENERIC_DANGER_CUES.length];
          setCurrentCue({ message: msg, severity: 'danger' });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          Vibration.vibrate([0, 200, 100, 200]);
          setDangerPaused(true);
          setTimeout(() => setDangerPaused(false), 3000);
        }
        setShowCue(true);
        setTimeout(() => setShowCue(false), 3500);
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

  const generateRepFeedback = (repNum: number) => {
    const score = 70 + Math.floor(Math.random() * 30);
    const phases = ['하강', '하단', '상승', '상단'];
    setMovementPhase(phases[repNum % phases.length]);
    setFormScore(prev => Math.round((prev * 0.8) + (score * 0.2)));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const muscleLoad: MuscleActivation[] = [
      { muscle: '주동근', estimatedLoad: 60 + Math.floor(Math.random() * 30) },
      { muscle: '보조근', estimatedLoad: 30 + Math.floor(Math.random() * 30) },
    ];

    const repData: RepData = {
      repNumber: repNum,
      formScore: score,
      romPercent: 75 + Math.floor(Math.random() * 25),
      tempoSeconds: 3 + (Math.random() * 1.5 - 0.75),
      phase: phases[repNum % phases.length],
      errors: score < 78 ? ['폼 보정 필요'] : [],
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
      currentExercise.name.toLowerCase().includes(t.name.toLowerCase().split(' ')[0])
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
      topErrors: [],
      romTrend: allRepData.map(r => r.romPercent),
      symmetryScore: 82 + Math.floor(Math.random() * 15),
      tempoConsistency: 78 + Math.floor(Math.random() * 20),
      topImprovement: avgScore >= 85 ? '전체적으로 우수한 폼' : '가동범위 개선',
      nextMission: avgScore >= 85 ? '깊이 5% 더 도전하기' : '템포 일정하게 유지하기',
      avgMuscleActivation: [
        { muscle: '주동근', estimatedLoad: 70 + Math.floor(Math.random() * 20) },
        { muscle: '보조근', estimatedLoad: 40 + Math.floor(Math.random() * 20) },
      ],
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
    setMovementPhase('준비');
    setDangerPaused(false);
    setShowCue(false);
    exStartTimeRef.current = Date.now();
  };

  const startExercise = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    resetExerciseState();
    setPhase('active');
  };

  const handleQuit = () => {
    setShowQuitModal(true);
  };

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

  if (phase === 'overview') {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} style={styles.closeBtn}>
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
            style={({ pressed }) => [styles.startAllBtn, pressed && { opacity: 0.9, transform: [{ scale: 0.97 }] }]}
          >
            <MaterialIcons name="play-arrow" size={28} color={Colors.textInverse} />
            <Text style={styles.startAllText}>운동 시작</Text>
          </Pressable>
        </Animated.View>
      </View>
    );
  }

  if (phase === 'ready') {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.topBar}>
          <Pressable onPress={handleQuit} style={styles.closeBtn}>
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

  if (phase === 'rest') {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.topBar}>
          <Pressable onPress={handleQuit} style={styles.closeBtn}>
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

  if (phase === 'exercise-complete') {
    const lastResult = completedExResults[completedExResults.length - 1];
    const nextEx = dayExercises[currentExIndex + 1];
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.topBar}>
          <Pressable onPress={handleQuit} style={styles.closeBtn}>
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

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.sessionHeader}>
        <Pressable onPress={handleQuit} style={styles.closeBtn}>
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
      </View>
      {renderQuitModal()}
    </View>
  );
}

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
  dangerText: { fontSize: 18, fontWeight: '700' as const, color: Colors.formDanger, marginTop: 8 },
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
