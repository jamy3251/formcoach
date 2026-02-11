import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useFitness, WorkoutProgram } from '@/context/FitnessContext';
import { WorkoutCard } from '@/components/WorkoutCard';

type TabMode = 'programs' | 'exercises';

const CATEGORIES = ['전체', '하체', '상체', '전신'];
const CATEGORY_MAP: { [key: string]: string } = {
  '전체': 'All',
  '하체': 'Lower Body',
  '상체': 'Upper Body',
  '전신': 'Full Body',
};

const LEVEL_FILTERS = ['전체', '초보', '중급', '고급'];
const LEVEL_MAP: Record<string, string> = { '초보': 'beginner', '중급': 'intermediate', '고급': 'advanced' };
const LEVEL_COLORS: Record<string, string> = {
  beginner: Colors.primary,
  intermediate: Colors.warning,
  advanced: Colors.secondary,
};

const SPLIT_FILTERS = ['전체', '3분할', '4분할', '5분할'];

function ProgramCard({ program, isActive, onPress }: {
  program: WorkoutProgram;
  isActive: boolean;
  onPress: () => void;
}) {
  const levelColor = LEVEL_COLORS[program.level];
  const totalExercises = program.days.reduce((a, d) => a + d.exercises.length, 0);

  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      style={({ pressed }) => [
        styles.programCard,
        isActive && styles.programCardActive,
        pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
      ]}
    >
      <View style={styles.programTop}>
        <View style={[styles.programLevelBadge, { backgroundColor: `${levelColor}20` }]}>
          <Text style={[styles.programLevelText, { color: levelColor }]}>{program.levelKo}</Text>
        </View>
        {isActive && (
          <View style={styles.activeBadge}>
            <View style={styles.activeDotSmall} />
            <Text style={styles.activeBadgeText}>진행 중</Text>
          </View>
        )}
      </View>
      <Text style={styles.programName}>{program.nameKo}</Text>
      <Text style={styles.programDesc} numberOfLines={2}>{program.description}</Text>
      <View style={styles.programMeta}>
        <View style={styles.programMetaItem}>
          <MaterialIcons name="calendar-today" size={13} color={Colors.textTertiary} />
          <Text style={styles.programMetaText}>{program.daysPerWeek}</Text>
        </View>
        <View style={styles.programMetaItem}>
          <MaterialIcons name="fitness-center" size={13} color={Colors.textTertiary} />
          <Text style={styles.programMetaText}>{totalExercises}종목</Text>
        </View>
        <View style={styles.programMetaItem}>
          <MaterialCommunityIcons name="dumbbell" size={13} color={Colors.textTertiary} />
          <Text style={styles.programMetaText}>머신 {program.machinePercent}%</Text>
        </View>
      </View>
      <View style={styles.programDays}>
        {program.days.map((d) => (
          <View key={d.dayLabel} style={styles.dayPill}>
            <Text style={styles.dayPillText}>{d.dayLabel}</Text>
            <Text style={styles.dayPillTitle} numberOfLines={1}>{d.title}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

export default function WorkoutsScreen() {
  const insets = useSafeAreaInsets();
  const { exercises, sessions, programs, activeProgram, profile } = useFitness();
  const [tabMode, setTabMode] = useState<TabMode>('programs');
  const [selectedCategory, setSelectedCategory] = useState('전체');
  const [selectedLevel, setSelectedLevel] = useState('전체');
  const [selectedSplit, setSelectedSplit] = useState('전체');
  const [search, setSearch] = useState('');
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);

  const filteredExercises = useMemo(() => {
    return exercises.filter(e => {
      const matchCategory = selectedCategory === '전체' || e.category === CATEGORY_MAP[selectedCategory];
      const matchSearch = e.nameKo.includes(search) || e.name.toLowerCase().includes(search.toLowerCase());
      return matchCategory && matchSearch;
    });
  }, [exercises, selectedCategory, search]);

  const filteredPrograms = useMemo(() => {
    return programs.filter(p => {
      const matchLevel = selectedLevel === '전체' || p.level === LEVEL_MAP[selectedLevel];
      const matchSplit = selectedSplit === '전체' || p.splitType === parseInt(selectedSplit);
      return matchLevel && matchSplit;
    });
  }, [programs, selectedLevel, selectedSplit]);

  const getLastScore = (exerciseId: string): number | undefined => {
    const session = sessions.find(s => s.exerciseId === exerciseId);
    return session?.overallFormScore;
  };

  const userLevel = profile?.fitnessLevel;
  const recommendedPrograms = useMemo(() => {
    if (!userLevel) return filteredPrograms;
    return filteredPrograms.sort((a, b) => {
      if (a.level === userLevel && b.level !== userLevel) return -1;
      if (b.level === userLevel && a.level !== userLevel) return 1;
      return 0;
    });
  }, [filteredPrograms, userLevel]);

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <Animated.View entering={FadeInDown.duration(400)}>
          <Text style={styles.title}>운동</Text>
          <Text style={styles.subtitle}>프로그램을 선택하거나 개별 운동을 시작하세요</Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(80).duration(400)}>
          <View style={styles.tabBar}>
            <Pressable
              onPress={() => setTabMode('programs')}
              style={[styles.tabItem, tabMode === 'programs' && styles.tabItemActive]}
            >
              <MaterialIcons
                name="view-list"
                size={18}
                color={tabMode === 'programs' ? Colors.primary : Colors.textTertiary}
              />
              <Text style={[styles.tabText, tabMode === 'programs' && styles.tabTextActive]}>
                프로그램
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setTabMode('exercises')}
              style={[styles.tabItem, tabMode === 'exercises' && styles.tabItemActive]}
            >
              <MaterialIcons
                name="fitness-center"
                size={18}
                color={tabMode === 'exercises' ? Colors.primary : Colors.textTertiary}
              />
              <Text style={[styles.tabText, tabMode === 'exercises' && styles.tabTextActive]}>
                운동 라이브러리
              </Text>
            </Pressable>
          </View>
        </Animated.View>

        {tabMode === 'programs' ? (
          <>
            <Animated.View entering={FadeInDown.delay(120).duration(400)}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.filterScroll}
                contentContainerStyle={styles.filterContent}
              >
                {LEVEL_FILTERS.map(lvl => (
                  <Pressable
                    key={lvl}
                    onPress={() => setSelectedLevel(lvl)}
                    style={[
                      styles.filterPill,
                      selectedLevel === lvl && styles.filterActive,
                    ]}
                  >
                    <Text style={[
                      styles.filterText,
                      selectedLevel === lvl && styles.filterTextActive,
                    ]}>{lvl}</Text>
                  </Pressable>
                ))}
                <View style={styles.filterDivider} />
                {SPLIT_FILTERS.map(split => (
                  <Pressable
                    key={split}
                    onPress={() => setSelectedSplit(split === '전체' ? '전체' : split.replace('분할', ''))}
                    style={[
                      styles.filterPill,
                      selectedSplit === (split === '전체' ? '전체' : split.replace('분할', '')) && styles.filterActive,
                    ]}
                  >
                    <Text style={[
                      styles.filterText,
                      selectedSplit === (split === '전체' ? '전체' : split.replace('분할', '')) && styles.filterTextActive,
                    ]}>{split}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </Animated.View>

            {activeProgram && (
              <Animated.View entering={FadeInDown.delay(140).duration(400)}>
                <View style={styles.activeCard}>
                  <View style={styles.activeCardHeader}>
                    <View style={styles.activeDot} />
                    <Text style={styles.activeCardTitle}>현재 진행 중인 프로그램</Text>
                  </View>
                  {(() => {
                    const prog = programs.find(p => p.id === activeProgram.programId);
                    if (!prog) return null;
                    const completedCount = prog.days.filter(d =>
                      activeProgram.completedDays.includes(`${activeProgram.currentWeek}_${d.dayLabel}`)
                    ).length;
                    return (
                      <Pressable
                        onPress={() => router.push({ pathname: '/program/[id]', params: { id: prog.id } })}
                        style={({ pressed }) => [pressed && { opacity: 0.8 }]}
                      >
                        <Text style={styles.activeProgName}>{prog.nameKo}</Text>
                        <View style={styles.activeProgressRow}>
                          <View style={styles.activeProgressBar}>
                            <View style={[
                              styles.activeProgressFill,
                              { width: `${(completedCount / prog.days.length) * 100}%` },
                            ]} />
                          </View>
                          <Text style={styles.activeProgressText}>
                            {completedCount}/{prog.days.length}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })()}
                </View>
              </Animated.View>
            )}

            <Animated.View entering={FadeInDown.delay(160).duration(400)}>
              <Pressable
                onPress={() => router.push('/create-program')}
                style={({ pressed }) => [styles.createProgramBtn, pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] }]}
              >
                <View style={styles.createProgramIcon}>
                  <Ionicons name="add" size={22} color={Colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.createProgramTitle}>나만의 프로그램 만들기</Text>
                  <Text style={styles.createProgramDesc}>원하는 운동으로 세트를 구성하세요</Text>
                </View>
                <MaterialIcons name="chevron-right" size={22} color={Colors.textTertiary} />
              </Pressable>
            </Animated.View>

            {recommendedPrograms.map((prog, i) => (
              <Animated.View key={prog.id} entering={FadeInDown.delay(220 + i * 60).duration(400)}>
                <ProgramCard
                  program={prog}
                  isActive={activeProgram?.programId === prog.id}
                  onPress={() => router.push({ pathname: '/program/[id]', params: { id: prog.id } })}
                />
              </Animated.View>
            ))}

            {recommendedPrograms.length === 0 && (
              <View style={styles.emptyState}>
                <MaterialIcons name="search-off" size={48} color={Colors.textTertiary} />
                <Text style={styles.emptyText}>조건에 맞는 프로그램이 없어요</Text>
              </View>
            )}

            <Animated.View entering={FadeInDown.delay(400).duration(400)}>
              <View style={styles.scheduleCard}>
                <Text style={styles.scheduleTitle}>초보 추천 운영 예시</Text>
                <View style={styles.scheduleRow}>
                  <View style={styles.scheduleDay}>
                    <Text style={styles.scheduleDayLabel}>월</Text>
                    <Text style={styles.scheduleDayValue}>A</Text>
                  </View>
                  <View style={styles.scheduleDay}>
                    <Text style={styles.scheduleDayLabel}>화</Text>
                    <Text style={styles.scheduleDayRest}>휴식</Text>
                  </View>
                  <View style={styles.scheduleDay}>
                    <Text style={styles.scheduleDayLabel}>수</Text>
                    <Text style={styles.scheduleDayValue}>B</Text>
                  </View>
                  <View style={styles.scheduleDay}>
                    <Text style={styles.scheduleDayLabel}>목</Text>
                    <Text style={styles.scheduleDayRest}>휴식</Text>
                  </View>
                  <View style={styles.scheduleDay}>
                    <Text style={styles.scheduleDayLabel}>금</Text>
                    <Text style={styles.scheduleDayValue}>C</Text>
                  </View>
                  <View style={styles.scheduleDay}>
                    <Text style={styles.scheduleDayLabel}>토</Text>
                    <Text style={styles.scheduleDayRest}>휴식</Text>
                  </View>
                  <View style={styles.scheduleDay}>
                    <Text style={styles.scheduleDayLabel}>일</Text>
                    <Text style={styles.scheduleDayRest}>휴식</Text>
                  </View>
                </View>
                <Text style={styles.scheduleNote}>주 4회면 다음 주에 A부터 반복</Text>
              </View>
            </Animated.View>
          </>
        ) : (
          <>
            <Animated.View entering={FadeInDown.delay(120).duration(400)}>
              <View style={styles.searchBox}>
                <MaterialIcons name="search" size={20} color={Colors.textTertiary} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="운동 검색..."
                  placeholderTextColor={Colors.textTertiary}
                  value={search}
                  onChangeText={setSearch}
                />
              </View>
            </Animated.View>

            <Animated.View entering={FadeInDown.delay(160).duration(400)}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.filterScroll}
                contentContainerStyle={styles.filterContent}
              >
                {CATEGORIES.map(cat => (
                  <Pressable
                    key={cat}
                    onPress={() => setSelectedCategory(cat)}
                    style={[
                      styles.filterPill,
                      selectedCategory === cat && styles.filterActive,
                    ]}
                  >
                    <Text style={[
                      styles.filterText,
                      selectedCategory === cat && styles.filterTextActive,
                    ]}>
                      {cat}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </Animated.View>

            {filteredExercises.map((exercise, i) => (
              <Animated.View key={exercise.id} entering={FadeInDown.delay(200 + i * 80).duration(400)}>
                <WorkoutCard
                  exercise={exercise}
                  lastScore={getLastScore(exercise.id)}
                  onPress={() => router.push({ pathname: '/workout/[id]', params: { id: exercise.id } })}
                />
              </Animated.View>
            ))}

            {filteredExercises.length === 0 && (
              <View style={styles.emptyState}>
                <MaterialIcons name="search-off" size={48} color={Colors.textTertiary} />
                <Text style={styles.emptyText}>운동을 찾을 수 없어요</Text>
              </View>
            )}
          </>
        )}

        <View style={{ height: Platform.OS === 'web' ? 34 : 20 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  scrollContent: { paddingHorizontal: 20, paddingTop: 12 },
  title: { fontSize: 28, fontWeight: '700' as const, color: Colors.textPrimary },
  subtitle: { fontSize: 14, color: Colors.textSecondary, marginTop: 4, marginBottom: 16 },
  tabBar: {
    flexDirection: 'row', backgroundColor: Colors.bgCard, borderRadius: 12,
    padding: 4, marginBottom: 14, borderWidth: 1, borderColor: Colors.border,
  },
  tabItem: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 10, borderRadius: 10, gap: 6,
  },
  tabItemActive: { backgroundColor: `${Colors.primary}15` },
  tabText: { fontSize: 13, fontWeight: '600' as const, color: Colors.textTertiary },
  tabTextActive: { color: Colors.primary },
  filterScroll: { marginBottom: 14 },
  filterContent: { gap: 8, paddingRight: 4 },
  filterPill: {
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20,
    backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.border,
  },
  filterActive: { backgroundColor: `${Colors.primary}20`, borderColor: Colors.primary },
  filterText: { fontSize: 13, fontWeight: '500' as const, color: Colors.textSecondary },
  filterTextActive: { color: Colors.primary },
  filterDivider: { width: 1, backgroundColor: Colors.border, marginVertical: 4, marginHorizontal: 4 },
  searchBox: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.bgCard,
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 14,
    borderWidth: 1, borderColor: Colors.border, gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, color: Colors.textPrimary },
  programCard: {
    backgroundColor: Colors.bgCard, borderRadius: 16, padding: 16, marginBottom: 12,
    borderWidth: 1, borderColor: Colors.border,
  },
  programCardActive: { borderColor: Colors.primary },
  programTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  programLevelBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  programLevelText: { fontSize: 11, fontWeight: '700' as const },
  activeBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  activeDotSmall: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.primary },
  activeBadgeText: { fontSize: 11, fontWeight: '600' as const, color: Colors.primary },
  programName: { fontSize: 17, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 4 },
  programDesc: { fontSize: 13, color: Colors.textSecondary, lineHeight: 18, marginBottom: 10 },
  programMeta: { flexDirection: 'row', gap: 14, marginBottom: 10 },
  programMetaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  programMetaText: { fontSize: 12, color: Colors.textTertiary },
  programDays: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dayPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: Colors.bgElevated, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8,
  },
  dayPillText: { fontSize: 11, fontWeight: '700' as const, color: Colors.primary },
  dayPillTitle: { fontSize: 11, color: Colors.textSecondary, maxWidth: 80 },
  activeCard: {
    backgroundColor: Colors.bgCard, borderRadius: 14, padding: 14, marginBottom: 14,
    borderWidth: 1, borderColor: Colors.primary,
  },
  activeCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  activeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary },
  activeCardTitle: { fontSize: 12, fontWeight: '600' as const, color: Colors.primary },
  activeProgName: { fontSize: 15, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 8 },
  activeProgressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  activeProgressBar: { flex: 1, height: 6, backgroundColor: Colors.bgElevated, borderRadius: 3, overflow: 'hidden' },
  activeProgressFill: { height: '100%', backgroundColor: Colors.primary, borderRadius: 3 },
  activeProgressText: { fontSize: 12, fontWeight: '600' as const, color: Colors.textSecondary },
  emptyState: { alignItems: 'center', paddingVertical: 48 },
  emptyText: { fontSize: 15, color: Colors.textTertiary, marginTop: 12 },
  scheduleCard: {
    backgroundColor: Colors.bgCard, borderRadius: 14, padding: 16, marginTop: 8,
    borderWidth: 1, borderColor: Colors.border,
  },
  scheduleTitle: { fontSize: 14, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 12 },
  scheduleRow: { flexDirection: 'row', justifyContent: 'space-evenly', marginBottom: 10 },
  scheduleDay: { alignItems: 'center', gap: 4, flex: 1, minWidth: 0 },
  scheduleDayLabel: { fontSize: 11, color: Colors.textTertiary, fontWeight: '600' as const },
  scheduleDayValue: {
    fontSize: 13, fontWeight: '700' as const, color: Colors.primary,
    backgroundColor: `${Colors.primary}15`, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6,
  },
  scheduleDayRest: { fontSize: 11, color: Colors.textTertiary },
  scheduleNote: { fontSize: 11, color: Colors.textTertiary, textAlign: 'center' },
  createProgramBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.bgCard, borderRadius: 14, padding: 14, marginBottom: 14,
    borderWidth: 1.5, borderColor: `${Colors.primary}30`, borderStyle: 'dashed',
  },
  createProgramIcon: {
    width: 40, height: 40, borderRadius: 12, backgroundColor: `${Colors.primary}15`,
    alignItems: 'center', justifyContent: 'center',
  },
  createProgramTitle: { fontSize: 15, fontWeight: '700' as const, color: Colors.textPrimary },
  createProgramDesc: { fontSize: 12, color: Colors.textTertiary, marginTop: 2 },
});
