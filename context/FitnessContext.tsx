import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface CalibrationData {
  height: number;
  armSpan: number;
  sqautDepthAngle: number;
  shoulderFlexion: number;
  hipFlexion: number;
  calibratedAt: string;
}

export interface ExerciseTemplate {
  id: string;
  name: string;
  category: string;
  targetMuscles: string[];
  iconName: string;
  description: string;
  keyAngles: { joint: string; min: number; max: number; optimal: number }[];
  phases: string[];
  commonErrors: { id: string; label: string; severity: 'warning' | 'danger' }[];
  repDuration: number;
}

export interface RepData {
  repNumber: number;
  formScore: number;
  romPercent: number;
  tempoSeconds: number;
  phase: string;
  errors: string[];
  timestamp: number;
}

export interface WorkoutSession {
  id: string;
  exerciseId: string;
  exerciseName: string;
  startedAt: string;
  completedAt?: string;
  sets: {
    setNumber: number;
    reps: RepData[];
    restSeconds: number;
  }[];
  overallFormScore: number;
  totalReps: number;
  duration: number;
  topErrors: { label: string; count: number }[];
  romTrend: number[];
  symmetryScore: number;
  tempoConsistency: number;
}

export interface UserProfile {
  name: string;
  fitnessLevel: 'beginner' | 'intermediate' | 'advanced';
  goals: string[];
  calibration?: CalibrationData;
  feedbackPreferences: { [errorId: string]: 'useful' | 'not_useful' };
}

interface FitnessContextValue {
  profile: UserProfile | null;
  setProfile: (p: UserProfile) => void;
  sessions: WorkoutSession[];
  addSession: (s: WorkoutSession) => void;
  getSession: (id: string) => WorkoutSession | undefined;
  exercises: ExerciseTemplate[];
  isLoading: boolean;
  streak: number;
  weeklyStats: { totalWorkouts: number; avgFormScore: number; totalReps: number };
}

const FitnessContext = createContext<FitnessContextValue | null>(null);

const EXERCISES: ExerciseTemplate[] = [
  {
    id: 'squat',
    name: 'Barbell Squat',
    category: 'Lower Body',
    targetMuscles: ['Quadriceps', 'Glutes', 'Hamstrings'],
    iconName: 'fitness-center',
    description: 'Compound lower body exercise targeting quads, glutes, and hamstrings.',
    keyAngles: [
      { joint: 'Knee', min: 60, max: 170, optimal: 90 },
      { joint: 'Hip', min: 50, max: 170, optimal: 85 },
      { joint: 'Ankle', min: 65, max: 90, optimal: 75 },
    ],
    phases: ['Standing', 'Descent', 'Bottom', 'Ascent'],
    commonErrors: [
      { id: 'knee_cave', label: 'Knee Valgus (Cave-in)', severity: 'danger' },
      { id: 'forward_lean', label: 'Excessive Forward Lean', severity: 'warning' },
      { id: 'shallow_depth', label: 'Insufficient Depth', severity: 'warning' },
      { id: 'heel_rise', label: 'Heel Rising Off Ground', severity: 'danger' },
    ],
    repDuration: 4,
  },
  {
    id: 'deadlift',
    name: 'Deadlift',
    category: 'Full Body',
    targetMuscles: ['Back', 'Glutes', 'Hamstrings', 'Core'],
    iconName: 'fitness-center',
    description: 'Full body compound lift focusing on posterior chain development.',
    keyAngles: [
      { joint: 'Hip', min: 40, max: 170, optimal: 80 },
      { joint: 'Knee', min: 60, max: 170, optimal: 120 },
      { joint: 'Spine', min: 160, max: 180, optimal: 175 },
    ],
    phases: ['Setup', 'Pull', 'Lockout', 'Descent'],
    commonErrors: [
      { id: 'rounded_back', label: 'Rounded Lower Back', severity: 'danger' },
      { id: 'bar_drift', label: 'Bar Drifting Forward', severity: 'warning' },
      { id: 'lockout_hyper', label: 'Hyperextension at Lockout', severity: 'danger' },
      { id: 'hips_rise_fast', label: 'Hips Rising Too Fast', severity: 'warning' },
    ],
    repDuration: 5,
  },
  {
    id: 'bench_press',
    name: 'Bench Press',
    category: 'Upper Body',
    targetMuscles: ['Chest', 'Shoulders', 'Triceps'],
    iconName: 'fitness-center',
    description: 'Upper body pressing movement for chest, shoulder and tricep development.',
    keyAngles: [
      { joint: 'Elbow', min: 70, max: 170, optimal: 90 },
      { joint: 'Shoulder', min: 40, max: 90, optimal: 75 },
    ],
    phases: ['Unrack', 'Descent', 'Bottom', 'Press'],
    commonErrors: [
      { id: 'elbow_flare', label: 'Excessive Elbow Flare', severity: 'warning' },
      { id: 'butt_lift', label: 'Hips Lifting Off Bench', severity: 'warning' },
      { id: 'uneven_press', label: 'Asymmetric Press Path', severity: 'danger' },
    ],
    repDuration: 3,
  },
  {
    id: 'overhead_press',
    name: 'Overhead Press',
    category: 'Upper Body',
    targetMuscles: ['Shoulders', 'Triceps', 'Core'],
    iconName: 'fitness-center',
    description: 'Vertical pressing movement building shoulder strength and stability.',
    keyAngles: [
      { joint: 'Shoulder', min: 0, max: 180, optimal: 170 },
      { joint: 'Elbow', min: 70, max: 175, optimal: 170 },
      { joint: 'Spine', min: 165, max: 180, optimal: 178 },
    ],
    phases: ['Rack', 'Press', 'Lockout', 'Lower'],
    commonErrors: [
      { id: 'back_arch', label: 'Excessive Back Arch', severity: 'danger' },
      { id: 'incomplete_lockout', label: 'Incomplete Lockout', severity: 'warning' },
      { id: 'bar_forward', label: 'Bar Path Too Forward', severity: 'warning' },
    ],
    repDuration: 3,
  },
  {
    id: 'lunge',
    name: 'Walking Lunge',
    category: 'Lower Body',
    targetMuscles: ['Quadriceps', 'Glutes', 'Hamstrings'],
    iconName: 'directions-walk',
    description: 'Unilateral lower body movement for balance and strength.',
    keyAngles: [
      { joint: 'Front Knee', min: 80, max: 170, optimal: 90 },
      { joint: 'Rear Knee', min: 80, max: 170, optimal: 90 },
      { joint: 'Torso', min: 170, max: 180, optimal: 178 },
    ],
    phases: ['Step', 'Descent', 'Bottom', 'Drive'],
    commonErrors: [
      { id: 'knee_over_toe', label: 'Knee Past Toes Excessively', severity: 'warning' },
      { id: 'torso_lean', label: 'Excessive Torso Lean', severity: 'warning' },
      { id: 'wobble', label: 'Lateral Instability', severity: 'danger' },
    ],
    repDuration: 3,
  },
  {
    id: 'pullup',
    name: 'Pull-up',
    category: 'Upper Body',
    targetMuscles: ['Lats', 'Biceps', 'Rear Delts'],
    iconName: 'fitness-center',
    description: 'Vertical pulling exercise for upper back and arm development.',
    keyAngles: [
      { joint: 'Elbow', min: 30, max: 170, optimal: 40 },
      { joint: 'Shoulder', min: 0, max: 180, optimal: 30 },
    ],
    phases: ['Hang', 'Pull', 'Peak', 'Lower'],
    commonErrors: [
      { id: 'kipping', label: 'Excessive Kipping/Swinging', severity: 'warning' },
      { id: 'partial_rom', label: 'Partial Range of Motion', severity: 'warning' },
      { id: 'chin_jut', label: 'Chin Jutting Forward', severity: 'warning' },
    ],
    repDuration: 4,
  },
];

export function FitnessProvider({ children }: { children: ReactNode }) {
  const [profile, setProfileState] = useState<UserProfile | null>(null);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [profileStr, sessionsStr] = await Promise.all([
        AsyncStorage.getItem('fc_profile'),
        AsyncStorage.getItem('fc_sessions'),
      ]);
      if (profileStr) setProfileState(JSON.parse(profileStr));
      if (sessionsStr) setSessions(JSON.parse(sessionsStr));
    } catch (e) {
      console.error('Failed to load data:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const setProfile = useCallback(async (p: UserProfile) => {
    setProfileState(p);
    await AsyncStorage.setItem('fc_profile', JSON.stringify(p));
  }, []);

  const addSession = useCallback(async (s: WorkoutSession) => {
    setSessions(prev => {
      const updated = [s, ...prev];
      AsyncStorage.setItem('fc_sessions', JSON.stringify(updated));
      return updated;
    });
  }, []);

  const getSession = useCallback((id: string) => {
    return sessions.find(s => s.id === id);
  }, [sessions]);

  const streak = useMemo(() => {
    if (sessions.length === 0) return 0;
    let count = 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let i = 0; i < 30; i++) {
      const day = new Date(today);
      day.setDate(day.getDate() - i);
      const dayStr = day.toISOString().split('T')[0];
      const hasSession = sessions.some(s => s.startedAt.startsWith(dayStr));
      if (hasSession) count++;
      else if (i > 0) break;
    }
    return count;
  }, [sessions]);

  const weeklyStats = useMemo(() => {
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weeklySessions = sessions.filter(s => new Date(s.startedAt) >= weekAgo);
    return {
      totalWorkouts: weeklySessions.length,
      avgFormScore: weeklySessions.length > 0
        ? Math.round(weeklySessions.reduce((a, s) => a + s.overallFormScore, 0) / weeklySessions.length)
        : 0,
      totalReps: weeklySessions.reduce((a, s) => a + s.totalReps, 0),
    };
  }, [sessions]);

  const value = useMemo(() => ({
    profile,
    setProfile,
    sessions,
    addSession,
    getSession,
    exercises: EXERCISES,
    isLoading,
    streak,
    weeklyStats,
  }), [profile, setProfile, sessions, addSession, getSession, isLoading, streak, weeklyStats]);

  return (
    <FitnessContext.Provider value={value}>
      {children}
    </FitnessContext.Provider>
  );
}

export function useFitness() {
  const ctx = useContext(FitnessContext);
  if (!ctx) throw new Error('useFitness must be used within FitnessProvider');
  return ctx;
}
