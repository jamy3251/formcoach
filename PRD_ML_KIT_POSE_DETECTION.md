# PRD: ML Kit Pose Detection 기반 모션 비교 시스템

## 1. 프로젝트 개요

### 1.1 목적
카메라로 촬영한 사용자의 동작과 정답 영상의 동작을 비교하여 정확도를 점수로 산출하는 Android 앱

### 1.2 핵심 문제 정의
| 문제 | 원인 | 해결 방법 |
|------|------|-----------|
| 전면 카메라만 지원 | CameraSelector 하드코딩 | 런타임 카메라 전환 + 미러링 분기 |
| 실시간 인식만 가능 | STREAM_MODE만 사용 | SINGLE_IMAGE_MODE로 정적 프레임 분석 추가 |
| 영상 파일에서 포즈 추출 불가 | CameraX ImageProxy에만 의존 | MediaMetadataRetriever → Bitmap → InputImage 파이프라인 구축 |
| 스크린/유튜브 영상 인식 저조 | 낮은 대비, 압축 노이즈, 작은 해상도 | 이미지 전처리(업스케일 + 대비 증폭) |
| 모션 비교 기능 없음 | 단순 시각화만 존재 | 각도/좌표/흐름 3축 비교 알고리즘 설계 |

---

## 2. 기술 아키텍처

### 2.1 전체 흐름도

```
┌─────────────────────────────────────────────────────────┐
│                    입력 소스 (2가지)                       │
├──────────────────────┬──────────────────────────────────┤
│  A. 실시간 카메라      │  B. 영상 파일                      │
│  (전면/후면)           │  (갤러리 업로드)                    │
├──────────────────────┼──────────────────────────────────┤
│  CameraX              │  MediaMetadataRetriever           │
│  ImageProxy           │  getFrameAtTime()                 │
│       ↓               │       ↓                           │
│  InputImage.from      │  Bitmap 전처리                     │
│  MediaImage()         │  (업스케일 + 대비 증폭)             │
│       ↓               │       ↓                           │
│  STREAM_MODE          │  InputImage.fromBitmap()          │
│  (실시간 최적화)       │       ↓                           │
│                       │  SINGLE_IMAGE_MODE                │
│                       │  (정확도 최적화)                    │
├──────────────────────┴──────────────────────────────────┤
│                ML Kit Pose Detection                     │
│           33개 랜드마크 (x, y, confidence)                 │
├─────────────────────────────────────────────────────────┤
│                데이터 정규화 계층                          │
│  1. 좌표 → 이미지 크기 기준 0~1 정규화                     │
│  2. 힙 중심 기준 상대 좌표 변환                            │
│  3. 어깨 너비 기준 체형 스케일 보정                         │
│  4. 8개 관절 각도 계산 (벡터 내적 + arccos)                │
├─────────────────────────────────────────────────────────┤
│              PoseFrame 시퀀스 저장                        │
│  { timestampMs, landmarks{}, angles{} }                  │
├─────────────────────────────────────────────────────────┤
│                모션 비교 엔진                              │
│  1. 시간 정렬 (비율 매핑)                                 │
│  2. 각도 유사도 (30도 허용 범위)         → 40%            │
│  3. 좌표 유사도 (체형 정규화 후)         → 25%            │
│  4. 동작 흐름 (이동 벡터 방향+크기)      → 35%            │
│  5. 종합 점수 (0~100) + 등급 (S/A/B/C/D/F)              │
└─────────────────────────────────────────────────────────┘
```

### 2.2 ML Kit 사용 전략 — 2가지 모드 분리

#### A. 실시간 카메라 → STREAM_MODE
```kotlin
PoseDetectorOptions.Builder()
    .setDetectorMode(PoseDetectorOptions.STREAM_MODE)
    .build()
```
- **용도**: 카메라 프레임 연속 분석
- **특징**: 이전 프레임 결과를 활용한 추적 → 빠르지만 정확도 약간 낮음
- **입력**: `InputImage.fromMediaImage(mediaImage, rotationDegrees)`
- **FPS**: ~30fps (디바이스 의존)

#### B. 영상 파일 → SINGLE_IMAGE_MODE
```kotlin
PoseDetectorOptions.Builder()
    .setDetectorMode(PoseDetectorOptions.SINGLE_IMAGE_MODE)
    .build()
```
- **용도**: 저장된 영상의 개별 프레임 분석
- **특징**: 프레임 독립적으로 분석 → 느리지만 정확도 높음
- **입력**: `InputImage.fromBitmap(bitmap, 0)`
- **핵심**: 스크린 녹화/유튜브 영상처럼 카메라가 아닌 소스에서 정확도 향상

---

## 3. 핵심 문제 해결 상세

### 3.1 전면/후면 카메라 전환

**문제**: 전면 카메라는 거울상(미러)이므로 X좌표를 반전해야 하고, 후면은 그대로 써야 함

**해결**:
```kotlin
// PoseOverlayView 내부
var isFrontCamera: Boolean = true

fun toViewX(imageX: Float): Float =
    if (isFrontCamera) (imageWidth - imageX) * scaleX  // 미러링
    else imageX * scaleX                                // 그대로
```

**카메라 재바인딩**:
```kotlin
val cameraSelector = if (isFrontCamera)
    CameraSelector.DEFAULT_FRONT_CAMERA
else
    CameraSelector.DEFAULT_BACK_CAMERA

cameraProvider.unbindAll()
cameraProvider.bindToLifecycle(this, cameraSelector, preview, imageAnalysis, videoCapture)
```

### 3.2 영상 파일에서 포즈 추출

**문제**: ML Kit의 ImageAnalysis.Analyzer는 카메라 프레임만 받음 → 영상 파일 처리 불가

**해결 파이프라인**:
```
영상 URI
  → MediaMetadataRetriever.setDataSource(context, uri)
  → getFrameAtTime(timeUs, OPTION_CLOSEST)  // 10fps 간격
  → Bitmap
  → [전처리: 업스케일 + 대비 증폭]  (선택적)
  → InputImage.fromBitmap(bitmap, 0)
  → poseDetector.process(inputImage).await()  // 코루틴 활용
  → Pose → PoseFrame 변환
  → List<PoseFrame> 반환
```

**핵심 코드**:
```kotlin
val retriever = MediaMetadataRetriever()
retriever.setDataSource(context, videoUri)
val durationMs = retriever.extractMetadata(METADATA_KEY_DURATION)?.toLong()

var timeMs = 0L
while (timeMs < durationMs) {
    val bitmap = retriever.getFrameAtTime(timeMs * 1000, OPTION_CLOSEST)
    val inputImage = InputImage.fromBitmap(processedBitmap, 0)
    val pose = poseDetector.process(inputImage).await()
    // ... PoseFrame 저장
    timeMs += intervalMs  // 100ms (10fps)
}
```

### 3.3 스크린/유튜브 영상 인식 개선

**문제 원인 분석**:
1. 스크린 녹화 해상도가 낮음 (특히 PIP 모드)
2. 영상 압축으로 인한 디테일 손실
3. 화면 밝기/대비가 실제 카메라보다 낮음
4. 모아레 패턴이나 화면 반사 노이즈

**해결 — 2단계 전처리**:

```kotlin
private fun enhanceBitmapForDetection(source: Bitmap): Bitmap {
    // 1단계: 해상도 부족 시 업스케일
    if (width < 480 || height < 480) {
        val scale = 480f / minOf(width, height)
        return Bitmap.createScaledBitmap(source, newW, newH, true)
    }

    // 2단계: 대비 증폭 (factor 1.3)
    for (i in pixels.indices) {
        r = ((r - 128) * 1.3 + 128).coerceIn(0, 255)
        g = ((g - 128) * 1.3 + 128).coerceIn(0, 255)
        b = ((b - 128) * 1.3 + 128).coerceIn(0, 255)
    }
}
```

**왜 효과적인가**:
- ML Kit는 최소 ~256px 이상에서 안정적 → 업스케일로 작은 영상 보완
- 대비 증폭으로 사람과 배경의 경계가 명확해짐 → 랜드마크 감지율 향상
- `SINGLE_IMAGE_MODE`는 프레임 독립 분석이므로 스크린 녹화의 불균일한 프레임에 강함

### 3.4 모션 비교 알고리즘

#### 데이터 정규화 (체형/거리 독립적 비교를 위해)

```
원본 좌표 (px)
  → 이미지 크기 기준 정규화 (0~1)
  → 힙 중심 기준 상대 좌표 (위치 독립)
  → 어깨 너비 기준 스케일 보정 (체형 독립)
```

```kotlin
// 1. 이미지 기준 정규화
NormalizedPoint(lm.position.x / imageWidth, lm.position.y / imageHeight)

// 2. 힙 중심 기준 상대 좌표
val hipCenter = (leftHip + rightHip) / 2
val relX = (pt.x - hipCenter.x) / shoulderWidth
val relY = (pt.y - hipCenter.y) / shoulderWidth
```

#### 3축 비교 구조

| 축 | 가중치 | 측정 대상 | 허용 범위 | 산출 방식 |
|----|--------|-----------|-----------|-----------|
| 각도 정확도 | 40% | 8개 관절각 | 0~30도 | `max(0, 100 - diff/30*100)` |
| 좌표 정확도 | 25% | 13개 랜드마크 | 0~1 body-width | `max(0, 100 - dist*100)` |
| 동작 흐름 | 35% | 프레임간 이동벡터 | 방향+크기 | 코사인 유사도 60% + 크기비율 40% |

#### 시간 정렬 (비율 매핑)
```
정답 영상: 0% ──────────── 50% ──────────── 100%
                    ↕ 비율 매핑
사용자 녹화: 0% ──── 50% ──── 100%
```
- 정답 영상의 각 프레임 → 상대 시간 위치(0~1) 계산
- 사용자 타임라인에서 같은 비율의 가장 가까운 프레임 매칭

#### 등급 체계
| 점수 | 등급 |
|------|------|
| 95~100 | S |
| 85~94 | A |
| 70~84 | B |
| 55~69 | C |
| 40~54 | D |
| 0~39 | F |

---

## 4. 기술 스택 & 의존성

| 기술 | 버전 | 역할 |
|------|------|------|
| Kotlin | 1.9.22 | 메인 언어 |
| Android SDK | API 24-34 | 플랫폼 |
| CameraX | 1.3.1 | 카메라 (preview, analysis, video) |
| ML Kit Pose Detection | 18.0.0-beta5 | 온디바이스 포즈 감지 |
| Media3 ExoPlayer | 1.2.1 | 영상 재생 |
| Coroutines + Play Services | 1.7.3 | 비동기 처리 |
| MediaMetadataRetriever | Android 내장 | 영상 프레임 추출 |

---

## 5. 파일 구조 & 역할

```
com.example.posedetector/
├── MainActivity.kt          # 카메라 전환, 녹화, 업로드, 비교 제어
├── PoseAnalyzer.kt          # CameraX ImageAnalysis → ML Kit (STREAM_MODE)
├── VideoPoseExtractor.kt    # 영상 파일 → Bitmap → ML Kit (SINGLE_IMAGE_MODE)
├── PoseComparer.kt          # 3축 비교 엔진 (각도/좌표/흐름)
├── PoseOverlayView.kt       # 스켈레톤 렌더링 (전면/후면 미러링)
└── PoseUtils.kt             # 관절 각도 계산 유틸리티
```

---

## 6. 확장 포인트

| 확장 | 방법 |
|------|------|
| DTW 시간 정렬 | 현재 비율 매핑 → Dynamic Time Warping 알고리즘으로 교체 |
| 실시간 비교 | 정답 영상 재생과 동시에 프레임별 실시간 점수 표시 |
| 3D 포즈 | ML Kit → MediaPipe Pose Landmarker (33개 3D 좌표) 전환 |
| 구간 분석 | 전체 점수 외에 시간 구간별 점수 그래프 표시 |
| 멀티 유저 | 영상 내 여러 사람 감지 → 특정 인물 선택 |

---

## 7. 알려진 제약사항

1. ML Kit Pose Detection은 1인만 감지 (다인 시 가장 큰 사람 선택)
2. 2D 좌표만 제공 → 깊이(Z축) 비교 불가
3. 빠른 동작에서 모션 블러 → 랜드마크 신뢰도 하락
4. 영상 프레임 추출이 순차적이므로 긴 영상은 처리 시간 비례 증가
5. inFrameLikelihood < 0.3인 랜드마크는 무시 → 부분적 가림 시 비교 불완전
