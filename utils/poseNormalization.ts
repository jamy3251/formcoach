/**
 * poseNormalization.ts
 *
 * PRD 기반 포즈 데이터 정규화 계층
 * 1. 이미지 좌표 정규화 (0~1)         — 이미 detectFromBase64에서 수행
 * 2. 힙 중심 기준 상대 좌표 변환       — 위치 독립
 * 3. 어깨 너비 기준 체형 스케일 보정    — 체형 독립
 * 4. 8개 관절 각도 계산 (벡터 내적 + arccos)
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Point2D {
  x: number;
  y: number;
}

export interface Keypoint {
  name: string;
  x: number; // 0~1 normalised to image
  y: number;
  score: number;
}

/** 정규화된 랜드마크 (힙 중심 기준, 어깨 너비 스케일) */
export interface NormalizedLandmark {
  name: string;
  /** 힙 중심 기준 상대 X (어깨 너비 단위) */
  rx: number;
  /** 힙 중심 기준 상대 Y (어깨 너비 단위) */
  ry: number;
  /** 원본 정규화 좌표 */
  ox: number;
  oy: number;
  score: number;
}

/** 8개 관절 각도 */
export interface JointAngles {
  leftElbow: number;
  rightElbow: number;
  leftShoulder: number;
  rightShoulder: number;
  leftHip: number;
  rightHip: number;
  leftKnee: number;
  rightKnee: number;
}

/** 정규화된 포즈 프레임 (PRD PoseFrame 구조) */
export interface NormalizedPoseFrame {
  timestampMs: number;
  landmarks: NormalizedLandmark[];
  angles: JointAngles;
  shoulderWidth: number; // 원본 좌표 기준 어깨 너비
  hipCenter: Point2D;    // 원본 좌표 기준 힙 중심
  quality: number;       // 유효 랜드마크 비율 (0~1)
}

/** 등급 체계 */
export type Grade = 'S' | 'A' | 'B' | 'C' | 'D' | 'F';

// ─── COCO 17 인덱스 상수 ──────────────────────────────────────────────────────

export const COCO = {
  NOSE: 0,
  LEFT_EYE: 1,
  RIGHT_EYE: 2,
  LEFT_EAR: 3,
  RIGHT_EAR: 4,
  LEFT_SHOULDER: 5,
  RIGHT_SHOULDER: 6,
  LEFT_ELBOW: 7,
  RIGHT_ELBOW: 8,
  LEFT_WRIST: 9,
  RIGHT_WRIST: 10,
  LEFT_HIP: 11,
  RIGHT_HIP: 12,
  LEFT_KNEE: 13,
  RIGHT_KNEE: 14,
  LEFT_ANKLE: 15,
  RIGHT_ANKLE: 16,
} as const;

/** 비교에 사용할 13개 핵심 랜드마크 인덱스 */
export const KEY_LANDMARKS = [
  COCO.NOSE,
  COCO.LEFT_SHOULDER, COCO.RIGHT_SHOULDER,
  COCO.LEFT_ELBOW, COCO.RIGHT_ELBOW,
  COCO.LEFT_WRIST, COCO.RIGHT_WRIST,
  COCO.LEFT_HIP, COCO.RIGHT_HIP,
  COCO.LEFT_KNEE, COCO.RIGHT_KNEE,
  COCO.LEFT_ANKLE, COCO.RIGHT_ANKLE,
] as const;

/** 최소 신뢰도 임계값 */
const MIN_CONFIDENCE = 0.3;

// ─── Math helpers ─────────────────────────────────────────────────────────────

export function euclideanDist(a: Point2D, b: Point2D): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

/** 벡터 내적 + arccos 로 세 점의 꼭짓점 각도 (도) 계산 */
export function angleBetween(a: Point2D, vertex: Point2D, c: Point2D): number {
  const abx = a.x - vertex.x;
  const aby = a.y - vertex.y;
  const cbx = c.x - vertex.x;
  const cby = c.y - vertex.y;
  const dot = abx * cbx + aby * cby;
  const mag = Math.sqrt(abx ** 2 + aby ** 2) * Math.sqrt(cbx ** 2 + cby ** 2);
  if (mag < 1e-10) return 0;
  return (Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180) / Math.PI;
}

/** 코사인 유사도 (-1~1) */
export function cosineSimilarity(a: Point2D, b: Point2D): number {
  const dot = a.x * b.x + a.y * b.y;
  const magA = Math.sqrt(a.x ** 2 + a.y ** 2);
  const magB = Math.sqrt(b.x ** 2 + b.y ** 2);
  if (magA < 1e-10 || magB < 1e-10) return 1; // 둘 다 정지 → 완전 유사
  return dot / (magA * magB);
}

// ─── Keypoint accessor ────────────────────────────────────────────────────────

function getKp(keypoints: Keypoint[], idx: number): Point2D | null {
  const kp = keypoints[idx];
  if (!kp || kp.score < MIN_CONFIDENCE) return null;
  return { x: kp.x, y: kp.y };
}

// ─── 8개 관절 각도 계산 ───────────────────────────────────────────────────────

export function computeJointAngles(keypoints: Keypoint[]): JointAngles {
  const kp = (idx: number) => getKp(keypoints, idx);

  const safeAngle = (a: Point2D | null, v: Point2D | null, c: Point2D | null): number => {
    if (!a || !v || !c) return -1; // 측정 불가
    return angleBetween(a, v, c);
  };

  return {
    // 팔꿈치: 어깨-팔꿈치-손목
    leftElbow: safeAngle(kp(COCO.LEFT_SHOULDER), kp(COCO.LEFT_ELBOW), kp(COCO.LEFT_WRIST)),
    rightElbow: safeAngle(kp(COCO.RIGHT_SHOULDER), kp(COCO.RIGHT_ELBOW), kp(COCO.RIGHT_WRIST)),
    // 어깨: 팔꿈치-어깨-엉덩이
    leftShoulder: safeAngle(kp(COCO.LEFT_ELBOW), kp(COCO.LEFT_SHOULDER), kp(COCO.LEFT_HIP)),
    rightShoulder: safeAngle(kp(COCO.RIGHT_ELBOW), kp(COCO.RIGHT_SHOULDER), kp(COCO.RIGHT_HIP)),
    // 엉덩이: 어깨-엉덩이-무릎
    leftHip: safeAngle(kp(COCO.LEFT_SHOULDER), kp(COCO.LEFT_HIP), kp(COCO.LEFT_KNEE)),
    rightHip: safeAngle(kp(COCO.RIGHT_SHOULDER), kp(COCO.RIGHT_HIP), kp(COCO.RIGHT_KNEE)),
    // 무릎: 엉덩이-무릎-발목
    leftKnee: safeAngle(kp(COCO.LEFT_HIP), kp(COCO.LEFT_KNEE), kp(COCO.LEFT_ANKLE)),
    rightKnee: safeAngle(kp(COCO.RIGHT_HIP), kp(COCO.RIGHT_KNEE), kp(COCO.RIGHT_ANKLE)),
  };
}

// ─── 좌표 정규화 (힙 중심 + 어깨 너비 스케일) ──────────────────────────────────

export function normalizeKeypoints(keypoints: Keypoint[]): {
  landmarks: NormalizedLandmark[];
  shoulderWidth: number;
  hipCenter: Point2D;
  quality: number;
} {
  const lHip = getKp(keypoints, COCO.LEFT_HIP);
  const rHip = getKp(keypoints, COCO.RIGHT_HIP);
  const lShoulder = getKp(keypoints, COCO.LEFT_SHOULDER);
  const rShoulder = getKp(keypoints, COCO.RIGHT_SHOULDER);

  // 힙 중심 계산 (양쪽 중 하나만 있으면 해당 점 사용)
  const hipCenter: Point2D = {
    x: lHip && rHip ? (lHip.x + rHip.x) / 2 : (lHip?.x ?? rHip?.x ?? 0.5),
    y: lHip && rHip ? (lHip.y + rHip.y) / 2 : (lHip?.y ?? rHip?.y ?? 0.5),
  };

  // 어깨 너비 (정규화 스케일 기준)
  const shoulderWidth = lShoulder && rShoulder
    ? euclideanDist(lShoulder, rShoulder)
    : 0.25; // 기본값 (전형적인 어깨 너비 비율)

  // shoulderWidth가 너무 작으면 분모 보호
  const scale = Math.max(shoulderWidth, 0.05);

  let validCount = 0;
  const landmarks: NormalizedLandmark[] = keypoints.map(kp => {
    if (kp.score >= MIN_CONFIDENCE) validCount++;
    return {
      name: kp.name,
      rx: (kp.x - hipCenter.x) / scale,
      ry: (kp.y - hipCenter.y) / scale,
      ox: kp.x,
      oy: kp.y,
      score: kp.score,
    };
  });

  return {
    landmarks,
    shoulderWidth,
    hipCenter,
    quality: keypoints.length > 0 ? validCount / keypoints.length : 0,
  };
}

// ─── NormalizedPoseFrame 생성 ─────────────────────────────────────────────────

export function createNormalizedPoseFrame(
  keypoints: Keypoint[],
  timestampMs: number,
): NormalizedPoseFrame {
  const { landmarks, shoulderWidth, hipCenter, quality } = normalizeKeypoints(keypoints);
  const angles = computeJointAngles(keypoints);

  return {
    timestampMs,
    landmarks,
    angles,
    shoulderWidth,
    hipCenter,
    quality,
  };
}

// ─── 유효성 검증 ──────────────────────────────────────────────────────────────

/** 캘리브레이션에 필요한 최소 키포인트가 유효한지 검증 */
export function validateCalibrationKeypoints(
  keypoints: Keypoint[],
  stepIndex: number,
): { valid: boolean; missingJoints: string[]; confidenceScore: number } {
  const missing: string[] = [];
  let totalScore = 0;
  let checkedCount = 0;

  const check = (idx: number, label: string) => {
    const kp = keypoints[idx];
    checkedCount++;
    if (!kp || kp.score < MIN_CONFIDENCE) {
      missing.push(label);
    } else {
      totalScore += kp.score;
    }
  };

  switch (stepIndex) {
    case 0: // 정면 서기 — 전신 필요
      check(COCO.NOSE, '코');
      check(COCO.LEFT_SHOULDER, '왼쪽 어깨');
      check(COCO.RIGHT_SHOULDER, '오른쪽 어깨');
      check(COCO.LEFT_HIP, '왼쪽 엉덩이');
      check(COCO.RIGHT_HIP, '오른쪽 엉덩이');
      check(COCO.LEFT_ANKLE, '왼쪽 발목');
      check(COCO.RIGHT_ANKLE, '오른쪽 발목');
      break;
    case 1: // 팔 벌리기 — 상체 + 손목 필요
      check(COCO.LEFT_SHOULDER, '왼쪽 어깨');
      check(COCO.RIGHT_SHOULDER, '오른쪽 어깨');
      check(COCO.LEFT_WRIST, '왼쪽 손목');
      check(COCO.RIGHT_WRIST, '오른쪽 손목');
      break;
    case 2: // 스쿼트 1회 — 하체 필요
    case 3: // 스쿼트 2회
      check(COCO.LEFT_HIP, '왼쪽 엉덩이');
      check(COCO.RIGHT_HIP, '오른쪽 엉덩이');
      check(COCO.LEFT_KNEE, '왼쪽 무릎');
      check(COCO.RIGHT_KNEE, '오른쪽 무릎');
      check(COCO.LEFT_ANKLE, '왼쪽 발목');
      check(COCO.RIGHT_ANKLE, '오른쪽 발목');
      break;
    case 4: // 오버헤드 리치 — 어깨 + 팔 필요
      check(COCO.LEFT_SHOULDER, '왼쪽 어깨');
      check(COCO.RIGHT_SHOULDER, '오른쪽 어깨');
      check(COCO.LEFT_WRIST, '왼쪽 손목');
      check(COCO.RIGHT_WRIST, '오른쪽 손목');
      check(COCO.LEFT_HIP, '왼쪽 엉덩이');
      check(COCO.RIGHT_HIP, '오른쪽 엉덩이');
      break;
  }

  return {
    valid: missing.length === 0,
    missingJoints: missing,
    confidenceScore: checkedCount > 0 ? totalScore / checkedCount : 0,
  };
}

/** 프레임 품질 점수 (0~1) — 더 높을수록 좋음 */
export function frameQualityScore(keypoints: Keypoint[]): number {
  if (keypoints.length === 0) return 0;
  const validKps = keypoints.filter(kp => kp.score >= MIN_CONFIDENCE);
  const coverageScore = validKps.length / 17; // 17개 중 몇 개 감지
  const avgConfidence = validKps.length > 0
    ? validKps.reduce((sum, kp) => sum + kp.score, 0) / validKps.length
    : 0;
  return coverageScore * 0.5 + avgConfidence * 0.5;
}

// ─── 등급 산출 ────────────────────────────────────────────────────────────────

export function scoreToGrade(score: number): Grade {
  if (score >= 95) return 'S';
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  if (score >= 55) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

export function gradeToKorean(grade: Grade): string {
  switch (grade) {
    case 'S': return '완벽';
    case 'A': return '훌륭';
    case 'B': return '양호';
    case 'C': return '보통';
    case 'D': return '미흡';
    case 'F': return '부족';
  }
}
