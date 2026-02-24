import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
  Dimensions,
  FlatList,
  TextInput,
  BackHandler,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { MaterialIcons, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn, FadeInDown, FadeInRight, SlideInRight } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useFitness, UserProfile } from '@/context/FitnessContext';
import { sanitizeName } from '@/utils/validate';

const { width: SCREEN_W } = Dimensions.get('window');

type Step = 'welcome' | 'goals' | 'concerns' | 'level' | 'privacy' | 'done';

const GOALS = [
  { id: 'hypertrophy', label: '근비대', icon: 'fitness-center', desc: '근육량 증가' },
  { id: 'diet', label: '다이어트', icon: 'local-fire-department', desc: '체지방 감소' },
  { id: 'posture', label: '자세 교정', icon: 'accessibility-new', desc: '올바른 폼 학습' },
  { id: 'rehab', label: '재활/예방', icon: 'healing', desc: '부상 예방 & 회복' },
];

const CONCERNS = [
  { id: 'knee', label: '무릎 불편', icon: 'warning' },
  { id: 'back', label: '허리/등 통증', icon: 'warning' },
  { id: 'shoulder', label: '어깨 불편', icon: 'warning' },
  { id: 'none', label: '없음', icon: 'check-circle' },
];

const LEVELS: { key: UserProfile['fitnessLevel']; label: string; desc: string; icon: string }[] = [
  { key: 'beginner', label: '입문자', desc: '운동 시작한 지 3개월 미만', icon: 'directions-walk' },
  { key: 'intermediate', label: '중급자', desc: '6개월 이상 꾸준히 운동', icon: 'directions-run' },
  { key: 'advanced', label: '고급자', desc: '2년 이상 경험, 정확한 폼 추구', icon: 'flash-on' },
];

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const { setProfile } = useFitness();
  const [step, setStep] = useState<Step>('welcome');
  const [selectedGoals, setSelectedGoals] = useState<string[]>([]);
  const [selectedConcerns, setSelectedConcerns] = useState<string[]>([]);
  const [level, setLevel] = useState<UserProfile['fitnessLevel']>('beginner');
  const [name, setName] = useState('');
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);
  const bottomPad = Math.max(insets.bottom, Platform.OS === 'web' ? 34 : 16);

  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => handler.remove();
  }, []);

  const progress = {
    welcome: 0,
    goals: 20,
    concerns: 40,
    level: 60,
    privacy: 80,
    done: 100,
  }[step];

  const toggleGoal = (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedGoals(prev =>
      prev.includes(id) ? prev.filter(g => g !== id) : [...prev, id]
    );
  };

  const toggleConcern = (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (id === 'none') {
      setSelectedConcerns(['none']);
      return;
    }
    setSelectedConcerns(prev => {
      const filtered = prev.filter(c => c !== 'none');
      return filtered.includes(id) ? filtered.filter(c => c !== id) : [...filtered, id];
    });
  };

  const nextStep = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const steps: Step[] = ['welcome', 'goals', 'concerns', 'level', 'privacy', 'done'];
    const idx = steps.indexOf(step);
    if (idx < steps.length - 1) {
      setStep(steps[idx + 1]);
    }
  };

  const completeOnboarding = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const profile: UserProfile = {
      name: name.trim() || '사용자',
      fitnessLevel: level,
      goals: selectedGoals,
      concerns: selectedConcerns,
      feedbackPreferences: {},
      onboardingComplete: true,
    };
    await setProfile(profile);
    router.replace('/calibration');
  };

  const renderContent = () => {
    switch (step) {
      case 'welcome':
        return (
          <Animated.View entering={FadeIn.duration(600)} style={styles.stepContent}>
            <View style={styles.welcomeIcon}>
              <LinearGradient
                colors={[Colors.primary, Colors.primaryDim]}
                style={styles.welcomeGradient}
              >
                <MaterialIcons name="sports-martial-arts" size={56} color={Colors.textInverse} />
              </LinearGradient>
            </View>
            <Text style={styles.welcomeTitle}>AI 폼 코치</Text>
            <Text style={styles.welcomeSubtitle}>
              실시간 자세 분석으로{'\n'}안전하고 효과적인 운동을
            </Text>
            <View style={styles.nameInputWrap}>
              <Text style={styles.nameLabel}>이름 (닉네임)</Text>
              <TextInput
                style={styles.nameInput}
                value={name}
                onChangeText={(text) => setName(sanitizeName(text))}
                placeholder="이름을 입력하세요"
                placeholderTextColor={Colors.textTertiary}
                maxLength={50}
                accessibilityLabel="이름 입력"
                accessibilityHint="온보딩에 사용할 이름을 입력합니다"
              />
            </View>
            <View style={styles.featureList}>
              {[
                { icon: 'videocam', text: '카메라 기반 실시간 자세 분석' },
                { icon: 'record-voice-over', text: '음성 기반 핸즈프리 코칭' },
                { icon: 'security', text: '온디바이스 처리, 프라이버시 우선' },
              ].map((f, i) => (
                <Animated.View key={i} entering={FadeInDown.delay(300 + i * 150).duration(400)} style={styles.featureItem}>
                  <View style={styles.featureIcon}>
                    <MaterialIcons name={f.icon as any} size={20} color={Colors.primary} />
                  </View>
                  <Text style={styles.featureText}>{f.text}</Text>
                </Animated.View>
              ))}
            </View>
          </Animated.View>
        );

      case 'goals':
        return (
          <Animated.View entering={SlideInRight.duration(300)} style={styles.stepContent}>
            <Text style={styles.stepTitle}>운동 목표를 알려주세요</Text>
            <Text style={styles.stepDesc}>여러 개 선택할 수 있어요</Text>
            <View style={styles.optionGrid}>
              {GOALS.map((g, i) => (
                <Animated.View key={g.id} entering={FadeInDown.delay(i * 80).duration(300)}>
                  <Pressable
                    onPress={() => toggleGoal(g.id)}
                    accessibilityLabel={g.label}
                    accessibilityRole="button"
                    style={[
                      styles.goalCard,
                      selectedGoals.includes(g.id) && styles.goalCardActive,
                    ]}
                  >
                    <MaterialIcons
                      name={g.icon as any}
                      size={28}
                      color={selectedGoals.includes(g.id) ? Colors.primary : Colors.textTertiary}
                    />
                    <Text style={[
                      styles.goalLabel,
                      selectedGoals.includes(g.id) && styles.goalLabelActive,
                    ]}>
                      {g.label}
                    </Text>
                    <Text style={styles.goalDesc}>{g.desc}</Text>
                  </Pressable>
                </Animated.View>
              ))}
            </View>
          </Animated.View>
        );

      case 'concerns':
        return (
          <Animated.View entering={SlideInRight.duration(300)} style={styles.stepContent}>
            <Text style={styles.stepTitle}>주의할 부위가 있나요?</Text>
            <Text style={styles.stepDesc}>통증이나 부상 이력이 있는 부위를 선택하세요</Text>
            <View style={styles.concernList}>
              {CONCERNS.map((c, i) => (
                <Animated.View key={c.id} entering={FadeInDown.delay(i * 80).duration(300)}>
                  <Pressable
                    onPress={() => toggleConcern(c.id)}
                    accessibilityLabel={c.label}
                    accessibilityRole="button"
                    style={[
                      styles.concernRow,
                      selectedConcerns.includes(c.id) && styles.concernRowActive,
                    ]}
                  >
                    <MaterialIcons
                      name={c.icon as any}
                      size={22}
                      color={selectedConcerns.includes(c.id)
                        ? (c.id === 'none' ? Colors.formGood : Colors.formWarning)
                        : Colors.textTertiary}
                    />
                    <Text style={[
                      styles.concernText,
                      selectedConcerns.includes(c.id) && styles.concernTextActive,
                    ]}>
                      {c.label}
                    </Text>
                    {selectedConcerns.includes(c.id) && (
                      <MaterialIcons name="check" size={20} color={Colors.primary} />
                    )}
                  </Pressable>
                </Animated.View>
              ))}
            </View>
          </Animated.View>
        );

      case 'level':
        return (
          <Animated.View entering={SlideInRight.duration(300)} style={styles.stepContent}>
            <Text style={styles.stepTitle}>운동 경험 수준은?</Text>
            <Text style={styles.stepDesc}>맞춤 코칭 강도를 설정할게요</Text>
            <View style={styles.levelList}>
              {LEVELS.map((l, i) => (
                <Animated.View key={l.key} entering={FadeInDown.delay(i * 100).duration(300)}>
                  <Pressable
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setLevel(l.key);
                    }}
                    accessibilityLabel={l.label}
                    accessibilityRole="button"
                    style={[
                      styles.levelCard,
                      level === l.key && styles.levelCardActive,
                    ]}
                  >
                    <View style={[
                      styles.levelIcon,
                      level === l.key && styles.levelIconActive,
                    ]}>
                      <MaterialIcons
                        name={l.icon as any}
                        size={28}
                        color={level === l.key ? Colors.primary : Colors.textTertiary}
                      />
                    </View>
                    <View style={styles.levelInfo}>
                      <Text style={[
                        styles.levelLabel,
                        level === l.key && styles.levelLabelActive,
                      ]}>
                        {l.label}
                      </Text>
                      <Text style={styles.levelDesc}>{l.desc}</Text>
                    </View>
                    {level === l.key && (
                      <MaterialIcons name="check-circle" size={24} color={Colors.primary} />
                    )}
                  </Pressable>
                </Animated.View>
              ))}
            </View>
          </Animated.View>
        );

      case 'privacy':
        return (
          <Animated.View entering={SlideInRight.duration(300)} style={styles.stepContent}>
            <Text style={styles.stepTitle}>프라이버시 & 권한</Text>
            <Text style={styles.stepDesc}>당신의 데이터는 안전합니다</Text>
            <View style={styles.privacyList}>
              {[
                { icon: 'phone-android', title: '온디바이스 처리', desc: '자세 분석은 기기에서 실시간 처리되며 영상은 서버로 전송되지 않아요.' },
                { icon: 'videocam', title: '카메라 권한', desc: '실시간 자세 분석을 위해 카메라 접근 권한이 필요해요.' },
                { icon: 'lock', title: '데이터 암호화', desc: '운동 기록은 암호화되어 기기에 저장됩니다.' },
                { icon: 'delete', title: '삭제 권한', desc: '언제든 모든 데이터를 삭제하고 내보낼 수 있어요.' },
              ].map((p, i) => (
                <Animated.View key={i} entering={FadeInDown.delay(i * 100).duration(300)}>
                  <View style={styles.privacyRow}>
                    <View style={styles.privacyIcon}>
                      <MaterialIcons name={p.icon as any} size={22} color={Colors.primary} />
                    </View>
                    <View style={styles.privacyInfo}>
                      <Text style={styles.privacyTitle}>{p.title}</Text>
                      <Text style={styles.privacyDesc}>{p.desc}</Text>
                    </View>
                  </View>
                </Animated.View>
              ))}
            </View>
          </Animated.View>
        );

      case 'done':
        return (
          <Animated.View entering={FadeIn.duration(500)} style={[styles.stepContent, styles.doneContent]}>
            <View style={styles.doneIcon}>
              <MaterialIcons name="check-circle" size={72} color={Colors.formGood} />
            </View>
            <Text style={styles.doneTitle}>준비 완료!</Text>
            <Text style={styles.doneDesc}>
              다음 단계: 1분 캘리브레이션{'\n'}
              당신의 체형에 맞춘 목표 ROM을 설정합니다
            </Text>
            <View style={styles.doneSummary}>
              <Text style={styles.doneSummaryLabel}>선택한 목표</Text>
              <Text style={styles.doneSummaryValue}>
                {selectedGoals.map(g => GOALS.find(x => x.id === g)?.label).filter(Boolean).join(', ') || '없음'}
              </Text>
              <Text style={styles.doneSummaryLabel}>운동 수준</Text>
              <Text style={styles.doneSummaryValue}>
                {LEVELS.find(l => l.key === level)?.label}
              </Text>
            </View>
          </Animated.View>
        );
    }
  };

  const canProceed = () => {
    switch (step) {
      case 'goals': return selectedGoals.length > 0;
      case 'concerns': return selectedConcerns.length > 0;
      default: return true;
    }
  };

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.progressContainer}>
        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressFill, { width: `${progress}%` }]} />
        </View>
      </View>

      <View style={styles.contentArea}>
        {renderContent()}
      </View>

      <View style={[styles.bottomArea, { paddingBottom: bottomPad }]}>
        {step === 'done' ? (
          <Pressable
            onPress={completeOnboarding}
            accessibilityLabel="캘리브레이션 시작"
            accessibilityRole="button"
            style={({ pressed }) => [pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
          >
            <LinearGradient
              colors={[Colors.primary, Colors.primaryDim]}
              style={styles.nextBtn}
            >
              <Text style={styles.nextBtnText}>캘리브레이션 시작</Text>
              <MaterialIcons name="arrow-forward" size={22} color={Colors.textInverse} />
            </LinearGradient>
          </Pressable>
        ) : (
          <Pressable
            onPress={nextStep}
            disabled={!canProceed()}
            accessibilityLabel="다음 단계"
            accessibilityRole="button"
            style={({ pressed }) => [pressed && canProceed() && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
          >
            <LinearGradient
              colors={canProceed() ? [Colors.primary, Colors.primaryDim] : [Colors.bgCard, Colors.bgCard]}
              style={styles.nextBtn}
            >
              <Text style={[styles.nextBtnText, !canProceed() && { color: Colors.textTertiary }]}>
                {step === 'welcome' ? '시작하기' : '다음'}
              </Text>
              <MaterialIcons
                name="arrow-forward"
                size={22}
                color={canProceed() ? Colors.textInverse : Colors.textTertiary}
              />
            </LinearGradient>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  progressContainer: {
    paddingHorizontal: 24,
    paddingTop: 12,
  },
  progressTrack: {
    height: 3,
    backgroundColor: Colors.bgCard,
    borderRadius: 2,
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 2,
  },
  contentArea: {
    flex: 1,
  },
  stepContent: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
  },
  welcomeIcon: {
    alignItems: 'center',
    marginBottom: 28,
  },
  welcomeGradient: {
    width: 100,
    height: 100,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeTitle: {
    fontSize: 32,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
    textAlign: 'center',
    marginBottom: 8,
  },
  welcomeSubtitle: {
    fontSize: 17,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 36,
  },
  nameInputWrap: {
    width: '100%',
    marginBottom: 24,
  },
  nameLabel: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  nameInput: {
    backgroundColor: Colors.bgCard,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: Colors.textPrimary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  featureList: {
    gap: 16,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  featureIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: `${Colors.primary}12`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: {
    fontSize: 15,
    color: Colors.textPrimary,
    fontWeight: '500' as const,
    flex: 1,
  },
  stepTitle: {
    fontSize: 26,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  stepDesc: {
    fontSize: 15,
    color: Colors.textSecondary,
    marginBottom: 28,
  },
  optionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  goalCard: {
    width: (SCREEN_W - 60) / 2,
    backgroundColor: Colors.bgCard,
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.border,
    gap: 8,
  },
  goalCardActive: {
    borderColor: Colors.primary,
    backgroundColor: `${Colors.primary}10`,
  },
  goalLabel: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  goalLabelActive: {
    color: Colors.primary,
  },
  goalDesc: {
    fontSize: 12,
    color: Colors.textTertiary,
    textAlign: 'center',
  },
  concernList: {
    gap: 10,
  },
  concernRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1.5,
    borderColor: Colors.border,
    gap: 12,
  },
  concernRowActive: {
    borderColor: Colors.primary,
    backgroundColor: `${Colors.primary}10`,
  },
  concernText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500' as const,
    color: Colors.textSecondary,
  },
  concernTextActive: {
    color: Colors.textPrimary,
  },
  levelList: {
    gap: 12,
  },
  levelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: Colors.border,
    gap: 14,
  },
  levelCardActive: {
    borderColor: Colors.primary,
    backgroundColor: `${Colors.primary}10`,
  },
  levelIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: Colors.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelIconActive: {
    backgroundColor: `${Colors.primary}20`,
  },
  levelInfo: {
    flex: 1,
  },
  levelLabel: {
    fontSize: 17,
    fontWeight: '600' as const,
    color: Colors.textSecondary,
  },
  levelLabelActive: {
    color: Colors.textPrimary,
  },
  levelDesc: {
    fontSize: 13,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  privacyList: {
    gap: 14,
  },
  privacyRow: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'flex-start',
  },
  privacyIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: `${Colors.primary}12`,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  privacyInfo: {
    flex: 1,
  },
  privacyTitle: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
    marginBottom: 3,
  },
  privacyDesc: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  doneContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneIcon: {
    marginBottom: 16,
  },
  doneTitle: {
    fontSize: 28,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
    marginBottom: 10,
  },
  doneDesc: {
    fontSize: 15,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 28,
  },
  doneSummary: {
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    padding: 18,
    width: '100%',
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 4,
  },
  doneSummaryLabel: {
    fontSize: 12,
    color: Colors.textTertiary,
    fontWeight: '500' as const,
    textTransform: 'uppercase' as const,
    marginTop: 8,
  },
  doneSummaryValue: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
  },
  bottomArea: {
    paddingHorizontal: 24,
    paddingTop: 12,
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 14,
    gap: 8,
  },
  nextBtnText: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.textInverse,
  },
});
