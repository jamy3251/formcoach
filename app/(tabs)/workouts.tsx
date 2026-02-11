import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Colors } from '@/constants/colors';
import { useFitness } from '@/context/FitnessContext';
import { WorkoutCard } from '@/components/WorkoutCard';

const CATEGORIES = ['전체', '하체', '상체', '전신'];
const CATEGORY_MAP: { [key: string]: string } = {
  '전체': 'All',
  '하체': 'Lower Body',
  '상체': 'Upper Body',
  '전신': 'Full Body',
};

export default function WorkoutsScreen() {
  const insets = useSafeAreaInsets();
  const { exercises, sessions } = useFitness();
  const [selectedCategory, setSelectedCategory] = useState('전체');
  const [search, setSearch] = useState('');
  const webTopInset = Platform.OS === 'web' ? 67 : 0;
  const topPad = Math.max(insets.top, webTopInset);

  const filteredExercises = useMemo(() => {
    return exercises.filter(e => {
      const matchCategory = selectedCategory === '전체' || e.category === CATEGORY_MAP[selectedCategory];
      const matchSearch = e.nameKo.includes(search) || e.name.toLowerCase().includes(search.toLowerCase());
      return matchCategory && matchSearch;
    });
  }, [exercises, selectedCategory, search]);

  const getLastScore = (exerciseId: string): number | undefined => {
    const session = sessions.find(s => s.exerciseId === exerciseId);
    return session?.overallFormScore;
  };

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <Animated.View entering={FadeInDown.duration(400)}>
          <Text style={styles.title}>운동 라이브러리</Text>
          <Text style={styles.subtitle}>AI 폼 코칭을 시작할 운동을 선택하세요</Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(100).duration(400)}>
          <View style={styles.searchBox}>
            <MaterialIcons name="search" size={20} color={Colors.textTertiary} />
            <TextInput
              style={styles.searchInput}
              placeholder="운동 검색..."
              placeholderTextColor={Colors.textTertiary}
              value={search}
              onChangeText={setSearch}
            />
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(200).duration(400)}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.categoryScroll}
            contentContainerStyle={styles.categoryContent}
          >
            {CATEGORIES.map(cat => (
              <Pressable
                key={cat}
                onPress={() => setSelectedCategory(cat)}
                style={[
                  styles.categoryPill,
                  selectedCategory === cat && styles.categoryActive,
                ]}
              >
                <Text style={[
                  styles.categoryText,
                  selectedCategory === cat && styles.categoryTextActive,
                ]}>
                  {cat}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </Animated.View>

        {filteredExercises.map((exercise, i) => (
          <Animated.View key={exercise.id} entering={FadeInDown.delay(300 + i * 80).duration(400)}>
            <WorkoutCard
              exercise={exercise}
              lastScore={getLastScore(exercise.id)}
              onPress={() => router.push({ pathname: '/workout/[id]', params: { id: exercise.id } })}
            />
          </Animated.View>
        ))}

        {filteredExercises.length === 0 && (
          <View style={styles.emptyState}>
            <MaterialIcons name="search-off" size={48} color={Colors.textTertiary} />
            <Text style={styles.emptyText}>운동을 찾을 수 없어요</Text>
          </View>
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
  searchBox: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.bgCard,
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 14,
    borderWidth: 1, borderColor: Colors.border, gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, color: Colors.textPrimary },
  categoryScroll: { marginBottom: 16 },
  categoryContent: { gap: 8 },
  categoryPill: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20,
    backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.border,
  },
  categoryActive: { backgroundColor: `${Colors.primary}20`, borderColor: Colors.primary },
  categoryText: { fontSize: 13, fontWeight: '500' as const, color: Colors.textSecondary },
  categoryTextActive: { color: Colors.primary },
  emptyState: { alignItems: 'center', paddingVertical: 48 },
  emptyText: { fontSize: 15, color: Colors.textTertiary, marginTop: 12 },
});
