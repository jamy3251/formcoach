import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { sanitizeName, validateNumber, filterAllowedValues } from '@/utils/validate';

export interface CalibrationData {
  height: number;
  armSpan: number;
  squatDepthAngle: number;
  shoulderFlexion: number;
  hipFlexion: number;
  targetSquatROM: number;
  cameraDistance: number;
  /** 어깨 너비 (정규화 좌표 기준 0~1) — 체형 스케일 보정에 사용 */
  shoulderWidth: number;
  /** 상하체 비율 (0~100) */
  bodyRatio: number;
  calibratedAt: string;
  skippedSteps?: number[];
  detectionQuality?: 'full' | 'partial';
  /** 캘리브레이션 프레임별 평균 신뢰도 (0~1) */
  avgConfidence?: number;
}

export interface KeypointFrame {
  timestamp: number;
  keypoints: { name: string; x: number; y: number; score: number }[];
}

export interface ReferenceVideo {
  id: string;
  exerciseId: string;
  exerciseName: string;
  videoUri: string;
  createdAt: string;
  duration: number;
  keypointFrames: KeypointFrame[];
  processingStatus: 'processing' | 'ready' | 'failed';
  processingProgress: number;
  frameCount: number;
  isDefault: boolean;
}

export interface MuscleActivation {
  muscle: string;
  estimatedLoad: number;
}

export interface ExerciseTemplate {
  id: string;
  name: string;
  nameKo: string;
  category: string;
  categoryKo: string;
  targetMuscles: string[];
  muscleActivationMap: MuscleActivation[];
  iconName: string;
  description: string;
  keyAngles: { joint: string; min: number; max: number; optimal: number }[];
  phases: string[];
  commonErrors: { id: string; label: string; severity: 'warning' | 'danger'; cueKo: string }[];
  repDuration: number;
  demoSeconds: number;
}

export interface RepData {
  repNumber: number;
  formScore: number;
  romPercent: number;
  tempoSeconds: number;
  phase: string;
  errors: string[];
  timestamp: number;
  muscleLoad: MuscleActivation[];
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
  topImprovement: string;
  nextMission: string;
  avgMuscleActivation: MuscleActivation[];
}

export interface VideoAnalysisError {
  timestamp: number;
  label: string;
  severity: 'warning' | 'danger';
  description: string;
}

export interface VideoAnalysis {
  id: string;
  exerciseId?: string;
  exerciseName: string;
  videoUri: string;
  thumbnailUri?: string;
  analyzedAt: string;
  duration: number;
  overallFormScore: number;
  detectedReps: number;
  errors: VideoAnalysisError[];
  insights: string[];
  muscleActivation: MuscleActivation[];
  romEstimate: number;
  symmetryScore: number;
  tempoAnalysis: { avgTempo: number; consistency: number };
  improvements: string[];
  status: 'analyzing' | 'complete' | 'failed';
  analysisProgress: number;
}

export interface ProgramExercise {
  name: string;
  nameKo: string;
  sets: string;
  reps: string;
  rest: string;
  note?: string;
  equipmentType: 'machine' | 'barbell' | 'dumbbell' | 'cable' | 'bodyweight' | 'cardio';
}

export interface ProgramDay {
  dayLabel: string;
  title: string;
  focus: string;
  exercises: ProgramExercise[];
}

export interface WorkoutProgram {
  id: string;
  name: string;
  nameKo: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  levelKo: string;
  splitType: number;
  description: string;
  daysPerWeek: string;
  tip?: string;
  days: ProgramDay[];
  machinePercent: number;
}

export interface ActiveProgram {
  programId: string;
  startedAt: string;
  currentWeek: number;
  completedDays: string[];
}

export interface UserProfile {
  name: string;
  fitnessLevel: 'beginner' | 'intermediate' | 'advanced';
  goals: string[];
  concerns: string[];
  calibration?: CalibrationData;
  feedbackPreferences: { [errorId: string]: 'useful' | 'not_useful' };
  onboardingComplete: boolean;
  sleepQuality?: number;
  fatigueLevel?: number;
}

interface FitnessContextValue {
  profile: UserProfile | null;
  setProfile: (p: UserProfile) => void;
  sessions: WorkoutSession[];
  addSession: (s: WorkoutSession) => void;
  getSession: (id: string) => WorkoutSession | undefined;
  exercises: ExerciseTemplate[];
  programs: WorkoutProgram[];
  activeProgram: ActiveProgram | null;
  setActiveProgram: (p: ActiveProgram | null) => void;
  completeDay: (dayLabel: string) => void;
  addCustomProgram: (p: WorkoutProgram) => void;
  deleteCustomProgram: (id: string) => void;
  isLoading: boolean;
  streak: number;
  weeklyStats: { totalWorkouts: number; avgFormScore: number; totalReps: number; romChange: number; symmetryChange: number };
  hasOnboarded: boolean;
  videoAnalyses: VideoAnalysis[];
  addVideoAnalysis: (a: VideoAnalysis) => void;
  updateVideoAnalysis: (id: string, updates: Partial<VideoAnalysis>) => void;
  getVideoAnalysis: (id: string) => VideoAnalysis | undefined;
  referenceVideos: ReferenceVideo[];
  addReferenceVideo: (r: ReferenceVideo) => void;
  updateReferenceVideo: (id: string, updates: Partial<ReferenceVideo>) => void;
  deleteReferenceVideo: (id: string) => void;
  getDefaultReferenceForExercise: (exerciseId: string) => ReferenceVideo | undefined;
  setDefaultReference: (exerciseId: string, referenceId: string) => void;
}

const FitnessContext = createContext<FitnessContextValue | null>(null);

import { PROGRAMS } from '@/constants/programs';

const STORAGE_KEYS = {
  profile: '@formcoach/profile',
  sessions: '@formcoach/sessions',
  analyses: '@formcoach/analyses',
  activeProgram: '@formcoach/activeProgram',
  customPrograms: '@formcoach/customPrograms',
  referenceVideos: '@formcoach/referenceVideos',
} as const;

const ALLOWED_GOALS = ['hypertrophy', 'diet', 'posture', 'rehab'] as const;
const ALLOWED_CONCERNS = ['knee', 'back', 'shoulder', 'none'] as const;
const ALLOWED_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;

const EXERCISES: ExerciseTemplate[] = [
  {
    id: 'squat',
    name: 'Barbell Squat',
    nameKo: '바벨 스쿼트',
    category: 'Lower Body',
    categoryKo: '하체',
    targetMuscles: ['대퇴사두근', '둔근', '햄스트링'],
    muscleActivationMap: [
      { muscle: '대퇴사두근', estimatedLoad: 85 },
      { muscle: '둔근', estimatedLoad: 75 },
      { muscle: '햄스트링', estimatedLoad: 55 },
      { muscle: '코어', estimatedLoad: 40 },
      { muscle: '종아리', estimatedLoad: 25 },
    ],
    iconName: 'fitness-center',
    description: '하체 복합 운동. 대퇴사두근, 둔근, 햄스트링을 주로 자극합니다.',
    keyAngles: [
      { joint: '무릎', min: 60, max: 170, optimal: 90 },
      { joint: '골반', min: 50, max: 170, optimal: 85 },
      { joint: '발목', min: 65, max: 90, optimal: 75 },
    ],
    phases: ['직립', '하강', '최저점', '상승'],
    commonErrors: [
      { id: 'knee_cave', label: '무릎 내측 붕괴', severity: 'danger', cueKo: '무릎이 안쪽으로 들어가요. 발바닥 3점 지지하세요.' },
      { id: 'forward_lean', label: '과도한 전방 기울기', severity: 'warning', cueKo: '상체가 너무 앞으로 기울어요. 가슴을 펴세요.' },
      { id: 'shallow_depth', label: '깊이 부족', severity: 'warning', cueKo: '더 깊이 앉아보세요. 대퇴가 수평이 될 때까지.' },
      { id: 'heel_rise', label: '발뒤꿈치 들림', severity: 'danger', cueKo: '발뒤꿈치가 뜨고 있어요. 발 전체를 바닥에 붙이세요.' },
    ],
    repDuration: 4,
    demoSeconds: 15,
  },
  {
    id: 'deadlift',
    name: 'Deadlift',
    nameKo: '데드리프트',
    category: 'Full Body',
    categoryKo: '전신',
    targetMuscles: ['등', '둔근', '햄스트링', '코어'],
    muscleActivationMap: [
      { muscle: '척추기립근', estimatedLoad: 90 },
      { muscle: '둔근', estimatedLoad: 80 },
      { muscle: '햄스트링', estimatedLoad: 70 },
      { muscle: '코어', estimatedLoad: 65 },
      { muscle: '전완근', estimatedLoad: 45 },
    ],
    iconName: 'fitness-center',
    description: '후방 사슬 발달에 집중하는 전신 복합 리프트.',
    keyAngles: [
      { joint: '골반', min: 40, max: 170, optimal: 80 },
      { joint: '무릎', min: 60, max: 170, optimal: 120 },
      { joint: '척추', min: 160, max: 180, optimal: 175 },
    ],
    phases: ['셋업', '풀', '락아웃', '하강'],
    commonErrors: [
      { id: 'rounded_back', label: '허리 굽힘', severity: 'danger', cueKo: '잠깐 멈춰요. 허리 중립부터 다시 잡으세요.' },
      { id: 'bar_drift', label: '바벨 전방 이탈', severity: 'warning', cueKo: '바가 몸에서 멀어지고 있어요. 정강이에 가깝게.' },
      { id: 'lockout_hyper', label: '락아웃 과신전', severity: 'danger', cueKo: '락아웃에서 과도하게 젖히고 있어요. 골반 중립!' },
      { id: 'hips_rise_fast', label: '엉덩이 빠른 상승', severity: 'warning', cueKo: '엉덩이가 먼저 올라가요. 상체와 함께 올리세요.' },
    ],
    repDuration: 5,
    demoSeconds: 15,
  },
  {
    id: 'bench_press',
    name: 'Bench Press',
    nameKo: '벤치프레스',
    category: 'Upper Body',
    categoryKo: '상체',
    targetMuscles: ['가슴', '어깨', '삼두근'],
    muscleActivationMap: [
      { muscle: '대흉근', estimatedLoad: 90 },
      { muscle: '전면삼각근', estimatedLoad: 65 },
      { muscle: '삼두근', estimatedLoad: 60 },
      { muscle: '코어', estimatedLoad: 30 },
    ],
    iconName: 'fitness-center',
    description: '가슴, 어깨, 삼두근을 발달시키는 상체 프레스 운동.',
    keyAngles: [
      { joint: '팔꿈치', min: 70, max: 170, optimal: 90 },
      { joint: '어깨', min: 40, max: 90, optimal: 75 },
    ],
    phases: ['언랙', '하강', '최저점', '프레스'],
    commonErrors: [
      { id: 'elbow_flare', label: '팔꿈치 벌어짐', severity: 'warning', cueKo: '팔꿈치가 너무 벌어져요. 45도 각도로 유지하세요.' },
      { id: 'butt_lift', label: '엉덩이 벤치 이탈', severity: 'warning', cueKo: '엉덩이가 벤치에서 떨어지고 있어요.' },
      { id: 'uneven_press', label: '비대칭 프레스', severity: 'danger', cueKo: '한쪽이 먼저 올라가요. 균등하게 밀어주세요.' },
    ],
    repDuration: 3,
    demoSeconds: 12,
  },
  {
    id: 'overhead_press',
    name: 'Overhead Press',
    nameKo: '오버헤드 프레스',
    category: 'Upper Body',
    categoryKo: '상체',
    targetMuscles: ['어깨', '삼두근', '코어'],
    muscleActivationMap: [
      { muscle: '삼각근', estimatedLoad: 90 },
      { muscle: '삼두근', estimatedLoad: 60 },
      { muscle: '코어', estimatedLoad: 50 },
      { muscle: '승모근', estimatedLoad: 40 },
    ],
    iconName: 'fitness-center',
    description: '어깨 근력과 안정성을 키우는 수직 프레스 운동.',
    keyAngles: [
      { joint: '어깨', min: 0, max: 180, optimal: 170 },
      { joint: '팔꿈치', min: 70, max: 175, optimal: 170 },
      { joint: '척추', min: 165, max: 180, optimal: 178 },
    ],
    phases: ['랙', '프레스', '락아웃', '하강'],
    commonErrors: [
      { id: 'back_arch', label: '과도한 허리 아치', severity: 'danger', cueKo: '허리가 과도하게 꺾이고 있어요. 코어를 조이세요.' },
      { id: 'incomplete_lockout', label: '불완전 락아웃', severity: 'warning', cueKo: '팔을 끝까지 펴주세요.' },
      { id: 'bar_forward', label: '바벨 전방 경로', severity: 'warning', cueKo: '바가 앞으로 나가고 있어요. 머리 바로 위로.' },
    ],
    repDuration: 3,
    demoSeconds: 12,
  },
  {
    id: 'lunge',
    name: 'Walking Lunge',
    nameKo: '워킹 런지',
    category: 'Lower Body',
    categoryKo: '하체',
    targetMuscles: ['대퇴사두근', '둔근', '햄스트링'],
    muscleActivationMap: [
      { muscle: '대퇴사두근', estimatedLoad: 80 },
      { muscle: '둔근', estimatedLoad: 75 },
      { muscle: '햄스트링', estimatedLoad: 50 },
      { muscle: '코어', estimatedLoad: 45 },
    ],
    iconName: 'directions-walk',
    description: '균형감과 근력을 위한 단측 하체 운동.',
    keyAngles: [
      { joint: '앞 무릎', min: 80, max: 170, optimal: 90 },
      { joint: '뒤 무릎', min: 80, max: 170, optimal: 90 },
      { joint: '상체', min: 170, max: 180, optimal: 178 },
    ],
    phases: ['스텝', '하강', '최저점', '드라이브'],
    commonErrors: [
      { id: 'knee_over_toe', label: '무릎 과도 전진', severity: 'warning', cueKo: '무릎이 발끝을 너무 넘어가요.' },
      { id: 'torso_lean', label: '상체 기울기', severity: 'warning', cueKo: '상체를 세우세요. 시선은 정면으로.' },
      { id: 'wobble', label: '좌우 흔들림', severity: 'danger', cueKo: '균형이 흔들리고 있어요. 코어에 힘을 주세요.' },
    ],
    repDuration: 3,
    demoSeconds: 12,
  },
  {
    id: 'pullup',
    name: 'Pull-up',
    nameKo: '풀업',
    category: 'Upper Body',
    categoryKo: '상체',
    targetMuscles: ['광배근', '이두근', '후면삼각근'],
    muscleActivationMap: [
      { muscle: '광배근', estimatedLoad: 90 },
      { muscle: '이두근', estimatedLoad: 65 },
      { muscle: '후면삼각근', estimatedLoad: 50 },
      { muscle: '전완근', estimatedLoad: 55 },
    ],
    iconName: 'fitness-center',
    description: '등 상부와 팔 발달을 위한 수직 당기기 운동.',
    keyAngles: [
      { joint: '팔꿈치', min: 30, max: 170, optimal: 40 },
      { joint: '어깨', min: 0, max: 180, optimal: 30 },
    ],
    phases: ['매달리기', '풀', '정점', '하강'],
    commonErrors: [
      { id: 'kipping', label: '과도한 반동', severity: 'warning', cueKo: '반동을 줄이세요. 등 근육으로 당기세요.' },
      { id: 'partial_rom', label: '불완전 가동범위', severity: 'warning', cueKo: '턱이 바 위로 올라올 때까지 당기세요.' },
      { id: 'chin_jut', label: '턱 내밀기', severity: 'warning', cueKo: '턱을 당기세요. 목에 힘이 들어가요.' },
    ],
    repDuration: 4,
    demoSeconds: 12,
  },
];

export function FitnessProvider({ children }: { children: ReactNode }) {
  const [profile, setProfileState] = useState<UserProfile | null>(null);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [videoAnalyses, setVideoAnalyses] = useState<VideoAnalysis[]>([]);
  const [activeProgram, setActiveProgramState] = useState<ActiveProgram | null>(null);
  const [customPrograms, setCustomPrograms] = useState<WorkoutProgram[]>([]);
  const [referenceVideos, setReferenceVideos] = useState<ReferenceVideo[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [profileStr, sessionsStr, analysesStr, programStr, customProgramsStr, refVideosStr] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.profile),
        AsyncStorage.getItem(STORAGE_KEYS.sessions),
        AsyncStorage.getItem(STORAGE_KEYS.analyses),
        AsyncStorage.getItem(STORAGE_KEYS.activeProgram),
        AsyncStorage.getItem(STORAGE_KEYS.customPrograms),
        AsyncStorage.getItem(STORAGE_KEYS.referenceVideos),
      ]);
      if (profileStr) setProfileState(JSON.parse(profileStr));
      if (sessionsStr) setSessions(JSON.parse(sessionsStr));
      if (analysesStr) setVideoAnalyses(JSON.parse(analysesStr));
      if (programStr) setActiveProgramState(JSON.parse(programStr));
      if (customProgramsStr) setCustomPrograms(JSON.parse(customProgramsStr));
      if (refVideosStr) setReferenceVideos(JSON.parse(refVideosStr));
    } catch (e) {
      if (__DEV__) console.error('Failed to load data:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const setProfile = useCallback(async (p: UserProfile) => {
    try {
      const validated: UserProfile = {
        ...p,
        name: sanitizeName(p.name || ''),
        fitnessLevel: ALLOWED_LEVELS.includes(p.fitnessLevel) ? p.fitnessLevel : 'beginner',
        goals: filterAllowedValues(p.goals, [...ALLOWED_GOALS]),
        concerns: filterAllowedValues(p.concerns, [...ALLOWED_CONCERNS]),
      };
      setProfileState(validated);
      await AsyncStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(validated));
    } catch (e) {
      if (__DEV__) console.error('Failed to save profile:', e);
    }
  }, []);

  const addSession = useCallback(async (s: WorkoutSession) => {
    try {
      setSessions(prev => {
        const updated = [s, ...prev];
        AsyncStorage.setItem(STORAGE_KEYS.sessions, JSON.stringify(updated)).catch(e => {
          if (__DEV__) console.error('Failed to save sessions:', e);
        });
        return updated;
      });
    } catch (e) {
      if (__DEV__) console.error('Failed to add session:', e);
    }
  }, []);

  const getSession = useCallback((id: string) => {
    return sessions.find(s => s.id === id);
  }, [sessions]);

  const addVideoAnalysis = useCallback(async (a: VideoAnalysis) => {
    try {
      setVideoAnalyses(prev => {
        const updated = [a, ...prev];
        AsyncStorage.setItem(STORAGE_KEYS.analyses, JSON.stringify(updated)).catch(e => {
          if (__DEV__) console.error('Failed to save analyses:', e);
        });
        return updated;
      });
    } catch (e) {
      if (__DEV__) console.error('Failed to add analysis:', e);
    }
  }, []);

  const updateVideoAnalysis = useCallback(async (id: string, updates: Partial<VideoAnalysis>) => {
    try {
      setVideoAnalyses(prev => {
        const updated = prev.map(a => a.id === id ? { ...a, ...updates } : a);
        AsyncStorage.setItem(STORAGE_KEYS.analyses, JSON.stringify(updated)).catch(e => {
          if (__DEV__) console.error('Failed to save analyses:', e);
        });
        return updated;
      });
    } catch (e) {
      if (__DEV__) console.error('Failed to update analysis:', e);
    }
  }, []);

  const getVideoAnalysis = useCallback((id: string) => {
    return videoAnalyses.find(a => a.id === id);
  }, [videoAnalyses]);

  const addReferenceVideo = useCallback(async (r: ReferenceVideo) => {
    try {
      setReferenceVideos(prev => {
        const updated = [r, ...prev];
        AsyncStorage.setItem(STORAGE_KEYS.referenceVideos, JSON.stringify(updated)).catch(e => {
          if (__DEV__) console.error('Failed to save reference videos:', e);
        });
        return updated;
      });
    } catch (e) {
      if (__DEV__) console.error('Failed to add reference video:', e);
    }
  }, []);

  const updateReferenceVideo = useCallback(async (id: string, updates: Partial<ReferenceVideo>) => {
    try {
      setReferenceVideos(prev => {
        const updated = prev.map(r => r.id === id ? { ...r, ...updates } : r);
        AsyncStorage.setItem(STORAGE_KEYS.referenceVideos, JSON.stringify(updated)).catch(e => {
          if (__DEV__) console.error('Failed to save reference videos:', e);
        });
        return updated;
      });
    } catch (e) {
      if (__DEV__) console.error('Failed to update reference video:', e);
    }
  }, []);

  const deleteReferenceVideo = useCallback(async (id: string) => {
    try {
      setReferenceVideos(prev => {
        const updated = prev.filter(r => r.id !== id);
        AsyncStorage.setItem(STORAGE_KEYS.referenceVideos, JSON.stringify(updated)).catch(e => {
          if (__DEV__) console.error('Failed to save reference videos:', e);
        });
        return updated;
      });
    } catch (e) {
      if (__DEV__) console.error('Failed to delete reference video:', e);
    }
  }, []);

  const getDefaultReferenceForExercise = useCallback((exerciseId: string) => {
    return referenceVideos.find(r => r.exerciseId === exerciseId && r.isDefault && r.processingStatus === 'ready');
  }, [referenceVideos]);

  const setDefaultReference = useCallback(async (exerciseId: string, referenceId: string) => {
    try {
      setReferenceVideos(prev => {
        const updated = prev.map(r => ({
          ...r,
          isDefault: r.exerciseId === exerciseId ? r.id === referenceId : r.isDefault,
        }));
        AsyncStorage.setItem(STORAGE_KEYS.referenceVideos, JSON.stringify(updated)).catch(e => {
          if (__DEV__) console.error('Failed to save reference videos:', e);
        });
        return updated;
      });
    } catch (e) {
      if (__DEV__) console.error('Failed to set default reference:', e);
    }
  }, []);

  const addCustomProgram = useCallback(async (p: WorkoutProgram) => {
    try {
      setCustomPrograms(prev => {
        const updated = [...prev, p];
        AsyncStorage.setItem(STORAGE_KEYS.customPrograms, JSON.stringify(updated)).catch(e => {
          if (__DEV__) console.error('Failed to save custom programs:', e);
        });
        return updated;
      });
    } catch (e) {
      if (__DEV__) console.error('Failed to add custom program:', e);
    }
  }, []);

  const deleteCustomProgram = useCallback(async (id: string) => {
    try {
      setCustomPrograms(prev => {
        const updated = prev.filter(p => p.id !== id);
        AsyncStorage.setItem(STORAGE_KEYS.customPrograms, JSON.stringify(updated)).catch(e => {
          if (__DEV__) console.error('Failed to save custom programs:', e);
        });
        return updated;
      });
    } catch (e) {
      if (__DEV__) console.error('Failed to delete custom program:', e);
    }
  }, []);

  const allPrograms = useMemo(() => [...PROGRAMS, ...customPrograms], [customPrograms]);

  const setActiveProgram = useCallback(async (p: ActiveProgram | null) => {
    try {
      setActiveProgramState(p);
      if (p) {
        await AsyncStorage.setItem(STORAGE_KEYS.activeProgram, JSON.stringify(p));
      } else {
        await AsyncStorage.removeItem(STORAGE_KEYS.activeProgram);
      }
    } catch (e) {
      if (__DEV__) console.error('Failed to save active program:', e);
    }
  }, []);

  const completeDay = useCallback(async (dayLabel: string) => {
    try {
      setActiveProgramState(prev => {
        if (!prev) return prev;
        const key = `${prev.currentWeek}_${dayLabel}`;
        if (prev.completedDays.includes(key)) return prev;
        const updated = { ...prev, completedDays: [...prev.completedDays, key] };
        AsyncStorage.setItem(STORAGE_KEYS.activeProgram, JSON.stringify(updated)).catch(e => {
          if (__DEV__) console.error('Failed to save completed day:', e);
        });
        return updated;
      });
    } catch (e) {
      if (__DEV__) console.error('Failed to complete day:', e);
    }
  }, []);

  const hasOnboarded = useMemo(() => {
    return profile?.onboardingComplete === true;
  }, [profile]);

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

    const twoWeeksAgo = new Date();
    twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
    const prevWeekSessions = sessions.filter(s => {
      const d = new Date(s.startedAt);
      return d >= twoWeeksAgo && d < weekAgo;
    });

    const avgRom = weeklySessions.length > 0
      ? weeklySessions.reduce((a, s) => {
          const roms = s.romTrend;
          return a + (roms.length > 0 ? roms.reduce((x, y) => x + y, 0) / roms.length : 0);
        }, 0) / weeklySessions.length
      : 0;
    const prevAvgRom = prevWeekSessions.length > 0
      ? prevWeekSessions.reduce((a, s) => {
          const roms = s.romTrend;
          return a + (roms.length > 0 ? roms.reduce((x, y) => x + y, 0) / roms.length : 0);
        }, 0) / prevWeekSessions.length
      : 0;

    const avgSym = weeklySessions.length > 0
      ? weeklySessions.reduce((a, s) => a + s.symmetryScore, 0) / weeklySessions.length
      : 0;
    const prevAvgSym = prevWeekSessions.length > 0
      ? prevWeekSessions.reduce((a, s) => a + s.symmetryScore, 0) / prevWeekSessions.length
      : 0;

    return {
      totalWorkouts: weeklySessions.length,
      avgFormScore: weeklySessions.length > 0
        ? Math.round(weeklySessions.reduce((a, s) => a + s.overallFormScore, 0) / weeklySessions.length)
        : 0,
      totalReps: weeklySessions.reduce((a, s) => a + s.totalReps, 0),
      romChange: Math.round(avgRom - prevAvgRom),
      symmetryChange: Math.round(avgSym - prevAvgSym),
    };
  }, [sessions]);

  const value = useMemo(() => ({
    profile,
    setProfile,
    sessions,
    addSession,
    getSession,
    exercises: EXERCISES,
    programs: allPrograms,
    activeProgram,
    setActiveProgram,
    completeDay,
    addCustomProgram,
    deleteCustomProgram,
    isLoading,
    streak,
    weeklyStats,
    hasOnboarded,
    videoAnalyses,
    addVideoAnalysis,
    updateVideoAnalysis,
    getVideoAnalysis,
    referenceVideos,
    addReferenceVideo,
    updateReferenceVideo,
    deleteReferenceVideo,
    getDefaultReferenceForExercise,
    setDefaultReference,
  }), [profile, setProfile, sessions, addSession, getSession, isLoading, streak, weeklyStats, hasOnboarded, videoAnalyses, addVideoAnalysis, updateVideoAnalysis, getVideoAnalysis, activeProgram, setActiveProgram, completeDay, allPrograms, addCustomProgram, deleteCustomProgram, referenceVideos, addReferenceVideo, updateReferenceVideo, deleteReferenceVideo, getDefaultReferenceForExercise, setDefaultReference]);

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
