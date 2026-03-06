/**
 * realTimeAnalysis.ts
 *
 * Pure analysis functions replacing all fake/random data generation.
 * Connects ML Kit keypoints → real ROM, symmetry, tempo, phase, muscle, and error analysis.
 */

import { computeJointAngles, type Keypoint, type JointAngles } from './poseNormalization';
import type { ExerciseTemplate, MuscleActivation } from '@/context/FitnessContext';

// ─── Joint Name Mapping (Korean template names → JointAngles fields) ─────────

const JOINT_MAP: Record<string, (keyof JointAngles)[]> = {
  '무릎': ['leftKnee', 'rightKnee'],
  '골반': ['leftHip', 'rightHip'],
  '팔꿈치': ['leftElbow', 'rightElbow'],
  '어깨': ['leftShoulder', 'rightShoulder'],
  '척추': ['leftHip', 'rightHip'],       // approximate via hip angles
  '상체': ['leftHip', 'rightHip'],        // approximate via hip angles
  '앞 무릎': ['leftKnee'],
  '뒤 무릎': ['rightKnee'],
  '발목': ['leftKnee', 'rightKnee'],     // no ankle angle in 8-joint model, approximate via knee
};

// ─── Phase Detection ─────────────────────────────────────────────────────────

export interface PhaseResult {
  phaseIndex: number;
  phaseName: string;
}

/**
 * Determine movement phase from joint angles relative to template ranges.
 * Maps angle position within {min, max, optimal} to the 4 template phases.
 */
export function detectMovementPhase(
  keypoints: Keypoint[],
  template: ExerciseTemplate,
  prevPhaseIndex: number,
): PhaseResult {
  const phases = template.phases;
  if (phases.length === 0) return { phaseIndex: 0, phaseName: '준비' };

  const angles = computeJointAngles(keypoints);

  // Use the primary joint (first keyAngle) for phase detection
  const primaryAngle = template.keyAngles[0];
  if (!primaryAngle) return { phaseIndex: prevPhaseIndex, phaseName: phases[prevPhaseIndex] || '준비' };

  const fields = JOINT_MAP[primaryAngle.joint];
  if (!fields) return { phaseIndex: prevPhaseIndex, phaseName: phases[prevPhaseIndex] || '준비' };

  // Get average angle across mapped joints (skip invalid -1 values)
  let sum = 0;
  let count = 0;
  for (const field of fields) {
    const val = angles[field];
    if (val >= 0) { sum += val; count++; }
  }
  if (count === 0) return { phaseIndex: prevPhaseIndex, phaseName: phases[prevPhaseIndex] || '준비' };

  const avgAngle = sum / count;
  const { min, max, optimal } = primaryAngle;
  const range = max - min;
  if (range <= 0) return { phaseIndex: prevPhaseIndex, phaseName: phases[prevPhaseIndex] || '준비' };

  // Normalize position: 0 = at min (contracted), 1 = at max (extended)
  const position = Math.max(0, Math.min(1, (avgAngle - min) / range));

  // Map position to 4 phases (assuming 4 phases in template)
  // Near max (extended) → phase 0 (standing/top)
  // Descending (between) → phase 1
  // Near optimal/min (contracted) → phase 2 (bottom)
  // Ascending (between) → phase 3
  let phaseIndex: number;
  if (position > 0.75) {
    phaseIndex = 0; // Top/standing
  } else if (position < 0.35) {
    phaseIndex = 2; // Bottom/contracted
  } else if (prevPhaseIndex <= 1) {
    phaseIndex = 1; // Descending
  } else {
    phaseIndex = 3; // Ascending
  }

  // Clamp to available phases
  phaseIndex = Math.min(phaseIndex, phases.length - 1);

  return {
    phaseIndex,
    phaseName: phases[phaseIndex],
  };
}

// ─── ROM Percent ─────────────────────────────────────────────────────────────

/**
 * Compute Range of Motion percentage from actual joint angles vs template ranges.
 * For each template keyAngle: measure how far toward optimal the joint has traveled from max (standing).
 */
export function computeROMPercent(keypoints: Keypoint[], template: ExerciseTemplate): number {
  const angles = computeJointAngles(keypoints);
  let totalRom = 0;
  let validCount = 0;

  for (const ka of template.keyAngles) {
    const fields = JOINT_MAP[ka.joint];
    if (!fields) continue;

    let sum = 0;
    let cnt = 0;
    for (const field of fields) {
      const val = angles[field];
      if (val >= 0) { sum += val; cnt++; }
    }
    if (cnt === 0) continue;

    const avgAngle = sum / cnt;
    const fullRange = Math.abs(ka.max - ka.optimal);
    if (fullRange <= 0) continue;

    // How far has the angle traveled from max toward optimal
    const traveled = Math.abs(ka.max - avgAngle);
    const rom = Math.min(100, (traveled / fullRange) * 100);
    totalRom += rom;
    validCount++;
  }

  return validCount > 0 ? Math.round(totalRom / validCount) : 50;
}

// ─── Symmetry Score ──────────────────────────────────────────────────────────

/** Bilateral pairs for symmetry comparison */
const BILATERAL_PAIRS: [keyof JointAngles, keyof JointAngles][] = [
  ['leftElbow', 'rightElbow'],
  ['leftShoulder', 'rightShoulder'],
  ['leftHip', 'rightHip'],
  ['leftKnee', 'rightKnee'],
];

/**
 * Compare left vs right joint angles across 4 bilateral pairs.
 * Score = 100 - average percentage difference.
 */
export function computeSymmetryScore(keypoints: Keypoint[]): number {
  const angles = computeJointAngles(keypoints);
  let totalScore = 0;
  let validCount = 0;

  for (const [left, right] of BILATERAL_PAIRS) {
    const lVal = angles[left];
    const rVal = angles[right];
    if (lVal < 0 || rVal < 0) continue;

    const diff = Math.abs(lVal - rVal);
    const maxAngle = Math.max(lVal, rVal, 1); // avoid division by zero
    const pairScore = Math.max(0, 100 - (diff / maxAngle) * 100);
    totalScore += pairScore;
    validCount++;
  }

  return validCount > 0 ? Math.round(totalScore / validCount) : 85;
}

// ─── Tempo Analysis ──────────────────────────────────────────────────────────

export interface TempoResult {
  avgTempo: number;
  consistency: number;
}

/**
 * Compute tempo metrics from rep completion timestamps.
 * avgTempo = average seconds per rep.
 * consistency = 100 - coefficient of variation (higher = more consistent).
 */
export function computeTempo(repTimestamps: number[]): TempoResult {
  if (repTimestamps.length < 2) {
    return { avgTempo: 0, consistency: 0 };
  }

  const intervals: number[] = [];
  for (let i = 1; i < repTimestamps.length; i++) {
    intervals.push((repTimestamps[i] - repTimestamps[i - 1]) / 1000); // ms → seconds
  }

  const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  if (avg <= 0) return { avgTempo: 0, consistency: 0 };

  const variance = intervals.reduce((sum, v) => sum + (v - avg) ** 2, 0) / intervals.length;
  const stdDev = Math.sqrt(variance);
  const cv = stdDev / avg; // coefficient of variation

  return {
    avgTempo: Math.round(avg * 10) / 10, // 1 decimal place
    consistency: Math.round(Math.max(0, Math.min(100, (1 - cv) * 100))),
  };
}

// ─── Muscle Activation ───────────────────────────────────────────────────────

/**
 * Return exercise-specific muscle activation from template (static but real biomechanical data).
 */
export function getMuscleActivation(template: ExerciseTemplate | undefined): MuscleActivation[] {
  if (!template || !template.muscleActivationMap || template.muscleActivationMap.length === 0) {
    return [{ muscle: '전신', estimatedLoad: 50 }];
  }
  return template.muscleActivationMap;
}

// ─── Form Error Detection ────────────────────────────────────────────────────

export interface FormError {
  id: string;
  label: string;
  severity: 'warning' | 'danger';
  cueKo: string;
}

/**
 * Check each joint angle against template keyAngles min/max bounds.
 * When out of range, find matching commonErrors entry.
 */
export function detectFormErrors(
  keypoints: Keypoint[],
  template: ExerciseTemplate,
): FormError[] {
  const angles = computeJointAngles(keypoints);
  const errors: FormError[] = [];
  const seenIds = new Set<string>();

  for (const ka of template.keyAngles) {
    const fields = JOINT_MAP[ka.joint];
    if (!fields) continue;

    for (const field of fields) {
      const val = angles[field];
      if (val < 0) continue; // unmeasurable

      const margin = (ka.max - ka.min) * 0.1; // 10% tolerance margin
      const isBelow = val < ka.min - margin;
      const isAbove = val > ka.max + margin;

      if (!isBelow && !isAbove) continue;

      // Find the most relevant common error for this joint violation
      const matchingError = findMatchingError(template, ka.joint, isBelow, isAbove);
      if (matchingError && !seenIds.has(matchingError.id)) {
        seenIds.add(matchingError.id);
        errors.push(matchingError);
      }
    }
  }

  return errors;
}

function findMatchingError(
  template: ExerciseTemplate,
  joint: string,
  isBelow: boolean,
  _isAbove: boolean,
): FormError | null {
  if (!template.commonErrors || template.commonErrors.length === 0) return null;

  // Simple heuristic: match errors based on joint keyword
  const jointKeywords: Record<string, string[]> = {
    '무릎': ['knee', '무릎', 'depth', '깊이'],
    '골반': ['hip', '골반', '엉덩이', 'back', '허리'],
    '팔꿈치': ['elbow', '팔꿈치', 'arm'],
    '어깨': ['shoulder', '어깨', 'press'],
    '척추': ['back', '허리', '척추', 'spine', 'round'],
    '상체': ['torso', '상체', 'lean', '기울'],
    '앞 무릎': ['knee', '무릎', 'toe', '전진'],
    '뒤 무릎': ['knee', '무릎'],
  };

  const keywords = jointKeywords[joint] || [];
  for (const error of template.commonErrors) {
    const errorText = (error.id + ' ' + error.label).toLowerCase();
    if (keywords.some(kw => errorText.includes(kw))) {
      return error;
    }
  }

  // If isBelow (under-range, e.g., insufficient depth), pick first error as fallback
  if (isBelow && template.commonErrors.length > 0) {
    return template.commonErrors[0];
  }

  return null;
}

// ─── Helper: estimate reps from keypoint frames (Y-movement cycle detection) ─

/**
 * Same algorithm as detectRepFromKeypoints in program-session:
 * Track average Y of shoulders+hips, detect down→up cycles.
 */
export function estimateRepsFromFrames(
  frames: { keypoints: { name: string; x: number; y: number; score: number }[] }[],
): number {
  if (frames.length < 3) return 0;

  let reps = 0;
  let prevAvgY: number | null = null;
  let phase: 'up' | 'down' | 'none' = 'none';
  const threshold = 0.015;

  for (const frame of frames) {
    const indices = [5, 6, 11, 12]; // L/R shoulders + L/R hips
    let sumY = 0;
    let count = 0;
    for (const idx of indices) {
      const kp = frame.keypoints[idx];
      if (kp && kp.score > 0.3) {
        sumY += kp.y;
        count++;
      }
    }
    if (count < 2) continue;
    const avgY = sumY / count;

    if (prevAvgY === null) {
      prevAvgY = avgY;
      continue;
    }

    const delta = avgY - prevAvgY;
    if (delta > threshold && phase !== 'down') {
      phase = 'down';
    } else if (delta < -threshold && phase === 'down') {
      phase = 'up';
      reps++;
    }

    prevAvgY = avgY;
  }

  return reps;
}
