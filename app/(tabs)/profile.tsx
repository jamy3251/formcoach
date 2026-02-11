import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  Alert,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useFitness, UserProfile } from '@/context/FitnessContext';

const FITNESS_LEVELS: { key: UserProfile['fitnessLevel']; label: string; icon: string }[] = [
  { key: 'beginner', label: 'Beginner', icon: 'directions-walk' },
  { key: 'intermediate', label: 'Intermediate', icon: 'directions-run' },
  { key: 'advanced', label: 'Advanced', icon: 'flash-on' },
];

const GOALS = [
  'Build Strength',
  'Improve Form',
  'Increase Flexibility',
  'Lose Weight',
  'Gain Muscle',
  'Injury Prevention',
];

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { profile, setProfile, sessions } = useFitness();
  const [name, setName] = useState(profile?.name || '');
  const [level, setLevel] = useState<UserProfile['fitnessLevel']>(profile?.fitnessLevel || 'beginner');
  const [selectedGoals, setSelectedGoals] = useState<string[]>(profile?.goals || []);
  const [edited, setEdited] = useState(false);
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);

  const toggleGoal = (goal: string) => {
    setEdited(true);
    setSelectedGoals(prev =>
      prev.includes(goal) ? prev.filter(g => g !== goal) : [...prev, goal]
    );
  };

  const saveProfile = () => {
    if (!name.trim()) {
      Alert.alert('Name Required', 'Please enter your name to continue.');
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setProfile({
      name: name.trim(),
      fitnessLevel: level,
      goals: selectedGoals,
      calibration: profile?.calibration,
      feedbackPreferences: profile?.feedbackPreferences || {},
    });
    setEdited(false);
  };

  const hasCalibration = !!profile?.calibration;

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        contentInsetAdjustmentBehavior="automatic"
      >
        <Animated.View entering={FadeInDown.duration(400)}>
          <Text style={styles.title}>Profile</Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(100).duration(400)}>
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Name</Text>
            <TextInput
              style={styles.nameInput}
              value={name}
              onChangeText={v => { setName(v); setEdited(true); }}
              placeholder="Your name"
              placeholderTextColor={Colors.textTertiary}
            />
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(200).duration(400)}>
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Fitness Level</Text>
            <View style={styles.levelRow}>
              {FITNESS_LEVELS.map(fl => (
                <Pressable
                  key={fl.key}
                  onPress={() => { setLevel(fl.key); setEdited(true); }}
                  style={[
                    styles.levelCard,
                    level === fl.key && styles.levelCardActive,
                  ]}
                >
                  <MaterialIcons
                    name={fl.icon as any}
                    size={24}
                    color={level === fl.key ? Colors.primary : Colors.textTertiary}
                  />
                  <Text style={[
                    styles.levelText,
                    level === fl.key && styles.levelTextActive,
                  ]}>
                    {fl.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(300).duration(400)}>
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Goals</Text>
            <View style={styles.goalsGrid}>
              {GOALS.map(goal => (
                <Pressable
                  key={goal}
                  onPress={() => toggleGoal(goal)}
                  style={[
                    styles.goalPill,
                    selectedGoals.includes(goal) && styles.goalPillActive,
                  ]}
                >
                  <Text style={[
                    styles.goalText,
                    selectedGoals.includes(goal) && styles.goalTextActive,
                  ]}>
                    {goal}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(400).duration(400)}>
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Body Calibration</Text>
            <Pressable
              onPress={() => router.push('/calibration')}
              style={[styles.calibrationRow]}
            >
              <MaterialIcons
                name={hasCalibration ? 'check-circle' : 'tune'}
                size={22}
                color={hasCalibration ? Colors.formGood : Colors.textTertiary}
              />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.calibrationTitle}>
                  {hasCalibration ? 'Calibration Complete' : 'Not Calibrated'}
                </Text>
                <Text style={styles.calibrationSub}>
                  {hasCalibration
                    ? `Set up on ${new Date(profile!.calibration!.calibratedAt).toLocaleDateString()}`
                    : 'Set up personalized form thresholds'}
                </Text>
              </View>
              <MaterialIcons name="chevron-right" size={22} color={Colors.textTertiary} />
            </Pressable>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(500).duration(400)}>
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Stats</Text>
            <View style={styles.statsGrid}>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{sessions.length}</Text>
                <Text style={styles.statKey}>Total Sessions</Text>
              </View>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>
                  {sessions.reduce((a, s) => a + s.totalReps, 0)}
                </Text>
                <Text style={styles.statKey}>Total Reps</Text>
              </View>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>
                  {sessions.length > 0
                    ? Math.round(sessions.reduce((a, s) => a + s.overallFormScore, 0) / sessions.length)
                    : '--'}
                </Text>
                <Text style={styles.statKey}>Avg Score</Text>
              </View>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>
                  {sessions.length > 0 ? Math.max(...sessions.map(s => s.overallFormScore)) : '--'}
                </Text>
                <Text style={styles.statKey}>Best Score</Text>
              </View>
            </View>
          </View>
        </Animated.View>

        {edited && (
          <Pressable onPress={saveProfile} style={styles.saveBtn}>
            <Text style={styles.saveBtnText}>Save Changes</Text>
          </Pressable>
        )}

        <View style={{ height: Platform.OS === 'web' ? 34 : 100 }} />
      </ScrollView>
    </View>
  );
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
  title: {
    fontSize: 28,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
    marginBottom: 20,
  },
  section: {
    marginBottom: 24,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  nameInput: {
    backgroundColor: Colors.bgCard,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: Colors.textPrimary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  levelRow: {
    flexDirection: 'row',
    gap: 10,
  },
  levelCard: {
    flex: 1,
    backgroundColor: Colors.bgCard,
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 6,
  },
  levelCardActive: {
    borderColor: Colors.primary,
    backgroundColor: `${Colors.primary}12`,
  },
  levelText: {
    fontSize: 12,
    fontWeight: '500' as const,
    color: Colors.textTertiary,
  },
  levelTextActive: {
    color: Colors.primary,
  },
  goalsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  goalPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Colors.bgCard,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  goalPillActive: {
    backgroundColor: `${Colors.primary}18`,
    borderColor: Colors.primary,
  },
  goalText: {
    fontSize: 13,
    fontWeight: '500' as const,
    color: Colors.textSecondary,
  },
  goalTextActive: {
    color: Colors.primary,
  },
  calibrationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  calibrationTitle: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
  },
  calibrationSub: {
    fontSize: 12,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statItem: {
    width: '47%' as any,
    backgroundColor: Colors.bgCard,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
  },
  statKey: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  saveBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginBottom: 20,
  },
  saveBtnText: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.textInverse,
  },
});
