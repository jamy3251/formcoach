import { Platform } from 'react-native';
import type { KeypointFrame } from '@/context/FitnessContext';

type DetectFn = (base64: string, width: number, height: number) => Promise<{ name: string; x: number; y: number; score: number }[] | null>;

const SAMPLE_INTERVAL = 0.5; // seconds between samples
const MAX_FRAMES = 120; // cap at 60 seconds of video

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
        const dataUrl = canvas.toDataURL('image/jpeg', 0.5);
        const base64 = dataUrl.split(',')[1];
        if (!base64) continue;

        try {
          const kps = await detectFromBase64(base64, canvas.width, canvas.height);
          if (kps && kps.filter(kp => kp.score > 0.3).length >= 5) {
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
    // Native: use dynamic imports for expo-video-thumbnails and expo-file-system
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
            quality: 0.5,
          });

          const base64 = await FileSystem.readAsStringAsync(thumb.uri, {
            encoding: FileSystem.EncodingType.Base64,
          });

          const kps = await detectFromBase64(base64, thumb.width, thumb.height);
          if (kps && kps.filter(kp => kp.score > 0.3).length >= 5) {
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
