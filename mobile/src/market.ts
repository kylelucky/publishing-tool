/**
 * 시장 개장 여부 계산.
 *
 * Hermes 의 Intl 은 timeZone 옵션 지원이 기기·버전에 따라 달라서,
 * 표준시 오프셋을 직접 계산합니다. (한국은 서머타임이 없고,
 * 미국 동부는 3월 둘째 일요일 ~ 11월 첫째 일요일이 서머타임)
 */

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

export interface MarketStatus {
  code: string;
  label: string;
  open: boolean;
}

/** 해당 연·월의 n번째 일요일을 UTC 타임스탬프로. hourUtc 는 그날의 UTC 시각. */
function nthSundayUtc(year: number, month: number, n: number, hourUtc: number): number {
  const firstDayOfWeek = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const day = 1 + ((7 - firstDayOfWeek) % 7) + (n - 1) * 7;
  return Date.UTC(year, month, day, hourUtc);
}

/** 미국 서머타임 여부. 시작·종료 시각을 UTC 로 환산해 비교합니다. */
export function isUsDst(timestamp: number): boolean {
  const year = new Date(timestamp).getUTCFullYear();
  // 3월 둘째 일요일 02:00 EST(UTC-5) = 07:00 UTC
  const start = nthSundayUtc(year, 2, 2, 7);
  // 11월 첫째 일요일 02:00 EDT(UTC-4) = 06:00 UTC
  const end = nthSundayUtc(year, 10, 1, 6);
  return timestamp >= start && timestamp < end;
}

/** 미 동부 표준시 오프셋(분). */
export function easternOffsetMinutes(timestamp: number): number {
  return isUsDst(timestamp) ? -4 * 60 : -5 * 60;
}

/** 오프셋을 적용한 뒤 UTC 게터로 읽으면 그 지역의 벽시계 시각이 됩니다. */
function wallClock(timestamp: number, offsetMinutes: number) {
  const shifted = new Date(timestamp + offsetMinutes * MINUTE_MS);
  return {
    weekday: shifted.getUTCDay(), // 0=일요일
    minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  };
}

function isOpen(
  timestamp: number,
  offsetMinutes: number,
  openMinutes: number,
  closeMinutes: number
): boolean {
  const { weekday, minutes } = wallClock(timestamp, offsetMinutes);
  if (weekday === 0 || weekday === 6) return false;
  return minutes >= openMinutes && minutes < closeMinutes;
}

/**
 * 정규장 기준 개장 여부. 공휴일은 반영하지 않습니다.
 *   KRX  09:00 ~ 15:30 KST
 *   NYSE 09:30 ~ 16:00 ET
 */
export function marketStatuses(timestamp: number = Date.now()): MarketStatus[] {
  return [
    {
      code: 'KRX',
      label: 'KRX',
      open: isOpen(timestamp, 9 * 60, 9 * 60, 15 * 60 + 30),
    },
    {
      code: 'NYSE',
      label: 'NYSE',
      open: isOpen(timestamp, easternOffsetMinutes(timestamp), 9 * 60 + 30, 16 * 60),
    },
  ];
}

export { HOUR_MS, MINUTE_MS };
