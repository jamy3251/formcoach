import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { MaterialIcons, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useFitness, ActiveProgram, ProgramDay } from '@/context/FitnessContext';

const EQUIP_ICONS: Record<string, { icon: string; color: string }> = {
  machine: { icon: 'fitness-center', color: Colors.primary },
  barbell: { icon: 'fitness-center', color: Colors.accent },
  dumbbell: { icon: 'fitness-center', color: Colors.warning },
  cable: { icon: 'cable', color: Colors.info },
  bodyweight: { icon: 'self-improvement', color: '#B388FF' },
  cardio: { icon: 'directions-run', color: Colors.secondary },
};

const LEVEL_COLORS = {
  beginner: Colors.primary,
  intermediate: Colors.warning,
  advanced: Colors.secondary,
};

function DayCard({ day, isActive, isCompleted, onStartSession, programId, index }: {
  day: ProgramDay;
  isActive: boolean;
  isCompleted: boolean;
  onStartSession: (dayLabel: string) => void;
  programId: string;
  index: number;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Animated.View entering={FadeInDown.delay(200 + index * 80).duration(400)}>
      <Pressable
        onPress={() => setExpanded(!expanded)}
        style={[
          styles.dayCard,
          isActive && styles.dayCardActive,
          isCompleted && styles.dayCardCompleted,
        ]}
      >
        <View style={styles.dayHeader}>
          <View style={styles.dayLabelRow}>
            <View style={[
              styles.dayBadge,
              isCompleted && { backgroundColor: `${Colors.primary}30` },
              isActive && !isCompleted && { backgroundColor: `${Colors.accent}20` },
            ]}>
              {isCompleted ? (
                <Ionicons name="checkmark" size={16} color={Colors.primary} />
              ) : (
                <Text style={[
                  styles.dayBadgeText,
                  isActive && { color: Colors.accent },
                ]}>{day.dayLabel}</Text>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.dayTitle}>{day.title}</Text>
              <Text style={styles.dayFocus}>{day.focus}</Text>
            </View>
            <View style={styles.dayMeta}>
              <Text style={styles.dayExCount}>{day.exercises.length}종목</Text>
              <Ionicons
                name={expanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={Colors.textTertiary}
              />
            </View>
          </View>
        </View>

        {expanded && (
          <View style={styles.exerciseList}>
            {day.exercises.map((ex, i) => {
              const equip = EQUIP_ICONS[ex.equipmentType] || EQUIP_ICONS.machine;
              return (
                <View key={i} style={styles.exerciseRow}>
                  <View style={styles.exerciseIndex}>
                    <Text style={styles.exerciseIndexText}>{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.exerciseNameRow}>
                      <Text style={styles.exerciseName}>{ex.nameKo}</Text>
                      <MaterialIcons name={equip.icon as any} size={14} color={equip.color} />
                    </View>
                    <View style={styles.exerciseStats}>
                      <View style={styles.statChip}>
                        <Text style={styles.statLabel}>세트</Text>
                        <Text style={styles.statValue}>{ex.sets}</Text>
                      </View>
                      <View style={styles.statChip}>
                        <Text style={styles.statLabel}>반복</Text>
                        <Text style={styles.statValue}>{ex.reps}</Text>
                      </View>
                      <View style={styles.statChip}>
                        <Text style={styles.statLabel}>휴식</Text>
                        <Text style={styles.statValue}>{ex.rest}</Text>
                      </View>
                    </View>
                    {ex.note && (
                      <Text style={styles.exerciseNote}>{ex.note}</Text>
                    )}
                  </View>
                </View>
              );
            })}

            {isActive && !isCompleted && (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                  onStartSession(day.dayLabel);
                }}
                style={styles.startDayBtn}
              >
                <MaterialIcons name="play-arrow" size={20} color={Colors.textInverse} />
                <Text style={styles.startDayText}>운동 시작</Text>
              </Pressable>
            )}
            {isCompleted && (
              <View style={styles.completedBanner}>
                <Ionicons name="checkmark-circle" size={16} color={Colors.primary} />
                <Text style={styles.completedBannerText}>코칭 완료</Text>
              </View>
            )}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

export default function ProgramDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { programs, activeProgram, setActiveProgram, completeDay, profile, deleteCustomProgram } = useFitness();
  const program = programs.find(p => p.id === id);
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);
  const webBottomInset = Platform.OS === 'web' ? 34 : 0;

  if (!program) {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <Text style={styles.notFound}>프로그램을 찾을 수 없어요</Text>
      </View>
    );
  }

  const isActiveProgram = activeProgram?.programId === program.id;
  const levelColor = LEVEL_COLORS[program.level];
  const totalExercises = program.days.reduce((a, d) => a + d.exercises.length, 0);
  const completedCount = isActiveProgram
    ? program.days.filter(d => activeProgram.completedDays.includes(`${activeProgram.currentWeek}_${d.dayLabel}`)).length
    : 0;

  const handleStartProgram = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    const newActive: ActiveProgram = {
      programId: program.id,
      startedAt: new Date().toISOString(),
      currentWeek: 1,
      completedDays: [],
    };
    setActiveProgram(newActive);
  };

  const handleStopProgram = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setActiveProgram(null);
  };

  const handleStartSession = (dayLabel: string) => {
    router.push({
      pathname: '/program-session',
      params: { programId: program.id, dayLabel },
    });
  };

  const machineCount = program.days.reduce(
    (a, d) => a + d.exercises.filter(e => e.equipmentType === 'machine').length, 0
  );
  const freeCount = program.days.reduce(
    (a, d) => a + d.exercises.filter(e => e.equipmentType === 'barbell' || e.equipmentType === 'dumbbell').length, 0
  );

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.headerBar}>
        <Pressable onPress={() => router.back()} accessibilityLabel="뒤로가기" accessibilityRole="button" style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={Colors.textPrimary} />
        </Pressable>
        {program.id.startsWith('custom_') && (
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              deleteCustomProgram(program.id);
              router.back();
            }}
            accessibilityLabel="프로그램 삭제"
            accessibilityRole="button"
            style={styles.deleteBtn}
          >
            <Ionicons name="trash-outline" size={20} color={Colors.secondary} />
          </Pressable>
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <Animated.View entering={FadeInDown.duration(400)}>
          <View style={[styles.levelBadge, { backgroundColor: `${levelColor}20` }]}>
            <Text style={[styles.levelText, { color: levelColor }]}>{program.levelKo}</Text>
            <Text style={styles.splitText}>{program.splitType}분할</Text>
          </View>
          <Text style={styles.programName}>{program.nameKo}</Text>
          <Text style={styles.programDesc}>{program.description}</Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(100).duration(400)}>
          <View style={styles.overviewRow}>
            <View style={styles.overviewItem}>
              <MaterialIcons name="calendar-today" size={18} color={Colors.primary} />
              <Text style={styles.overviewValue}>{program.daysPerWeek}</Text>
            </View>
            <View style={styles.overviewItem}>
              <MaterialIcons name="fitness-center" size={18} color={Colors.accent} />
              <Text style={styles.overviewValue}>{totalExercises}종목</Text>
            </View>
            <View style={styles.overviewItem}>
              <MaterialCommunityIcons name="dumbbell" size={18} color={Colors.warning} />
              <Text style={styles.overviewValue}>머신 {program.machinePercent}%</Text>
            </View>
          </View>
        </Animated.View>

        {isActiveProgram && (
          <Animated.View entering={FadeInDown.delay(120).duration(400)}>
            <View style={styles.progressCard}>
              <View style={styles.progressHeader}>
                <Text style={styles.progressTitle}>Week {activeProgram.currentWeek} 진행도</Text>
                <Text style={[styles.progressCount, { color: Colors.primary }]}>
                  {completedCount}/{program.days.length}
                </Text>
              </View>
              <View style={styles.progressBar}>
                <View style={[
                  styles.progressFill,
                  { width: `${(completedCount / program.days.length) * 100}%` },
                ]} />
              </View>
            </View>
          </Animated.View>
        )}

        <Animated.View entering={FadeInDown.delay(150).duration(400)}>
          <View style={styles.equipRow}>
            <View style={[styles.equipChip, { borderColor: `${Colors.primary}40` }]}>
              <MaterialIcons name="fitness-center" size={14} color={Colors.primary} />
              <Text style={[styles.equipText, { color: Colors.primary }]}>머신 {machineCount}</Text>
            </View>
            <View style={[styles.equipChip, { borderColor: `${Colors.accent}40` }]}>
              <MaterialIcons name="fitness-center" size={14} color={Colors.accent} />
              <Text style={[styles.equipText, { color: Colors.accent }]}>프리웨이트 {freeCount}</Text>
            </View>
          </View>
        </Animated.View>

        {program.tip && (
          <Animated.View entering={FadeInDown.delay(180).duration(400)}>
            <View style={styles.tipCard}>
              <MaterialIcons name="lightbulb-outline" size={18} color={Colors.warning} />
              <Text style={styles.tipText}>{program.tip}</Text>
            </View>
          </Animated.View>
        )}

        <Text style={styles.sectionTitle}>일별 루틴</Text>

        {program.days.map((day, i) => {
          const isCompleted = isActiveProgram &&
            activeProgram.completedDays.includes(`${activeProgram.currentWeek}_${day.dayLabel}`);
          return (
            <DayCard
              key={day.dayLabel}
              day={day}
              isActive={isActiveProgram}
              isCompleted={isCompleted}
              onStartSession={handleStartSession}
              programId={program.id}
              index={i}
            />
          );
        })}

        <View style={{ height: 120 }} />
      </ScrollView>

      <Animated.View
        entering={FadeInUp.delay(400).duration(400)}
        style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, webBottomInset, 16) }]}
      >
        {isActiveProgram ? (
          <View style={styles.bottomRow}>
            <Pressable
              onPress={handleStopProgram}
              accessibilityLabel="프로그램 중단"
              accessibilityRole="button"
              style={({ pressed }) => [styles.stopBtn, pressed && { opacity: 0.8 }]}
            >
              <Ionicons name="close" size={20} color={Colors.secondary} />
              <Text style={styles.stopText}>중단</Text>
            </Pressable>
            <View style={styles.activeIndicator}>
              <View style={styles.activeDot} />
              <Text style={styles.activeText}>진행 중</Text>
            </View>
          </View>
        ) : (
          <Pressable
            onPress={handleStartProgram}
            accessibilityLabel="프로그램 시작"
            accessibilityRole="button"
            style={({ pressed }) => [pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
          >
            <LinearGradient
              colors={[levelColor, `${levelColor}CC`]}
              style={styles.startBtn}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <MaterialIcons name="play-arrow" size={24} color={Colors.textInverse} />
              <Text style={styles.startText}>이 프로그램 시작</Text>
            </LinearGradient>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  headerBar: { paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  backBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.bgCard,
    alignItems: 'center', justifyContent: 'center',
  },
  deleteBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: `${Colors.secondary}15`,
    alignItems: 'center', justifyContent: 'center',
  },
  scrollContent: { paddingHorizontal: 20 },
  notFound: { fontSize: 16, color: Colors.textSecondary, textAlign: 'center', marginTop: 40 },
  levelBadge: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start',
    paddingHorizontal: 12, paddingVertical: 5, borderRadius: 8, gap: 8, marginBottom: 10,
  },
  levelText: { fontSize: 13, fontWeight: '700' as const },
  splitText: { fontSize: 12, color: Colors.textSecondary },
  programName: { fontSize: 24, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 8 },
  programDesc: { fontSize: 14, color: Colors.textSecondary, lineHeight: 20, marginBottom: 16 },
  overviewRow: {
    flexDirection: 'row', backgroundColor: Colors.bgCard, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: Colors.border, marginBottom: 14, justifyContent: 'space-around',
  },
  overviewItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  overviewValue: { fontSize: 13, fontWeight: '600' as const, color: Colors.textPrimary },
  progressCard: {
    backgroundColor: Colors.bgCard, borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: Colors.borderActive, marginBottom: 14,
  },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  progressTitle: { fontSize: 14, fontWeight: '600' as const, color: Colors.textPrimary },
  progressCount: { fontSize: 14, fontWeight: '700' as const },
  progressBar: { height: 6, backgroundColor: Colors.bgElevated, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: Colors.primary, borderRadius: 3 },
  equipRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  equipChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1,
  },
  equipText: { fontSize: 12, fontWeight: '600' as const },
  tipCard: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: `${Colors.warning}10`,
    borderRadius: 12, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: `${Colors.warning}30`,
  },
  tipText: { fontSize: 13, color: Colors.textSecondary, flex: 1, lineHeight: 19 },
  sectionTitle: { fontSize: 18, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 12 },
  dayCard: {
    backgroundColor: Colors.bgCard, borderRadius: 14, marginBottom: 10,
    borderWidth: 1, borderColor: Colors.border, overflow: 'hidden',
  },
  dayCardActive: { borderColor: `${Colors.accent}30` },
  dayCardCompleted: { borderColor: `${Colors.primary}30` },
  dayHeader: { padding: 14 },
  dayLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dayBadge: {
    width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.bgElevated,
    alignItems: 'center', justifyContent: 'center',
  },
  dayBadgeText: { fontSize: 12, fontWeight: '700' as const, color: Colors.textSecondary },
  dayTitle: { fontSize: 15, fontWeight: '700' as const, color: Colors.textPrimary },
  dayFocus: { fontSize: 12, color: Colors.textTertiary, marginTop: 2 },
  dayMeta: { alignItems: 'flex-end', gap: 2 },
  dayExCount: { fontSize: 12, color: Colors.textSecondary, fontWeight: '500' as const },
  exerciseList: {
    paddingHorizontal: 14, paddingBottom: 14,
    borderTopWidth: 1, borderTopColor: Colors.border,
  },
  exerciseRow: {
    flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: `${Colors.border}60`, gap: 10,
  },
  exerciseIndex: {
    width: 24, height: 24, borderRadius: 6, backgroundColor: Colors.bgElevated,
    alignItems: 'center', justifyContent: 'center', marginTop: 2,
  },
  exerciseIndexText: { fontSize: 11, fontWeight: '700' as const, color: Colors.textTertiary },
  exerciseNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  exerciseName: { fontSize: 14, fontWeight: '600' as const, color: Colors.textPrimary },
  exerciseStats: { flexDirection: 'row', gap: 6 },
  statChip: {
    backgroundColor: Colors.bgElevated, paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 6, flexDirection: 'row', gap: 4,
  },
  statLabel: { fontSize: 10, color: Colors.textTertiary },
  statValue: { fontSize: 11, fontWeight: '600' as const, color: Colors.textSecondary },
  exerciseNote: { fontSize: 11, color: Colors.textTertiary, marginTop: 4, fontStyle: 'italic' },
  startDayBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: Colors.primary, borderRadius: 10, paddingVertical: 12, marginTop: 10,
  },
  startDayText: { fontSize: 15, fontWeight: '700' as const, color: Colors.textInverse },
  completedBanner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: `${Colors.primary}15`, borderRadius: 10, paddingVertical: 10, marginTop: 10,
  },
  completedBannerText: { fontSize: 13, fontWeight: '600' as const, color: Colors.primary },
  bottomBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 20,
    paddingTop: 12, backgroundColor: Colors.bg, borderTopWidth: 1, borderTopColor: Colors.border,
  },
  bottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  startBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 16, borderRadius: 14, gap: 8,
  },
  startText: { fontSize: 17, fontWeight: '700' as const, color: Colors.textInverse },
  stopBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16,
    paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: `${Colors.secondary}40`,
  },
  stopText: { fontSize: 14, fontWeight: '600' as const, color: Colors.secondary },
  activeIndicator: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  activeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary },
  activeText: { fontSize: 14, fontWeight: '600' as const, color: Colors.primary },
});
