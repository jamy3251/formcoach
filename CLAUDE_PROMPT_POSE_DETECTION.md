# Claude 프롬프트: ML Kit Pose Detection 기반 모션 비교 시스템 구현

> 아래 프롬프트를 그대로 복사하여 새 Claude 세션에 붙여넣으세요.
> `[프로젝트 설명]` 부분만 본인의 프로젝트에 맞게 수정하면 됩니다.

---

## 프롬프트 시작

```
너는 Android 네이티브 앱 개발 전문가야. 아래 기술 명세를 참고해서 [프로젝트 설명]을 구현해줘.

## 프로젝트 목표
[여기에 본인의 프로젝트 설명을 넣으세요]
예시: "요가 자세 교정 앱", "운동 폼 체크 앱", "무용 안무 연습 앱" 등

## 필수 구현 기능
1. 전면/후면 카메라 실시간 전환
2. 카메라 실시간 포즈 감지 + 스켈레톤 오버레이
3. 영상 파일에서 포즈 프레임 추출 (정답 모션)
4. 카메라 녹화하며 동시에 포즈 데이터 수집
5. 정답 모션 vs 사용자 모션 비교 → 점수 산출

## 기술 스택 (반드시 사용)
- Kotlin + Android SDK (minSdk 24, targetSdk 34)
- CameraX 1.3.1 (camera-core, camera-camera2, camera-lifecycle, camera-view, camera-video)
- Google ML Kit Pose Detection 18.0.0-beta5
- Media3 ExoPlayer 1.2.1 (영상 재생)
- Kotlinx Coroutines + Play Services (비동기 처리)
- ViewBinding

## 핵심 아키텍처 패턴

### 패턴 1: ML Kit 듀얼 모드 전략
실시간 카메라와 영상 파일 분석에 서로 다른 DetectorMode를 사용해야 해:

- **실시간 카메라** → `STREAM_MODE`
  - InputImage.fromMediaImage(mediaImage, rotationDegrees)
  - 이전 프레임 추적 활용 → 빠름
  - CameraX ImageAnalysis.Analyzer에서 사용

- **영상 파일 프레임** → `SINGLE_IMAGE_MODE`
  - InputImage.fromBitmap(bitmap, 0)
  - 프레임 독립 분석 → 정확함
  - MediaMetadataRetriever.getFrameAtTime()에서 추출한 Bitmap에 사용

### 패턴 2: 영상 → 포즈 프레임 추출 파이프라인
```kotlin
// 핵심 흐름
MediaMetadataRetriever.setDataSource(context, videoUri)
val duration = extractMetadata(METADATA_KEY_DURATION)
var timeMs = 0L
while (timeMs < duration) {
    val bitmap = retriever.getFrameAtTime(timeMs * 1000, OPTION_CLOSEST)
    val enhanced = enhanceBitmap(bitmap)  // 스크린 녹화용 전처리
    val inputImage = InputImage.fromBitmap(enhanced, 0)
    val pose = poseDetector.process(inputImage).await()  // 코루틴
    // → PoseFrame(timestamp, landmarks, angles) 저장
    timeMs += 100  // 10fps
}
```

### 패턴 3: 스크린/유튜브 영상 인식 개선 전처리
스크린 녹화나 유튜브 영상은 직접 카메라 촬영보다 ML Kit 인식률이 낮아.
반드시 아래 전처리를 적용해:

1. **해상도 부족 시 업스케일**: 가로/세로 중 작은 쪽이 480px 미만이면 비율 유지하며 업스케일
2. **대비 증폭**: 각 RGB 채널에 contrast factor 1.3 적용
   - `newValue = ((oldValue - 128) * 1.3 + 128).coerceIn(0, 255)`
3. SINGLE_IMAGE_MODE 필수 사용 (STREAM_MODE는 스크린 영상에서 심각하게 부정확)

### 패턴 4: 포즈 데이터 정규화 (체형/거리 독립적 비교)
사람마다 체형이 다르고 카메라 거리가 달라도 동일 동작이면 같은 점수가 나와야 해:

1. **이미지 좌표 정규화**: `x / imageWidth`, `y / imageHeight` (0~1 범위)
2. **위치 독립**: 힙 중심(좌우 엉덩이 중점) 기준 상대 좌표로 변환
3. **스케일 독립**: 어깨 너비(좌우 어깨 거리)로 나눠서 체형 차이 제거

```kotlin
val hipCenter = (leftHip + rightHip) / 2
val shoulderWidth = distance(leftShoulder, rightShoulder)
val normalizedX = (landmark.x - hipCenter.x) / shoulderWidth
val normalizedY = (landmark.y - hipCenter.y) / shoulderWidth
```

### 패턴 5: 3축 모션 비교 알고리즘

**축 1 — 각도 정확도 (가중치 40%)**
- 8개 관절 각도 비교: 양쪽 팔꿈치, 무릎, 어깨, 엉덩이
- 각도 계산: 벡터 내적 + arccos
- 점수: `max(0, 100 - angleDiff/30 * 100)` (30도 이상 차이 = 0점)

**축 2 — 좌표 정확도 (가중치 25%)**
- 13개 핵심 랜드마크의 정규화 좌표 비교
- 점수: `max(0, 100 - euclideanDistance * 100)` (1 body-width 이상 차이 = 0점)

**축 3 — 동작 흐름 (가중치 35%)**
- 연속 프레임 간 이동 벡터(dx, dy) 비교
- 방향 유사도: 코사인 유사도 (60%)
- 크기 유사도: min/max 비율 (40%)
- 둘 다 정지 상태면 100점

**시간 정렬**: 정답/사용자 영상 길이가 달라도 비율 매핑으로 정렬
```
정답 프레임의 상대 위치 = (timestamp - start) / totalDuration  // 0~1
→ 사용자 타임라인에서 같은 비율의 가장 가까운 프레임 매칭
```

**등급 체계**: S(95+) / A(85+) / B(70+) / C(55+) / D(40+) / F(39-)

### 패턴 6: 전면/후면 카메라 미러링
전면 카메라는 거울처럼 좌우 반전해야 자연스러워:
```kotlin
fun toViewX(imageX: Float): Float =
    if (isFrontCamera) (imageWidth - imageX) * scaleX  // 미러
    else imageX * scaleX                                // 원본
```
카메라 전환 시 CameraProvider.unbindAll() → 새 CameraSelector로 rebind 필수.

### 패턴 7: CameraX 3종 UseCase 동시 바인딩
Preview + ImageAnalysis + VideoCapture를 동시에 바인딩해야 해:
```kotlin
cameraProvider.bindToLifecycle(this, cameraSelector, preview, imageAnalysis, videoCapture)
```
일부 저사양 기기에서 3개 동시 바인딩이 실패할 수 있으므로,
실패 시 VideoCapture 빼고 Preview + ImageAnalysis만 바인딩하는 fallback 필수.

## 파일 구조 가이드

| 파일 | 역할 |
|------|------|
| MainActivity.kt | UI 제어, 카메라 전환, 녹화/업로드/비교 통합 |
| PoseAnalyzer.kt | CameraX ImageAnalysis.Analyzer → ML Kit STREAM_MODE |
| VideoPoseExtractor.kt | 영상 파일 → MediaMetadataRetriever → ML Kit SINGLE_IMAGE_MODE |
| PoseComparer.kt | PoseFrame 데이터 구조 + 3축 비교 엔진 |
| PoseOverlayView.kt | Canvas 기반 스켈레톤 렌더링 (미러링 지원) |
| PoseUtils.kt | 관절 각도 계산 (벡터 내적 + arccos) |

## 주의사항
- ML Kit Pose Detection은 1인 감지 전용. 다인 감지 필요 시 별도 처리.
- Bitmap은 사용 후 반드시 recycle() 호출 (메모리 누수 방지)
- MediaMetadataRetriever도 사용 후 release() 필수
- PoseDetector도 앱 종료 시 close() 호출
- ImageProxy는 반드시 onComplete에서 close() (안 하면 카메라 프리즈)
- RECORD_AUDIO 권한 없으면 withAudioEnabled() 호출하지 말 것
- Android 13+ 에서는 READ_MEDIA_VIDEO, 12 이하는 READ_EXTERNAL_STORAGE 사용

## 구현 순서
1. build.gradle 의존성 추가
2. AndroidManifest.xml 권한 선언
3. PoseUtils.kt (각도 계산 유틸)
4. PoseComparer.kt (데이터 구조 + 비교 로직)
5. PoseAnalyzer.kt (실시간 감지)
6. VideoPoseExtractor.kt (영상 프레임 추출)
7. PoseOverlayView.kt (시각화)
8. activity_main.xml (UI 레이아웃)
9. MainActivity.kt (전체 통합)

이 순서대로 하나씩 구현해줘. 각 파일은 완전한 코드로 작성하고,
빌드 에러가 없도록 import문도 빠짐없이 포함해줘.
```

---

## 프로젝트별 커스터마이징 가이드

### 요가/운동 앱으로 변경 시
프롬프트의 `[프로젝트 설명]` 부분을 아래처럼 변경:
```
"요가 자세 교정 앱을 만들어줘.
정답 자세는 사진 1장으로 등록하고 (영상 대신),
사용자가 실시간으로 카메라를 보며 자세를 잡으면
정답 자세와의 각도 차이를 실시간으로 색상(초록=정확, 빨강=부정확)으로 표시해줘."
```

### 비교 가중치 변경 시
프롬프트에 아래 추가:
```
비교 가중치를 다음과 같이 변경해줘:
- 각도 정확도: 60% (운동 폼에서는 각도가 가장 중요)
- 좌표 정확도: 10%
- 동작 흐름: 30%
```

### MediaPipe로 전환 시 (3D 포즈)
프롬프트의 기술 스택에서 ML Kit 대신:
```
- Google ML Kit 대신 MediaPipe Pose Landmarker를 사용해줘
- 33개 3D 랜드마크 (x, y, z + visibility)
- Z축도 비교에 포함하여 깊이 정확도도 산출
```

---

## 프롬프트 사용 팁

1. **한 번에 전체 요청**: 위 프롬프트를 한 번에 넣으면 전체 구조를 이해하고 일관성 있게 구현
2. **파일별 분리 요청**: 컨텍스트가 부족하면 "PoseComparer.kt부터 만들어줘" 같이 파일별 요청
3. **디버깅 시**: 에러 로그 + 해당 파일 코드를 함께 넣고 "이 에러 고쳐줘"
4. **확장 시**: "이 프로젝트에 DTW 시간 정렬을 추가해줘" 같이 기존 코드 컨텍스트와 함께 요청
