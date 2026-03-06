/**
 * extractVideoKeypoints.ts
 *
 * PRD 기반 영상 → 포즈 프레임 추출 파이프라인
 * - 10fps 간격 (100ms) 프레임 추출
 * - Web: Canvas 전처리 (업스케일 + 대비 증폭) 적용
 * - Native: 네이티브 모듈에서 전처리 수행
 * - inFrameLikelihood < 0.3 랜드마크 필터링
 */

import { Platform } from 'react-native';
import type { KeypointFrame } from '@/context/FitnessContext';
import { enhanceImageForDetection } from './imagePreprocessing';

type DetectFn = (base64: string, width: number, height: number) => Promise<{ name: string; x: number; y: number; score: number }[] | null>;

// PRD: 100ms 간격 (10fps) — 동작 흐름 분석에 충분한 밀도
const SAMPLE_INTERVAL = 0.1; // seconds between samples
const MAX_FRAMES = 600;      // cap at 60 seconds of video (600 frames at 10fps)
const MIN_KEYPOINTS = 5;     // 최소 5개 키포인트 필요
const MIN_CONFIDENCE = 0.3;

export async function extractKeypointsFromVideo(
  videoUri: string,
  duration: number,
  detectFromBase64: DetectFn,
  onProgress: (progress: number) => void,
): Promise<KeypointFrame[]> {
  const frameCount = Math.min(Math.floor(duration / SAMPLE_INTERVAL), MAX_FRAMES);
  const frames: KeypointFrame[] = [];

  if (frameCount <= 0) return frames;

  if (Platform.OS === 'web') {
    try {
      const video = document.createElement('video');
      video.src = videoUri;
      video.crossOrigin = 'anonymous';
      video.muted = true;
      video.playsInline = true;

      await new Promise<void>((resolve, reject) => {
        video.onloadeddata = () => resolve();
        video.onerror = () => reject(new Error('Failed to load video'));
        setTimeout(() => reject(new Error('Video load timeout')), 15000);
      });

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      if (!ctx) return frames;

      for (let i = 0; i < frameCount; i++) {
        const timestamp = i * SAMPLE_INTERVAL;
        video.currentTime = timestamp;

        await new Promise<void>((resolve) => {
          video.onseeked = () => resolve();
          setTimeout(() => resolve(), 2000);
        });

        ctx.drawImage(video, 0, 0);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.7); // 품질 향상 (0.5 → 0.7)
        const rawBase64 = dataUrl.split(',')[1];
        if (!rawBase64) continue;

        try {
          // PRD 3.3: Web 전처리 (업스케일 + 대비 증폭)
          const enhanced = await enhanceImageForDetection(rawBase64, canvas.width, canvas.height);

          const kps = await detectFromBase64(enhanced.base64, enhanced.width, enhanced.height);
          if (kps && kps.filter(kp => kp.score > MIN_CONFIDENCE).length >= MIN_KEYPOINTS) {
            frames.push({ timestamp, keypoints: kps });
          }
        } catch { /* skip frame */ }

        onProgress((i + 1) / frameCount);
      }

      video.src = '';
    } catch (e) {
      if (__DEV__) console.error('Web video extraction failed:', e);
    }
  } else {
    // Native: 네이티브 모듈에서 전처리 수행 (MLKitPoseModule.kt / MLKitPoseModule.swift)
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const VideoThumbnails = require('expo-video-thumbnails') as {
        getThumbnailAsync: (uri: string, opts: { time: number; quality: number }) => Promise<{ uri: string; width: number; height: number }>;
      };
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const FileSystem = require('expo-file-system') as {
        readAsStringAsync: (uri: string, opts: { encoding: string }) => Promise<string>;
        EncodingType: { Base64: string };
      };

      for (let i = 0; i < frameCount; i++) {
        const timestamp = i * SAMPLE_INTERVAL;
        try {
          const thumb = await VideoThumbnails.getThumbnailAsync(videoUri, {
            time: timestamp * 1000,
            quality: 0.7, // 품질 향상 (0.5 → 0.7)
          });

          const base64 = await FileSystem.readAsStringAsync(thumb.uri, {
            encoding: FileSystem.EncodingType.Base64,
          });

          // 네이티브 모듈이 내부에서 전처리 수행
          const kps = await detectFromBase64(base64, thumb.width, thumb.height);
          if (kps && kps.filter(kp => kp.score > MIN_CONFIDENCE).length >= MIN_KEYPOINTS) {
            frames.push({ timestamp, keypoints: kps });
          }
        } catch { /* skip frame */ }

        onProgress((i + 1) / frameCount);
      }
    } catch (e) {
      if (__DEV__) console.error('Native video extraction failed (ensure expo-video-thumbnails is installed):', e);
    }
  }

  return frames;
}
