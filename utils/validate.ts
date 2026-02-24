/**
 * 입력 검증 유틸리티
 * 사용자 입력에 대한 sanitize, 숫자 범위 검증, enum 검증을 제공합니다.
 */

/** HTML 태그 및 위험한 특수문자를 제거하고 길이를 제한합니다. */
export const sanitizeText = (input: string): string => {
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/[^\p{L}\p{N}\s\-_.]/gu, '')
    .trim()
    .slice(0, 200);
};

/** 이름 전용 sanitize (1~50자 제한) */
export const sanitizeName = (input: string): string => {
  const cleaned = sanitizeText(input);
  return cleaned.slice(0, 50);
};

/** 숫자 값을 min~max 범위로 클램핑합니다. NaN이면 min을 반환합니다. */
export const validateNumber = (
  value: number,
  min: number,
  max: number,
): number => {
  if (isNaN(value) || !isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
};

/** 값이 허용된 enum 목록에 포함되면 반환하고, 아니면 null을 반환합니다. */
export const validateEnum = <T extends string>(
  value: string,
  allowed: T[],
): T | null => {
  return allowed.includes(value as T) ? (value as T) : null;
};

/** 배열에서 허용된 값만 필터링합니다. */
export const filterAllowedValues = <T extends string>(
  values: string[],
  allowed: T[],
): T[] => {
  return values.filter((v): v is T => allowed.includes(v as T));
};
