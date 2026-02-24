import { requireNativeModule } from 'expo-modules-core';
import type { MLKitLandmark } from './types';

interface MLKitPoseNativeModule {
  detectPoseFromBase64(base64: string, width: number, height: number): Promise<MLKitLandmark[] | null>;
}

export default requireNativeModule<MLKitPoseNativeModule>('MLKitPose');
