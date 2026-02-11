import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Colors } from '@/constants/colors';
import { WorkoutSession } from '@/context/FitnessContext';
import * as Haptics from 'expo-haptics';

interface SessionHistoryCardProps {
  session: WorkoutSession;
  onPress: () => void;
}

export function SessionHistoryCard({ session, onPress }: SessionHistoryCardProps) {
  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  };

  const date = new Date(session.startedAt);
  const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const timeStr = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const durationMin = Math.round(session.duration / 60);
  const scoreColor = getScoreColor(session.overallFormScore);

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.left}>
        <View style={[styles.scoreCircle, { borderColor: scoreColor }]}>
          <Text style={[styles.scoreValue, { color: scoreColor }]}>{session.overallFormScore}</Text>
        </View>
      </View>
      <View style={styles.center}>
        <Text style={styles.exerciseName}>{session.exerciseName}</Text>
        <Text style={styles.meta}>
          {dateStr} at {timeStr}
        </Text>
        <View style={styles.statsRow}>
          <View style={styles.miniStat}>
            <MaterialIcons name="repeat" size={13} color={Colors.textTertiary} />
            <Text style={styles.miniStatText}>{session.totalReps} reps</Text>
          </View>
          <View style={styles.miniStat}>
            <MaterialIcons name="timer" size={13} color={Colors.textTertiary} />
            <Text style={styles.miniStatText}>{durationMin}min</Text>
          </View>
          <View style={styles.miniStat}>
            <MaterialIcons name="compare-arrows" size={13} color={Colors.textTertiary} />
            <Text style={styles.miniStatText}>{session.symmetryScore}%</Text>
          </View>
        </View>
      </View>
      <MaterialIcons name="chevron-right" size={22} color={Colors.textTertiary} />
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
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  left: {
    marginRight: 12,
  },
  scoreCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreValue: {
    fontSize: 17,
    fontWeight: '700' as const,
  },
  center: {
    flex: 1,
  },
  exerciseName: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: Colors.textPrimary,
    marginBottom: 3,
  },
  meta: {
    fontSize: 12,
    color: Colors.textTertiary,
    marginBottom: 6,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  miniStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  miniStatText: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
});
