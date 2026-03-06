# FormCoach (폼코치) - 종합 프로젝트 문서

---

## 목차

1. [앱 개요](#1-앱-개요)
2. [기술 스택](#2-기술-스택)
3. [프로젝트 구조](#3-프로젝트-구조)
4. [구현된 기능 상세](#4-구현된-기능-상세)
5. [미구현 및 미연결 부분](#5-미구현-및-미연결-부분)
6. [데이터 모델](#6-데이터-모델)
7. [운동 프로그램 목록](#7-운동-프로그램-목록)
8. [개발 히스토리](#8-개발-히스토리-프롬프트-기반)
9. [향후 로드맵](#9-향후-로드맵)
10. [빌드 및 배포 가이드](#10-빌드-및-배포-가이드)

---

## 1. 앱 개요

### 목적
FormCoach는 AI 기반 피트니스 폼 코칭 모바일 앱입니다. 운동 중 올바른 자세를 유지할 수 있도록 실시간 피드백을 제공하고, 운동 세션 기록, 신체 캘리브레이션, 영상 분석, 구조화된 운동 프로그램 등 종합적인 피트니스 관리 기능을 제공합니다.

### 대상 사용자
- 한국어 사용 피트니스 애호가
- 초보자부터 상급자까지 모든 운동 수준
- 올바른 운동 자세에 관심 있는 사용자
- 체계적인 운동 프로그램을 원하는 사용자

### 핵심 컨셉
- **2026 스타일 UI**: 다크 테마, 그라디언트, 애니메이션을 활용한 현대적 디자인
- **AI 폼 코칭**: 운동 중 실시간 자세 피드백 (현재 시뮬레이션)
- **1분 바디 캘리브레이션**: 5단계 신체 측정으로 개인화된 코칭 기준 설정
- **영상 분석 기록실**: 운동 영상을 업로드/촬영하여 AI 폼 분석
- **구조화된 프로그램**: 9개 기본 프로그램 + 커스텀 프로그램 생성
- **전체 한국어 UI**: 모든 인터페이스가 한국어로 구성

---

## 2. 기술 스택

### 프론트엔드
| 기술 | 용도 |
|------|------|
| **Expo SDK 54** | React Native 크로스플랫폼 프레임워크 |
| **expo-router v6** | 파일 기반 라우팅 시스템 |
| **React Native** | 모바일 UI 프레임워크 |
| **TypeScript** | 정적 타입 언어 |
| **React Context** | 전역 상태 관리 (FitnessContext) |
| **AsyncStorage** | 클라이언트 사이드 데이터 영속화 |
| **TanStack React Query** | 서버 상태 관리 |
| **react-native-reanimated** | 고성능 애니메이션 |
| **expo-haptics** | 햅틱(진동) 피드백 |
| **expo-linear-gradient** | 그라디언트 UI |
| **react-native-svg** | SVG 기반 프로그레스 링, 스켈레톤 오버레이 |
| **expo-image-picker** | 이미지/영상 선택 |
| **expo-video** | 영상 재생 |
| **Google Fonts (Outfit)** | 타이포그래피 |

### 백엔드
| 기술 | 용도 |
|------|------|
| **Node.js + Express v5** | HTTP 서버 |
| **TypeScript** | 서버 사이드 코드 |
| **esbuild** | 서버 번들링 (프로덕션) |
| **tsx** | 개발 환경 TypeScript 실행 |

### 데이터베이스 (스캐폴드)
| 기술 | 용도 |
|------|------|
| **Drizzle ORM** | PostgreSQL ORM |
| **drizzle-zod** | 스키마에서 Zod 검증 생성 |
| **PostgreSQL** | 관계형 데이터베이스 (미활용) |

### 현재 데이터 저장 방식
- 모든 피트니스 데이터는 **클라이언트 사이드 AsyncStorage**에 저장
- 서버는 **인메모리 Map**으로 유저 데이터만 관리 (서버 재시작 시 초기화)
- PostgreSQL 스키마는 정의되어 있으나 실제 연동되지 않음

---

## 3. 프로젝트 구조

```
formcoach/
├── app/                          # Expo Router 라우트 (화면)
│   ├── _layout.tsx               # 루트 레이아웃 (프로바이더, 온보딩 리다이렉트)
│   ├── +not-found.tsx            # 404 화면
│   ├── +native-intent.tsx        # 딥링크 리다이렉트
│   ├── onboarding.tsx            # 온보딩 플로우 (풀스크린 모달)
│   ├── calibration.tsx           # 바디 캘리브레이션 (5단계)
│   ├── create-program.tsx        # 커스텀 프로그램 생성기
│   ├── program-session.tsx       # 프로그램 운동 세션 (다중 운동)
│   ├── (tabs)/                   # 메인 탭 네비게이션
│   │   ├── _layout.tsx           # 탭 레이아웃 (5개 탭)
│   │   ├── index.tsx             # 홈 탭 (대시보드)
│   │   ├── workouts.tsx          # 운동 라이브러리 + 프로그램 탭
│   │   ├── analysis.tsx          # 영상 분석 기록실 탭
│   │   ├── history.tsx           # 세션 히스토리 탭
│   │   └── profile.tsx           # 프로필 탭
│   ├── workout/[id].tsx          # 운동 상세 화면
│   ├── session/[id].tsx          # 실시간 운동 세션
│   ├── report/[id].tsx           # 운동 후 리포트
│   ├── analysis-detail/[id].tsx  # 영상 분석 상세
│   └── program/[id].tsx          # 프로그램 상세 화면
│
├── components/                   # 재사용 UI 컴포넌트
│   ├── ErrorBoundary.tsx         # 에러 바운더리
│   ├── ErrorFallback.tsx         # 에러 폴백 UI
│   ├── FormFeedbackBanner.tsx    # 실시간 폼 피드백 배너
│   ├── KeyboardAwareScrollViewCompat.tsx  # 키보드 대응 스크롤뷰
│   ├── ProgressRing.tsx          # SVG 원형 프로그레스 표시
│   ├── SessionHistoryCard.tsx    # 세션 기록 카드
│   ├── StatCard.tsx              # 통계 카드
│   └── WorkoutCard.tsx           # 운동 카드
│
├── constants/                    # 상수 데이터
│   ├── colors.ts                 # 앱 전체 색상 시스템 (다크 테마)
│   └── programs.ts               # 9개 기본 운동 프로그램 데이터
│
├── context/                      # React Context
│   └── FitnessContext.tsx        # 전역 피트니스 상태 관리
│
├── lib/                          # 유틸리티
│   └── query-client.ts           # React Query 클라이언트 설정
│
├── server/                       # Express 백엔드
│   ├── index.ts                  # 서버 엔트리포인트 (CORS, 미들웨어, 정적 파일)
│   ├── routes.ts                 # API 라우트 등록 (현재 비어있음)
│   ├── storage.ts                # 인메모리 스토리지 (MemStorage)
│   └── templates/
│       └── landing-page.html     # 웹 브라우저용 랜딩 페이지
│
├── shared/                       # 프론트/백 공유 코드
│   └── schema.ts                 # Drizzle 스키마 (users 테이블)
│
├── assets/images/                # 앱 아이콘, 스플래시 이미지
├── patches/                      # npm 패키지 패치
│   └── expo-asset+12.0.12.patch
├── scripts/
│   └── build.js                  # 빌드 스크립트
│
├── app.json                      # Expo 설정
├── babel.config.js               # Babel 설정
├── drizzle.config.ts             # Drizzle ORM 설정
├── metro.config.js               # Metro 번들러 설정
├── tsconfig.json                 # TypeScript 설정
├── package.json                  # 의존성 및 스크립트
└── replit.md                     # Replit Agent 가이드
```

### 주요 경로 별칭
- `@/*` → 프로젝트 루트
- `@shared/*` → `./shared/*`

---

## 4. 구현된 기능 상세

### 4.1 온보딩 플로우 (`app/onboarding.tsx`)
- **단계**: welcome → goals → concerns → level → privacy → done
- **목표 선택**: 근비대, 다이어트, 자세교정, 재활 (복수 선택)
- **건강 우려사항**: 무릎, 허리, 어깨 통증 부위 선택
- **운동 수준**: 초급, 중급, 상급 3단계
- **개인정보 안내**: 온디바이스 처리, 카메라 사용 안내
- **완료 시**: FitnessContext에 프로필 저장 후 캘리브레이션으로 이동

### 4.2 1분 바디 캘리브레이션 (`app/calibration.tsx`)
- **시뮬레이션 카메라 뷰**: SVG 기반 스켈레톤 오버레이와 스캔 라인 애니메이션
- **5단계 측정**:
  1. 정면 자세 (Front Stance) - 키, 체형 비율
  2. 양팔 벌리기 (Arm Span) - 팔 길이 측정
  3. 스쿼트 깊이 1 (Squat Depth) - 기본 ROM 측정
  4. 스쿼트 깊이 2 - ROM 일관성 확인
  5. 오버헤드 리치 (Overhead Reach) - 어깨 가동성
- **결과**: targetSquatROM 등 기준값 계산, CalibrationData로 저장
- **애니메이션**: react-native-reanimated으로 카운트다운, 프로그레시브 측정값 표시, 관절 감지 시각화

### 4.3 운동 라이브러리 (`app/(tabs)/workouts.tsx` + `app/workout/[id].tsx`)

#### 운동 목록 (Workouts Tab)
- **두 가지 모드**: 프로그램 / 운동 라이브러리 토글
- **운동 라이브러리 모드**:
  - 검색 바 (한국어/영어)
  - 카테고리 필터: 전체, 하체, 상체, 전신
  - WorkoutCard로 운동별 마지막 폼 스코어 표시
- **프로그램 모드**:
  - 난이도 필터 (초급/중급/상급)
  - 분할 타입 필터 (3일/4일/5일)
  - 활성 프로그램 진행도 카드
  - 커스텀 프로그램 생성 버튼

#### 운동 상세 화면 (`workout/[id].tsx`)
- **근육 활성화**: 주동근/보조근 프로그레스 바
- **운동 단계(Phase) 분석**: 각 동작 단계별 설명
- **폼 체크포인트**: 흔한 실수 목록 (경고/위험 등급, 교정 큐)
- **ROM 기준**: 운동별 최적 관절 각도
- **개인 기록**: 과거 수행 평균/최고 점수

#### 정의된 운동 목록 (6개)
| 운동 | 카테고리 | 주요 관절 각도 |
|------|----------|----------------|
| 스쿼트 (Squat) | 하체 | 무릎 90°, 엉덩이 95° |
| 데드리프트 (Deadlift) | 하체/전신 | 엉덩이 170°, 무릎 170° |
| 벤치프레스 (Bench Press) | 상체 | 팔꿈치 90°, 어깨 75° |
| 오버헤드 프레스 (OHP) | 상체 | 팔꿈치 180°, 어깨 180° |
| 워킹 런지 (Walking Lunge) | 하체 | 앞무릎 90°, 뒷무릎 90° |
| 풀업 (Pull-up) | 상체 | 팔꿈치 45°, 어깨 180° |

각 운동에는 운동별 **흔한 실수(Common Errors)**가 정의되어 있으며 심각도(warning/danger)와 교정 큐가 포함됨:
- 스쿼트: 무릎 모음(Knee Cave), 허리 둥글림, 힐 라이즈
- 데드리프트: 둥근 등, 바벨 드리프트, 과신전
- 벤치프레스: 팔꿈치 벌어짐, 아치 없음, 바운스
- 오버헤드 프레스: 허리 과신전, 바 경로 이탈, 고개 전방 돌출
- 워킹 런지: 무릎이 발끝 넘김, 몸통 기울임, 좁은 보폭
- 풀업: 킵핑, 불완전 ROM, 어깨 올림

### 4.4 실시간 운동 세션 (`app/session/[id].tsx`)
- **세션 단계**: ready → active → rest → complete
- **실시간 AI 피드백** (시뮬레이션):
  - 운동별 정의된 에러를 기반으로 랜덤 폼 큐 생성
  - Good(초록) / Warning(노란) / Danger(빨간) 3단계
  - FormFeedbackBanner 컴포넌트로 시각적 표시
- **햅틱/진동 피드백**: expo-haptics로 경고 시 진동
- **호흡 가이드**: 흡기/호기 타이밍 시각 안내
- **렙 카운터**: 타이머 기반 시뮬레이션 자동 감지
- **세트 추적**: 세트 간 휴식 타이머
- **위험 오버레이**: 높은 심각도 에러 감지 시 일시 정지 + 경고
- **세션 완료**: WorkoutSession 데이터 생성, FitnessContext에 저장

### 4.5 운동 후 리포트 (`app/report/[id].tsx`)
- **10초 요약**:
  - ProgressRing으로 전체 폼 스코어 표시
  - 총 렙 수, 최고 개선 포인트
- **딥다이브 분석** (확장 가능 섹션):
  - **메트릭**: 대칭성 점수, 템포 일관성, 평균 ROM
  - **근육 히트맵**: 추정 근육 부하 시각화
  - **폼 이슈 분석**: 가장 빈번한 에러 순위
  - **고스트 오버레이**: 기준 자세와 사용자 자세 비교 (플레이스홀더)

### 4.6 영상 분석 기록실 (`app/(tabs)/analysis.tsx` + `app/analysis-detail/[id].tsx`)

#### 기록실 메인 화면
- **영상 업로드/촬영**: 운동 종류 선택 후 카메라/갤러리/데모 선택
- **AI 분석 시뮬레이션**: 프로그레스 바 기반 분석 진행, VideoAnalysis 객체 생성
- **분석 통계**: 총 분석 수, 평균 폼 스코어, 총 에러 수
- **분석 기록 목록**: AnalysisCard로 운동명, 날짜, 점수, 에러 미리보기

#### 분석 상세 화면 (`analysis-detail/[id].tsx`)
- **AI 코치 인사이트**: 정성적 피드백 목록
- **감지된 에러**: 타임스탬프 기반 폼 실패 목록 (Danger/Warning)
- **템포 분석**: 평균 템포와 일관성 분석

### 4.7 운동 프로그램 시스템

#### 프로그램 상세 (`app/program/[id].tsx`)
- **프로그램 개요**: 난이도, 장비 타입(머신 vs 프리웨이트 비율), 빈도
- **일별 보기**: Day A, Day B 등 접이식 운동 목록
- **진행도 추적**: 주간 프로그레스 바 (완료 일수 / 총 일수)
- **프로그램 관리**: 특정 날 세션 시작, 활성 프로그램 중단
- **삭제 기능**: 커스텀 프로그램(custom_ 접두사)에 한해 휴지통 아이콘으로 삭제

#### 프로그램 세션 (`app/program-session.tsx`)
- **다중 운동 순차 진행**: overview → active → exercise-complete → 다음 운동
- **시퀀스 트래커**: 당일 운동 목록과 현재 진행 상태 표시
- **자동 전환**: 운동 → 휴식 → 다음 운동 자동 진행
- **종료 모달**: 인앱 모달로 세션 이탈 방지 (Alert.alert 대신 크로스플랫폼 호환)
- **z-index 처리**: X 버튼이 항상 눌리도록 z-index 적용

#### 커스텀 프로그램 생성 (`app/create-program.tsx`)
- **2단계 폼**: info(프로그램 정보) → days(일별 운동 구성)
- **프로그램 정보**: 이름, 난이도, 설명
- **일별 구성**: 일 추가/삭제, 운동 추가/삭제
- **운동 선택 모달**: 마스터 운동 라이브러리와 연동된 검색 가능 모달
- **세부 편집**: 세트, 렙, 휴식 시간, 장비 타입
- **저장**: AsyncStorage에 `custom_` 접두사 ID로 저장

### 4.8 히스토리 탭 (`app/(tabs)/history.tsx`)
- **전체 통계**: ProgressRing으로 전체 평균 폼 스코어, 총 세션/렙/시간
- **트렌드 인디케이터**: 이전 대비 폼 스코어 향상/하락 배지
- **주간 리포트**: ROM 변화, 좌우 대칭성, 운동 빈도
- **월별 그룹핑**: 세션을 월별로 구분하여 SessionHistoryCard 표시

### 4.9 프로필 탭 (`app/(tabs)/profile.tsx`)
- **사용자 정보 편집**: 이름, 운동 수준, 피트니스 목표
- **캘리브레이션 상태**: ROM 캘리브레이션 상태 및 마지막 설정 일자, 재캘리브레이션 옵션
- **개인정보 보호**: 로컬 처리 및 기기 내 저장 안내
- **누적 통계**: 4칸 그리드 (총 세션, 총 렙, 평균 폼 스코어, 최고 점수)
- **변경 저장**: 변경사항이 있을 때만 저장 버튼 표시
- **스크롤 오버플로 해결**: 하단 패딩 확보 (웹 84px, 모바일 120px)

### 4.10 홈 대시보드 (`app/(tabs)/index.tsx`)
- **시간대별 인사**: 오전/오후/저녁에 따른 인사말
- **AI 코치 메시지**: 운동 빈도, 스트릭, 평균 폼 스코어에 기반한 맞춤 피드백 (정적 로직)
- **캘리브레이션 배너**: 미캘리브레이션 사용자에게 CTA 표시
- **퀵 통계**: 3개 StatCard (스트릭, 평균 폼, 주간 운동 수)
- **운동 시작 버튼**: 그라디언트 버튼으로 Workouts 탭 이동
- **주간 리포트**: ProgressRing + ROM/대칭성 변화
- **최근 세션**: 마지막 3개 세션 목록

### 4.11 공통 컴포넌트

| 컴포넌트 | 역할 |
|----------|------|
| `ProgressRing` | SVG 원형 프로그레스 바 (폼 스코어, 진행도 등) |
| `StatCard` | 아이콘 + 라벨 + 값 통계 카드 |
| `WorkoutCard` | 운동 카드 (이름, 카테고리, 폼 스코어) |
| `SessionHistoryCard` | 세션 기록 카드 (날짜, 운동명, 점수, 렙) |
| `FormFeedbackBanner` | 실시간 폼 피드백 배너 (Good/Warning/Danger) |
| `ErrorBoundary` | 전역 에러 캐치 |
| `ErrorFallback` | 에러 시 재시작 UI (reloadAppAsync 사용) |
| `KeyboardAwareScrollViewCompat` | 키보드 대응 스크롤뷰 |

---

## 5. 미구현 및 미연결 부분

### 5.1 실제 카메라 기반 포즈 감지
- **현재 상태**: 캘리브레이션과 세션 모두 시뮬레이션으로 동작
- **필요 기술**: TensorFlow.js + PoseNet/MoveNet, 또는 MediaPipe Pose
- **구현 범위**: 실시간 관절 좌표 추출, 관절 각도 계산, 포즈 비교
- **영향 범위**: `calibration.tsx`, `session/[id].tsx`, `program-session.tsx`

### 5.2 실제 AI/ML 폼 분석 엔진
- **현재 상태**: 운동별 정의된 에러를 랜덤으로 선택하여 피드백 생성
- **필요 구현**:
  - 관절 각도 기반 실시간 폼 판정 알고리즘
  - 운동 phase 자동 감지 (이심성/구심성 수축)
  - 렙 자동 카운팅 (관절 각도 변화 패턴 인식)
  - ROM 실시간 측정

### 5.3 음성 코칭 (TTS)
- **현재 상태**: 미구현
- **필요 구현**: Text-to-Speech로 실시간 음성 피드백
- **활용 시나리오**: "무릎이 안쪽으로 모이고 있어요", "좋은 폼이에요"

### 5.4 서버 사이드 API
- **현재 상태**: `server/routes.ts`에 API 엔드포인트 없음 (서버는 Expo 앱 서빙만 담당)
- **필요 구현**:
  - 사용자 인증 (회원가입/로그인)
  - 운동 세션 CRUD API
  - 프로필 동기화 API
  - 프로그램 관리 API
  - 영상 분석 결과 저장 API

### 5.5 사용자 인증
- **현재 상태**: `shared/schema.ts`에 `users` 테이블 정의만 존재 (id, username, password)
- **미구현**: 회원가입/로그인 라우트, 세션/JWT 관리, 미들웨어
- **영향**: 현재 모든 데이터는 기기 로컬에만 저장됨

### 5.6 데이터베이스 연동
- **현재 상태**:
  - Drizzle ORM 설정 완료 (`drizzle.config.ts`)
  - users 테이블 스키마만 정의
  - 실제 사용은 인메모리 Map (`MemStorage`)
  - 피트니스 데이터는 클라이언트 AsyncStorage에만 저장
- **필요 구현**:
  - 운동 세션, 프로필, 캘리브레이션, 분석 결과 테이블 추가
  - `DatabaseStorage` 클래스 구현 (IStorage 인터페이스 활용)
  - 클라이언트-서버 데이터 동기화

### 5.7 고스트 오버레이
- **현재 상태**: 리포트 화면에 플레이스홀더만 존재
- **개념**: 기준 자세(이상적 폼)와 사용자 실제 자세를 겹쳐서 비교 표시
- **필요 기술**: 포즈 감지 데이터 + 참조 포즈 데이터 오버레이 렌더링

### 5.8 대화형 AI 코치
- **현재 상태**: 홈 화면에 정적 메시지 (운동 빈도/스트릭 기반 조건문)
- **필요 구현**: LLM 기반 대화형 코칭, 자연어 운동 조언, 맞춤 프로그램 추천

### 5.9 소셜/공유 기능
- **현재 상태**: 미구현
- **가능 기능**: 운동 기록 공유, 리포트 이미지 생성/공유, 친구 비교

### 5.10 푸시 알림
- **현재 상태**: 미구현
- **활용**: 운동 리마인더, 프로그램 다음 날 알림, 스트릭 유지 알림

### 5.11 실제 근육 활성화 데이터
- **현재 상태**: 고정된 비율값으로 시뮬레이션
- **필요**: EMG 데이터 또는 운동 역학 모델 기반 추정

---

## 6. 데이터 모델

### UserProfile
```typescript
interface UserProfile {
  name: string;
  fitnessLevel: string;       // 'beginner' | 'intermediate' | 'advanced'
  goals: string[];             // ['hypertrophy', 'diet', 'posture', 'rehab']
  concerns: string[];          // ['knee', 'back', 'shoulder']
  calibrationData?: CalibrationData;
  hasOnboarded: boolean;
}
```

### CalibrationData
```typescript
interface CalibrationData {
  height: number;
  armSpan: number;
  squatDepthAngle: number;
  hipFlexion: number;
  targetSquatROM: number;
  calibratedAt: string;        // ISO 날짜
}
```

### WorkoutSession
```typescript
interface WorkoutSession {
  id: string;
  exerciseId: string;
  exerciseName: string;
  date: string;
  duration: number;            // 초
  sets: RepData[][];           // 세트별 렙 데이터
  overallFormScore: number;    // 0-100
  symmetryScore: number;      // 0-100
  muscleActivation: Record<string, number>;  // 근육명: 활성도%
}
```

### RepData
```typescript
interface RepData {
  repNumber: number;
  formScore: number;
  rom: number;                 // ROM 백분율
  tempo: number;               // 초
  errors: string[];
  muscleLoad: Record<string, number>;
}
```

### VideoAnalysis
```typescript
interface VideoAnalysis {
  id: string;
  exerciseId: string;
  exerciseName: string;
  date: string;
  status: 'analyzing' | 'complete' | 'failed';
  progress: number;            // 0-100
  detectedReps: number;
  formScore: number;
  errors: Array<{
    type: string;
    severity: 'warning' | 'danger';
    timestamp: number;
    description: string;
  }>;
  insights: string[];
  tempoAnalysis: {
    avgTempo: number;
    consistency: number;
  };
}
```

### WorkoutProgram
```typescript
interface WorkoutProgram {
  id: string;
  name: string;
  nameKo: string;
  level: string;
  levelKo: string;
  splitType: number;           // 3, 4, 5
  description: string;
  daysPerWeek: string;
  machinePercent: number;
  tip?: string;
  days: ProgramDay[];
}
```

### ProgramDay
```typescript
interface ProgramDay {
  dayLabel: string;            // "Day 1", "A"
  title: string;               // "Push (Chest + Shoulder + Triceps)"
  focus: string;
  exercises: ProgramExercise[];
}
```

### ProgramExercise
```typescript
interface ProgramExercise {
  name: string;
  nameKo: string;
  sets: string;                // "3" 또는 "3-4"
  reps: string;                // "8-12"
  rest: string;                // "60초"
  equipmentType: string;       // 'machine' | 'cable' | 'barbell' | 'dumbbell' | 'bodyweight'
  note?: string;
}
```

### ActiveProgram
```typescript
interface ActiveProgram {
  programId: string;
  startDate: string;
  completedDays: string[];     // 완료된 dayLabel 배열
  currentWeek: number;
}
```

### ExerciseTemplate
```typescript
interface ExerciseTemplate {
  id: string;
  name: string;
  nameKo: string;
  category: string;            // 'lower' | 'upper' | 'full'
  keyAngles: Array<{
    joint: string;
    optimal: number;
  }>;
  phases: Array<{
    name: string;
    description: string;
  }>;
  commonErrors: Array<{
    name: string;
    severity: 'warning' | 'danger';
    cue: string;
  }>;
}
```

---

## 7. 운동 프로그램 목록

### 기본 프로그램 (9개)

| ID | 이름 | 난이도 | 분할 | 머신 비율 | 특징 |
|----|------|--------|------|-----------|------|
| `beginner_3split` | 초급 3분할 | 초급 | 3일 | 85% | 머신 위주, 안전과 폼 학습 중심 |
| `beginner_4split` | 초급 4분할 | 초급 | 4일 | 80% | 안전한 볼륨 점진적 증가 |
| `intermediate_3split` | 중급 3분할 | 중급 | 3일 | 50% | 머신/프리웨이트 균형 |
| `intermediate_4split` | 중급 4분할 | 중급 | 4일 | 50% | 균형 잡힌 근력 발전 |
| `intermediate_5split` | 중급 5분할 | 중급 | 5일 | 55% | 고볼륨 특화 근육 타겟팅 |
| `advanced_3split` | 상급 3분할 | 상급 | 3일 | 30% | 고중량 컴파운드 중심 |
| `advanced_4split` | 상급 4분할 | 상급 | 4일 | 25% | 컴파운드 움직임 집중 |
| `advanced_5split` | 상급 5분할 | 상급 | 5일 | 30% | 최대 볼륨/강도 |

### 프로그램 예시 구조 (초급 3분할)
- **Day 1**: Push (가슴 + 어깨 + 삼두)
  - 체스트 프레스 머신, 펙 덱 플라이, 숄더 프레스 머신, 케이블 사이드 레터럴 레이즈, 트라이셉 프레스다운
- **Day 2**: Pull (등 + 이두)
  - 랫 풀다운, 시티드 케이블 로우, 머신 리어 델트 플라이, 바이셉 컬 머신, 페이스 풀
- **Day 3**: Legs (하체 + 코어)
  - 레그 프레스, 레그 컬 머신, 레그 익스텐션, 카프 레이즈 머신, 플랭크

### 커스텀 프로그램
- 사용자가 직접 생성 가능
- `custom_` 접두사 ID로 구분
- AsyncStorage에 별도 저장
- 삭제 가능 (기본 프로그램은 삭제 불가)

---

## 8. 개발 히스토리 (프롬프트 기반)

이 앱은 AI 에이전트(Replit Agent)와의 대화를 통해 단계적으로 구축되었습니다. 주요 개발 단계는 다음과 같습니다:

### Phase 1: 프로젝트 초기 설정
- Expo + Express 프로젝트 스캐폴딩
- 파일 기반 라우팅 구조 설정
- 다크 테마 색상 시스템 구축
- 기본 탭 네비게이션 (홈, 운동, 기록실, 히스토리, 프로필)

### Phase 2: 핵심 기능 구현
- **온보딩 플로우**: 목표/수준/건강 우려사항 수집
- **바디 캘리브레이션**: 5단계 시뮬레이션 포즈 감지 (SVG 스켈레톤, 카운트다운, 측정값 표시)
- **운동 라이브러리**: 6개 운동 정의, 카테고리 분류, 상세 폼 가이드
- **실시간 운동 세션**: 폼 스코어링, 렙 카운팅, 템포 추적, 큐 피드백
- **운동 후 리포트**: 폼 스코어, ROM, 대칭성, 근육 활성화 분석

### Phase 3: 영상 분석 기록실
- 영상 촬영/업로드 기능
- AI 폼 분석 시뮬레이션 (운동별 에러 감지)
- 근육 활성화 추정, 템포 분석, 개선 제안
- 분석 상세 보기 화면

### Phase 4: 운동 프로그램 시스템
- 9개 기본 프로그램 데이터 구축 (초급/중급/상급 × 3/4/5분할)
- 프로그램 상세 화면 (일별 운동 분석, 세트/렙/휴식 정보)
- 장비 타입, 머신 비율 표시
- 활성 프로그램 추적 및 주간 진행도
- 프로그램 세션 (다중 운동 순차 진행)

### Phase 5: 커스텀 프로그램 및 UX 개선
- 커스텀 프로그램 생성기 (빌더 UI, 운동 선택 모달)
- AsyncStorage 기반 커스텀 프로그램 저장
- 커스텀 프로그램 삭제 기능 (휴지통 아이콘)
- 프로그램 세션 X 버튼 수정: Alert.alert → 인앱 종료 모달 (크로스플랫폼)
- X 버튼 z-index 처리로 터치 가능성 확보
- 프로필 화면 스크롤 오버플로 해결 (하단 패딩 증가)
- Workouts 탭 스케줄 카드 오버플로 해결 (flex 레이아웃)

### Phase 6: 빌드 및 배포 준비
- 안드로이드 빌드용 프로젝트 ZIP 파일 생성
- EAS CLI 빌드 가이드 제공

---

## 9. 향후 로드맵

### 우선순위 높음 (핵심 기능)

#### 1. 실제 카메라 포즈 감지 연동
- TensorFlow.js + MoveNet 또는 MediaPipe Pose 통합
- 실시간 관절 좌표 추출 및 각도 계산
- 시뮬레이션을 실제 데이터로 대체
- **영향 파일**: `calibration.tsx`, `session/[id].tsx`, `program-session.tsx`

#### 2. 폼 분석 알고리즘
- 관절 각도 기반 실시간 폼 판정
- 운동 phase 자동 감지
- 자동 렙 카운팅
- 실시간 ROM 측정

#### 3. 사용자 인증 시스템
- 회원가입/로그인 API 구현
- JWT 또는 세션 기반 인증
- 비밀번호 해싱 (bcrypt)
- **영향 파일**: `server/routes.ts`, `server/storage.ts`, `shared/schema.ts`

#### 4. 서버 사이드 데이터 저장
- PostgreSQL 테이블 확장 (세션, 프로필, 캘리브레이션, 분석)
- DatabaseStorage 클래스 구현
- 클라이언트-서버 데이터 동기화
- 기기 간 데이터 이동 지원

### 우선순위 중간

#### 5. 음성 코칭 (TTS)
- expo-speech 또는 외부 TTS API 활용
- 한국어 실시간 음성 피드백
- 음성 볼륨/속도 설정

#### 6. 대화형 AI 코치
- LLM API 연동 (OpenAI, Claude 등)
- 자연어 운동 조언
- 맞춤 프로그램 추천
- 운동 Q&A

#### 7. 고스트 오버레이 완성
- 이상적 폼 참조 포즈 데이터
- 실시간 오버레이 렌더링
- 리포트에서 비교 시각화

#### 8. 푸시 알림
- expo-notifications 활용
- 운동 리마인더
- 스트릭 유지 알림
- 프로그램 진행 알림

### 우선순위 낮음 (부가 기능)

#### 9. 소셜 기능
- 운동 기록 공유
- 리포트 이미지 생성
- 친구 시스템

#### 10. 운동 라이브러리 확장
- 현재 6개 → 30개 이상 운동 추가
- 운동별 데모 영상/GIF
- 장비별 필터

#### 11. 고급 분석
- 장기 트렌드 그래프 (차트 라이브러리)
- 주간/월간 리포트 PDF 생성
- 1RM 추정 계산기
- 근력 밸런스 분석

#### 12. 다국어 지원
- 영어 UI 추가
- i18n 프레임워크 도입

---

## 10. 빌드 및 배포 가이드

### 개발 환경

#### Replit 환경
두 개의 워크플로우를 동시에 실행해야 합니다:
1. **Start Backend**: `npm run server:dev` — Express 서버 (포트 5000)
2. **Start Frontend**: `npm run expo:dev` — Expo Metro 번들러 (포트 8081)

#### 로컬 개발
```bash
npm install
npm run server:dev   # 터미널 1
npm run expo:dev     # 터미널 2
```

### 안드로이드 빌드 (EAS)

```bash
# 1. 프로젝트 디렉토리에서
npm install

# 2. EAS CLI 로그인
npx eas-cli login

# 3. 빌드 실행
npx eas-cli build --platform android

# 빌드 오류 시 expo-router 확인
npx expo install --check
```

### 프로덕션 빌드

```bash
# Expo 웹 빌드
npm run expo:static:build

# 서버 번들링
npm run server:build

# 프로덕션 실행
npm run server:prod
```

### 주요 npm 스크립트

| 스크립트 | 용도 |
|----------|------|
| `npm run expo:dev` | Expo 개발 서버 시작 |
| `npm run server:dev` | Express 개발 서버 시작 (tsx) |
| `npm run expo:static:build` | Expo 웹 정적 빌드 |
| `npm run server:build` | 서버 esbuild 번들링 |
| `npm run server:prod` | 프로덕션 서버 실행 |
| `npm run db:push` | Drizzle 스키마 DB 동기화 |

### 환경 변수

| 변수 | 용도 |
|------|------|
| `DATABASE_URL` | PostgreSQL 연결 문자열 |
| `SESSION_SECRET` | 세션 암호화 키 |
| `EXPO_PUBLIC_DOMAIN` | API 서버 도메인 (클라이언트) |
| `EXPO_PACKAGER_PROXY_URL` | Replit 프록시 URL |
| `REACT_NATIVE_PACKAGER_HOSTNAME` | Metro 호스트네임 |

---

## 부록: 색상 시스템 (`constants/colors.ts`)

앱 전체에 걸쳐 일관된 다크 테마를 사용합니다:

| 용도 | 색상 | 설명 |
|------|------|------|
| 배경 | 어두운 계열 | 메인 배경, 카드 배경 |
| 액센트 | 그라디언트 (보라-파랑 등) | CTA 버튼, 활성 상태 |
| 텍스트 | 밝은 계열 | 제목, 본문, 보조 텍스트 |
| 상태 | 초록/노랑/빨강 | Good/Warning/Danger 피드백 |

---

*이 문서는 FormCoach 프로젝트의 현재 상태를 기준으로 작성되었습니다. 프로젝트가 발전함에 따라 업데이트가 필요합니다.*
