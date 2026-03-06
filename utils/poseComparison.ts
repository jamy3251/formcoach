/**
 * poseComparison.ts
 *
 * PRD 3.4 — 모션 비교 엔진
 *
 * 3축 비교 구조:
 *   축 1: 각도 정확도 (40%) — 8개 관절각, 30도 허용 범위
 *   축 2: 좌표 정확도 (25%) — 13개 핵심 랜드마크, 힙 중심 + 어깨 너비 정규화
 *   축 3: 동작 흐름  (35%) — 이동 벡터 방향(코사인유사도 60%) + 크기비율(40%)
 *
 * 시간 정렬: 비율 매핑 (0~1 → 정답/사용자 프레임 매칭)
 * 등급 체계: S(95+) / A(85+) / B(70+) / C(55+) / D(40+) / F(39-)
 */

import type { KeypointFrame } from '@/context/FitnessContext';
import {
  type JointAngles,
  type Grade,
  type Keypoint,
  normalizeKeypoints,
  computeJointAngles,
  cosineSimilarity,
  euclideanDist,
  scoreToGrade,
  gradeToKorean,
  KEY_LANDMARKS,
} from './poseNormalization';

// ─── 가중치 ───────────────────────────────────────────────────────────────────

const WEIGHT_ANGLE = 0.40;
const WEIGHT_COORD = 0.25;
const WEIGHT_FLOW = 0.35;

const ANGLE_TOLERANCE_DEG = 30; // 각도 허용 범위
const MIN_CONFIDENCE = 0.3;

// ─── 축 1: 각도 정확도 (40%) ──────────────────────────────────────────────────

function computeAngleScore(refAngles: JointAngles, userAngles: JointAngles): number {
  const pairs: [number, number][] = [
    [refAngles.leftElbow, userAngles.leftElbow],
    [refAngles.rightElbow, userAngles.rightElbow],
    [refAngles.leftShoulder, userAngles.leftShoulder],
    [refAngles.rightShoulder, userAngles.rightShoulder],
    [refAngles.leftHip, userAngles.leftHip],
    [refAngles.rightHip, userAngles.rightHip],
    [refAngles.leftKnee, userAngles.leftKnee],
    [refAngles.rightKnee, userAngles.rightKnee],
  ];

  let totalScore = 0;
  let validCount = 0;

  for (const [ref, user] of pairs) {
    // -1 은 측정 불가
    if (ref < 0 || user < 0) continue;
    const diff = Math.abs(ref - user);
    // max(0, 100 - diff/30 * 100)
    const score = Math.max(0, 100 - (diff / ANGLE_TOLERANCE_DEG) * 100);
    totalScore += score;
    validCount++;
  }

  return validCount > 0 ? totalScore / validCount : 0;
}

// ─── 축 2: 좌표 정확도 (25%) ──────────────────────────────────────────────────

function computeCoordScore(
  refKeypoints: Keypoint[],
  userKeypoints: Keypoint[],
): number {
  // 정규화: 힙 중심 기준 상대좌표, 어깨 너비 스케일
  const refNorm = normalizeKeypoints(refKeypoints);
  const userNorm = normalizeKeypoints(userKeypoints);

  let totalScore = 0;
  let validCount = 0;

  for (const idx of KEY_LANDMARKS) {
    const refLm = refNorm.landmarks[idx];
    const userLm = userNorm.landmarks[idx];
    if (!refLm || !userLm) continue;
    if (refLm.score < MIN_CONFIDENCE || userLm.score < MIN_CONFIDENCE) continue;

    const dist = euclideanDist(
      { x: refLm.rx, y: refLm.ry },
      { x: userLm.rx, y: userLm.ry },
    );
    // max(0, 100 - dist * 100) — 1 body-width 이상 차이 = 0점
    const score = Math.max(0, 100 - dist * 100);
    totalScore += score;
    validCount++;
  }

  return validCount >= 7 ? totalScore / validCount : 0;
}

// ─── 축 3: 동작 흐름 (35%) ───────────────────────────────────────────────────

interface MotionVector {
  dx: number;
  dy: number;
}

function computeMotionVectors(
  prevKeypoints: Keypoint[],
  currKeypoints: Keypoint[],
): MotionVector[] {
  const vectors: MotionVector[] = [];
  for (const idx of KEY_LANDMARKS) {
    const prev = prevKeypoints[idx];
    const curr = currKeypoints[idx];
    if (prev && curr && prev.score >= MIN_CONFIDENCE && curr.score >= MIN_CONFIDENCE) {
      vectors.push({ dx: curr.x - prev.x, dy: curr.y - prev.y });
    } else {
      vectors.push({ dx: 0, dy: 0 });
    }
  }
  return vectors;
}

function computeFlowScore(
  refVectors: MotionVector[],
  userVectors: MotionVector[],
): number {
  let totalScore = 0;
  let validCount = 0;

  const len = Math.min(refVectors.length, userVectors.length);
  for (let i = 0; i < len; i++) {
    const rv = refVectors[i];
    const uv = userVectors[i];

    const rMag = Math.sqrt(rv.dx ** 2 + rv.dy ** 2);
    const uMag = Math.sqrt(uv.dx ** 2 + uv.dy ** 2);

    // 둘 다 정지 상태 → 100점
    if (rMag < 0.005 && uMag < 0.005) {
      totalScore += 100;
      validCount++;
      continue;
    }

    // 방향 유사도: 코사인 유사도 (0~1 변환) → 60%
    const cosSim = cosineSimilarity(
      { x: rv.dx, y: rv.dy },
      { x: uv.dx, y: uv.dy },
    );
    const directionScore = ((cosSim + 1) / 2) * 100; // -1~1 → 0~100

    // 크기 유사도: min/max 비율 → 40%
    const maxMag = Math.max(rMag, uMag, 0.001);
    const minMag = Math.min(rMag, uMag);
    const magnitudeScore = (minMag / maxMag) * 100;

    totalScore += directionScore * 0.6 + magnitudeScore * 0.4;
    validCount++;
  }

  return validCount > 0 ? totalScore / validCount : 0;
}

// ─── 시간 정렬 (비율 매핑) ────────────────────────────────────────────────────

function alignFramesByRatio(
  refFrames: KeypointFrame[],
  userFrames: KeypointFrame[],
): { refIdx: number; userIdx: number }[] {
  if (refFrames.length === 0 || userFrames.length === 0) return [];

  const refStart = refFrames[0].timestamp;
  const refEnd = refFrames[refFrames.length - 1].timestamp;
  const refDuration = refEnd - refStart || 1;

  const userStart = userFrames[0].timestamp;
  const userEnd = userFrames[userFrames.length - 1].timestamp;
  const userDuration = userEnd - userStart || 1;

  const pairs: { refIdx: number; userIdx: number }[] = [];

  for (let ri = 0; ri < refFrames.length; ri++) {
    // 정답 프레임의 상대 위치 (0~1)
    const ratio = (refFrames[ri].timestamp - refStart) / refDuration;

    // 사용자 타임라인에서 같은 비율의 가장 가까운 프레임 매칭
    const targetTime = userStart + ratio * userDuration;
    let bestIdx = 0;
    let bestDiff = Infinity;
    for (let ui = 0; ui < userFrames.length; ui++) {
      const diff = Math.abs(userFrames[ui].timestamp - targetTime);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = ui;
      }
    }

    pairs.push({ refIdx: ri, userIdx: bestIdx });
  }

  return pairs;
}

// ─── 종합 비교 결과 ───────────────────────────────────────────────────────────

export interface ComparisonResult {
  /** 종합 점수 (0~100) */
  totalScore: number;
  /** 등급 */
  grade: Grade;
  /** 등급 한국어 */
  gradeKo: string;
  /** 축별 점수 */
  angleScore: number;
  coordScore: number;
  flowScore: number;
  /** 매칭된 프레임 수 */
  matchedFrames: number;
  /** 피드백 */
  feedback: { message: string; severity: 'good' | 'warning' | 'danger' };
}

// ─── 메인: 시퀀스 비교 (영상 vs 영상) ────────────────────────────────────────

/**
 * 정답 영상의 KeypointFrame 시퀀스 vs 사용자 영상의 KeypointFrame 시퀀스를
 * 비율 매핑으로 시간 정렬 후 3축 비교하여 종합 점수를 산출합니다.
 */
export function compareSequences(
  referenceFrames: KeypointFrame[],
  userFrames: KeypointFrame[],
): ComparisonResult | null {
  if (referenceFrames.length < 2 || userFrames.length < 2) return null;

  const pairs = alignFramesByRatio(referenceFrames, userFrames);
  if (pairs.length === 0) return null;

  let totalAngle = 0;
  let totalCoord = 0;
  let totalFlow = 0;
  let flowCount = 0;

  for (let i = 0; i < pairs.length; i++) {
    const { refIdx, userIdx } = pairs[i];
    const refKps = referenceFrames[refIdx].keypoints;
    const userKps = userFrames[userIdx].keypoints;

    // 축 1: 각도 정확도
    const refAngles = computeJointAngles(refKps);
    const userAngles = computeJointAngles(userKps);
    totalAngle += computeAngleScore(refAngles, userAngles);

    // 축 2: 좌표 정확도
    totalCoord += computeCoordScore(refKps, userKps);

    // 축 3: 동작 흐름 (이전 프레임 필요)
    if (i > 0) {
      const prevPair = pairs[i - 1];
      const refVectors = computeMotionVectors(
        referenceFrames[prevPair.refIdx].keypoints,
        refKps,
      );
      const userVectors = computeMotionVectors(
        userFrames[prevPair.userIdx].keypoints,
        userKps,
      );
      totalFlow += computeFlowScore(refVectors, userVectors);
      flowCount++;
    }
  }

  const angleScore = totalAngle / pairs.length;
  const coordScore = totalCoord / pairs.length;
  const flowScore = flowCount > 0 ? totalFlow / flowCount : 50; // 프레임 1개면 기본 50

  const totalScore = Math.round(
    angleScore * WEIGHT_ANGLE +
    coordScore * WEIGHT_COORD +
    flowScore * WEIGHT_FLOW,
  );

  const clampedScore = Math.max(0, Math.min(100, totalScore));
  const grade = scoreToGrade(clampedScore);

  return {
    totalScore: clampedScore,
    grade,
    gradeKo: gradeToKorean(grade),
    angleScore: Math.round(angleScore),
    coordScore: Math.round(coordScore),
    flowScore: Math.round(flowScore),
    matchedFrames: pairs.length,
    feedback: generateComparisonFeedback(clampedScore),
  };
}

// ─── 실시간 단일 프레임 비교 (기존 API 호환) ──────────────────────────────────

/**
 * 실시간 사용자 키포인트 vs 레퍼런스 시퀀스에서 가장 유사한 프레임 찾기
 * 3축 중 각도(40%) + 좌표(60%)로 비교 (흐름은 단일 프레임에서 불가)
 */
export function compareToReference(
  liveKeypoints: { name: string; x: number; y: number; score: number }[],
  referenceFrames: KeypointFrame[],
): { score: number; bestFrameIdx: number; grade: Grade; gradeKo: string } | null {
  if (referenceFrames.length === 0) return null;

  let bestScore = -1;
  let bestIdx = 0;

  for (let i = 0; i < referenceFrames.length; i++) {
    const refKps = referenceFrames[i].keypoints;

    // 각도 비교
    const refAngles = computeJointAngles(refKps);
    const userAngles = computeJointAngles(liveKeypoints);
    const angleScore = computeAngleScore(refAngles, userAngles);

    // 좌표 비교
    const coordScore = computeCoordScore(refKps, liveKeypoints);

    // 단일 프레임이므로 각도 40% + 좌표 60% (흐름 없음)
    const combined = angleScore * 0.4 + coordScore * 0.6;

    if (combined > bestScore) {
      bestScore = combined;
      bestIdx = i;
    }
  }

  if (bestScore < 0) return null;

  const score = Math.max(0, Math.min(100, Math.round(bestScore)));
  const grade = scoreToGrade(score);
  return {
    score,
    bestFrameIdx: bestIdx,
    grade,
    gradeKo: gradeToKorean(grade),
  };
}

// ─── 피드백 생성 (등급 기반) ──────────────────────────────────────────────────

export function generateComparisonFeedback(
  score: number,
): { message: string; severity: 'good' | 'warning' | 'danger' } {
  const grade = scoreToGrade(score);
  switch (grade) {
    case 'S':
      return { message: '완벽해요! 레퍼런스와 거의 동일한 폼이에요!', severity: 'good' };
    case 'A':
      return { message: '훌륭해요! 레퍼런스와 매우 유사한 폼이에요.', severity: 'good' };
    case 'B':
      return { message: '전체적으로 괜찮지만 일부 관절의 차이가 있어요.', severity: 'warning' };
    case 'C':
      return { message: '레퍼런스 폼과 상당한 차이가 있어요. 영상을 확인하세요.', severity: 'warning' };
    case 'D':
      return { message: '자세를 점검하세요. 여러 관절에서 큰 차이가 감지돼요.', severity: 'danger' };
    case 'F':
      return { message: '자세를 처음부터 다시 확인해주세요.', severity: 'danger' };
  }
}
