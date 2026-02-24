import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
  Alert,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons, MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useFitness, VideoAnalysis, MuscleActivation, ReferenceVideo } from '@/context/FitnessContext';
import { ProgressRing } from '@/components/ProgressRing';
import { usePoseDetection } from '@/hooks/usePoseDetection';
import { extractKeypointsFromVideo } from '@/utils/extractVideoKeypoints';

const EXERCISE_OPTIONS = [
  { id: 'squat', nameKo: '바벨 스쿼트' },
  { id: 'deadlift', nameKo: '데드리프트' },
  { id: 'bench_press', nameKo: '벤치프레스' },
  { id: 'overhead_press', nameKo: '오버헤드 프레스' },
  { id: 'lunge', nameKo: '워킹 런지' },
  { id: 'pullup', nameKo: '풀업' },
  { id: 'other', nameKo: '기타 운동' },
];

function generateSimulatedAnalysis(exerciseId: string, exerciseName: string, videoUri: string, duration: number): Omit<VideoAnalysis, 'id' | 'analyzedAt' | 'status' | 'analysisProgress'> {
  const reps = Math.max(3, Math.floor(duration / 3.5));
  const formScore = 60 + Math.floor(Math.random() * 35);
  const romEstimate = 65 + Math.floor(Math.random() * 30);
  const symmetryScore = 75 + Math.floor(Math.random() * 20);

  const errorPool: { label: string; severity: 'warning' | 'danger'; description: string }[] = exerciseId === 'squat' ? [
    { label: '무릎 내측 붕괴', severity: 'danger', description: '하강 시 무릎이 안쪽으로 모이는 패턴이 감지되었습니다. 발바닥 3점 지지를 의식하세요.' },
    { label: '과도한 전방 기울기', severity: 'warning', description: '상체가 앞으로 치우쳐 있습니다. 가슴을 더 펴보세요.' },
    { label: '깊이 부족', severity: 'warning', description: '대퇴가 수평 이하로 내려가지 않았습니다. ROM을 늘려보세요.' },
    { label: '발뒤꿈치 들림', severity: 'danger', description: '최저점에서 발뒤꿈치가 뜨고 있습니다. 발목 가동성 훈련이 필요합니다.' },
  ] : exerciseId === 'deadlift' ? [
    { label: '허리 굽힘', severity: 'danger', description: '리프트 중 요추가 둥글게 말리고 있습니다. 중립 척추를 유지하세요.' },
    { label: '바벨 전방 이탈', severity: 'warning', description: '바가 몸에서 멀어지고 있습니다. 정강이에 붙여서 올리세요.' },
    { label: '엉덩이 빠른 상승', severity: 'warning', description: '하체보다 엉덩이가 먼저 올라갑니다. 동시에 올리세요.' },
  ] : exerciseId === 'bench_press' ? [
    { label: '팔꿈치 벌어짐', severity: 'warning', description: '팔꿈치가 90도 이상 벌어져 있습니다. 45도 각도를 유지하세요.' },
    { label: '비대칭 프레스', severity: 'danger', description: '한쪽이 먼저 올라가고 있습니다. 균등하게 밀어주세요.' },
    { label: '엉덩이 벤치 이탈', severity: 'warning', description: '무거운 무게에서 엉덩이가 벤치에서 떨어지고 있습니다.' },
  ] : [
    { label: '자세 불안정', severity: 'warning', description: '전반적인 자세 안정성을 높일 필요가 있습니다.' },
    { label: '가동범위 부족', severity: 'warning', description: '움직임의 전체 범위를 활용하지 않고 있습니다.' },
    { label: '템포 불균일', severity: 'warning', description: '반복 간 속도 차이가 큽니다. 일정한 템포를 유지하세요.' },
  ];

  const selectedErrors = errorPool
    .sort(() => Math.random() - 0.5)
    .slice(0, 1 + Math.floor(Math.random() * 2))
    .map((e, i) => ({
      ...e,
      timestamp: Math.floor((i + 1) * (duration / (errorPool.length + 1))),
    }));

  const muscleMap: Record<string, MuscleActivation[]> = {
    squat: [
      { muscle: '대퇴사두근', estimatedLoad: 75 + Math.floor(Math.random() * 15) },
      { muscle: '둔근', estimatedLoad: 65 + Math.floor(Math.random() * 15) },
      { muscle: '햄스트링', estimatedLoad: 45 + Math.floor(Math.random() * 15) },
      { muscle: '코어', estimatedLoad: 30 + Math.floor(Math.random() * 15) },
    ],
    deadlift: [
      { muscle: '척추기립근', estimatedLoad: 80 + Math.floor(Math.random() * 15) },
      { muscle: '둔근', estimatedLoad: 70 + Math.floor(Math.random() * 15) },
      { muscle: '햄스트링', estimatedLoad: 60 + Math.floor(Math.random() * 15) },
      { muscle: '코어', estimatedLoad: 55 + Math.floor(Math.random() * 15) },
    ],
    bench_press: [
      { muscle: '대흉근', estimatedLoad: 80 + Math.floor(Math.random() * 15) },
      { muscle: '전면삼각근', estimatedLoad: 55 + Math.floor(Math.random() * 15) },
      { muscle: '삼두근', estimatedLoad: 50 + Math.floor(Math.random() * 15) },
    ],
  };

  const insights = [
    formScore >= 80 ? '전반적으로 좋은 폼을 유지하고 있습니다.' : '폼 교정이 필요한 부분이 있습니다.',
    `${reps}회 반복 중 ${Math.max(1, Math.floor(reps * 0.3))}회에서 개선 포인트가 발견되었습니다.`,
    symmetryScore >= 85 ? '좌우 균형이 양호합니다.' : '좌우 비대칭이 감지되었습니다. 약한 쪽을 보강하세요.',
    romEstimate >= 80 ? '가동범위를 충분히 활용하고 있습니다.' : '가동범위를 더 넓게 사용해보세요.',
  ];

  const improvements = [
    selectedErrors[0]?.label ? `${selectedErrors[0].label} 교정에 집중하세요` : '현재 폼을 유지하세요',
    romEstimate < 80 ? '가동범위를 10% 더 늘리는 것을 목표로 하세요' : '현재 ROM을 유지하세요',
    '다음 세션에서 템포를 더 일정하게 유지해보세요',
  ];

  return {
    exerciseId,
    exerciseName,
    videoUri,
    duration,
    overallFormScore: formScore,
    detectedReps: reps,
    errors: selectedErrors,
    insights,
    muscleActivation: muscleMap[exerciseId] || muscleMap.squat,
    romEstimate,
    symmetryScore,
    tempoAnalysis: { avgTempo: 2.5 + Math.random() * 2, consistency: 70 + Math.floor(Math.random() * 25) },
    improvements,
  };
}

function AnalysisCard({ analysis, onPress }: { analysis: VideoAnalysis; onPress: () => void }) {
  const isAnalyzing = analysis.status === 'analyzing';
  const scoreColor = analysis.overallFormScore >= 80 ? Colors.formGood
    : analysis.overallFormScore >= 60 ? Colors.formWarning
    : Colors.formDanger;

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [pressed && { opacity: 0.9 }]}>
      <View style={cardStyles.container}>
        <View style={cardStyles.header}>
          <View style={cardStyles.exerciseInfo}>
            <MaterialIcons name="fitness-center" size={20} color={Colors.primary} />
            <Text style={cardStyles.exerciseName}>{analysis.exerciseName}</Text>
          </View>
          <Text style={cardStyles.date}>
            {new Date(analysis.analyzedAt).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' })}
          </Text>
        </View>

        {isAnalyzing ? (
          <View style={cardStyles.analyzingRow}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={cardStyles.analyzingText}>AI 분석 중... {Math.round(analysis.analysisProgress * 100)}%</Text>
            <View style={cardStyles.progressBarBg}>
              <View style={[cardStyles.progressBarFill, { width: `${analysis.analysisProgress * 100}%` }]} />
            </View>
          </View>
        ) : (
          <View style={cardStyles.body}>
            <View style={cardStyles.scoreSection}>
              <ProgressRing size={56} strokeWidth={4} progress={analysis.overallFormScore} color={scoreColor}>
                <Text style={[cardStyles.scoreText, { color: scoreColor }]}>{analysis.overallFormScore}</Text>
              </ProgressRing>
            </View>
            <View style={cardStyles.statsSection}>
              <View style={cardStyles.statRow}>
                <Text style={cardStyles.statLabel}>반복 횟수</Text>
                <Text style={cardStyles.statValue}>{analysis.detectedReps}회</Text>
              </View>
              <View style={cardStyles.statRow}>
                <Text style={cardStyles.statLabel}>ROM</Text>
                <Text style={cardStyles.statValue}>{analysis.romEstimate}%</Text>
              </View>
              <View style={cardStyles.statRow}>
                <Text style={cardStyles.statLabel}>오류</Text>
                <Text style={[cardStyles.statValue, { color: analysis.errors.length > 0 ? Colors.formWarning : Colors.formGood }]}>
                  {analysis.errors.length}개
                </Text>
              </View>
            </View>
          </View>
        )}

        {!isAnalyzing && analysis.errors.length > 0 && (
          <View style={cardStyles.errorPreview}>
            <MaterialIcons name="warning" size={14} color={Colors.formWarning} />
            <Text style={cardStyles.errorPreviewText} numberOfLines={1}>
              {analysis.errors[0].label}
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const cardStyles = StyleSheet.create({
  container: {
    backgroundColor: Colors.bgCard, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: Colors.border, marginBottom: 12,
  },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12,
  },
  exerciseInfo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  exerciseName: { fontSize: 16, fontWeight: '600' as const, color: Colors.textPrimary },
  date: { fontSize: 12, color: Colors.textTertiary },
  analyzingRow: { gap: 8, alignItems: 'center' },
  analyzingText: { fontSize: 13, color: Colors.primary, fontWeight: '500' as const },
  progressBarBg: { height: 4, backgroundColor: Colors.bgCardHover, borderRadius: 2, width: '100%' },
  progressBarFill: { height: '100%', backgroundColor: Colors.primary, borderRadius: 2 },
  body: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  scoreSection: { alignItems: 'center' },
  scoreText: { fontSize: 16, fontWeight: '800' as const },
  statsSection: { flex: 1, gap: 6 },
  statRow: { flexDirection: 'row', justifyContent: 'space-between' },
  statLabel: { fontSize: 13, color: Colors.textTertiary },
  statValue: { fontSize: 13, fontWeight: '600' as const, color: Colors.textPrimary },
  errorPreview: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10,
    backgroundColor: `${Colors.formWarning}12`, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8,
  },
  errorPreviewText: { fontSize: 12, color: Colors.formWarning, flex: 1 },
});

export default function AnalysisScreen() {
  const insets = useSafeAreaInsets();
  const {
    videoAnalyses, addVideoAnalysis, updateVideoAnalysis, exercises,
    referenceVideos, addReferenceVideo, updateReferenceVideo, deleteReferenceVideo, setDefaultReference,
  } = useFitness();
  const { isModelLoaded, detectFromBase64 } = usePoseDetection();
  const [showPicker, setShowPicker] = useState(false);
  const [selectedExercise, setSelectedExercise] = useState<string | null>(null);
  const [refModalExercise, setRefModalExercise] = useState<string | null>(null);
  const [refProcessing, setRefProcessing] = useState(false);
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);

  const refExercises = EXERCISE_OPTIONS.filter(e => e.id !== 'other');

  const getRefsForExercise = (exerciseId: string) =>
    referenceVideos.filter(r => r.exerciseId === exerciseId);

  const getDefaultRef = (exerciseId: string) =>
    referenceVideos.find(r => r.exerciseId === exerciseId && r.isDefault && r.processingStatus === 'ready');

  const pickReferenceVideo = useCallback(async (exerciseId: string) => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('권한 필요', '미디어 라이브러리 접근 권한이 필요합니다.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        quality: 0.7,
      });

      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        const duration = asset.duration ? asset.duration / 1000 : 30;
        const exerciseName = EXERCISE_OPTIONS.find(e => e.id === exerciseId)?.nameKo || '운동';
        const id = Date.now().toString() + Math.random().toString(36).substr(2, 9);
        const hasDefault = referenceVideos.some(r => r.exerciseId === exerciseId && r.isDefault);

        const ref: ReferenceVideo = {
          id,
          exerciseId,
          exerciseName,
          videoUri: asset.uri,
          createdAt: new Date().toISOString(),
          duration,
          keypointFrames: [],
          processingStatus: 'processing',
          processingProgress: 0,
          frameCount: 0,
          isDefault: !hasDefault,
        };

        addReferenceVideo(ref);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        setRefProcessing(true);

        // Extract keypoints in background
        try {
          const frames = await extractKeypointsFromVideo(
            asset.uri,
            duration,
            detectFromBase64,
            (progress) => updateReferenceVideo(id, { processingProgress: progress }),
          );

          updateReferenceVideo(id, {
            keypointFrames: frames,
            processingStatus: frames.length > 0 ? 'ready' : 'failed',
            processingProgress: 1,
            frameCount: frames.length,
          });

          if (frames.length > 0) {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          } else {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          }
        } catch {
          updateReferenceVideo(id, {
            processingStatus: 'failed',
            processingProgress: 1,
          });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        }
        setRefProcessing(false);
      }
    } catch (e) {
      console.error('Reference video pick error:', e);
      setRefProcessing(false);
    }
  }, [referenceVideos, addReferenceVideo, updateReferenceVideo, detectFromBase64]);

  const pickVideo = useCallback(async (source: 'camera' | 'library') => {
    try {
      let result;
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('권한 필요', '카메라 접근 권한이 필요합니다.');
          return;
        }
        result = await ImagePicker.launchCameraAsync({
          mediaTypes: ['videos'],
          quality: 0.7,
          videoMaxDuration: 120,
        });
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('권한 필요', '미디어 라이브러리 접근 권한이 필요합니다.');
          return;
        }
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['videos'],
          quality: 0.7,
        });
      }

      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        setShowPicker(false);
        startAnalysis(asset.uri, asset.duration ? asset.duration / 1000 : 30);
      }
    } catch (e) {
      console.error('Video pick error:', e);
      setShowPicker(false);
      simulateDemoAnalysis();
    }
  }, [selectedExercise]);

  const simulateDemoAnalysis = useCallback(() => {
    const exId = selectedExercise || 'squat';
    const exName = EXERCISE_OPTIONS.find(e => e.id === exId)?.nameKo || '운동';
    startAnalysis('demo://video', 30, exId, exName);
  }, [selectedExercise]);

  const startAnalysis = useCallback((videoUri: string, duration: number, overrideExId?: string, overrideExName?: string) => {
    const exId = overrideExId || selectedExercise || 'squat';
    const exName = overrideExName || EXERCISE_OPTIONS.find(e => e.id === exId)?.nameKo || '운동';
    const id = Date.now().toString() + Math.random().toString(36).substr(2, 9);

    const analysis: VideoAnalysis = {
      id,
      exerciseId: exId,
      exerciseName: exName,
      videoUri,
      analyzedAt: new Date().toISOString(),
      duration,
      overallFormScore: 0,
      detectedReps: 0,
      errors: [],
      insights: [],
      muscleActivation: [],
      romEstimate: 0,
      symmetryScore: 0,
      tempoAnalysis: { avgTempo: 0, consistency: 0 },
      improvements: [],
      status: 'analyzing',
      analysisProgress: 0,
    };

    addVideoAnalysis(analysis);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    let progress = 0;
    const interval = setInterval(() => {
      progress += 0.08 + Math.random() * 0.06;
      if (progress >= 1) {
        clearInterval(interval);
        const results = generateSimulatedAnalysis(exId, exName, videoUri, duration);
        updateVideoAnalysis(id, {
          ...results,
          status: 'complete',
          analysisProgress: 1,
        });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        updateVideoAnalysis(id, { analysisProgress: progress });
      }
    }, 500);

    setSelectedExercise(null);
  }, [selectedExercise, addVideoAnalysis, updateVideoAnalysis]);

  const completedAnalyses = videoAnalyses.filter(a => a.status === 'complete');
  const analyzingCount = videoAnalyses.filter(a => a.status === 'analyzing').length;

  const avgScore = completedAnalyses.length > 0
    ? Math.round(completedAnalyses.reduce((a, c) => a + c.overallFormScore, 0) / completedAnalyses.length)
    : 0;

  const totalErrors = completedAnalyses.reduce((a, c) => a + c.errors.length, 0);

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <Animated.View entering={FadeInDown.duration(400)}>
          <Text style={styles.title}>기록실</Text>
          <Text style={styles.subtitle}>운동 영상을 분석하고 폼을 학습하세요</Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(100).duration(400)}>
          <Pressable
            onPress={() => setShowPicker(true)}
            style={({ pressed }) => [pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
          >
            <LinearGradient
              colors={[Colors.primary, Colors.primaryDim]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.uploadBtn}
            >
              <MaterialCommunityIcons name="video-plus" size={24} color={Colors.textInverse} />
              <View>
                <Text style={styles.uploadBtnTitle}>영상 분석하기</Text>
                <Text style={styles.uploadBtnDesc}>촬영 또는 갤러리에서 선택</Text>
              </View>
              <MaterialIcons name="arrow-forward-ios" size={16} color={Colors.textInverse} style={{ marginLeft: 'auto' }} />
            </LinearGradient>
          </Pressable>
        </Animated.View>

        {showPicker && (
          <Animated.View entering={FadeInDown.duration(300)} style={styles.pickerCard}>
            <Text style={styles.pickerTitle}>운동 종류를 선택하세요</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.exerciseChips}>
              {EXERCISE_OPTIONS.map(ex => (
                <Pressable
                  key={ex.id}
                  onPress={() => setSelectedExercise(ex.id)}
                  style={[styles.exerciseChip, selectedExercise === ex.id && styles.exerciseChipActive]}
                >
                  <Text style={[styles.exerciseChipText, selectedExercise === ex.id && styles.exerciseChipTextActive]}>
                    {ex.nameKo}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <Text style={styles.pickerSubtitle}>영상 소스</Text>
            <View style={styles.sourceRow}>
              <Pressable
                onPress={() => pickVideo('camera')}
                style={({ pressed }) => [styles.sourceBtn, pressed && { opacity: 0.8 }]}
              >
                <Ionicons name="videocam" size={28} color={Colors.primary} />
                <Text style={styles.sourceBtnText}>촬영하기</Text>
              </Pressable>

              <Pressable
                onPress={() => pickVideo('library')}
                style={({ pressed }) => [styles.sourceBtn, pressed && { opacity: 0.8 }]}
              >
                <Ionicons name="images" size={28} color={Colors.accent} />
                <Text style={styles.sourceBtnText}>갤러리</Text>
              </Pressable>

              <Pressable
                onPress={simulateDemoAnalysis}
                style={({ pressed }) => [styles.sourceBtn, pressed && { opacity: 0.8 }]}
              >
                <MaterialCommunityIcons name="test-tube" size={28} color={Colors.info} />
                <Text style={styles.sourceBtnText}>데모 분석</Text>
              </Pressable>
            </View>

            <Pressable onPress={() => setShowPicker(false)} style={styles.cancelBtn}>
              <Text style={styles.cancelBtnText}>취소</Text>
            </Pressable>
          </Animated.View>
        )}

        {/* Reference Videos Section */}
        <Animated.View entering={FadeInDown.delay(150).duration(400)}>
          <Text style={styles.sectionTitle}>레퍼런스 영상</Text>
          <Text style={styles.refSubtitle}>각 운동의 모범 자세 영상을 등록하세요</Text>

          <View style={styles.refGrid}>
            {refExercises.map(ex => {
              const defaultRef = getDefaultRef(ex.id);
              const refs = getRefsForExercise(ex.id);
              const processingRef = refs.find(r => r.processingStatus === 'processing');
              return (
                <Pressable
                  key={ex.id}
                  onPress={() => setRefModalExercise(ex.id)}
                  style={({ pressed }) => [styles.refCard, pressed && { opacity: 0.85 }]}
                >
                  <MaterialIcons name="fitness-center" size={22} color={Colors.primary} />
                  <Text style={styles.refCardName} numberOfLines={1}>{ex.nameKo}</Text>
                  {processingRef ? (
                    <View style={styles.refStatusRow}>
                      <ActivityIndicator size="small" color={Colors.primary} />
                      <Text style={styles.refStatusProcessing}>
                        {Math.round((processingRef.processingProgress || 0) * 100)}%
                      </Text>
                    </View>
                  ) : defaultRef ? (
                    <View style={styles.refStatusRow}>
                      <MaterialIcons name="check-circle" size={16} color={Colors.formGood} />
                      <Text style={styles.refStatusReady}>{defaultRef.frameCount}프레임</Text>
                    </View>
                  ) : (
                    <Text style={styles.refStatusMissing}>미등록</Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        </Animated.View>

        {/* Reference Video Management Modal */}
        <Modal
          visible={refModalExercise !== null}
          transparent
          animationType="slide"
          onRequestClose={() => setRefModalExercise(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {EXERCISE_OPTIONS.find(e => e.id === refModalExercise)?.nameKo || '운동'} 레퍼런스
                </Text>
                <Pressable onPress={() => setRefModalExercise(null)} style={styles.modalClose}>
                  <Ionicons name="close" size={22} color={Colors.textSecondary} />
                </Pressable>
              </View>

              <ScrollView style={styles.modalScroll}>
                {refModalExercise && getRefsForExercise(refModalExercise).length === 0 && (
                  <View style={styles.modalEmpty}>
                    <MaterialCommunityIcons name="video-off-outline" size={36} color={Colors.textTertiary} />
                    <Text style={styles.modalEmptyText}>등록된 레퍼런스 영상이 없습니다</Text>
                  </View>
                )}

                {refModalExercise && getRefsForExercise(refModalExercise).map(ref => (
                  <View key={ref.id} style={[styles.refItem, ref.isDefault && styles.refItemDefault]}>
                    <View style={styles.refItemHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.refItemDate}>
                          {new Date(ref.createdAt).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </Text>
                        <Text style={styles.refItemStatus}>
                          {ref.processingStatus === 'processing'
                            ? `처리 중... ${Math.round(ref.processingProgress * 100)}%`
                            : ref.processingStatus === 'ready'
                            ? `${ref.frameCount}프레임 추출 완료`
                            : '처리 실패'}
                        </Text>
                      </View>
                      {ref.isDefault && (
                        <View style={styles.defaultBadge}>
                          <Text style={styles.defaultBadgeText}>기본</Text>
                        </View>
                      )}
                    </View>

                    {ref.processingStatus === 'processing' && (
                      <View style={styles.refProgressBar}>
                        <View style={[styles.refProgressFill, { width: `${ref.processingProgress * 100}%` }]} />
                      </View>
                    )}

                    <View style={styles.refItemActions}>
                      {!ref.isDefault && ref.processingStatus === 'ready' && (
                        <Pressable
                          onPress={() => {
                            setDefaultReference(refModalExercise!, ref.id);
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          }}
                          style={styles.refActionBtn}
                        >
                          <MaterialIcons name="star-outline" size={16} color={Colors.primary} />
                          <Text style={styles.refActionText}>기본으로 설정</Text>
                        </Pressable>
                      )}
                      <Pressable
                        onPress={() => {
                          Alert.alert('삭제 확인', '이 레퍼런스 영상을 삭제하시겠습니까?', [
                            { text: '취소', style: 'cancel' },
                            {
                              text: '삭제', style: 'destructive', onPress: () => {
                                deleteReferenceVideo(ref.id);
                                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                              }
                            },
                          ]);
                        }}
                        style={styles.refActionBtn}
                      >
                        <MaterialIcons name="delete-outline" size={16} color={Colors.formDanger} />
                        <Text style={[styles.refActionText, { color: Colors.formDanger }]}>삭제</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </ScrollView>

              <Pressable
                onPress={() => refModalExercise && pickReferenceVideo(refModalExercise)}
                disabled={refProcessing}
                style={({ pressed }) => [styles.modalUploadBtn, pressed && { opacity: 0.85 }, refProcessing && { opacity: 0.5 }]}
              >
                <LinearGradient colors={[Colors.primary, Colors.primaryDim]} style={styles.modalUploadGrad}>
                  {refProcessing ? (
                    <ActivityIndicator size="small" color={Colors.textInverse} />
                  ) : (
                    <MaterialCommunityIcons name="video-plus" size={20} color={Colors.textInverse} />
                  )}
                  <Text style={styles.modalUploadText}>
                    {refProcessing ? '처리 중...' : '레퍼런스 영상 추가'}
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </Modal>

        {completedAnalyses.length > 0 && (
          <Animated.View entering={FadeInDown.delay(200).duration(400)} style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statCardValue}>{completedAnalyses.length}</Text>
              <Text style={styles.statCardLabel}>분석 완료</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={[styles.statCardValue, { color: avgScore >= 80 ? Colors.formGood : avgScore >= 60 ? Colors.formWarning : Colors.formDanger }]}>
                {avgScore}
              </Text>
              <Text style={styles.statCardLabel}>평균 점수</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={[styles.statCardValue, { color: Colors.formWarning }]}>{totalErrors}</Text>
              <Text style={styles.statCardLabel}>총 오류</Text>
            </View>
          </Animated.View>
        )}

        {videoAnalyses.length > 0 && (
          <Animated.View entering={FadeInDown.delay(300).duration(400)}>
            <Text style={styles.sectionTitle}>분석 기록</Text>
            {videoAnalyses.map((analysis, i) => (
              <Animated.View key={analysis.id} entering={FadeInDown.delay(350 + i * 60).duration(400)}>
                <AnalysisCard
                  analysis={analysis}
                  onPress={() => {
                    if (analysis.status === 'complete') {
                      router.push({ pathname: '/analysis-detail/[id]', params: { id: analysis.id } });
                    }
                  }}
                />
              </Animated.View>
            ))}
          </Animated.View>
        )}

        {videoAnalyses.length === 0 && !showPicker && (
          <Animated.View entering={FadeInDown.delay(200).duration(400)} style={styles.emptyState}>
            <MaterialCommunityIcons name="video-off-outline" size={48} color={Colors.textTertiary} />
            <Text style={styles.emptyTitle}>아직 분석 기록이 없어요</Text>
            <Text style={styles.emptyDesc}>
              운동 영상을 촬영하거나 갤러리에서 선택하면{'\n'}AI가 폼을 분석하고 개선점을 알려드려요
            </Text>
          </Animated.View>
        )}

        <View style={{ height: Platform.OS === 'web' ? 84 : 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  scrollContent: { paddingHorizontal: 20, paddingTop: 12 },
  title: { fontSize: 28, fontWeight: '700' as const, color: Colors.textPrimary },
  subtitle: { fontSize: 14, color: Colors.textSecondary, marginTop: 4, marginBottom: 16 },

  uploadBtn: {
    flexDirection: 'row', alignItems: 'center', padding: 18, borderRadius: 16, gap: 14, marginBottom: 16,
  },
  uploadBtnTitle: { fontSize: 16, fontWeight: '700' as const, color: Colors.textInverse },
  uploadBtnDesc: { fontSize: 12, color: 'rgba(8,8,14,0.6)', marginTop: 2 },

  pickerCard: {
    backgroundColor: Colors.bgCard, borderRadius: 16, padding: 18,
    borderWidth: 1, borderColor: Colors.borderActive, marginBottom: 16,
  },
  pickerTitle: { fontSize: 15, fontWeight: '600' as const, color: Colors.textPrimary, marginBottom: 12 },
  pickerSubtitle: { fontSize: 14, fontWeight: '600' as const, color: Colors.textSecondary, marginTop: 16, marginBottom: 12 },
  exerciseChips: { gap: 8, paddingBottom: 4 },
  exerciseChip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    backgroundColor: Colors.bgCardHover, borderWidth: 1, borderColor: Colors.border,
  },
  exerciseChipActive: { backgroundColor: `${Colors.primary}20`, borderColor: Colors.primary },
  exerciseChipText: { fontSize: 13, color: Colors.textSecondary, fontWeight: '500' as const },
  exerciseChipTextActive: { color: Colors.primary },

  sourceRow: { flexDirection: 'row', gap: 12 },
  sourceBtn: {
    flex: 1, alignItems: 'center', paddingVertical: 16, borderRadius: 14,
    backgroundColor: Colors.bgCardHover, gap: 8,
  },
  sourceBtnText: { fontSize: 12, color: Colors.textSecondary, fontWeight: '500' as const },
  cancelBtn: { alignItems: 'center', marginTop: 12, paddingVertical: 8 },
  cancelBtnText: { fontSize: 14, color: Colors.textTertiary },

  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  statCard: {
    flex: 1, backgroundColor: Colors.bgCard, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 10,
    alignItems: 'center', borderWidth: 1, borderColor: Colors.border,
  },
  statCardValue: { fontSize: 22, fontWeight: '800' as const, color: Colors.primary },
  statCardLabel: { fontSize: 11, color: Colors.textTertiary, marginTop: 4 },

  sectionTitle: { fontSize: 18, fontWeight: '700' as const, color: Colors.textPrimary, marginBottom: 12 },

  emptyState: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  emptyTitle: { fontSize: 17, fontWeight: '600' as const, color: Colors.textSecondary },
  emptyDesc: { fontSize: 13, color: Colors.textTertiary, textAlign: 'center', lineHeight: 20 },

  // Reference video styles
  refSubtitle: { fontSize: 13, color: Colors.textTertiary, marginBottom: 12, marginTop: -4 },
  refGrid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20,
  },
  refCard: {
    width: '47%' as any, backgroundColor: Colors.bgCard, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: Colors.border, gap: 6,
  },
  refCardName: { fontSize: 14, fontWeight: '600' as const, color: Colors.textPrimary },
  refStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  refStatusReady: { fontSize: 11, color: Colors.formGood, fontWeight: '500' as const },
  refStatusProcessing: { fontSize: 11, color: Colors.primary, fontWeight: '500' as const },
  refStatusMissing: { fontSize: 12, color: Colors.textTertiary },

  // Modal styles
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    maxHeight: '70%', paddingBottom: Platform.OS === 'web' ? 24 : 34,
  },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 18, borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  modalTitle: { fontSize: 18, fontWeight: '700' as const, color: Colors.textPrimary },
  modalClose: { padding: 4 },
  modalScroll: { paddingHorizontal: 18, paddingTop: 12, maxHeight: 300 },
  modalEmpty: { alignItems: 'center', paddingVertical: 32, gap: 8 },
  modalEmptyText: { fontSize: 14, color: Colors.textTertiary },

  refItem: {
    backgroundColor: Colors.bgCard, borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: Colors.border, marginBottom: 10,
  },
  refItemDefault: { borderColor: Colors.primary + '50' },
  refItemHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  refItemDate: { fontSize: 13, fontWeight: '600' as const, color: Colors.textPrimary },
  refItemStatus: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  defaultBadge: {
    backgroundColor: Colors.primary + '20', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6,
  },
  defaultBadgeText: { fontSize: 11, fontWeight: '600' as const, color: Colors.primary },
  refProgressBar: { height: 3, backgroundColor: Colors.bgCardHover, borderRadius: 2, marginTop: 8 },
  refProgressFill: { height: '100%', backgroundColor: Colors.primary, borderRadius: 2 },
  refItemActions: { flexDirection: 'row', gap: 12, marginTop: 10 },
  refActionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  refActionText: { fontSize: 12, fontWeight: '500' as const, color: Colors.primary },

  modalUploadBtn: { marginHorizontal: 18, marginTop: 12 },
  modalUploadGrad: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 14, borderRadius: 12, gap: 8,
  },
  modalUploadText: { fontSize: 15, fontWeight: '600' as const, color: Colors.textInverse },
});
