import { useState, useEffect, useRef, useCallback } from 'react';
import { Platform } from 'react-native';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface DetectedKeypoint {
  name: string;
  x: number;   // 0–1 normalised (÷ image width)
  y: number;   // 0–1 normalised (÷ image height)
  score: number;
}

export interface UsePoseDetectionResult {
  isModelLoaded: boolean;
  modelError: string | null;
  detectFromBase64: (base64: string, width: number, height: number) => Promise<DetectedKeypoint[] | null>;
}

// ─── COCO 17 keypoint names (output order) ──────────────────────────────────

const COCO_NAMES = [
  'nose', 'left_eye', 'right_eye', 'left_ear', 'right_ear',
  'left_shoulder', 'right_shoulder', 'left_elbow', 'right_elbow',
  'left_wrist', 'right_wrist', 'left_hip', 'right_hip',
  'left_knee', 'right_knee', 'left_ankle', 'right_ankle',
] as const;

// ─── ML Kit BlazePose 33 → COCO 17 mapping ─────────────────────────────────
// Maps ML Kit landmark type index to COCO 17 index.

const MLKIT_TO_COCO: [number, number][] = [
  [0, 0],   // nose → nose
  [2, 1],   // left_eye_outer → left_eye
  [5, 2],   // right_eye_outer → right_eye
  [7, 3],   // left_ear → left_ear
  [8, 4],   // right_ear → right_ear
  [11, 5],  // left_shoulder → left_shoulder
  [12, 6],  // right_shoulder → right_shoulder
  [13, 7],  // left_elbow → left_elbow
  [14, 8],  // right_elbow → right_elbow
  [15, 9],  // left_wrist → left_wrist
  [16, 10], // right_wrist → right_wrist
  [23, 11], // left_hip → left_hip
  [24, 12], // right_hip → right_hip
  [25, 13], // left_knee → left_knee
  [26, 14], // right_knee → right_knee
  [27, 15], // left_ankle → left_ankle
  [28, 16], // right_ankle → right_ankle
];

// Build a lookup: ML Kit type → COCO index
const mlkitTypeToCoco = new Map<number, number>(MLKIT_TO_COCO);

// ─── Web-only helpers (TF.js) ────────────────────────────────────────────────

interface TFKeypoint {
  x: number;
  y: number;
  score?: number;
  name?: string;
}

interface TFPose {
  keypoints: TFKeypoint[];
}

function mapTFPoses(poses: TFPose[], w: number, h: number): DetectedKeypoint[] | null {
  const kps = poses[0]?.keypoints;
  if (!kps || kps.length === 0) return null;
  return kps.map((kp, i) => ({
    name: kp.name ?? COCO_NAMES[i] ?? `kp_${i}`,
    x: kp.x / w,
    y: kp.y / h,
    score: kp.score ?? 0,
  }));
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function usePoseDetection(): UsePoseDetectionResult {
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const detectorRef = useRef<any>(null);
  const isMountedRef = useRef(true);
  const isNative = Platform.OS !== 'web';

  useEffect(() => {
    isMountedRef.current = true;

    if (isNative) {
      // Native: ML Kit model is bundled — no loading required
      setIsModelLoaded(true);
    } else {
      // Web: load TensorFlow.js + MoveNet as before
      void (async () => {
        try {
          const tf = await import('@tensorflow/tfjs');
          await tf.ready();

          const pd = await import('@tensorflow-models/pose-detection');
          const detector = await pd.createDetector(
            pd.SupportedModels.MoveNet,
            { modelType: pd.movenet.modelType.SINGLEPOSE_LIGHTNING },
          );

          if (!isMountedRef.current) {
            detector.dispose();
            return;
          }

          detectorRef.current = detector;
          setIsModelLoaded(true);
        } catch (err: unknown) {
          if (!isMountedRef.current) return;
          const msg = err instanceof Error ? err.message : 'Model load failed';
          setModelError(msg);
          if (__DEV__) console.error('[usePoseDetection]', err);
        }
      })();
    }

    return () => {
      isMountedRef.current = false;
      if (detectorRef.current) {
        detectorRef.current.dispose();
        detectorRef.current = null;
      }
    };
  }, [isNative]);

  // 네이티브 모듈 캐싱 (매 호출마다 dynamic import 방지)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mlkitModuleRef = useRef<any>(null);

  const detectFromBase64 = useCallback(
    async (base64: string, width: number, height: number): Promise<DetectedKeypoint[] | null> => {
      try {
        if (isNative) {
          // ── Native path: Google ML Kit ───────────────────────────────
          if (!mlkitModuleRef.current) {
            const mod = await import('../modules/mlkit-pose');
            mlkitModuleRef.current = mod.MLKitPoseModule;
          }
          const MLKit = mlkitModuleRef.current;
          const landmarks = await MLKit.detectPoseFromBase64(base64, width, height);
          if (!landmarks || landmarks.length === 0) return null;

          // Map BlazePose 33 landmarks → COCO 17
          const cocoKeypoints: (DetectedKeypoint | null)[] = new Array(17).fill(null);
          for (const lm of landmarks) {
            const cocoIdx = mlkitTypeToCoco.get(lm.type);
            if (cocoIdx !== undefined) {
              cocoKeypoints[cocoIdx] = {
                name: COCO_NAMES[cocoIdx],
                x: lm.x,
                y: lm.y,
                score: lm.score,
              };
            }
          }

          // Fill any unmapped slots with zero-confidence placeholders
          const result: DetectedKeypoint[] = cocoKeypoints.map((kp, i) =>
            kp ?? { name: COCO_NAMES[i], x: 0, y: 0, score: 0 },
          );
          return result;
        } else {
          // ── Web path: TF.js MoveNet ─────────────────────────────────
          if (!detectorRef.current) return null;
          const img = new Image();
          img.src = `data:image/jpeg;base64,${base64}`;
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error('image decode failed'));
          });
          const poses = await detectorRef.current.estimatePoses(img, { flipHorizontal: true });
          return mapTFPoses(poses as TFPose[], width, height);
        }
      } catch (e) {
        if (__DEV__) console.warn('[usePoseDetection] Detection failed:', e);
        return null;
      }
    },
    [isNative],
  );

  return { isModelLoaded, modelError, detectFromBase64 };
}
