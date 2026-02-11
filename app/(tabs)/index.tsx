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
import { MaterialIcons, Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useFitness } from '@/context/FitnessContext';
import { ProgressRing } from '@/components/ProgressRing';
import { StatCard } from '@/components/StatCard';
import { WorkoutCard } from '@/components/WorkoutCard';
import { SessionHistoryCard } from '@/components/SessionHistoryCard';

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { profile, sessions, exercises, streak, weeklyStats } = useFitness();
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);

  const recentSessions = sessions.slice(0, 3);
  const hasCalibration = !!profile?.calibration;
  const userName = profile?.name || 'Athlete';
  const greeting = getGreeting();

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        contentInsetAdjustmentBehavior="automatic"
      >
        <Animated.View entering={FadeInDown.delay(100).duration(500)}>
          <View style={styles.header}>
            <View>
              <Text style={styles.greeting}>{greeting}</Text>
              <Text style={styles.userName}>{userName}</Text>
            </View>
            <Pressable
              onPress={() => router.push('/(tabs)/profile')}
              style={({ pressed }) => [styles.avatarBtn, pressed && { opacity: 0.7 }]}
            >
              <MaterialIcons name="person" size={24} color={Colors.primary} />
            </Pressable>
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
                  <Text style={styles.calibrationTitle}>Set Up Body Calibration</Text>
                  <Text style={styles.calibrationDesc}>
                    1-min setup for personalized form thresholds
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
              label="Streak"
              value={`${streak}d`}
              color={Colors.secondary}
            />
            <StatCard
              icon="trending-up"
              label="Form Avg"
              value={weeklyStats.avgFormScore > 0 ? `${weeklyStats.avgFormScore}%` : '--'}
              color={Colors.primary}
            />
            <StatCard
              icon="fitness-center"
              label="This Week"
              value={weeklyStats.totalWorkouts}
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
                <Text style={styles.startTitle}>Start Workout</Text>
                <Text style={styles.startSub}>Choose an exercise to begin coaching</Text>
              </View>
            </LinearGradient>
          </Pressable>
        </Animated.View>

        {weeklyStats.totalWorkouts > 0 && (
          <Animated.View entering={FadeInDown.delay(500).duration(500)}>
            <View style={styles.weeklyCard}>
              <View style={styles.weeklyHeader}>
                <Text style={styles.sectionTitle}>Weekly Progress</Text>
                <Text style={styles.weeklyReps}>{weeklyStats.totalReps} total reps</Text>
              </View>
              <View style={styles.weeklyRing}>
                <ProgressRing
                  size={100}
                  strokeWidth={8}
                  progress={Math.min((weeklyStats.totalWorkouts / 5) * 100, 100)}
                  color={Colors.primary}
                >
                  <Text style={styles.ringValue}>{weeklyStats.totalWorkouts}/5</Text>
                  <Text style={styles.ringLabel}>sessions</Text>
                </ProgressRing>
              </View>
            </View>
          </Animated.View>
        )}

        {recentSessions.length > 0 && (
          <Animated.View entering={FadeInDown.delay(600).duration(500)}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Recent Sessions</Text>
              <Pressable onPress={() => router.push('/(tabs)/history')}>
                <Text style={styles.seeAll}>See All</Text>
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
        )}

        {recentSessions.length === 0 && (
          <Animated.View entering={FadeInDown.delay(500).duration(500)}>
            <View style={styles.emptyCard}>
              <MaterialIcons name="sports-martial-arts" size={48} color={Colors.textTertiary} />
              <Text style={styles.emptyTitle}>No sessions yet</Text>
              <Text style={styles.emptyDesc}>
                Complete your first workout to see progress here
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
  if (h < 12) return 'Good Morning';
  if (h < 17) return 'Good Afternoon';
  return 'Good Evening';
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
    marginBottom: 20,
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
  weeklyRing: {
    alignItems: 'center',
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
