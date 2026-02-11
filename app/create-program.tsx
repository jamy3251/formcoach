import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
  ScrollView,
  TextInput,
  Modal,
  FlatList,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { MaterialIcons, Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeIn } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useFitness, ProgramExercise, ProgramDay, WorkoutProgram } from '@/context/FitnessContext';

const EQUIPMENT_OPTIONS: { value: ProgramExercise['equipmentType']; label: string; icon: string }[] = [
  { value: 'machine', label: '머신', icon: 'precision-manufacturing' },
  { value: 'barbell', label: '바벨', icon: 'fitness-center' },
  { value: 'dumbbell', label: '덤벨', icon: 'fitness-center' },
  { value: 'cable', label: '케이블', icon: 'settings-ethernet' },
  { value: 'bodyweight', label: '맨몸', icon: 'accessibility-new' },
  { value: 'cardio', label: '유산소', icon: 'directions-run' },
];

const LEVEL_OPTIONS: { value: WorkoutProgram['level']; label: string }[] = [
  { value: 'beginner', label: '초보' },
  { value: 'intermediate', label: '중급' },
  { value: 'advanced', label: '고급' },
];

const DAY_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

interface DraftExercise {
  tempId: string;
  name: string;
  nameKo: string;
  sets: string;
  reps: string;
  rest: string;
  equipmentType: ProgramExercise['equipmentType'];
  note: string;
}

interface DraftDay {
  tempId: string;
  dayLabel: string;
  title: string;
  focus: string;
  exercises: DraftExercise[];
}

function generateId() {
  return Date.now().toString() + Math.random().toString(36).substr(2, 9);
}

function createEmptyExercise(): DraftExercise {
  return {
    tempId: generateId(),
    name: '',
    nameKo: '',
    sets: '3',
    reps: '10',
    rest: '60초',
    equipmentType: 'machine',
    note: '',
  };
}

function ExercisePickerModal({ visible, onClose, onSelect, exercises }: {
  visible: boolean;
  onClose: () => void;
  onSelect: (ex: { name: string; nameKo: string; equipmentType: ProgramExercise['equipmentType'] }) => void;
  exercises: { id: string; name: string; nameKo: string; categoryKo: string }[];
}) {
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => {
    if (!search) return exercises;
    const q = search.toLowerCase();
    return exercises.filter(e =>
      e.nameKo.toLowerCase().includes(q) || e.name.toLowerCase().includes(q) || e.categoryKo.includes(q)
    );
  }, [exercises, search]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={pickerStyles.overlay}>
        <View style={pickerStyles.sheet}>
          <View style={pickerStyles.handle} />
          <View style={pickerStyles.header}>
            <Text style={pickerStyles.title}>운동 선택</Text>
            <Pressable onPress={onClose} style={pickerStyles.closeBtn}>
              <Ionicons name="close" size={22} color={Colors.textPrimary} />
            </Pressable>
          </View>
          <View style={pickerStyles.searchRow}>
            <Ionicons name="search" size={18} color={Colors.textTertiary} />
            <TextInput
              style={pickerStyles.searchInput}
              placeholder="운동 이름 검색..."
              placeholderTextColor={Colors.textTertiary}
              value={search}
              onChangeText={setSearch}
            />
          </View>
          <FlatList
            data={filtered}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onSelect({ name: item.name, nameKo: item.nameKo, equipmentType: 'machine' });
                  onClose();
                  setSearch('');
                }}
                style={({ pressed }) => [pickerStyles.exItem, pressed && { opacity: 0.7 }]}
              >
                <MaterialIcons name="fitness-center" size={18} color={Colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={pickerStyles.exName}>{item.nameKo}</Text>
                  <Text style={pickerStyles.exCategory}>{item.categoryKo}</Text>
                </View>
                <MaterialIcons name="add" size={20} color={Colors.textTertiary} />
              </Pressable>
            )}
            contentContainerStyle={{ paddingBottom: 40 }}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <Text style={pickerStyles.emptyText}>검색 결과가 없어요</Text>
            }
          />
        </View>
      </View>
    </Modal>
  );
}

function ExerciseEditor({ exercise, onChange, onDelete, index }: {
  exercise: DraftExercise;
  onChange: (updated: DraftExercise) => void;
  onDelete: () => void;
  index: number;
}) {
  return (
    <Animated.View entering={FadeInDown.delay(index * 50).duration(300)}>
      <View style={editorStyles.card}>
        <View style={editorStyles.cardHeader}>
          <View style={editorStyles.indexBadge}>
            <Text style={editorStyles.indexText}>{index + 1}</Text>
          </View>
          <TextInput
            style={editorStyles.nameInput}
            value={exercise.nameKo}
            onChangeText={t => onChange({ ...exercise, nameKo: t, name: t })}
            placeholder="운동 이름"
            placeholderTextColor={Colors.textTertiary}
          />
          <Pressable onPress={onDelete} hitSlop={8}>
            <Ionicons name="trash-outline" size={18} color={Colors.secondary} />
          </Pressable>
        </View>

        <View style={editorStyles.row}>
          <View style={editorStyles.field}>
            <Text style={editorStyles.fieldLabel}>세트</Text>
            <TextInput
              style={editorStyles.fieldInput}
              value={exercise.sets}
              onChangeText={t => onChange({ ...exercise, sets: t })}
              placeholder="3"
              placeholderTextColor={Colors.textTertiary}
              keyboardType="number-pad"
            />
          </View>
          <View style={editorStyles.field}>
            <Text style={editorStyles.fieldLabel}>반복</Text>
            <TextInput
              style={editorStyles.fieldInput}
              value={exercise.reps}
              onChangeText={t => onChange({ ...exercise, reps: t })}
              placeholder="10~12"
              placeholderTextColor={Colors.textTertiary}
            />
          </View>
          <View style={editorStyles.field}>
            <Text style={editorStyles.fieldLabel}>휴식</Text>
            <TextInput
              style={editorStyles.fieldInput}
              value={exercise.rest}
              onChangeText={t => onChange({ ...exercise, rest: t })}
              placeholder="60초"
              placeholderTextColor={Colors.textTertiary}
            />
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={editorStyles.equipScroll}>
          {EQUIPMENT_OPTIONS.map(opt => (
            <Pressable
              key={opt.value}
              onPress={() => {
                Haptics.selectionAsync();
                onChange({ ...exercise, equipmentType: opt.value });
              }}
              style={[
                editorStyles.equipChip,
                exercise.equipmentType === opt.value && editorStyles.equipChipActive,
              ]}
            >
              <MaterialIcons
                name={opt.icon as any}
                size={14}
                color={exercise.equipmentType === opt.value ? Colors.primary : Colors.textTertiary}
              />
              <Text style={[
                editorStyles.equipText,
                exercise.equipmentType === opt.value && editorStyles.equipTextActive,
              ]}>{opt.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </Animated.View>
  );
}

export default function CreateProgramScreen() {
  const insets = useSafeAreaInsets();
  const { exercises, addCustomProgram } = useFitness();
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);
  const webBottomInset = Platform.OS === 'web' ? 34 : 0;
  const bottomPad = Math.max(insets.bottom, webBottomInset, 16);

  const [programName, setProgramName] = useState('');
  const [level, setLevel] = useState<WorkoutProgram['level']>('beginner');
  const [description, setDescription] = useState('');
  const [days, setDays] = useState<DraftDay[]>([{
    tempId: generateId(),
    dayLabel: 'A',
    title: '',
    focus: '',
    exercises: [createEmptyExercise()],
  }]);
  const [pickerDayIdx, setPickerDayIdx] = useState<number | null>(null);
  const [step, setStep] = useState<'info' | 'days'>('info');

  const exerciseLibrary = useMemo(() =>
    exercises.map(e => ({ id: e.id, name: e.name, nameKo: e.nameKo, categoryKo: e.categoryKo })),
  [exercises]);

  const addDay = () => {
    if (days.length >= 6) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDays(prev => [...prev, {
      tempId: generateId(),
      dayLabel: DAY_LABELS[prev.length] || `${prev.length + 1}`,
      title: '',
      focus: '',
      exercises: [createEmptyExercise()],
    }]);
  };

  const removeDay = (idx: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setDays(prev => {
      const updated = prev.filter((_, i) => i !== idx);
      return updated.map((d, i) => ({ ...d, dayLabel: DAY_LABELS[i] || `${i + 1}` }));
    });
  };

  const updateDay = (idx: number, updates: Partial<DraftDay>) => {
    setDays(prev => prev.map((d, i) => i === idx ? { ...d, ...updates } : d));
  };

  const addExerciseToDay = (dayIdx: number, ex?: { name: string; nameKo: string; equipmentType: ProgramExercise['equipmentType'] }) => {
    setDays(prev => prev.map((d, i) => {
      if (i !== dayIdx) return d;
      const newEx: DraftExercise = {
        ...createEmptyExercise(),
        ...(ex ? { name: ex.name, nameKo: ex.nameKo, equipmentType: ex.equipmentType } : {}),
      };
      return { ...d, exercises: [...d.exercises, newEx] };
    }));
  };

  const updateExercise = (dayIdx: number, exIdx: number, updated: DraftExercise) => {
    setDays(prev => prev.map((d, i) => {
      if (i !== dayIdx) return d;
      return { ...d, exercises: d.exercises.map((e, j) => j === exIdx ? updated : e) };
    }));
  };

  const removeExercise = (dayIdx: number, exIdx: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDays(prev => prev.map((d, i) => {
      if (i !== dayIdx) return d;
      return { ...d, exercises: d.exercises.filter((_, j) => j !== exIdx) };
    }));
  };

  const canSave = useMemo(() => {
    if (!programName.trim()) return false;
    if (days.length === 0) return false;
    return days.every(d => d.title.trim() && d.exercises.length > 0 && d.exercises.every(e => e.nameKo.trim()));
  }, [programName, days]);

  const handleSave = () => {
    if (!canSave) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const machineCount = days.reduce((a, d) => a + d.exercises.filter(e => e.equipmentType === 'machine').length, 0);
    const totalEx = days.reduce((a, d) => a + d.exercises.length, 0);

    const program: WorkoutProgram = {
      id: `custom_${generateId()}`,
      name: programName,
      nameKo: programName,
      level,
      levelKo: LEVEL_OPTIONS.find(o => o.value === level)?.label || '초보',
      splitType: days.length,
      description: description || `${programName} - 나만의 루틴`,
      daysPerWeek: `주 ${days.length}회`,
      machinePercent: totalEx > 0 ? Math.round((machineCount / totalEx) * 100) : 0,
      days: days.map(d => ({
        dayLabel: d.dayLabel,
        title: d.title,
        focus: d.focus || d.title,
        exercises: d.exercises.map(e => ({
          name: e.name || e.nameKo,
          nameKo: e.nameKo,
          sets: e.sets || '3',
          reps: e.reps || '10',
          rest: e.rest || '60초',
          equipmentType: e.equipmentType,
          ...(e.note ? { note: e.note } : {}),
        })),
      })),
    };

    addCustomProgram(program);
    router.back();
  };

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.headerBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={Colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>나만의 프로그램</Text>
        <Pressable
          onPress={handleSave}
          disabled={!canSave}
          style={[styles.saveBtn, !canSave && { opacity: 0.4 }]}
        >
          <Ionicons name="checkmark" size={22} color={Colors.textInverse} />
        </Pressable>
      </View>

      {step === 'info' ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPad + 80 }]}
        >
          <Animated.View entering={FadeIn.duration(400)}>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>프로그램 이름</Text>
              <TextInput
                style={styles.textInput}
                value={programName}
                onChangeText={setProgramName}
                placeholder="예: 나의 상체 루틴"
                placeholderTextColor={Colors.textTertiary}
                maxLength={30}
              />
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>난이도</Text>
              <View style={styles.levelRow}>
                {LEVEL_OPTIONS.map(opt => (
                  <Pressable
                    key={opt.value}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setLevel(opt.value);
                    }}
                    style={[styles.levelChip, level === opt.value && styles.levelChipActive]}
                  >
                    <Text style={[styles.levelChipText, level === opt.value && styles.levelChipTextActive]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>설명 (선택)</Text>
              <TextInput
                style={[styles.textInput, { height: 70, textAlignVertical: 'top' }]}
                value={description}
                onChangeText={setDescription}
                placeholder="프로그램에 대한 설명을 적어보세요"
                placeholderTextColor={Colors.textTertiary}
                multiline
                maxLength={100}
              />
            </View>
          </Animated.View>

          <Pressable
            onPress={() => {
              if (!programName.trim()) return;
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setStep('days');
            }}
            disabled={!programName.trim()}
            style={[styles.nextBtn, !programName.trim() && { opacity: 0.4 }]}
          >
            <Text style={styles.nextBtnText}>운동 구성하기</Text>
            <MaterialIcons name="arrow-forward" size={20} color={Colors.textInverse} />
          </Pressable>
        </ScrollView>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPad + 100 }]}
        >
          <View style={styles.stepHeader}>
            <Pressable onPress={() => setStep('info')} style={styles.stepBackBtn}>
              <Ionicons name="chevron-back" size={18} color={Colors.textSecondary} />
              <Text style={styles.stepBackText}>기본 정보</Text>
            </Pressable>
            <Text style={styles.dayCountBadge}>{days.length}일</Text>
          </View>

          {days.map((day, dayIdx) => (
            <Animated.View key={day.tempId} entering={FadeInDown.delay(dayIdx * 100).duration(400)}>
              <View style={styles.daySection}>
                <View style={styles.daySectionHeader}>
                  <View style={styles.dayBadge}>
                    <Text style={styles.dayBadgeText}>{day.dayLabel}</Text>
                  </View>
                  <TextInput
                    style={styles.dayTitleInput}
                    value={day.title}
                    onChangeText={t => updateDay(dayIdx, { title: t })}
                    placeholder="예: 하체 + 코어"
                    placeholderTextColor={Colors.textTertiary}
                  />
                  {days.length > 1 && (
                    <Pressable onPress={() => removeDay(dayIdx)} hitSlop={8}>
                      <Ionicons name="close-circle" size={22} color={Colors.textTertiary} />
                    </Pressable>
                  )}
                </View>

                <TextInput
                  style={styles.focusInput}
                  value={day.focus}
                  onChangeText={t => updateDay(dayIdx, { focus: t })}
                  placeholder="타겟 근육 (예: 대퇴사두근, 둔근)"
                  placeholderTextColor={Colors.textTertiary}
                />

                {day.exercises.map((ex, exIdx) => (
                  <ExerciseEditor
                    key={ex.tempId}
                    exercise={ex}
                    onChange={updated => updateExercise(dayIdx, exIdx, updated)}
                    onDelete={() => removeExercise(dayIdx, exIdx)}
                    index={exIdx}
                  />
                ))}

                <View style={styles.addExRow}>
                  <Pressable
                    onPress={() => addExerciseToDay(dayIdx)}
                    style={styles.addExBtn}
                  >
                    <Ionicons name="add" size={18} color={Colors.primary} />
                    <Text style={styles.addExText}>직접 추가</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setPickerDayIdx(dayIdx);
                    }}
                    style={styles.addExBtn}
                  >
                    <MaterialIcons name="search" size={18} color={Colors.accent} />
                    <Text style={[styles.addExText, { color: Colors.accent }]}>라이브러리에서</Text>
                  </Pressable>
                </View>
              </View>
            </Animated.View>
          ))}

          {days.length < 6 && (
            <Pressable onPress={addDay} style={styles.addDayBtn}>
              <Ionicons name="add-circle-outline" size={22} color={Colors.primary} />
              <Text style={styles.addDayText}>DAY 추가</Text>
            </Pressable>
          )}

          <Pressable
            onPress={handleSave}
            disabled={!canSave}
            style={[styles.saveBottomBtn, !canSave && { opacity: 0.4 }]}
          >
            <Ionicons name="checkmark-circle" size={22} color={Colors.textInverse} />
            <Text style={styles.saveBottomText}>프로그램 저장</Text>
          </Pressable>
        </ScrollView>
      )}

      <ExercisePickerModal
        visible={pickerDayIdx !== null}
        onClose={() => setPickerDayIdx(null)}
        onSelect={(ex) => {
          if (pickerDayIdx !== null) {
            addExerciseToDay(pickerDayIdx, ex);
          }
        }}
        exercises={exerciseLibrary}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  headerBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 10,
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.bgCard,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '700' as const, color: Colors.textPrimary },
  saveBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  scrollContent: { paddingHorizontal: 20 },

  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 14, fontWeight: '600' as const, color: Colors.textSecondary, marginBottom: 10 },
  textInput: {
    backgroundColor: Colors.bgCard, borderRadius: 12, padding: 14,
    fontSize: 15, color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border,
  },
  levelRow: { flexDirection: 'row', gap: 10 },
  levelChip: {
    flex: 1, paddingVertical: 12, borderRadius: 10, backgroundColor: Colors.bgCard,
    alignItems: 'center', borderWidth: 1, borderColor: Colors.border,
  },
  levelChipActive: { backgroundColor: `${Colors.primary}15`, borderColor: Colors.primary },
  levelChipText: { fontSize: 14, fontWeight: '600' as const, color: Colors.textSecondary },
  levelChipTextActive: { color: Colors.primary },
  nextBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: Colors.primary, paddingVertical: 16, borderRadius: 14, marginTop: 10,
  },
  nextBtnText: { fontSize: 16, fontWeight: '700' as const, color: Colors.textInverse },

  stepHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20,
  },
  stepBackBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepBackText: { fontSize: 14, color: Colors.textSecondary },
  dayCountBadge: {
    fontSize: 13, fontWeight: '700' as const, color: Colors.primary,
    backgroundColor: `${Colors.primary}15`, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 8,
  },

  daySection: {
    backgroundColor: Colors.bgCard, borderRadius: 16, padding: 16,
    marginBottom: 16, borderWidth: 1, borderColor: Colors.border,
  },
  daySectionHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10,
  },
  dayBadge: {
    width: 36, height: 36, borderRadius: 10, backgroundColor: `${Colors.primary}15`,
    alignItems: 'center', justifyContent: 'center',
  },
  dayBadgeText: { fontSize: 14, fontWeight: '700' as const, color: Colors.primary },
  dayTitleInput: {
    flex: 1, fontSize: 15, fontWeight: '600' as const, color: Colors.textPrimary,
    backgroundColor: Colors.bgElevated, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8,
  },
  focusInput: {
    fontSize: 13, color: Colors.textSecondary, backgroundColor: Colors.bgElevated,
    borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, marginBottom: 12,
  },
  addExRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  addExBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: Colors.border,
    borderStyle: 'dashed',
  },
  addExText: { fontSize: 13, fontWeight: '600' as const, color: Colors.primary },

  addDayBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 14, borderRadius: 14, borderWidth: 1.5, borderColor: `${Colors.primary}40`,
    borderStyle: 'dashed', marginBottom: 16,
  },
  addDayText: { fontSize: 15, fontWeight: '600' as const, color: Colors.primary },

  saveBottomBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: Colors.primary, paddingVertical: 16, borderRadius: 14, marginBottom: 20,
  },
  saveBottomText: { fontSize: 16, fontWeight: '700' as const, color: Colors.textInverse },
});

const editorStyles = StyleSheet.create({
  card: {
    backgroundColor: Colors.bgElevated, borderRadius: 12, padding: 12, marginBottom: 8,
    borderWidth: 1, borderColor: `${Colors.border}80`,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  indexBadge: {
    width: 22, height: 22, borderRadius: 6, backgroundColor: `${Colors.primary}20`,
    alignItems: 'center', justifyContent: 'center',
  },
  indexText: { fontSize: 11, fontWeight: '700' as const, color: Colors.primary },
  nameInput: {
    flex: 1, fontSize: 14, fontWeight: '600' as const, color: Colors.textPrimary,
    backgroundColor: Colors.bgCard, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6,
  },
  row: { flexDirection: 'row', gap: 8 },
  field: { flex: 1 },
  fieldLabel: { fontSize: 11, color: Colors.textTertiary, marginBottom: 4 },
  fieldInput: {
    fontSize: 13, color: Colors.textPrimary, backgroundColor: Colors.bgCard,
    borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, textAlign: 'center',
  },
  equipScroll: { marginTop: 8 },
  equipChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 8, backgroundColor: Colors.bgCard, marginRight: 6,
    borderWidth: 1, borderColor: 'transparent',
  },
  equipChipActive: { borderColor: Colors.primary, backgroundColor: `${Colors.primary}10` },
  equipText: { fontSize: 11, color: Colors.textTertiary },
  equipTextActive: { color: Colors.primary, fontWeight: '600' as const },
});

const pickerStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: Colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    maxHeight: '70%', paddingHorizontal: 20, paddingBottom: 30,
  },
  handle: {
    width: 36, height: 4, borderRadius: 2, backgroundColor: Colors.border,
    alignSelf: 'center', marginVertical: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '700' as const, color: Colors.textPrimary },
  closeBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.bgCard,
    alignItems: 'center', justifyContent: 'center',
  },
  searchRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: Colors.bgCard,
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 12,
    borderWidth: 1, borderColor: Colors.border,
  },
  searchInput: { flex: 1, fontSize: 14, color: Colors.textPrimary },
  exItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: `${Colors.border}60`,
  },
  exName: { fontSize: 14, fontWeight: '600' as const, color: Colors.textPrimary },
  exCategory: { fontSize: 12, color: Colors.textTertiary, marginTop: 2 },
  emptyText: { fontSize: 14, color: Colors.textTertiary, textAlign: 'center', marginTop: 40 },
});
