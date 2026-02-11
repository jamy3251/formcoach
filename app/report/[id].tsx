import React from 'react';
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
import { MaterialIcons, Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Colors } from '@/constants/colors';
import { useFitness } from '@/context/FitnessContext';
import { ProgressRing } from '@/components/ProgressRing';

export default function ReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { getSession } = useFitness();
  const session = getSession(id || '');
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);

  if (!session) {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.headerBar}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color={Colors.textPrimary} />
          </Pressable>
        </View>
        <View style={styles.empty}>
          <MaterialIcons name="error-outline" size={48} color={Colors.textTertiary} />
          <Text style={styles.emptyText}>Report not found</Text>
        </View>
      </View>
    );
  }

  const durationMin = Math.round(session.duration / 60);
  const scoreColor = getScoreColor(session.overallFormScore);
  const date = new Date(session.startedAt);
  const dateStr = date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const allReps = session.sets.flatMap(s => s.reps);
  const romValues = allReps.map(r => r.romPercent);
  const avgRom = romValues.length > 0
    ? Math.round(romValues.reduce((a, b) => a + b, 0) / romValues.length)
    : 0;
  const avgTempo = allReps.length > 0
    ? (allReps.reduce((a, r) => a + r.tempoSeconds, 0) / allReps.length).toFixed(1)
    : '0';

  const suggestions = [
    session.overallFormScore < 80
      ? 'Focus on maintaining proper form throughout each rep'
      : 'Continue current form — try increasing weight gradually',
    session.symmetryScore < 85
      ? 'Include unilateral exercises to improve balance'
      : 'Good symmetry — maintain current balance training',
  ];

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.headerBar}>
        <Pressable onPress={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace('/(tabs)');
          }
        }} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={Colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>Workout Report</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <Animated.View entering={FadeInDown.duration(400)}>
          <View style={styles.heroCard}>
            <Text style={styles.exerciseName}>{session.exerciseName}</Text>
            <Text style={styles.dateText}>{dateStr}</Text>

            <View style={styles.scoreSection}>
              <ProgressRing
                size={120}
                strokeWidth={9}
                progress={session.overallFormScore}
                color={scoreColor}
              >
                <Text style={[styles.scoreValue, { color: scoreColor }]}>
                  {session.overallFormScore}
                </Text>
                <Text style={styles.scoreLabel}>Form Score</Text>
              </ProgressRing>
            </View>

            <View style={styles.heroStats}>
              <View style={styles.heroStat}>
                <MaterialIcons name="repeat" size={18} color={Colors.primary} />
                <Text style={styles.heroStatValue}>{session.totalReps}</Text>
                <Text style={styles.heroStatLabel}>Reps</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroStat}>
                <MaterialIcons name="layers" size={18} color={Colors.accent} />
                <Text style={styles.heroStatValue}>{session.sets.length}</Text>
                <Text style={styles.heroStatLabel}>Sets</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroStat}>
                <MaterialIcons name="timer" size={18} color={Colors.info} />
                <Text style={styles.heroStatValue}>{durationMin}m</Text>
                <Text style={styles.heroStatLabel}>Duration</Text>
              </View>
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(100).duration(400)}>
          <Text style={styles.sectionTitle}>Performance Metrics</Text>
          <View style={styles.metricsGrid}>
            <MetricCard
              icon="360"
              label="Avg ROM"
              value={`${avgRom}%`}
              color={Colors.primary}
            />
            <MetricCard
              icon="compare-arrows"
              label="Symmetry"
              value={`${session.symmetryScore}%`}
              color={session.symmetryScore >= 85 ? Colors.formGood : Colors.formWarning}
            />
            <MetricCard
              icon="speed"
              label="Avg Tempo"
              value={`${avgTempo}s`}
              color={Colors.info}
            />
            <MetricCard
              icon="equalizer"
              label="Consistency"
              value={`${session.tempoConsistency}%`}
              color={Colors.accent}
            />
          </View>
        </Animated.View>

        {session.topErrors.length > 0 && (
          <Animated.View entering={FadeInDown.delay(200).duration(400)}>
            <Text style={styles.sectionTitle}>Top Form Issues</Text>
            {session.topErrors.map((err, i) => (
              <View key={i} style={styles.errorRow}>
                <View style={styles.errorRank}>
                  <Text style={styles.errorRankText}>{i + 1}</Text>
                </View>
                <View style={styles.errorInfo}>
                  <Text style={styles.errorLabel}>{err.label}</Text>
                  <Text style={styles.errorCount}>{err.count} occurrence{err.count > 1 ? 's' : ''}</Text>
                </View>
                <View style={styles.errorBar}>
                  <View style={[
                    styles.errorBarFill,
                    {
                      width: `${Math.min((err.count / session.totalReps) * 100, 100)}%`,
                      backgroundColor: i === 0 ? Colors.formDanger : Colors.formWarning,
                    },
                  ]} />
                </View>
              </View>
            ))}
          </Animated.View>
        )}

        <Animated.View entering={FadeInDown.delay(300).duration(400)}>
          <Text style={styles.sectionTitle}>Set Breakdown</Text>
          {session.sets.map((set, i) => {
            const setAvg = set.reps.length > 0
              ? Math.round(set.reps.reduce((a, r) => a + r.formScore, 0) / set.reps.length)
              : 0;
            return (
              <View key={i} style={styles.setRow}>
                <Text style={styles.setNumber}>Set {set.setNumber}</Text>
                <Text style={styles.setReps}>{set.reps.length} reps</Text>
                <View style={styles.setScoreBadge}>
                  <Text style={[styles.setScore, { color: getScoreColor(setAvg) }]}>{setAvg}%</Text>
                </View>
              </View>
            );
          })}
        </Animated.View>

        {session.romTrend.length > 4 && (
          <Animated.View entering={FadeInDown.delay(400).duration(400)}>
            <Text style={styles.sectionTitle}>ROM Trend</Text>
            <View style={styles.trendChart}>
              {session.romTrend.map((val, i) => (
                <View key={i} style={styles.trendBarWrap}>
                  <View
                    style={[
                      styles.trendBar,
                      {
                        height: `${val}%`,
                        backgroundColor: val >= 85 ? Colors.formGood : val >= 70 ? Colors.formWarning : Colors.formDanger,
                      },
                    ]}
                  />
                </View>
              ))}
            </View>
            <View style={styles.trendLabels}>
              <Text style={styles.trendLabel}>Rep 1</Text>
              <Text style={styles.trendLabel}>Rep {session.romTrend.length}</Text>
            </View>
          </Animated.View>
        )}

        <Animated.View entering={FadeInDown.delay(500).duration(400)}>
          <Text style={styles.sectionTitle}>Next Session Goals</Text>
          {suggestions.map((s, i) => (
            <View key={i} style={styles.goalRow}>
              <MaterialIcons name="flag" size={18} color={Colors.accent} />
              <Text style={styles.goalText}>{s}</Text>
            </View>
          ))}
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(600).duration(400)}>
          <Pressable
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace('/(tabs)');
              }
            }}
            style={styles.doneBtn}
          >
            <Text style={styles.doneBtnText}>Done</Text>
          </Pressable>
        </Animated.View>

        <View style={{ height: Platform.OS === 'web' ? 34 : 40 }} />
      </ScrollView>
    </View>
  );
}

function MetricCard({ icon, label, value, color }: { icon: string; label: string; value: string; color: string }) {
  return (
    <View style={metricStyles.card}>
      <MaterialIcons name={icon as any} size={20} color={color} />
      <Text style={[metricStyles.value, { color }]}>{value}</Text>
      <Text style={metricStyles.label}>{label}</Text>
    </View>
  );
}

const metricStyles = StyleSheet.create({
  card: {
    width: '48%' as any,
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 4,
  },
  value: {
    fontSize: 22,
    fontWeight: '700' as const,
  },
  label: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
});

function getScoreColor(score: number): string {
  if (score >= 85) return Colors.formGood;
  if (score >= 65) return Colors.formWarning;
  return Colors.formDanger;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
  },
  scrollContent: {
    paddingHorizontal: 20,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  emptyText: {
    fontSize: 16,
    color: Colors.textSecondary,
  },
  heroCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  exerciseName: {
    fontSize: 22,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
  },
  dateText: {
    fontSize: 13,
    color: Colors.textTertiary,
    marginTop: 4,
    marginBottom: 20,
  },
  scoreSection: {
    marginBottom: 20,
  },
  scoreValue: {
    fontSize: 32,
    fontWeight: '700' as const,
  },
  scoreLabel: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  heroStats: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  heroStat: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  heroStatValue: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
  },
  heroStatLabel: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  heroDivider: {
    width: 1,
    height: 36,
    backgroundColor: Colors.border,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
    marginBottom: 12,
    marginTop: 4,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 12,
  },
  errorRank: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: `${Colors.formDanger}18`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorRankText: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.formDanger,
  },
  errorInfo: {
    flex: 1,
  },
  errorLabel: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
  },
  errorCount: {
    fontSize: 12,
    color: Colors.textTertiary,
    marginTop: 1,
  },
  errorBar: {
    width: 60,
    height: 6,
    backgroundColor: Colors.bgElevated,
    borderRadius: 3,
    overflow: 'hidden',
  },
  errorBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: 10,
    padding: 12,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  setNumber: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
    width: 60,
  },
  setReps: {
    flex: 1,
    fontSize: 14,
    color: Colors.textSecondary,
  },
  setScoreBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: Colors.bgElevated,
  },
  setScore: {
    fontSize: 14,
    fontWeight: '700' as const,
  },
  trendChart: {
    flexDirection: 'row',
    height: 100,
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    padding: 12,
    gap: 2,
    alignItems: 'flex-end',
    marginBottom: 4,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  trendBarWrap: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
  },
  trendBar: {
    width: '100%',
    borderRadius: 2,
    minHeight: 4,
  },
  trendLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  trendLabel: {
    fontSize: 11,
    color: Colors.textTertiary,
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: Colors.bgCard,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  goalText: {
    flex: 1,
    fontSize: 14,
    color: Colors.textPrimary,
    lineHeight: 20,
  },
  doneBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    marginTop: 16,
  },
  doneBtnText: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.textInverse,
  },
});
