import React, { useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useFitness } from '@/context/FitnessContext';
import { ProgressRing } from '@/components/ProgressRing';
import { StatCard } from '@/components/StatCard';
import { SessionHistoryCard } from '@/components/SessionHistoryCard';

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { profile, sessions, streak, weeklyStats, hasOnboarded, isLoading } = useFitness();
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);

  useEffect(() => {
    if (!isLoading && !hasOnboarded) {
      router.replace('/onboarding');
    }
  }, [isLoading, hasOnboarded]);

  const recentSessions = sessions.slice(0, 3);
  const hasCalibration = !!profile?.calibration;
  const greeting = getGreeting();

  const coachMessage = getCoachMessage(sessions.length, streak, weeklyStats.avgFormScore);

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <Animated.View entering={FadeInDown.delay(100).duration(500)}>
          <View style={styles.header}>
            <View>
              <Text style={styles.greeting}>{greeting}</Text>
              <Text style={styles.userName}>{profile?.name || '사용자'}</Text>
            </View>
            <Pressable
              onPress={() => router.push('/(tabs)/profile')}
              style={({ pressed }) => [styles.avatarBtn, pressed && { opacity: 0.7 }]}
            >
              <MaterialIcons name="person" size={24} color={Colors.primary} />
            </Pressable>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(150).duration(500)}>
          <View style={styles.coachCard}>
            <View style={styles.coachHeader}>
              <View style={styles.coachAvatar}>
                <MaterialIcons name="smart-toy" size={20} color={Colors.primary} />
              </View>
              <Text style={styles.coachLabel}>AI 코치</Text>
            </View>
            <Text style={styles.coachText}>{coachMessage}</Text>
          </View>
        </Animated.View>

        {!hasCalibration && (
          <Animated.View entering={FadeInDown.delay(200).duration(500)}>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                router.push('/calibration');
              }}
              style={({ pressed }) => [pressed && { opacity: 0.9 }]}
            >
              <LinearGradient
                colors={[`${Colors.primary}20`, `${Colors.primary}08`]}
                style={styles.calibrationBanner}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <View style={styles.calibrationIcon}>
                  <MaterialIcons name="tune" size={24} color={Colors.primary} />
                </View>
                <View style={styles.calibrationText}>
                  <Text style={styles.calibrationTitle}>1분 캘리브레이션</Text>
                  <Text style={styles.calibrationDesc}>
                    체형에 맞는 목표 ROM을 자동 설정합니다
                  </Text>
                </View>
                <MaterialIcons name="arrow-forward-ios" size={16} color={Colors.primary} />
              </LinearGradient>
            </Pressable>
          </Animated.View>
        )}

        <Animated.View entering={FadeInDown.delay(300).duration(500)}>
          <View style={styles.statsRow}>
            <StatCard
              icon="local-fire-department"
              label="연속"
              value={`${streak}일`}
              color={Colors.secondary}
            />
            <StatCard
              icon="trending-up"
              label="폼 평균"
              value={weeklyStats.avgFormScore > 0 ? `${weeklyStats.avgFormScore}%` : '--'}
              color={Colors.primary}
            />
            <StatCard
              icon="fitness-center"
              label="이번 주"
              value={`${weeklyStats.totalWorkouts}회`}
              color={Colors.accent}
            />
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(400).duration(500)}>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
              router.push('/(tabs)/workouts');
            }}
            style={({ pressed }) => [pressed && { transform: [{ scale: 0.97 }] }]}
          >
            <LinearGradient
              colors={[Colors.primary, Colors.primaryDim]}
              style={styles.startBtn}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <MaterialIcons name="play-arrow" size={32} color={Colors.textInverse} />
              <View style={{ flex: 1 }}>
                <Text style={styles.startTitle}>운동 시작</Text>
                <Text style={styles.startSub}>AI 코칭을 받으며 운동하세요</Text>
              </View>
            </LinearGradient>
          </Pressable>
        </Animated.View>

        {weeklyStats.totalWorkouts > 0 && (
          <Animated.View entering={FadeInDown.delay(500).duration(500)}>
            <View style={styles.weeklyCard}>
              <View style={styles.weeklyHeader}>
                <Text style={styles.sectionTitle}>주간 리포트</Text>
                <Text style={styles.weeklyReps}>총 {weeklyStats.totalReps}회</Text>
              </View>
              <View style={styles.weeklyBody}>
                <ProgressRing
                  size={90}
                  strokeWidth={7}
                  progress={Math.min((weeklyStats.totalWorkouts / 5) * 100, 100)}
                  color={Colors.primary}
                >
                  <Text style={styles.ringValue}>{weeklyStats.totalWorkouts}/5</Text>
                  <Text style={styles.ringLabel}>세션</Text>
                </ProgressRing>
                <View style={styles.weeklyDetails}>
                  <View style={styles.weeklyDetailRow}>
                    <Text style={styles.weeklyDetailLabel}>ROM 변화</Text>
                    <Text style={[
                      styles.weeklyDetailValue,
                      { color: weeklyStats.romChange >= 0 ? Colors.formGood : Colors.formDanger },
                    ]}>
                      {weeklyStats.romChange >= 0 ? '+' : ''}{weeklyStats.romChange}%
                    </Text>
                  </View>
                  <View style={styles.weeklyDetailRow}>
                    <Text style={styles.weeklyDetailLabel}>좌우 균형</Text>
                    <Text style={[
                      styles.weeklyDetailValue,
                      { color: weeklyStats.symmetryChange >= 0 ? Colors.formGood : Colors.formDanger },
                    ]}>
                      {weeklyStats.symmetryChange >= 0 ? '+' : ''}{weeklyStats.symmetryChange}%
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          </Animated.View>
        )}

        {recentSessions.length > 0 ? (
          <Animated.View entering={FadeInDown.delay(600).duration(500)}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>최근 세션</Text>
              <Pressable onPress={() => router.push('/(tabs)/history')}>
                <Text style={styles.seeAll}>전체 보기</Text>
              </Pressable>
            </View>
            {recentSessions.map(s => (
              <SessionHistoryCard
                key={s.id}
                session={s}
                onPress={() => router.push({ pathname: '/report/[id]', params: { id: s.id } })}
              />
            ))}
          </Animated.View>
        ) : (
          <Animated.View entering={FadeInDown.delay(500).duration(500)}>
            <View style={styles.emptyCard}>
              <MaterialIcons name="sports-martial-arts" size={48} color={Colors.textTertiary} />
              <Text style={styles.emptyTitle}>아직 기록이 없어요</Text>
              <Text style={styles.emptyDesc}>
                첫 번째 운동을 시작하고 성장을 확인하세요
              </Text>
            </View>
          </Animated.View>
        )}

        <View style={{ height: Platform.OS === 'web' ? 34 : 20 }} />
      </ScrollView>
    </View>
  );
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 6) return '새벽 운동이군요!';
  if (h < 12) return '좋은 아침이에요';
  if (h < 17) return '좋은 오후에요';
  if (h < 21) return '좋은 저녁이에요';
  return '늦은 운동이네요';
}

function getCoachMessage(sessionCount: number, streak: number, avgScore: number): string {
  if (sessionCount === 0) {
    return '반갑습니다! 첫 운동을 시작해보세요. 실시간으로 자세를 분석하고 음성으로 코칭해 드릴게요.';
  }
  if (streak >= 5) {
    return `${streak}일 연속 운동 중이에요! 놀라운 꾸준함입니다. 오늘도 폼에 집중해보세요.`;
  }
  if (avgScore >= 85) {
    return '폼 점수가 매우 좋아요! 이제 강도를 조금 올려볼까요? 무게 또는 깊이를 5% 증가해보세요.';
  }
  if (avgScore >= 65) {
    return '꾸준히 성장하고 있어요. 오늘은 템포를 일정하게 유지하는 데 집중해보세요.';
  }
  return '폼 개선에 집중하고 있어요. 가벼운 무게로 정확한 동작부터 완성해보세요.';
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  greeting: {
    fontSize: 14,
    color: Colors.textSecondary,
    fontWeight: '500' as const,
  },
  userName: {
    fontSize: 26,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
    marginTop: 2,
  },
  avatarBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: `${Colors.primary}15`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coachCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  coachHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  coachAvatar: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: `${Colors.primary}15`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coachLabel: {
    fontSize: 13,
    color: Colors.primary,
    fontWeight: '600' as const,
  },
  coachText: {
    fontSize: 14,
    color: Colors.textSecondary,
    lineHeight: 21,
  },
  calibrationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: `${Colors.primary}25`,
  },
  calibrationIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: `${Colors.primary}15`,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  calibrationText: {
    flex: 1,
  },
  calibrationTitle: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.primary,
  },
  calibrationDesc: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    borderRadius: 16,
    gap: 14,
    marginBottom: 20,
  },
  startTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.textInverse,
  },
  startSub: {
    fontSize: 13,
    color: 'rgba(8,8,14,0.65)',
    marginTop: 2,
  },
  weeklyCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  weeklyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  weeklyReps: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  weeklyBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  weeklyDetails: {
    flex: 1,
    gap: 10,
  },
  weeklyDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  weeklyDetailLabel: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  weeklyDetailValue: {
    fontSize: 16,
    fontWeight: '700' as const,
  },
  ringValue: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
  },
  ringLabel: {
    fontSize: 10,
    color: Colors.textSecondary,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
  },
  seeAll: {
    fontSize: 14,
    color: Colors.primary,
    fontWeight: '500' as const,
  },
  emptyCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
    marginTop: 12,
  },
  emptyDesc: {
    fontSize: 13,
    color: Colors.textTertiary,
    textAlign: 'center',
    marginTop: 4,
  },
});
