# FormCoach Android 앱 — 기능 완성 구현 명세

## 역할
당신은 React Native / Expo 시니어 개발자입니다.
UI가 완성된 Android 피트니스 앱에 아래 명세에 따라 기능 로직을 구현해주세요.

---

## 핵심 원칙 (반드시 준수)

1. **UI 불변 원칙**: 기존 컴포넌트의 style, layout, color, font를 절대 변경하지 마세요.
   - 변경 허용: 컴포넌트 내부 로직, props 연결, onPress 핸들러
   - 변경 금지: StyleSheet 값, 색상 상수, 레이아웃 구조

2. **타입 안전성**: TypeScript strict 모드를 유지하고 any 사용을 금지합니다.

3. **에러 복원력**: 모든 비동기 작업에 try/catch를 적용하고 사용자에게 명확한 에러 메시지를 표시합니다.

4. **메모리 관리**: useEffect는 반드시 cleanup 함수를 반환하고, 구독과 타이머를 해제합니다.

5. **보안 기준**: 사용자 입력은 항상 검증 후 저장하고, 민감 정보는 AsyncStorage에 평문 저장하지 않습니다.

---

## 기술 스택 (기존 유지, 추가 불가)

- Expo SDK 54 + expo-router v6
- React Native + TypeScript
- react-native-reanimated v3
- expo-haptics, expo-linear-gradient
- react-native-svg
- @react-native-async-storage/async-storage
- TanStack React Query v5
- expo-image-picker, expo-video

---

## 데이터 모델 (shared/types.ts에 정의)

```typescript
export interface UserProfile {
  name: string;
  fitnessLevel: 'beginner' | 'intermediate' | 'advanced';
  goals: Array<'hypertrophy' | 'diet' | 'posture' | 'rehab'>;
  concerns: Array<'knee' | 'back' | 'shoulder'>;
  calibrationData?: CalibrationData;
  hasOnboarded: boolean;
}

export interface CalibrationData {
  height: number;
  armSpan: number;
  squatDepthAngle: number;
  hipFlexion: number;
  targetSquatROM: number;
  calibratedAt: string; // ISO 날짜
}

export interface WorkoutSession {
  id: string;
  exerciseId: string;
  exerciseName: string;
  date: string;
  duration: number; // 초
  sets: RepData[][];
  overallFormScore: number; // 0-100
  symmetryScore: number; // 0-100
  muscleActivation: Record<string, number>;
}

export interface RepData {
  repNumber: number;
  formScore: number;
  rom: number;
  tempo: number;
  errors: string[];
  muscleLoad: Record<string, number>;
}

export interface VideoAnalysis {
  id: string;
  exerciseId: string;
  exerciseName: string;
  date: string;
  status: 'analyzing' | 'complete' | 'failed';
  progress: number;
  detectedReps: number;
  formScore: number;
  errors: Array<{
    type: string;
    severity: 'warning' | 'danger';
    timestamp: number;
    description: string;
  }>;
  insights: string[];
  tempoAnalysis: { avgTempo: number; consistency: number };
}

export interface ActiveProgram {
  programId: string;
  startDate: string;
  completedDays: string[];
  currentWeek: number;
}

export interface ExerciseTemplate {
  id: string;
  name: string;
  nameKo: string;
  category: 'lower' | 'upper' | 'full';
  keyAngles: Array<{ joint: string; optimal: number }>;
  phases: Array<{ name: string; description: string }>;
  commonErrors: Array<{
    name: string;
    severity: 'warning' | 'danger';
    cue: string;
  }>;
}
```

---

## 구현 Phase

### Phase 1: 전역 상태 관리 (context/FitnessContext.tsx)

FitnessContext를 구현하세요. 아래 기능을 포함합니다:

**상태:**
- `userProfile: UserProfile | null`
- `sessions: WorkoutSession[]`
- `analyses: VideoAnalysis[]`
- `activeProgram: ActiveProgram | null`
- `customPrograms: WorkoutProgram[]` (커스텀 프로그램 배열)

**메서드:**
- `saveUserProfile(profile: UserProfile): Promise<void>` — AsyncStorage 키: `@formcoach/profile`
- `addSession(session: WorkoutSession): Promise<void>` — AsyncStorage 키: `@formcoach/sessions`
- `addAnalysis(analysis: VideoAnalysis): Promise<void>` — AsyncStorage 키: `@formcoach/analyses`
- `updateAnalysis(id: string, updates: Partial<VideoAnalysis>): Promise<void>`
- `setActiveProgram(program: ActiveProgram | null): Promise<void>` — AsyncStorage 키: `@formcoach/activeProgram`
- `completeDay(dayLabel: string): Promise<void>`
- `saveCustomProgram(program: WorkoutProgram): Promise<void>` — AsyncStorage 키: `@formcoach/customPrograms`
- `deleteCustomProgram(id: string): Promise<void>`

**데이터 로드:** 앱 시작 시 AsyncStorage에서 모든 데이터를 병렬 로드 (`Promise.all`)

**입력 검증 (보안):**
- 이름: 1-50자, HTML 태그 제거 (`name.replace(/<[^>]*>/g, '')`)
- 숫자 값: NaN 검사, 범위 검증 (0-300 사이)
- 배열: 허용된 값만 필터링

---

### Phase 2: 운동 데이터 (constants/exercises.ts)

6개 운동을 ExerciseTemplate[] 배열로 정의하세요:

1. **스쿼트 (squat)** — 하체
   - 관절 각도: 무릎 90°, 엉덩이 95°
   - 에러: 무릎 모음(Knee Cave, danger), 허리 둥글림(warning), 힐 라이즈(warning)
   - 단계: 준비 → 하강 → 최저점 → 상승

2. **데드리프트 (deadlift)** — 전신
   - 관절 각도: 엉덩이 170°, 무릎 170°
   - 에러: 둥근 등(danger), 바벨 드리프트(warning), 과신전(warning)

3. **벤치프레스 (bench_press)** — 상체
   - 관절 각도: 팔꿈치 90°, 어깨 75°
   - 에러: 팔꿈치 벌어짐(warning), 아치 없음(warning), 바운스(danger)

4. **오버헤드 프레스 (ohp)** — 상체
   - 관절 각도: 팔꿈치 180°, 어깨 180°
   - 에러: 허리 과신전(danger), 바 경로 이탈(warning), 고개 전방 돌출(warning)

5. **워킹 런지 (walking_lunge)** — 하체
   - 관절 각도: 앞무릎 90°, 뒷무릎 90°
   - 에러: 무릎이 발끝 넘김(danger), 몸통 기울임(warning), 좁은 보폭(warning)

6. **풀업 (pullup)** — 상체
   - 관절 각도: 팔꿈치 45°, 어깨 180°
   - 에러: 킵핑(warning), 불완전 ROM(warning), 어깨 올림(danger)

---

### Phase 3: 운동 프로그램 데이터 (constants/programs.ts)

WorkoutProgram[] 배열로 9개 기본 프로그램을 정의하세요:

인터페이스:
```typescript
interface WorkoutProgram {
  id: string;
  name: string;
  nameKo: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  levelKo: string;
  splitType: 3 | 4 | 5;
  description: string;
  daysPerWeek: string;
  machinePercent: number;
  tip?: string;
  days: ProgramDay[];
}

interface ProgramDay {
  dayLabel: string;
  title: string;
  focus: string;
  exercises: ProgramExercise[];
}

interface ProgramExercise {
  name: string;
  nameKo: string;
  sets: string;
  reps: string;
  rest: string;
  equipmentType: 'machine' | 'cable' | 'barbell' | 'dumbbell' | 'bodyweight';
  note?: string;
}
```

9개 프로그램: beginner_3split, beginner_4split, intermediate_3split, intermediate_4split, intermediate_5split, advanced_3split, advanced_4split, advanced_5split (각 수준×분할 조합)

초급은 머신 위주(80-85%), 상급은 프리웨이트 위주(70-75%)로 구성합니다.

---

### Phase 4: 온보딩 플로우 (app/onboarding.tsx)

단계: welcome → goals → concerns → level → privacy → done

**구현 사항:**
- 단계별 상태 관리 (useState)
- 목표 복수 선택 (goals 배열 toggle)
- 우려사항 선택 (concerns 배열 toggle)
- 완료 시 `saveUserProfile()` 호출 후 calibration으로 이동
- 뒤로가기 방지 (하드웨어 백 버튼 처리)
- 애니메이션: 단계 전환 시 FadeIn/SlideIn (reanimated)

**보안:** 이름 입력값 sanitize 적용

---

### Phase 5: 바디 캘리브레이션 (app/calibration.tsx)

**5단계 시뮬레이션 측정:**
1. 정면 자세 (Front Stance) — 3초 카운트다운
2. 양팔 벌리기 (Arm Span) — 3초
3. 스쿼트 깊이 1 (Squat Depth) — 5초
4. 스쿼트 깊이 2 — 5초
5. 오버헤드 리치 (Overhead Reach) — 3초

**SVG 스켈레톤 오버레이:**
- 각 단계에 맞는 인체 실루엣 SVG (단순 관절 연결 선)
- 스캔 라인 애니메이션 (reanimated translateY 루프)
- 측정 중 관절 점이 순서대로 초록색으로 변함

**측정값 계산 (시뮬레이션):**
```typescript
const calibrationResult: CalibrationData = {
  height: 170 + Math.random() * 15,
  armSpan: 168 + Math.random() * 14,
  squatDepthAngle: 85 + Math.random() * 15,
  hipFlexion: 90 + Math.random() * 20,
  targetSquatROM: 88 + Math.random() * 12,
  calibratedAt: new Date().toISOString(),
};
```

완료 후 `saveUserProfile()` 호출 (calibrationData 포함)

---

### Phase 6: 실시간 운동 세션 (app/session/[id].tsx)

**세션 단계:** ready → active → rest → complete

**ready 단계:**
- 운동 이름, 오늘의 목표 세트/렙 표시
- "세션 시작" 버튼

**active 단계:**
- 렙 카운터: 타이머 기반 자동 증가 (운동별 템포에 맞춰)
- 세트 카운터
- FormFeedbackBanner: 5-8초마다 랜덤 폼 피드백 생성
  ```typescript
  // 피드백 생성 로직
  const generateFeedback = () => {
    const exercise = exercises.find(e => e.id === exerciseId);
    if (!exercise) return;
    const rand = Math.random();
    if (rand < 0.6) {
      // Good 피드백 (60% 확률)
      setFeedback({ type: 'good', message: '완벽한 폼이에요! 계속하세요' });
    } else if (rand < 0.85) {
      // Warning 피드백 (25% 확률)
      const error = exercise.commonErrors.find(e => e.severity === 'warning');
      if (error) {
        setFeedback({ type: 'warning', message: error.cue });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
    } else {
      // Danger 피드백 (15% 확률) → 위험 오버레이 표시
      const error = exercise.commonErrors.find(e => e.severity === 'danger');
      if (error) {
        setFeedback({ type: 'danger', message: error.cue });
        setShowDangerOverlay(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    }
  };
  ```
- 호흡 가이드: 들숨/날숨 텍스트 교대 표시

**rest 단계:**
- 휴식 타이머 카운트다운 (60초 기본)
- 다음 세트 정보 표시

**complete 단계:**
- WorkoutSession 생성 후 `addSession()` 호출
- report/[id] 화면으로 이동

**위험 오버레이:** Danger 피드백 시 반투명 빨간 오버레이 + 운동 일시 정지 안내

---

### Phase 7: 운동 후 리포트 (app/report/[id].tsx)

**섹션 1: 10초 요약**
- ProgressRing으로 overallFormScore 표시
- 총 렙 수, 최고 개선 포인트

**섹션 2: 딥다이브 (접이식 Accordion)**
- 대칭성 점수, 템포 일관성, 평균 ROM
- 근육 히트맵 (운동별 관련 근육 활성도 바 차트)
- 폼 이슈 순위 목록
- 고스트 오버레이 플레이스홀더 (향후 구현 예정 안내 텍스트)

**데이터 소스:** route params의 sessionId로 sessions 배열에서 찾아 표시

---

### Phase 8: 영상 분석 기록실 (app/(tabs)/analysis.tsx)

**업로드 플로우:**
```typescript
const handleAddAnalysis = async () => {
  // 1. 운동 종류 선택 (Modal)
  // 2. 소스 선택: 카메라 | 갤러리 | 데모
  // 3. expo-image-picker로 영상 선택
  // 4. VideoAnalysis 객체 생성 (status: 'analyzing')
  // 5. addAnalysis() 호출
  // 6. 시뮬레이션 분석 시작 (3초간 progress 0→100)
  // 7. 완료 후 updateAnalysis() 호출 (status: 'complete', formScore 생성)
};
```

**분석 시뮬레이션 데이터 생성:**
```typescript
const generateAnalysisResult = (exerciseId: string): Partial<VideoAnalysis> => {
  const exercise = exercises.find(e => e.id === exerciseId);
  const formScore = 60 + Math.floor(Math.random() * 35);
  return {
    status: 'complete',
    progress: 100,
    detectedReps: 8 + Math.floor(Math.random() * 8),
    formScore,
    errors: exercise?.commonErrors.slice(0, 2).map((e, i) => ({
      type: e.name,
      severity: e.severity,
      timestamp: (i + 1) * 8,
      description: e.cue,
    })) ?? [],
    insights: [
      `전체적으로 ${formScore >= 80 ? '우수한' : '양호한'} 폼을 유지했습니다`,
      '코어 안정성을 더 신경써주세요',
      '다음 세션에서는 템포를 조금 늦춰보세요',
    ],
    tempoAnalysis: {
      avgTempo: 2.5 + Math.random(),
      consistency: 70 + Math.floor(Math.random() * 25),
    },
  };
};
```

---

### Phase 9: 프로그램 시스템

**app/program/[id].tsx:**
- 기본/커스텀 프로그램 모두 렌더링 (programs 배열 + customPrograms 병합)
- 일별 운동 목록 Accordion
- 활성 프로그램 진행도 (completedDays / 전체 days)
- "이 날 시작하기" → program-session으로 이동
- custom_ 접두사 ID이면 삭제 버튼 표시 (deleteCustomProgram 호출)

**app/program-session.tsx:**
```typescript
// 운동 시퀀스 상태
type SessionPhase = 'overview' | 'active' | 'exercise-complete';
```
- overview: 오늘 운동 목록 표시
- active: 현재 운동 (session/[id] 기능과 동일한 로직)
- exercise-complete: 다음 운동 예고, 휴식 타이머
- 모든 운동 완료 시 completeDay(dayLabel) 호출
- 종료 모달: Alert.alert 대신 인앱 Modal 사용 (크로스플랫폼)
- X 버튼 z-index: 9999 (항상 최상위)

**app/create-program.tsx:**
- 단계: info → days
- info: 프로그램 이름(필수, 50자 이하), 난이도, 설명
- days: 일 추가/삭제, 각 일에 운동 추가/삭제
- 운동 선택 Modal: exercises 배열 검색 가능
- 각 운동: 세트, 렙, 휴식 시간, 장비 타입 편집
- 저장: ID = `custom_${Date.now()}`, saveCustomProgram() 호출

---

### Phase 10: 보안 및 코드 품질

**입력 검증 유틸 (utils/validate.ts):**
```typescript
export const sanitizeText = (input: string): string => {
  return input
    .replace(/<[^>]*>/g, '') // HTML 태그 제거
    .replace(/[^\p{L}\p{N}\s\-_.]/gu, '') // 특수문자 제거 (유니코드 지원)
    .trim()
    .slice(0, 200); // 최대 길이 제한
};

export const validateNumber = (
  value: number,
  min: number,
  max: number
): number => {
  if (isNaN(value) || !isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
};

export const validateEnum = <T extends string>(
  value: string,
  allowed: T[]
): T | null => {
  return allowed.includes(value as T) ? (value as T) : null;
};
```

**에러 바운더리 (components/ErrorBoundary.tsx):**
- 이미 존재한다면 재사용
- 없다면 class component로 구현, ErrorFallback에 재시작 버튼

**성능:**
- 무거운 계산은 useMemo
- 이벤트 핸들러는 useCallback
- 대형 목록은 FlatList (VirtualizedList) 사용

**접근성:**
- 모든 터치 요소에 accessibilityLabel
- accessibilityHint로 동작 설명
- accessibilityRole 명시

---

## 구현 검증 체크리스트

각 Phase 완료 후 확인하세요:

- [ ] TypeScript 타입 오류 0개 (`npx tsc --noEmit`)
- [ ] 모든 useEffect에 cleanup 함수 포함
- [ ] 비동기 함수에 try/catch/finally 적용
- [ ] 사용자 입력에 sanitize 적용
- [ ] 빈 상태(empty state) UI 처리
- [ ] 로딩 상태 UI 처리
- [ ] accessibilityLabel 누락 없음
- [ ] FlatList keyExtractor 고유값 사용
- [ ] 이미지/영상 선택 권한 요청 처리
- [ ] 메모리 누수 없음 (타이머/구독 cleanup)

---

## 구현 금지 사항

- 기존 StyleSheet 수정 금지
- 새 npm 패키지 추가 금지 (기존 스택만 사용)
- any 타입 사용 금지
- console.log 프로덕션 코드에 남기기 금지 (__DEV__ 조건부 사용)
- 하드코딩 문자열 (마법 숫자) 상수화 없이 사용 금지
