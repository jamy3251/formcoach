import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Colors } from '@/constants/colors';
import { ExerciseTemplate } from '@/context/FitnessContext';
import * as Haptics from 'expo-haptics';

interface WorkoutCardProps {
  exercise: ExerciseTemplate;
  onPress: () => void;
  lastScore?: number;
  compact?: boolean;
}

export function WorkoutCard({ exercise, onPress, lastScore, compact }: WorkoutCardProps) {
  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  };

  const categoryColor = exercise.category === 'Lower Body'
    ? Colors.primary
    : exercise.category === 'Upper Body'
      ? Colors.accent
      : Colors.info;

  if (compact) {
    return (
      <Pressable
        onPress={handlePress}
        style={({ pressed }) => [
          styles.compactCard,
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.iconCircle, { backgroundColor: `${categoryColor}15` }]}>
          <MaterialIcons
            name={exercise.iconName as any}
            size={20}
            color={categoryColor}
          />
        </View>
        <View style={styles.compactInfo}>
          <Text style={styles.compactName} numberOfLines={1}>{exercise.name}</Text>
          <Text style={styles.compactCategory}>{exercise.category}</Text>
        </View>
        {lastScore !== undefined && (
          <View style={[styles.scoreBadge, { backgroundColor: getScoreColor(lastScore) + '20' }]}>
            <Text style={[styles.scoreText, { color: getScoreColor(lastScore) }]}>{lastScore}</Text>
          </View>
        )}
        <MaterialIcons name="chevron-right" size={20} color={Colors.textTertiary} />
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.card,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.cardHeader}>
        <View style={[styles.iconCircleLg, { backgroundColor: `${categoryColor}15` }]}>
          <MaterialIcons
            name={exercise.iconName as any}
            size={28}
            color={categoryColor}
          />
        </View>
        <View style={styles.headerInfo}>
          <Text style={styles.exerciseName}>{exercise.name}</Text>
          <View style={styles.muscleRow}>
            {exercise.targetMuscles.slice(0, 3).map((m, i) => (
              <View key={i} style={styles.musclePill}>
                <Text style={styles.muscleText}>{m}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
      <View style={styles.cardFooter}>
        <View style={styles.footerStat}>
          <Text style={styles.footerLabel}>Phases</Text>
          <Text style={styles.footerValue}>{exercise.phases.length}</Text>
        </View>
        <View style={styles.footerStat}>
          <Text style={styles.footerLabel}>Checks</Text>
          <Text style={styles.footerValue}>{exercise.commonErrors.length}</Text>
        </View>
        {lastScore !== undefined && (
          <View style={styles.footerStat}>
            <Text style={styles.footerLabel}>Last Score</Text>
            <Text style={[styles.footerValue, { color: getScoreColor(lastScore) }]}>
              {lastScore}%
            </Text>
          </View>
        )}
        <MaterialIcons name="arrow-forward" size={20} color={Colors.primary} />
      </View>
    </Pressable>
  );
}

function getScoreColor(score: number): string {
  if (score >= 85) return Colors.formGood;
  if (score >= 65) return Colors.formWarning;
  return Colors.formDanger;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.bgCard,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  iconCircleLg: {
    width: 52,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerInfo: {
    flex: 1,
    marginLeft: 12,
  },
  exerciseName: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  muscleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  musclePill: {
    backgroundColor: Colors.bgElevated,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  muscleText: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontWeight: '500' as const,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  footerStat: {
    flex: 1,
  },
  footerLabel: {
    fontSize: 11,
    color: Colors.textTertiary,
    marginBottom: 2,
  },
  footerValue: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
  },
  compactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactInfo: {
    flex: 1,
    marginLeft: 10,
  },
  compactName: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
  },
  compactCategory: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  scoreBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginRight: 6,
  },
  scoreText: {
    fontSize: 14,
    fontWeight: '700' as const,
  },
});
