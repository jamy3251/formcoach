import type { KeypointFrame } from '@/context/FitnessContext';

interface Keypoint {
  name: string;
  x: number;
  y: number;
  score: number;
}

function poseDistance(a: Keypoint[], b: Keypoint[]): number | null {
  let totalDist = 0;
  let matchCount = 0;
  const len = Math.min(a.length, b.length, 17);

  for (let i = 0; i < len; i++) {
    if (a[i]?.score > 0.3 && b[i]?.score > 0.3) {
      const dx = a[i].x - b[i].x;
      const dy = a[i].y - b[i].y;
      totalDist += Math.sqrt(dx * dx + dy * dy);
      matchCount++;
    }
  }

  if (matchCount < 7) return null;
  return totalDist / matchCount;
}

export function compareToReference(
  liveKeypoints: Keypoint[],
  referenceFrames: KeypointFrame[],
): { score: number; bestFrameIdx: number } | null {
  if (referenceFrames.length === 0) return null;

  let bestDist = Infinity;
  let bestIdx = 0;

  for (let i = 0; i < referenceFrames.length; i++) {
    const dist = poseDistance(liveKeypoints, referenceFrames[i].keypoints);
    if (dist !== null && dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }

  if (bestDist === Infinity) return null;

  // Convert distance to score (0-100)
  // Typical normalized distances: 0.0 = perfect, 0.15 = good, 0.3 = poor
  const score = Math.max(0, Math.min(100, Math.round(100 - bestDist * 300)));

  return { score, bestFrameIdx: bestIdx };
}

export function generateComparisonFeedback(
  score: number,
): { message: string; severity: 'good' | 'warning' | 'danger' } {
  if (score >= 85) {
    return { message: '레퍼런스와 매우 유사한 폼이에요!', severity: 'good' };
  } else if (score >= 70) {
    return { message: '전체적으로 괜찮지만 약간의 차이가 있어요.', severity: 'warning' };
  } else if (score >= 50) {
    return { message: '레퍼런스 폼과 상당한 차이가 있어요. 영상을 확인하세요.', severity: 'warning' };
  } else {
    return { message: '자세를 점검하세요. 레퍼런스와 크게 다릅니다.', severity: 'danger' };
  }
}
