import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Colors } from '@/constants/colors';
import { useFitness } from '@/context/FitnessContext';
import { SessionHistoryCard } from '@/components/SessionHistoryCard';
import { ProgressRing } from '@/components/ProgressRing';

export default function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const { sessions, weeklyStats } = useFitness();
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);

  const stats = useMemo(() => {
    if (sessions.length === 0) return null;
    const scores = sessions.map(s => s.overallFormScore);
    const avgScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    const bestScore = Math.max(...scores);
    const totalReps = sessions.reduce((a, s) => a + s.totalReps, 0);
    const totalTime = Math.round(sessions.reduce((a, s) => a + s.duration, 0) / 60);

    const last5 = sessions.slice(0, 5).map(s => s.overallFormScore);
    const prev5 = sessions.slice(5, 10).map(s => s.overallFormScore);
    const trend = prev5.length > 0
      ? Math.round((last5.reduce((a, b) => a + b, 0) / last5.length) -
        (prev5.reduce((a, b) => a + b, 0) / prev5.length))
      : 0;

    return { avgScore, bestScore, totalReps, totalTime, trend, count: sessions.length };
  }, [sessions]);

  const grouped = useMemo(() => {
    const groups: { [key: string]: typeof sessions } = {};
    sessions.forEach(s => {
      const date = new Date(s.startedAt);
      const key = `${date.getFullYear()}년 ${date.getMonth() + 1}월`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(s);
    });
    return Object.entries(groups);
  }, [sessions]);

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <Animated.View entering={FadeInDown.duration(400)}>
          <Text style={styles.title}>운동 기록</Text>
          <Text style={styles.subtitle}>성장의 발자취</Text>
        </Animated.View>

        {stats && (
          <Animated.View entering={FadeInDown.delay(100).duration(400)}>
            <View style={styles.overviewCard}>
              <View style={styles.overviewTop}>
                <ProgressRing
                  size={80}
                  strokeWidth={7}
                  progress={stats.avgScore}
                  color={stats.avgScore >= 85 ? Colors.formGood : stats.avgScore >= 65 ? Colors.formWarning : Colors.formDanger}
                >
                  <Text style={styles.avgScore}>{stats.avgScore}</Text>
                  <Text style={styles.avgLabel}>평균</Text>
                </ProgressRing>
                <View style={styles.overviewStats}>
                  <View style={styles.overviewStat}>
                    <Text style={styles.overviewValue}>{stats.count}</Text>
                    <Text style={styles.overviewKey}>총 세션</Text>
                  </View>
                  <View style={styles.overviewStat}>
                    <Text style={styles.overviewValue}>{stats.totalReps}</Text>
                    <Text style={styles.overviewKey}>총 횟수</Text>
                  </View>
                  <View style={styles.overviewStat}>
                    <Text style={styles.overviewValue}>{stats.totalTime}분</Text>
                    <Text style={styles.overviewKey}>총 시간</Text>
                  </View>
                </View>
              </View>
              {stats.trend !== 0 && (
                <View style={[styles.trendBadge, { backgroundColor: stats.trend > 0 ? `${Colors.formGood}18` : `${Colors.formDanger}18` }]}>
                  <MaterialIcons
                    name={stats.trend > 0 ? 'trending-up' : 'trending-down'}
                    size={16}
                    color={stats.trend > 0 ? Colors.formGood : Colors.formDanger}
                  />
                  <Text style={[styles.trendText, { color: stats.trend > 0 ? Colors.formGood : Colors.formDanger }]}>
                    {stats.trend > 0 ? '+' : ''}{stats.trend}% 폼 점수 추이
                  </Text>
                </View>
              )}
            </View>
          </Animated.View>
        )}

        {weeklyStats.totalWorkouts > 0 && (
          <Animated.View entering={FadeInDown.delay(150).duration(400)}>
            <View style={styles.weeklyReport}>
              <Text style={styles.weeklyTitle}>주간 리포트</Text>
              <View style={styles.weeklyGrid}>
                <View style={styles.weeklyItem}>
                  <MaterialIcons name="360" size={18} color={Colors.primary} />
                  <Text style={styles.weeklyItemLabel}>ROM 변화</Text>
                  <Text style={[styles.weeklyItemValue, {
                    color: weeklyStats.romChange >= 0 ? Colors.formGood : Colors.formDanger,
                  }]}>
                    {weeklyStats.romChange >= 0 ? '+' : ''}{weeklyStats.romChange}%
                  </Text>
                </View>
                <View style={styles.weeklyItem}>
                  <MaterialIcons name="compare-arrows" size={18} color={Colors.info} />
                  <Text style={styles.weeklyItemLabel}>좌우 균형</Text>
                  <Text style={[styles.weeklyItemValue, {
                    color: weeklyStats.symmetryChange >= 0 ? Colors.formGood : Colors.formDanger,
                  }]}>
                    {weeklyStats.symmetryChange >= 0 ? '+' : ''}{weeklyStats.symmetryChange}%
                  </Text>
                </View>
                <View style={styles.weeklyItem}>
                  <MaterialIcons name="fitness-center" size={18} color={Colors.accent} />
                  <Text style={styles.weeklyItemLabel}>운동 횟수</Text>
                  <Text style={styles.weeklyItemValue}>{weeklyStats.totalWorkouts}회</Text>
                </View>
              </View>
            </View>
          </Animated.View>
        )}

        {grouped.map(([month, monthSessions], gi) => (
          <Animated.View key={month} entering={FadeInDown.delay(200 + gi * 100).duration(400)}>
            <Text style={styles.monthHeader}>{month}</Text>
            {monthSessions.map(s => (
              <SessionHistoryCard
                key={s.id}
                session={s}
                onPress={() => router.push({ pathname: '/report/[id]', params: { id: s.id } })}
              />
            ))}
          </Animated.View>
        ))}

        {sessions.length === 0 && (
          <Animated.View entering={FadeInDown.delay(100).duration(400)}>
            <View style={styles.emptyState}>
              <MaterialIcons name="history" size={56} color={Colors.textTertiary} />
              <Text style={styles.emptyTitle}>기록이 없어요</Text>
              <Text style={styles.emptyDesc}>운동을 시작하면 성장 기록이 여기에 쌓여요</Text>
            </View>
          </Animated.View>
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
  overviewCard: {
    backgroundColor: Colors.bgCard, borderRadius: 16, padding: 18, marginBottom: 16,
    borderWidth: 1, borderColor: Colors.border,
  },
  overviewTop: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  avgScore: { fontSize: 20, fontWeight: '700' as const, color: Colors.textPrimary },
  avgLabel: { fontSize: 10, color: Colors.textTertiary },
  overviewStats: { flex: 1, gap: 10 },
  overviewStat: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  overviewValue: { fontSize: 17, fontWeight: '700' as const, color: Colors.textPrimary },
  overviewKey: { fontSize: 13, color: Colors.textSecondary },
  trendBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, alignSelf: 'flex-start',
  },
  trendText: { fontSize: 13, fontWeight: '600' as const },
  weeklyReport: {
    backgroundColor: Colors.bgCard, borderRadius: 16, padding: 16, marginBottom: 16,
    borderWidth: 1, borderColor: Colors.border,
  },
  weeklyTitle: { fontSize: 16, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 14 },
  weeklyGrid: { flexDirection: 'row', gap: 10 },
  weeklyItem: {
    flex: 1, backgroundColor: Colors.bgElevated, borderRadius: 12, padding: 12,
    alignItems: 'center', gap: 6,
  },
  weeklyItemLabel: { fontSize: 11, color: Colors.textTertiary },
  weeklyItemValue: { fontSize: 16, fontWeight: '700' as const, color: Colors.textPrimary },
  monthHeader: { fontSize: 16, fontWeight: '600' as const, color: Colors.textSecondary, marginBottom: 10, marginTop: 4 },
  emptyState: { alignItems: 'center', paddingVertical: 64 },
  emptyTitle: { fontSize: 18, fontWeight: '600' as const, color: Colors.textSecondary, marginTop: 16 },
  emptyDesc: { fontSize: 14, color: Colors.textTertiary, textAlign: 'center', marginTop: 6, maxWidth: 240 },
});
