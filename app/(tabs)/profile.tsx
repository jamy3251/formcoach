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
  { key: 'beginner', label: '입문자', icon: 'directions-walk' },
  { key: 'intermediate', label: '중급자', icon: 'directions-run' },
  { key: 'advanced', label: '고급자', icon: 'flash-on' },
];

const GOALS = ['근비대', '다이어트', '자세 교정', '재활/예방', '유연성 향상', '부상 예방'];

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
      Alert.alert('이름 필요', '이름을 입력해주세요.');
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setProfile({
      ...profile!,
      name: name.trim(),
      fitnessLevel: level,
      goals: selectedGoals,
    });
    setEdited(false);
  };

  const hasCalibration = !!profile?.calibration;

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <Animated.View entering={FadeInDown.duration(400)}>
          <Text style={styles.title}>프로필</Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(100).duration(400)}>
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>이름</Text>
            <TextInput
              style={styles.nameInput}
              value={name}
              onChangeText={v => { setName(v); setEdited(true); }}
              placeholder="이름을 입력하세요"
              placeholderTextColor={Colors.textTertiary}
            />
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(200).duration(400)}>
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>운동 수준</Text>
            <View style={styles.levelRow}>
              {FITNESS_LEVELS.map(fl => (
                <Pressable
                  key={fl.key}
                  onPress={() => { setLevel(fl.key); setEdited(true); }}
                  style={[styles.levelCard, level === fl.key && styles.levelCardActive]}
                >
                  <MaterialIcons
                    name={fl.icon as any}
                    size={24}
                    color={level === fl.key ? Colors.primary : Colors.textTertiary}
                  />
                  <Text style={[styles.levelText, level === fl.key && styles.levelTextActive]}>
                    {fl.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(300).duration(400)}>
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>목표</Text>
            <View style={styles.goalsGrid}>
              {GOALS.map(goal => (
                <Pressable
                  key={goal}
                  onPress={() => toggleGoal(goal)}
                  style={[styles.goalPill, selectedGoals.includes(goal) && styles.goalPillActive]}
                >
                  <Text style={[styles.goalText, selectedGoals.includes(goal) && styles.goalTextActive]}>
                    {goal}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(400).duration(400)}>
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>캘리브레이션</Text>
            <Pressable onPress={() => router.push('/calibration')} style={styles.calibrationRow}>
              <MaterialIcons
                name={hasCalibration ? 'check-circle' : 'tune'}
                size={22}
                color={hasCalibration ? Colors.formGood : Colors.textTertiary}
              />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.calibrationTitle}>
                  {hasCalibration ? '캘리브레이션 완료' : '미설정'}
                </Text>
                <Text style={styles.calibrationSub}>
                  {hasCalibration
                    ? `설정일: ${new Date(profile!.calibration!.calibratedAt).toLocaleDateString('ko-KR')}`
                    : '체형에 맞는 목표 ROM을 설정하세요'}
                </Text>
              </View>
              <MaterialIcons name="chevron-right" size={22} color={Colors.textTertiary} />
            </Pressable>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(450).duration(400)}>
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>프라이버시</Text>
            <View style={styles.privacyInfo}>
              <MaterialIcons name="security" size={18} color={Colors.primary} />
              <Text style={styles.privacyText}>
                모든 데이터는 기기에서 처리되며 암호화 저장됩니다
              </Text>
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(500).duration(400)}>
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>통계</Text>
            <View style={styles.statsGrid}>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{sessions.length}</Text>
                <Text style={styles.statKey}>총 세션</Text>
              </View>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{sessions.reduce((a, s) => a + s.totalReps, 0)}</Text>
                <Text style={styles.statKey}>총 횟수</Text>
              </View>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>
                  {sessions.length > 0
                    ? Math.round(sessions.reduce((a, s) => a + s.overallFormScore, 0) / sessions.length)
                    : '--'}
                </Text>
                <Text style={styles.statKey}>평균 점수</Text>
              </View>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>
                  {sessions.length > 0 ? Math.max(...sessions.map(s => s.overallFormScore)) : '--'}
                </Text>
                <Text style={styles.statKey}>최고 점수</Text>
              </View>
            </View>
          </View>
        </Animated.View>

        {edited && (
          <Pressable onPress={saveProfile} style={styles.saveBtn}>
            <Text style={styles.saveBtnText}>변경사항 저장</Text>
          </Pressable>
        )}

        <View style={{ height: Platform.OS === 'web' ? 34 : 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  scrollContent: { paddingHorizontal: 20, paddingTop: 12 },
  title: { fontSize: 28, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 20 },
  section: { marginBottom: 24 },
  sectionLabel: {
    fontSize: 13, fontWeight: '600' as const, color: Colors.textSecondary,
    textTransform: 'uppercase' as const, letterSpacing: 0.8, marginBottom: 10,
  },
  nameInput: {
    backgroundColor: Colors.bgCard, borderRadius: 12, padding: 14, fontSize: 16,
    color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border,
  },
  levelRow: { flexDirection: 'row', gap: 10 },
  levelCard: {
    flex: 1, backgroundColor: Colors.bgCard, borderRadius: 12, padding: 14,
    alignItems: 'center', borderWidth: 1, borderColor: Colors.border, gap: 6,
  },
  levelCardActive: { borderColor: Colors.primary, backgroundColor: `${Colors.primary}12` },
  levelText: { fontSize: 12, fontWeight: '500' as const, color: Colors.textTertiary },
  levelTextActive: { color: Colors.primary },
  goalsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  goalPill: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.border,
  },
  goalPillActive: { backgroundColor: `${Colors.primary}18`, borderColor: Colors.primary },
  goalText: { fontSize: 13, fontWeight: '500' as const, color: Colors.textSecondary },
  goalTextActive: { color: Colors.primary },
  calibrationRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.bgCard,
    borderRadius: 12, padding: 14, borderWidth: 1, borderColor: Colors.border,
  },
  calibrationTitle: { fontSize: 15, fontWeight: '600' as const, color: Colors.textPrimary },
  calibrationSub: { fontSize: 12, color: Colors.textTertiary, marginTop: 2 },
  privacyInfo: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Colors.bgCard,
    borderRadius: 12, padding: 14, borderWidth: 1, borderColor: Colors.border,
  },
  privacyText: { fontSize: 13, color: Colors.textSecondary, flex: 1 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statItem: {
    width: '47%' as any, backgroundColor: Colors.bgCard, borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: Colors.border,
  },
  statValue: { fontSize: 22, fontWeight: '700' as const, color: Colors.textPrimary },
  statKey: { fontSize: 12, color: Colors.textSecondary, marginTop: 4 },
  saveBtn: { backgroundColor: Colors.primary, borderRadius: 12, padding: 16, alignItems: 'center', marginBottom: 20 },
  saveBtnText: { fontSize: 16, fontWeight: '700' as const, color: Colors.textInverse },
});
