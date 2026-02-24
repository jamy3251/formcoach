/** Raw landmark returned by the native ML Kit module. */
export interface MLKitLandmark {
  /** ML Kit PoseLandmark type index (0–32). */
  type: number;
  /** Normalised x coordinate (0–1, divided by image width). */
  x: number;
  /** Normalised y coordinate (0–1, divided by image height). */
  y: number;
  /** Detection confidence (0–1). */
  score: number;
}
