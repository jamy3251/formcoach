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
import { MaterialIcons, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { Colors } from '@/constants/colors';
import { useFitness } from '@/context/FitnessContext';
import { ProgressRing } from '@/components/ProgressRing';

function MuscleBar({ muscle, load }: { muscle: string; load: number }) {
  const color = load >= 70 ? Colors.formDanger : load >= 40 ? Colors.formWarning : Colors.info;
  return (
    <View style={detailStyles.muscleRow}>
      <Text style={detailStyles.muscleName}>{muscle}</Text>
      <View style={detailStyles.muscleBarBg}>
        <View style={[detailStyles.muscleBarFill, { width: `${load}%`, backgroundColor: color }]} />
      </View>
      <Text style={[detailStyles.muscleValue, { color }]}>{load}%</Text>
    </View>
  );
}

const detailStyles = StyleSheet.create({
  muscleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  muscleName: { fontSize: 13, color: Colors.textSecondary, width: 80 },
  muscleBarBg: { flex: 1, height: 8, backgroundColor: Colors.bgCardHover, borderRadius: 4 },
  muscleBarFill: { height: '100%', borderRadius: 4 },
  muscleValue: { fontSize: 12, fontWeight: '600' as const, width: 36, textAlign: 'right' },
});

export default function AnalysisDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { getVideoAnalysis, exercises } = useFitness();
  const [showDeepDive, setShowDeepDive] = useState(false);
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);

  const analysis = getVideoAnalysis(id || '');

  if (!analysis) {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={Colors.textPrimary} />
          </Pressable>
        </View>
        <View style={styles.errorCenter}>
          <Text style={styles.errorText}>분석 결과를 찾을 수 없습니다</Text>
        </View>
      </View>
    );
  }

  const scoreColor = analysis.overallFormScore >= 80 ? Colors.formGood
    : analysis.overallFormScore >= 60 ? Colors.formWarning
    : Colors.formDanger;

  const scoreLabel = analysis.overallFormScore >= 85 ? '우수' : analysis.overallFormScore >= 70 ? '양호' : analysis.overallFormScore >= 55 ? '개선 필요' : '집중 교정';

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={Colors.textPrimary} />
        </Pressable>
        <Text style={styles.topTitle}>분석 결과</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <Animated.View entering={FadeInDown.duration(400)} style={styles.summaryCard}>
          <View style={styles.summaryHeader}>
            <MaterialIcons name="fitness-center" size={22} color={Colors.primary} />
            <Text style={styles.exerciseName}>{analysis.exerciseName}</Text>
            <Text style={styles.analysisDate}>
              {new Date(analysis.analyzedAt).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })}
            </Text>
          </View>

          <View style={styles.scoreBig}>
            <ProgressRing size={100} strokeWidth={6} progress={analysis.overallFormScore} color={scoreColor}>
              <Text style={[styles.scoreNumber, { color: scoreColor }]}>{analysis.overallFormScore}</Text>
              <Text style={styles.scoreUnit}>점</Text>
            </ProgressRing>
            <View style={styles.scoreInfo}>
              <Text style={[styles.scoreLabel, { color: scoreColor }]}>{scoreLabel}</Text>
              <View style={styles.miniStats}>
                <View style={styles.miniStat}>
                  <Text style={styles.miniStatValue}>{analysis.detectedReps}회</Text>
                  <Text style={styles.miniStatLabel}>반복</Text>
                </View>
                <View style={styles.miniStat}>
                  <Text style={styles.miniStatValue}>{analysis.romEstimate}%</Text>
                  <Text style={styles.miniStatLabel}>ROM</Text>
                </View>
                <View style={styles.miniStat}>
                  <Text style={styles.miniStatValue}>{analysis.symmetryScore}%</Text>
                  <Text style={styles.miniStatLabel}>대칭</Text>
                </View>
              </View>
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(150).duration(400)} style={styles.insightsCard}>
          <View style={styles.cardHeader}>
            <MaterialCommunityIcons name="brain" size={18} color={Colors.accent} />
            <Text style={styles.cardTitle}>AI 코치 인사이트</Text>
          </View>
          {analysis.insights.map((insight, i) => (
            <View key={i} style={styles.insightRow}>
              <View style={[styles.insightDot, { backgroundColor: i === 0 ? Colors.primary : Colors.textTertiary }]} />
              <Text style={styles.insightText}>{insight}</Text>
            </View>
          ))}
        </Animated.View>

        {analysis.errors.length > 0 && (
          <Animated.View entering={FadeInDown.delay(250).duration(400)} style={styles.errorsCard}>
            <View style={styles.cardHeader}>
              <MaterialIcons name="warning" size={18} color={Colors.formWarning} />
              <Text style={styles.cardTitle}>감지된 오류</Text>
              <View style={styles.errorCount}>
                <Text style={styles.errorCountText}>{analysis.errors.length}</Text>
              </View>
            </View>
            {analysis.errors.map((error, i) => (
              <View key={i} style={styles.errorItem}>
                <View style={styles.errorItemHeader}>
                  <View style={[styles.severityBadge, { backgroundColor: error.severity === 'danger' ? `${Colors.formDanger}20` : `${Colors.formWarning}20` }]}>
                    <Text style={[styles.severityText, { color: error.severity === 'danger' ? Colors.formDanger : Colors.formWarning }]}>
                      {error.severity === 'danger' ? '위험' : '주의'}
                    </Text>
                  </View>
                  <Text style={styles.errorLabel}>{error.label}</Text>
                  <Text style={styles.errorTime}>{error.timestamp}초</Text>
                </View>
                <Text style={styles.errorDesc}>{error.description}</Text>
              </View>
            ))}
          </Animated.View>
        )}

        <Animated.View entering={FadeInDown.delay(350).duration(400)}>
          <Pressable
            onPress={() => setShowDeepDive(!showDeepDive)}
            style={({ pressed }) => [styles.deepDiveToggle, pressed && { opacity: 0.8 }]}
          >
            <MaterialCommunityIcons name="chart-box" size={18} color={Colors.primary} />
            <Text style={styles.deepDiveToggleText}>{showDeepDive ? '간략히 보기' : '상세 분석 보기'}</Text>
            <MaterialIcons name={showDeepDive ? 'keyboard-arrow-up' : 'keyboard-arrow-down'} size={22} color={Colors.primary} />
          </Pressable>
        </Animated.View>

        {showDeepDive && (
          <>
            <Animated.View entering={FadeInUp.duration(400)} style={styles.deepCard}>
              <View style={styles.cardHeader}>
                <MaterialCommunityIcons name="arm-flex" size={18} color={Colors.secondary} />
                <Text style={styles.cardTitle}>근육 활성도 (추정치)</Text>
              </View>
              <Text style={styles.disclaimer}>관절 각도 기반 추정값이며 실제 EMG 데이터가 아닙니다</Text>
              {analysis.muscleActivation.map((m, i) => (
                <MuscleBar key={i} muscle={m.muscle} load={m.estimatedLoad} />
              ))}
            </Animated.View>

            <Animated.View entering={FadeInUp.delay(100).duration(400)} style={styles.deepCard}>
              <View style={styles.cardHeader}>
                <MaterialIcons name="timer" size={18} color={Colors.info} />
                <Text style={styles.cardTitle}>템포 분석</Text>
              </View>
              <View style={styles.tempoRow}>
                <View style={styles.tempoItem}>
                  <Text style={styles.tempoValue}>{analysis.tempoAnalysis.avgTempo.toFixed(1)}초</Text>
                  <Text style={styles.tempoLabel}>평균 템포</Text>
                </View>
                <View style={styles.tempoItem}>
                  <Text style={[styles.tempoValue, { color: analysis.tempoAnalysis.consistency >= 80 ? Colors.formGood : Colors.formWarning }]}>
                    {analysis.tempoAnalysis.consistency}%
                  </Text>
                  <Text style={styles.tempoLabel}>일관성</Text>
                </View>
                <View style={styles.tempoItem}>
                  <Text style={styles.tempoValue}>{Math.round(analysis.duration)}초</Text>
                  <Text style={styles.tempoLabel}>총 시간</Text>
                </View>
              </View>
            </Animated.View>

            <Animated.View entering={FadeInUp.delay(200).duration(400)} style={styles.deepCard}>
              <View style={styles.cardHeader}>
                <MaterialIcons name="trending-up" size={18} color={Colors.formGood} />
                <Text style={styles.cardTitle}>개선 포인트</Text>
              </View>
              {analysis.improvements.map((imp, i) => (
                <View key={i} style={styles.improvementRow}>
                  <View style={styles.improvementNumber}>
                    <Text style={styles.improvementNumberText}>{i + 1}</Text>
                  </View>
                  <Text style={styles.improvementText}>{imp}</Text>
                </View>
              ))}
            </Animated.View>
          </>
        )}

        <Animated.View entering={FadeInDown.delay(400).duration(400)} style={styles.nextActionCard}>
          <MaterialCommunityIcons name="target" size={24} color={Colors.accent} />
          <View style={{ flex: 1 }}>
            <Text style={styles.nextActionTitle}>다음 목표</Text>
            <Text style={styles.nextActionDesc}>
              {analysis.improvements[0] || '현재 폼을 유지하며 반복 수를 늘려보세요'}
            </Text>
          </View>
        </Animated.View>

        <View style={{ height: Math.max(insets.bottom + 16, Platform.OS === 'web' ? 34 : 20) }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 8,
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.bgCard,
    alignItems: 'center', justifyContent: 'center',
  },
  topTitle: { fontSize: 16, fontWeight: '600' as const, color: Colors.textPrimary },
  scrollContent: { paddingHorizontal: 20, paddingTop: 12 },

  errorCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorText: { fontSize: 16, color: Colors.textTertiary },

  summaryCard: {
    backgroundColor: Colors.bgCard, borderRadius: 18, padding: 20,
    borderWidth: 1, borderColor: Colors.border, marginBottom: 14,
  },
  summaryHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  exerciseName: { fontSize: 17, fontWeight: '700' as const, color: Colors.textPrimary, flex: 1 },
  analysisDate: { fontSize: 12, color: Colors.textTertiary },

  scoreBig: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  scoreNumber: { fontSize: 28, fontWeight: '800' as const },
  scoreUnit: { fontSize: 11, color: Colors.textTertiary },
  scoreInfo: { flex: 1, gap: 8 },
  scoreLabel: { fontSize: 18, fontWeight: '700' as const },
  miniStats: { flexDirection: 'row', gap: 16 },
  miniStat: { gap: 2 },
  miniStatValue: { fontSize: 15, fontWeight: '700' as const, color: Colors.textPrimary },
  miniStatLabel: { fontSize: 11, color: Colors.textTertiary },

  insightsCard: {
    backgroundColor: Colors.bgCard, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: Colors.border, marginBottom: 14, gap: 10,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  cardTitle: { fontSize: 15, fontWeight: '600' as const, color: Colors.textPrimary },
  insightRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingLeft: 4 },
  insightDot: { width: 6, height: 6, borderRadius: 3, marginTop: 6 },
  insightText: { fontSize: 13, color: Colors.textSecondary, lineHeight: 19, flex: 1 },

  errorsCard: {
    backgroundColor: Colors.bgCard, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: `${Colors.formWarning}30`, marginBottom: 14, gap: 12,
  },
  errorCount: {
    backgroundColor: `${Colors.formWarning}20`, width: 22, height: 22, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center', marginLeft: 'auto',
  },
  errorCountText: { fontSize: 12, fontWeight: '700' as const, color: Colors.formWarning },
  errorItem: {
    backgroundColor: Colors.bgCardHover, borderRadius: 12, padding: 12, gap: 6,
  },
  errorItemHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  severityBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  severityText: { fontSize: 11, fontWeight: '600' as const },
  errorLabel: { fontSize: 14, fontWeight: '600' as const, color: Colors.textPrimary, flex: 1 },
  errorTime: { fontSize: 12, color: Colors.textTertiary },
  errorDesc: { fontSize: 13, color: Colors.textSecondary, lineHeight: 18 },

  deepDiveToggle: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 12, marginBottom: 8,
  },
  deepDiveToggleText: { fontSize: 14, fontWeight: '600' as const, color: Colors.primary },

  deepCard: {
    backgroundColor: Colors.bgCard, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: Colors.border, marginBottom: 14, gap: 8,
  },
  disclaimer: { fontSize: 11, color: Colors.textTertiary, fontStyle: 'italic' },

  tempoRow: { flexDirection: 'row', gap: 12, marginTop: 4 },
  tempoItem: {
    flex: 1, backgroundColor: Colors.bgCardHover, borderRadius: 12, paddingVertical: 14, alignItems: 'center', gap: 4,
  },
  tempoValue: { fontSize: 18, fontWeight: '700' as const, color: Colors.textPrimary },
  tempoLabel: { fontSize: 11, color: Colors.textTertiary },

  improvementRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  improvementNumber: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: `${Colors.formGood}20`,
    alignItems: 'center', justifyContent: 'center',
  },
  improvementNumberText: { fontSize: 12, fontWeight: '700' as const, color: Colors.formGood },
  improvementText: { fontSize: 13, color: Colors.textSecondary, flex: 1, lineHeight: 18 },

  nextActionCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: `${Colors.accent}10`, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: `${Colors.accent}30`, marginTop: 4, marginBottom: 8,
  },
  nextActionTitle: { fontSize: 14, fontWeight: '700' as const, color: Colors.accent },
  nextActionDesc: { fontSize: 13, color: Colors.textSecondary, lineHeight: 18, marginTop: 4 },
});
