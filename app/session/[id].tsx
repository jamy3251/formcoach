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
import { useFitness, RepData, WorkoutSession } from '@/context/FitnessContext';
import { FormFeedbackBanner } from '@/components/FormFeedbackBanner';
import { ProgressRing } from '@/components/ProgressRing';

type Phase = 'ready' | 'active' | 'rest' | 'complete';

const FORM_CUES = [
  { message: 'Great form! Keep it up', severity: 'good' as const },
  { message: 'Push your knees outward', severity: 'warning' as const },
  { message: 'Keep your chest up', severity: 'warning' as const },
  { message: 'Excellent depth!', severity: 'good' as const },
  { message: 'Slow down the descent', severity: 'warning' as const },
  { message: 'Nice tempo consistency', severity: 'good' as const },
  { message: 'Watch your lower back position', severity: 'danger' as const },
  { message: 'Good range of motion', severity: 'good' as const },
];

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { exercises, addSession, profile } = useFitness();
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
  const [currentCue, setCurrentCue] = useState(FORM_CUES[0]);
  const [showCue, setShowCue] = useState(false);
  const [formScore, setFormScore] = useState(88);
  const [allReps, setAllReps] = useState<RepData[][]>([[]]);
  const [movementPhase, setMovementPhase] = useState('Standing');

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cueRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const repRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<string>(new Date().toISOString());

  const pulseValue = useSharedValue(1);
  const breatheValue = useSharedValue(0);

  useEffect(() => {
    pulseValue.value = withRepeat(
      withSequence(
        withTiming(1.08, { duration: 800, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 800, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      true
    );
    breatheValue.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 3000 }),
        withTiming(0, { duration: 3000 }),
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

      repRef.current = setInterval(() => {
        setCurrentRep(prev => {
          const next = prev + 1;
          if (next > targetReps) {
            handleSetComplete();
            return prev;
          }
          generateRepFeedback(next);
          return next;
        });
      }, (exercise?.repDuration || 3) * 1000);

      cueRef.current = setInterval(() => {
        const randomCue = FORM_CUES[Math.floor(Math.random() * FORM_CUES.length)];
        setCurrentCue(randomCue);
        setShowCue(true);
        if (randomCue.severity === 'danger') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          Vibration.vibrate([0, 200, 100, 200]);
        } else if (randomCue.severity === 'warning') {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }
        setTimeout(() => setShowCue(false), 3000);
      }, 5000);

      return () => {
        if (timerRef.current) clearInterval(timerRef.current);
        if (repRef.current) clearInterval(repRef.current);
        if (cueRef.current) clearInterval(cueRef.current);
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
    const score = 70 + Math.floor(Math.random() * 30);
    const phases = exercise?.phases || ['Standing'];
    const phaseIdx = repNum % phases.length;
    setMovementPhase(phases[phaseIdx]);
    setFormScore(prev => Math.round((prev * 0.8) + (score * 0.2)));

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const errors: string[] = [];
    if (score < 80 && exercise) {
      const randomError = exercise.commonErrors[Math.floor(Math.random() * exercise.commonErrors.length)];
      errors.push(randomError.label);
    }

    const repData: RepData = {
      repNumber: repNum,
      formScore: score,
      romPercent: 75 + Math.floor(Math.random() * 25),
      tempoSeconds: (exercise?.repDuration || 3) + (Math.random() * 1.5 - 0.75),
      phase: phases[phaseIdx],
      errors,
      timestamp: Date.now(),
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
    if (repRef.current) clearInterval(repRef.current);
    if (cueRef.current) clearInterval(cueRef.current);

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    if (currentSet >= targetSets) {
      finishWorkout();
    } else {
      setPhase('rest');
      setRestTimer(60);
    }
  }, [currentSet, targetSets]);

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

    const session: WorkoutSession = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      exerciseId: exercise?.id || '',
      exerciseName: exercise?.name || '',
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
          Exercise not found
        </Text>
      </View>
    );
  }

  if (phase === 'ready') {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} style={styles.closeBtn}>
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
            <Text style={styles.readyTitle}>{exercise.name}</Text>
            <Text style={styles.readyInfo}>{targetSets} sets x {targetReps} reps</Text>

            <View style={styles.readyChecklist}>
              <View style={styles.checkItem}>
                <MaterialIcons name="videocam" size={18} color={Colors.primary} />
                <Text style={styles.checkText}>Camera positioned</Text>
              </View>
              <View style={styles.checkItem}>
                <MaterialIcons name="straighten" size={18} color={Colors.primary} />
                <Text style={styles.checkText}>Full body visible</Text>
              </View>
              <View style={styles.checkItem}>
                <MaterialIcons name="wb-sunny" size={18} color={Colors.primary} />
                <Text style={styles.checkText}>Good lighting</Text>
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
              style={({ pressed }) => [styles.goBtn, pressed && { opacity: 0.9, transform: [{ scale: 0.97 }] }]}
            >
              <MaterialIcons name="play-arrow" size={36} color={Colors.textInverse} />
            </Pressable>
            <Text style={styles.goLabel}>Tap to Start</Text>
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
            <Text style={styles.restTitle}>Rest</Text>
            <ProgressRing
              size={160}
              strokeWidth={10}
              progress={(restTimer / 60) * 100}
              color={Colors.info}
            >
              <Text style={styles.restTimer}>{restTimer}</Text>
              <Text style={styles.restTimerLabel}>seconds</Text>
            </ProgressRing>
            <Text style={styles.restInfo}>Set {currentSet} complete</Text>
            <Text style={styles.restNext}>Next: Set {currentSet + 1} of {targetSets}</Text>

            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                startNextSet();
              }}
              style={styles.skipBtn}
            >
              <Text style={styles.skipBtnText}>Skip Rest</Text>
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
          <Text style={styles.completeTitle}>Workout Complete!</Text>
          <Text style={styles.completeScore}>{formScore}%</Text>
          <Text style={styles.completeScoreLabel}>Overall Form Score</Text>
          <Text style={styles.completeSummary}>
            {allReps.flat().length} reps across {currentSet} sets
          </Text>
          <Text style={styles.completeSummary}>Loading detailed report...</Text>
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
              'End Workout?',
              'Your progress will be saved.',
              [
                { text: 'Continue', style: 'cancel' },
                { text: 'End', style: 'destructive', onPress: finishWorkout },
              ]
            );
          }}
          style={styles.closeBtn}
        >
          <Ionicons name="close" size={24} color={Colors.textPrimary} />
        </Pressable>
        <View style={styles.timerBadge}>
          <MaterialIcons name="timer" size={16} color={Colors.textSecondary} />
          <Text style={styles.timerText}>{formatTime(elapsedSeconds)}</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.cameraView}>
        <View style={styles.cameraPlaceholder}>
          <MaterialIcons name="videocam" size={40} color={Colors.textTertiary} />
          <Text style={styles.cameraLabel}>Live Camera Feed</Text>
          <Text style={styles.cameraSubLabel}>Pose detection active</Text>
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
      </View>

      <View style={styles.sessionBottom}>
        <View style={styles.repDisplay}>
          <Text style={styles.repCount}>{currentRep}</Text>
          <Text style={styles.repLabel}>/ {targetReps} reps</Text>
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
          <Text style={styles.setText}>Set {currentSet}/{targetSets}</Text>
        </View>

        <View style={styles.statusRow}>
          <View style={[styles.statusItem, { backgroundColor: `${Colors.formGood}12` }]}>
            <View style={[styles.statusDot, { backgroundColor: Colors.formGood }]} />
            <Text style={[styles.statusLabel, { color: Colors.formGood }]}>Form</Text>
          </View>
          <View style={[styles.statusItem, { backgroundColor: `${Colors.breatheIn}12` }]}>
            <View style={[styles.statusDot, { backgroundColor: Colors.breatheIn }]} />
            <Text style={[styles.statusLabel, { color: Colors.breatheIn }]}>Breathe</Text>
          </View>
          <View style={[styles.statusItem, { backgroundColor: `${Colors.rhythmGood}12` }]}>
            <View style={[styles.statusDot, { backgroundColor: Colors.rhythmGood }]} />
            <Text style={[styles.statusLabel, { color: Colors.rhythmGood }]}>Rhythm</Text>
          </View>
        </View>

        <FormFeedbackBanner
          message={currentCue.message}
          severity={currentCue.severity}
          visible={showCue}
        />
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
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readyContent: {
    flex: 1,
    justifyContent: 'space-between',
  },
  readyCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  readyCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: `${Colors.primary}15`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  readyTitle: {
    fontSize: 26,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  readyInfo: {
    fontSize: 16,
    color: Colors.textSecondary,
    marginBottom: 32,
  },
  readyChecklist: {
    gap: 12,
    width: '100%',
    maxWidth: 260,
  },
  checkItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkText: {
    fontSize: 15,
    color: Colors.textSecondary,
  },
  readyBottom: {
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 12,
  },
  goBtn: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goLabel: {
    fontSize: 14,
    color: Colors.textTertiary,
  },
  sessionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  timerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.bgCard,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  timerText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
  },
  cameraView: {
    flex: 1,
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
  },
  cameraPlaceholder: {
    flex: 1,
    backgroundColor: Colors.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cameraLabel: {
    fontSize: 14,
    color: Colors.textTertiary,
    marginTop: 8,
  },
  cameraSubLabel: {
    fontSize: 12,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  phaseBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(8,8,14,0.8)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  phaseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  phaseText: {
    fontSize: 13,
    color: Colors.textPrimary,
    fontWeight: '500' as const,
  },
  formScoreFloat: {
    position: 'absolute',
    top: 12,
    right: 12,
  },
  formScoreText: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
  },
  sessionBottom: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 12,
  },
  repDisplay: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 4,
  },
  repCount: {
    fontSize: 48,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
  },
  repLabel: {
    fontSize: 18,
    color: Colors.textSecondary,
    fontWeight: '500' as const,
  },
  setIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  setDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.bgCard,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  setDotComplete: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  setDotActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  setText: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginLeft: 4,
  },
  statusRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statusItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusLabel: {
    fontSize: 13,
    fontWeight: '600' as const,
  },
  restContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  restCenter: {
    alignItems: 'center',
    gap: 16,
  },
  restTitle: {
    fontSize: 22,
    fontWeight: '700' as const,
    color: Colors.textSecondary,
  },
  restTimer: {
    fontSize: 36,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
  },
  restTimerLabel: {
    fontSize: 12,
    color: Colors.textTertiary,
  },
  restInfo: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
  },
  restNext: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  skipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.primary,
    marginTop: 8,
  },
  skipBtnText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  completeContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  completeTitle: {
    fontSize: 26,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
  },
  completeScore: {
    fontSize: 56,
    fontWeight: '700' as const,
    color: Colors.formGood,
  },
  completeScoreLabel: {
    fontSize: 16,
    color: Colors.textSecondary,
  },
  completeSummary: {
    fontSize: 14,
    color: Colors.textTertiary,
  },
});
