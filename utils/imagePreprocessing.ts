/**
 * imagePreprocessing.ts
 *
 * PRD 3.3 — 스크린/유튜브 영상 인식 개선 전처리
 * 1단계: 해상도 부족 시 업스케일 (가로/세로 최소 480px)
 * 2단계: 대비 증폭 (contrast factor 1.3)
 *
 * Web: Canvas API 사용
 * Native: Android MLKitPoseModule.kt에서 처리 (이 파일은 Web 전용)
 */

import { Platform } from 'react-native';

const MIN_DIMENSION = 480;
const CONTRAST_FACTOR = 1.3;

/**
 * Web 전용: base64 이미지를 전처리하여 향상된 base64를 반환
 * - 480px 미만이면 업스케일
 * - 대비 증폭 (factor 1.3)
 *
 * Native에서는 Android/iOS 네이티브 모듈에서 처리하므로 원본 그대로 반환
 */
export async function enhanceImageForDetection(
  base64: string,
  width: number,
  height: number,
): Promise<{ base64: string; width: number; height: number }> {
  // Native: 네이티브 모듈에서 전처리 수행 → 그대로 반환
  if (Platform.OS !== 'web') {
    return { base64, width, height };
  }

  // Web: Canvas 기반 전처리
  try {
    return await enhanceOnWeb(base64, width, height);
  } catch {
    // 전처리 실패 시 원본 반환
    return { base64, width, height };
  }
}

async function enhanceOnWeb(
  base64: string,
  origWidth: number,
  origHeight: number,
): Promise<{ base64: string; width: number; height: number }> {
  const img = new Image();
  img.src = `data:image/jpeg;base64,${base64}`;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Image decode failed'));
  });

  let targetW = img.naturalWidth || origWidth;
  let targetH = img.naturalHeight || origHeight;

  // 1단계: 업스케일 (최소 480px)
  const minSide = Math.min(targetW, targetH);
  if (minSide < MIN_DIMENSION) {
    const scale = MIN_DIMENSION / minSide;
    targetW = Math.round(targetW * scale);
    targetH = Math.round(targetH * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { base64, width: origWidth, height: origHeight };

  // 업스케일된 이미지 그리기
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // 2단계: 대비 증폭
  const imageData = ctx.getImageData(0, 0, targetW, targetH);
  const pixels = imageData.data;
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = clamp((pixels[i] - 128) * CONTRAST_FACTOR + 128);     // R
    pixels[i + 1] = clamp((pixels[i + 1] - 128) * CONTRAST_FACTOR + 128); // G
    pixels[i + 2] = clamp((pixels[i + 2] - 128) * CONTRAST_FACTOR + 128); // B
    // Alpha 는 그대로
  }
  ctx.putImageData(imageData, 0, 0);

  // 향상된 이미지를 base64로 변환
  const enhancedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
  const enhancedBase64 = enhancedDataUrl.split(',')[1] || base64;

  return { base64: enhancedBase64, width: targetW, height: targetH };
}

function clamp(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/**
 * 영상 프레임이 전처리가 필요한지 판단
 * 스크린 녹화, 유튜브 다운로드 등 비카메라 소스인 경우 true
 */
export function needsPreprocessing(width: number, height: number): boolean {
  return Math.min(width, height) < MIN_DIMENSION;
}
