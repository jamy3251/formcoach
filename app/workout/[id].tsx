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
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useFitness } from '@/context/FitnessContext';

export default function WorkoutDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { exercises, sessions } = useFitness();
  const exercise = exercises.find(e => e.id === id);
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);

  if (!exercise) {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <Text style={styles.notFound}>운동을 찾을 수 없어요</Text>
      </View>
    );
  }

  const pastSessions = sessions.filter(s => s.exerciseId === exercise.id).slice(0, 5);
  const avgScore = pastSessions.length > 0
    ? Math.round(pastSessions.reduce((a, s) => a + s.overallFormScore, 0) / pastSessions.length)
    : null;

  const categoryColor = exercise.category === 'Lower Body'
    ? Colors.primary : exercise.category === 'Upper Body' ? Colors.accent : Colors.info;

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.headerBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={Colors.textPrimary} />
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <Animated.View entering={FadeInDown.duration(400)}>
          <View style={[styles.iconCircle, { backgroundColor: `${categoryColor}15` }]}>
            <MaterialIcons name={exercise.iconName as any} size={40} color={categoryColor} />
          </View>
          <Text style={styles.exerciseName}>{exercise.nameKo}</Text>
          <Text style={[styles.categoryText, { color: categoryColor }]}>{exercise.categoryKo}</Text>
          <Text style={styles.description}>{exercise.description}</Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(100).duration(400)}>
          <Text style={styles.sectionTitle}>근육 자극 추정치</Text>
          <Text style={styles.disclaimerText}>* 관절각/부하 패턴 기반 추정</Text>
          {exercise.muscleActivationMap.map((m, i) => (
            <View key={i} style={styles.muscleRow}>
              <Text style={styles.muscleName}>{m.muscle}</Text>
              <View style={styles.muscleBar}>
                <View
                  style={[
                    styles.muscleBarFill,
                    {
                      width: `${m.estimatedLoad}%`,
                      backgroundColor: m.estimatedLoad >= 70 ? Colors.formGood
                        : m.estimatedLoad >= 40 ? Colors.formWarning : Colors.textTertiary,
                    },
                  ]}
                />
              </View>
              <Text style={styles.musclePercent}>{m.estimatedLoad}%</Text>
            </View>
          ))}
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(200).duration(400)}>
          <Text style={styles.sectionTitle}>동작 페이즈</Text>
          <View style={styles.phaseList}>
            {exercise.phases.map((phase, i) => (
              <View key={i} style={styles.phaseItem}>
                <View style={[styles.phaseNumber, { backgroundColor: `${categoryColor}20` }]}>
                  <Text style={[styles.phaseNumberText, { color: categoryColor }]}>{i + 1}</Text>
                </View>
                <Text style={styles.phaseText}>{phase}</Text>
              </View>
            ))}
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(300).duration(400)}>
          <Text style={styles.sectionTitle}>폼 체크 포인트</Text>
          {exercise.commonErrors.map((err, i) => (
            <View key={i} style={styles.errorRow}>
              <MaterialIcons
                name={err.severity === 'danger' ? 'error' : 'warning'}
                size={18}
                color={err.severity === 'danger' ? Colors.formDanger : Colors.formWarning}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.errorLabel}>{err.label}</Text>
                <Text style={styles.errorCue}>{err.cueKo}</Text>
              </View>
              <View style={[
                styles.severityBadge,
                { backgroundColor: err.severity === 'danger' ? `${Colors.formDanger}18` : `${Colors.formWarning}18` },
              ]}>
                <Text style={[
                  styles.severityText,
                  { color: err.severity === 'danger' ? Colors.formDanger : Colors.formWarning },
                ]}>
                  {err.severity === 'danger' ? '위험' : '주의'}
                </Text>
              </View>
            </View>
          ))}
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(400).duration(400)}>
          <Text style={styles.sectionTitle}>주요 관절각 (ROM)</Text>
          {exercise.keyAngles.map((angle, i) => (
            <View key={i} style={styles.angleRow}>
              <Text style={styles.angleJoint}>{angle.joint}</Text>
              <View style={styles.angleValues}>
                <Text style={styles.angleRange}>{angle.min}° - {angle.max}°</Text>
                <Text style={styles.angleOptimal}>최적: {angle.optimal}°</Text>
              </View>
            </View>
          ))}
        </Animated.View>

        {avgScore !== null && (
          <Animated.View entering={FadeInDown.delay(500).duration(400)}>
            <View style={styles.historyCard}>
              <Text style={styles.sectionTitle}>나의 기록</Text>
              <View style={styles.historyStats}>
                <View style={styles.historyStat}>
                  <Text style={styles.historyValue}>{pastSessions.length}</Text>
                  <Text style={styles.historyLabel}>세션</Text>
                </View>
                <View style={styles.historyStat}>
                  <Text style={[styles.historyValue, { color: getScoreColor(avgScore) }]}>{avgScore}%</Text>
                  <Text style={styles.historyLabel}>평균</Text>
                </View>
                <View style={styles.historyStat}>
                  <Text style={styles.historyValue}>
                    {Math.max(...pastSessions.map(s => s.overallFormScore))}%
                  </Text>
                  <Text style={styles.historyLabel}>최고</Text>
                </View>
              </View>
            </View>
          </Animated.View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      <Animated.View
        entering={FadeInUp.delay(600).duration(400)}
        style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 34 : 16) }]}
      >
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
            router.push({ pathname: '/session/[id]', params: { id: exercise.id } });
          }}
          style={({ pressed }) => [pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
        >
          <LinearGradient
            colors={[Colors.primary, Colors.primaryDim]}
            style={styles.startBtn}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <MaterialIcons name="play-arrow" size={26} color={Colors.textInverse} />
            <Text style={styles.startText}>AI 코칭 시작</Text>
          </LinearGradient>
        </Pressable>
      </Animated.View>
    </View>
  );
}

function getScoreColor(s: number) {
  return s >= 85 ? Colors.formGood : s >= 65 ? Colors.formWarning : Colors.formDanger;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  headerBar: { paddingHorizontal: 16, paddingVertical: 8 },
  backBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.bgCard,
    alignItems: 'center', justifyContent: 'center',
  },
  scrollContent: { paddingHorizontal: 20 },
  notFound: { fontSize: 16, color: Colors.textSecondary, textAlign: 'center', marginTop: 40 },
  iconCircle: {
    width: 72, height: 72, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    alignSelf: 'center', marginBottom: 14,
  },
  exerciseName: { fontSize: 26, fontWeight: '700' as const, color: Colors.textPrimary, textAlign: 'center' },
  categoryText: { fontSize: 13, fontWeight: '600' as const, textAlign: 'center', marginTop: 6, marginBottom: 10 },
  description: { fontSize: 14, color: Colors.textSecondary, textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  sectionTitle: { fontSize: 16, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 10, marginTop: 4 },
  disclaimerText: { fontSize: 11, color: Colors.textTertiary, marginBottom: 10, marginTop: -6 },
  muscleRow: {
    flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 10,
  },
  muscleName: { fontSize: 13, color: Colors.textSecondary, width: 80 },
  muscleBar: {
    flex: 1, height: 8, backgroundColor: Colors.bgCard, borderRadius: 4, overflow: 'hidden',
  },
  muscleBarFill: { height: '100%', borderRadius: 4 },
  musclePercent: { fontSize: 12, fontWeight: '600' as const, color: Colors.textTertiary, width: 36, textAlign: 'right' },
  phaseList: { marginBottom: 20, gap: 8 },
  phaseItem: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  phaseNumber: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  phaseNumberText: { fontSize: 13, fontWeight: '700' as const },
  phaseText: { fontSize: 15, color: Colors.textPrimary, fontWeight: '500' as const },
  errorRow: {
    flexDirection: 'row', alignItems: 'flex-start', backgroundColor: Colors.bgCard,
    borderRadius: 10, padding: 12, marginBottom: 8, gap: 10, borderWidth: 1, borderColor: Colors.border,
  },
  errorLabel: { fontSize: 14, color: Colors.textPrimary, fontWeight: '600' as const },
  errorCue: { fontSize: 12, color: Colors.textTertiary, marginTop: 3, lineHeight: 17 },
  severityBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  severityText: { fontSize: 11, fontWeight: '600' as const },
  angleRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: Colors.bgCard, borderRadius: 10, padding: 12, marginBottom: 8,
    borderWidth: 1, borderColor: Colors.border,
  },
  angleJoint: { fontSize: 14, fontWeight: '600' as const, color: Colors.textPrimary },
  angleValues: { alignItems: 'flex-end' },
  angleRange: { fontSize: 14, color: Colors.textSecondary },
  angleOptimal: { fontSize: 11, color: Colors.primary, marginTop: 2 },
  historyCard: {
    backgroundColor: Colors.bgCard, borderRadius: 14, padding: 16, marginTop: 16,
    borderWidth: 1, borderColor: Colors.border,
  },
  historyStats: { flexDirection: 'row', gap: 12 },
  historyStat: { flex: 1, alignItems: 'center' },
  historyValue: { fontSize: 20, fontWeight: '700' as const, color: Colors.textPrimary },
  historyLabel: { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
  bottomBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 20,
    paddingTop: 12, backgroundColor: Colors.bg, borderTopWidth: 1, borderTopColor: Colors.border,
  },
  startBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 16, borderRadius: 14, gap: 8,
  },
  startText: { fontSize: 17, fontWeight: '700' as const, color: Colors.textInverse },
});
