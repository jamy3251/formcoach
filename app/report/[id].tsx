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
import { MaterialIcons, Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeIn } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useFitness } from '@/context/FitnessContext';
import { ProgressRing } from '@/components/ProgressRing';

export default function ReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { getSession } = useFitness();
  const session = getSession(id || '');
  const [showDeepDive, setShowDeepDive] = useState(false);
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);

  if (!session) {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.headerBar}>
          <Pressable onPress={() => router.back()} accessibilityLabel="뒤로가기" accessibilityRole="button" style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color={Colors.textPrimary} />
          </Pressable>
        </View>
        <View style={styles.empty}>
          <MaterialIcons name="error-outline" size={48} color={Colors.textTertiary} />
          <Text style={styles.emptyText}>리포트를 찾을 수 없어요</Text>
        </View>
      </View>
    );
  }

  const durationMin = Math.round(session.duration / 60);
  const scoreColor = getScoreColor(session.overallFormScore);
  const date = new Date(session.startedAt);
  const dateStr = `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`;

  const allReps = session.sets.flatMap(s => s.reps);
  const romValues = allReps.map(r => r.romPercent);
  const avgRom = romValues.length > 0
    ? Math.round(romValues.reduce((a, b) => a + b, 0) / romValues.length) : 0;
  const avgTempo = allReps.length > 0
    ? (allReps.reduce((a, r) => a + r.tempoSeconds, 0) / allReps.length).toFixed(1) : '0';

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.headerBar}>
        <Pressable onPress={() => {
          if (router.canGoBack()) router.back();
          else router.replace('/(tabs)');
        }} accessibilityLabel="뒤로가기" accessibilityRole="button" style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={Colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>운동 리포트</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <Animated.View entering={FadeInDown.duration(400)}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>10초 요약</Text>

            <View style={styles.scoreSection}>
              <ProgressRing
                size={120}
                strokeWidth={9}
                progress={session.overallFormScore}
                color={scoreColor}
              >
                <Text style={[styles.scoreValue, { color: scoreColor }]}>{session.overallFormScore}</Text>
                <Text style={styles.scoreLabel}>폼 점수</Text>
              </ProgressRing>
            </View>

            <Text style={styles.exerciseName}>{session.exerciseName}</Text>
            <Text style={styles.dateText}>{dateStr}</Text>

            <View style={styles.quickStats}>
              <View style={styles.quickStat}>
                <Text style={styles.quickStatValue}>{session.totalReps}회</Text>
                <Text style={styles.quickStatLabel}>총 횟수</Text>
              </View>
              <View style={styles.quickDivider} />
              <View style={styles.quickStat}>
                <Text style={styles.quickStatValue}>{session.sets.length}세트</Text>
                <Text style={styles.quickStatLabel}>세트</Text>
              </View>
              <View style={styles.quickDivider} />
              <View style={styles.quickStat}>
                <Text style={styles.quickStatValue}>{durationMin}분</Text>
                <Text style={styles.quickStatLabel}>운동 시간</Text>
              </View>
            </View>

            <View style={styles.improvementCard}>
              <View style={styles.improvementRow}>
                <MaterialIcons name="priority-high" size={20} color={Colors.formWarning} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.improvementLabel}>오늘의 TOP 개선 포인트</Text>
                  <Text style={styles.improvementValue}>{session.topImprovement}</Text>
                </View>
              </View>
            </View>

            <View style={styles.missionCard}>
              <View style={styles.missionRow}>
                <MaterialIcons name="flag" size={20} color={Colors.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.missionLabel}>다음 세션 미션</Text>
                  <Text style={styles.missionValue}>{session.nextMission}</Text>
                </View>
              </View>
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(200).duration(400)}>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShowDeepDive(!showDeepDive);
            }}
            accessibilityLabel="상세 분석 토글"
            accessibilityRole="button"
            style={styles.deepDiveToggle}
          >
            <Text style={styles.deepDiveToggleText}>
              {showDeepDive ? '요약 보기' : '딥다이브 분석 보기'}
            </Text>
            <MaterialIcons
              name={showDeepDive ? 'expand-less' : 'expand-more'}
              size={22}
              color={Colors.primary}
            />
          </Pressable>
        </Animated.View>

        {showDeepDive && (
          <>
            <Animated.View entering={FadeIn.duration(300)}>
              <Text style={styles.sectionTitle}>성능 지표</Text>
              <View style={styles.metricsGrid}>
                <MetricCard icon="360" label="평균 ROM" value={`${avgRom}%`} color={Colors.primary} />
                <MetricCard icon="compare-arrows" label="좌우 균형" value={`${session.symmetryScore}%`}
                  color={session.symmetryScore >= 85 ? Colors.formGood : Colors.formWarning} />
                <MetricCard icon="speed" label="평균 템포" value={`${avgTempo}초`} color={Colors.info} />
                <MetricCard icon="equalizer" label="일관성" value={`${session.tempoConsistency}%`} color={Colors.accent} />
              </View>
            </Animated.View>

            {session.avgMuscleActivation && session.avgMuscleActivation.length > 0 && (
              <Animated.View entering={FadeIn.delay(100).duration(300)}>
                <Text style={styles.sectionTitle}>근육 자극 추정 히트맵</Text>
                <Text style={styles.disclaimerText}>* 관절각/모멘트/ROM 패턴 기반 추정치</Text>
                <View style={styles.heatmapCard}>
                  {session.avgMuscleActivation.map((m, i) => (
                    <View key={i} style={styles.heatmapRow}>
                      <Text style={styles.heatmapMuscle}>{m.muscle}</Text>
                      <View style={styles.heatmapBar}>
                        <View style={[
                          styles.heatmapBarFill,
                          {
                            width: `${m.estimatedLoad}%`,
                            backgroundColor: m.estimatedLoad >= 70 ? Colors.formGood
                              : m.estimatedLoad >= 40 ? Colors.formWarning : Colors.textTertiary,
                          },
                        ]} />
                      </View>
                      <Text style={styles.heatmapPercent}>{m.estimatedLoad}%</Text>
                    </View>
                  ))}
                </View>
              </Animated.View>
            )}

            {session.topErrors.length > 0 && (
              <Animated.View entering={FadeIn.delay(200).duration(300)}>
                <Text style={styles.sectionTitle}>주요 폼 이슈</Text>
                {session.topErrors.map((err, i) => (
                  <View key={i} style={styles.errorRow}>
                    <View style={styles.errorRank}>
                      <Text style={styles.errorRankText}>{i + 1}</Text>
                    </View>
                    <View style={styles.errorInfo}>
                      <Text style={styles.errorLabel}>{err.label}</Text>
                      <Text style={styles.errorCount}>{err.count}회 감지</Text>
                    </View>
                    <View style={styles.errorBar}>
                      <View style={[styles.errorBarFill, {
                        width: `${Math.min((err.count / session.totalReps) * 100, 100)}%`,
                        backgroundColor: i === 0 ? Colors.formDanger : Colors.formWarning,
                      }]} />
                    </View>
                  </View>
                ))}
              </Animated.View>
            )}

            <Animated.View entering={FadeIn.delay(300).duration(300)}>
              <Text style={styles.sectionTitle}>세트별 분석</Text>
              {session.sets.map((set, i) => {
                const setAvg = set.reps.length > 0
                  ? Math.round(set.reps.reduce((a, r) => a + r.formScore, 0) / set.reps.length)
                  : 0;
                return (
                  <View key={i} style={styles.setRow}>
                    <Text style={styles.setNumber}>세트 {set.setNumber}</Text>
                    <Text style={styles.setReps}>{set.reps.length}회</Text>
                    <View style={styles.setScoreBadge}>
                      <Text style={[styles.setScore, { color: getScoreColor(setAvg) }]}>{setAvg}%</Text>
                    </View>
                  </View>
                );
              })}
            </Animated.View>

            {session.romTrend.length > 4 && (
              <Animated.View entering={FadeIn.delay(400).duration(300)}>
                <Text style={styles.sectionTitle}>ROM 추이</Text>
                <View style={styles.trendChart}>
                  {session.romTrend.map((val, i) => (
                    <View key={i} style={styles.trendBarWrap}>
                      <View style={[styles.trendBar, {
                        height: `${val}%`,
                        backgroundColor: val >= 85 ? Colors.formGood : val >= 70 ? Colors.formWarning : Colors.formDanger,
                      }]} />
                    </View>
                  ))}
                </View>
                <View style={styles.trendLabels}>
                  <Text style={styles.trendLabel}>1회</Text>
                  <Text style={styles.trendLabel}>{session.romTrend.length}회</Text>
                </View>
              </Animated.View>
            )}

            <Animated.View entering={FadeIn.delay(500).duration(300)}>
              <Text style={styles.sectionTitle}>고스트 오버레이 비교</Text>
              <View style={styles.ghostCard}>
                <View style={styles.ghostPlaceholder}>
                  <View style={styles.ghostHalf}>
                    <MaterialIcons name="person-outline" size={40} color={Colors.primary} />
                    <Text style={styles.ghostLabel}>레퍼런스</Text>
                  </View>
                  <View style={styles.ghostDivider} />
                  <View style={styles.ghostHalf}>
                    <MaterialIcons name="person" size={40} color={Colors.accent} />
                    <Text style={styles.ghostLabel}>내 동작</Text>
                  </View>
                </View>
                <Text style={styles.ghostDesc}>
                  레퍼런스 동작과 내 동작을 아바타로 비교합니다
                </Text>
              </View>
            </Animated.View>
          </>
        )}

        <Animated.View entering={FadeInDown.delay(showDeepDive ? 600 : 300).duration(400)}>
          <Pressable
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace('/(tabs)');
            }}
            accessibilityLabel="완료"
            accessibilityRole="button"
            style={styles.doneBtn}
          >
            <Text style={styles.doneBtnText}>완료</Text>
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
    width: '48%' as any, backgroundColor: Colors.bgCard, borderRadius: 14, padding: 14,
    alignItems: 'center', borderWidth: 1, borderColor: Colors.border, gap: 4,
  },
  value: { fontSize: 22, fontWeight: '700' as const },
  label: { fontSize: 12, color: Colors.textSecondary },
});

function getScoreColor(s: number) {
  return s >= 85 ? Colors.formGood : s >= 65 ? Colors.formWarning : Colors.formDanger;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  headerBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 8,
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.bgCard,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { fontSize: 16, fontWeight: '600' as const, color: Colors.textPrimary },
  scrollContent: { paddingHorizontal: 20 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  emptyText: { fontSize: 16, color: Colors.textSecondary },
  summaryCard: {
    backgroundColor: Colors.bgCard, borderRadius: 20, padding: 22, alignItems: 'center',
    marginBottom: 16, borderWidth: 1, borderColor: Colors.border,
  },
  summaryLabel: {
    fontSize: 12, fontWeight: '600' as const, color: Colors.primary,
    textTransform: 'uppercase' as const, letterSpacing: 1, marginBottom: 16,
  },
  scoreSection: { marginBottom: 16 },
  scoreValue: { fontSize: 32, fontWeight: '700' as const },
  scoreLabel: { fontSize: 11, color: Colors.textSecondary },
  exerciseName: { fontSize: 20, fontWeight: '700' as const, color: Colors.textPrimary },
  dateText: { fontSize: 13, color: Colors.textTertiary, marginTop: 4, marginBottom: 18 },
  quickStats: { flexDirection: 'row', alignItems: 'center', width: '100%', marginBottom: 18 },
  quickStat: { flex: 1, alignItems: 'center' },
  quickStatValue: { fontSize: 18, fontWeight: '700' as const, color: Colors.textPrimary },
  quickStatLabel: { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
  quickDivider: { width: 1, height: 30, backgroundColor: Colors.border },
  improvementCard: {
    backgroundColor: `${Colors.formWarning}10`, borderRadius: 12, padding: 14,
    width: '100%', marginBottom: 10, borderWidth: 1, borderColor: `${Colors.formWarning}20`,
  },
  improvementRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  improvementLabel: { fontSize: 11, color: Colors.formWarning, fontWeight: '600' as const },
  improvementValue: { fontSize: 14, color: Colors.textPrimary, fontWeight: '500' as const, marginTop: 2 },
  missionCard: {
    backgroundColor: `${Colors.accent}10`, borderRadius: 12, padding: 14,
    width: '100%', borderWidth: 1, borderColor: `${Colors.accent}20`,
  },
  missionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  missionLabel: { fontSize: 11, color: Colors.accent, fontWeight: '600' as const },
  missionValue: { fontSize: 14, color: Colors.textPrimary, fontWeight: '500' as const, marginTop: 2 },
  deepDiveToggle: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 14, marginBottom: 8,
  },
  deepDiveToggleText: { fontSize: 15, fontWeight: '600' as const, color: Colors.primary },
  sectionTitle: { fontSize: 17, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 12, marginTop: 8 },
  disclaimerText: { fontSize: 11, color: Colors.textTertiary, marginBottom: 10, marginTop: -8 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  heatmapCard: {
    backgroundColor: Colors.bgCard, borderRadius: 14, padding: 16, marginBottom: 16,
    borderWidth: 1, borderColor: Colors.border, gap: 10,
  },
  heatmapRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heatmapMuscle: { fontSize: 13, color: Colors.textSecondary, width: 80 },
  heatmapBar: { flex: 1, height: 10, backgroundColor: Colors.bgElevated, borderRadius: 5, overflow: 'hidden' },
  heatmapBarFill: { height: '100%', borderRadius: 5 },
  heatmapPercent: { fontSize: 12, fontWeight: '600' as const, color: Colors.textTertiary, width: 36, textAlign: 'right' },
  errorRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.bgCard,
    borderRadius: 12, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: Colors.border, gap: 12,
  },
  errorRank: {
    width: 28, height: 28, borderRadius: 8, backgroundColor: `${Colors.formDanger}18`,
    alignItems: 'center', justifyContent: 'center',
  },
  errorRankText: { fontSize: 14, fontWeight: '700' as const, color: Colors.formDanger },
  errorInfo: { flex: 1 },
  errorLabel: { fontSize: 14, fontWeight: '600' as const, color: Colors.textPrimary },
  errorCount: { fontSize: 12, color: Colors.textTertiary, marginTop: 1 },
  errorBar: { width: 60, height: 6, backgroundColor: Colors.bgElevated, borderRadius: 3, overflow: 'hidden' },
  errorBarFill: { height: '100%', borderRadius: 3 },
  setRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.bgCard,
    borderRadius: 10, padding: 12, marginBottom: 6, borderWidth: 1, borderColor: Colors.border,
  },
  setNumber: { fontSize: 14, fontWeight: '600' as const, color: Colors.textPrimary, width: 60 },
  setReps: { flex: 1, fontSize: 14, color: Colors.textSecondary },
  setScoreBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: Colors.bgElevated },
  setScore: { fontSize: 14, fontWeight: '700' as const },
  trendChart: {
    flexDirection: 'row', height: 100, backgroundColor: Colors.bgCard, borderRadius: 14,
    padding: 12, gap: 2, alignItems: 'flex-end', marginBottom: 4, borderWidth: 1, borderColor: Colors.border,
  },
  trendBarWrap: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  trendBar: { width: '100%', borderRadius: 2, minHeight: 4 },
  trendLabels: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  trendLabel: { fontSize: 11, color: Colors.textTertiary },
  ghostCard: {
    backgroundColor: Colors.bgCard, borderRadius: 16, padding: 18, marginBottom: 16,
    borderWidth: 1, borderColor: Colors.border, alignItems: 'center',
  },
  ghostPlaceholder: {
    flexDirection: 'row', width: '100%', marginBottom: 12,
  },
  ghostHalf: { flex: 1, alignItems: 'center', paddingVertical: 20 },
  ghostDivider: { width: 1, backgroundColor: Colors.border },
  ghostLabel: { fontSize: 12, color: Colors.textTertiary, marginTop: 8 },
  ghostDesc: { fontSize: 13, color: Colors.textSecondary, textAlign: 'center' },
  doneBtn: { backgroundColor: Colors.primary, borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 12 },
  doneBtnText: { fontSize: 17, fontWeight: '700' as const, color: Colors.textInverse },
});
