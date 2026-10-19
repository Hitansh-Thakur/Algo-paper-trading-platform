/**
 * Market Hours Utility for Indian Stock Market (NSE / NIFTY 50)
 *
 * Rules:
 * - Live market trading hours: Monday to Friday, 9:00 AM to 3:30 PM IST.
 * - Market closes strictly at 3:30 PM (15:30:00) IST.
 * - After 3:30 PM, before 9:00 AM, and on weekends (Saturday & Sunday),
 *   the live market is closed and live price fetching stops.
 */

export interface MarketSessionInfo {
  isOpen: boolean;
  status: 'OPEN' | 'CLOSED';
  statusText: string;
  badgeText: string;
  timeIST: string;
  sessionHours: string;
  message: string;
}

/**
 * Extracts Indian Standard Time (IST, UTC+5:30) date parts reliably
 * regardless of the user's browser local timezone.
 */
export function getISTParts(date: Date = new Date()): {
  weekday: string;
  isWeekday: boolean;
  hour: number;
  minute: number;
  second: number;
  timeStr: string;
} {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    hour12: false,
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  });

  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((p) => [p.type, p.value])
  );

  const weekday = parts.weekday || '';
  const isWeekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(weekday);
  const hour = (parseInt(parts.hour, 10) || 0) % 24;
  const minute = parseInt(parts.minute, 10) || 0;
  const second = parseInt(parts.second, 10) || 0;

  // Format 12-hour time with AM/PM in IST
  const timeFormatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  const timeStr = timeFormatter.format(date);

  return {
    weekday,
    isWeekday,
    hour,
    minute,
    second,
    timeStr,
  };
}

/**
 * Returns true if the current time in IST is within regular NSE trading hours:
 * Monday to Friday, 9:00:00 AM to 3:30:00 PM IST.
 */
export function isMarketOpen(date: Date = new Date()): boolean {
  const { isWeekday, hour, minute, second } = getISTParts(date);
  if (!isWeekday) return false;

  const totalSeconds = hour * 3600 + minute * 60 + second;
  const marketOpenSeconds = 9 * 3600; // 09:00:00 AM
  const marketCloseSeconds = 15 * 3600 + 30 * 60; // 15:30:00 PM (3:30 PM)

  return totalSeconds >= marketOpenSeconds && totalSeconds <= marketCloseSeconds;
}

/**
 * Provides comprehensive market session details and user-friendly status strings.
 */
export function getMarketSessionInfo(date: Date = new Date()): MarketSessionInfo {
  const { weekday, isWeekday, hour, minute, second, timeStr } = getISTParts(date);
  const totalSeconds = hour * 3600 + minute * 60 + second;
  const marketOpenSeconds = 9 * 3600; // 09:00:00 AM
  const marketCloseSeconds = 15 * 3600 + 30 * 60; // 15:30:00 PM (3:30 PM)

  const sessionHours = '9:00 AM – 3:30 PM IST (Mon–Fri)';

  if (!isWeekday) {
    return {
      isOpen: false,
      status: 'CLOSED',
      statusText: `Market Closed (${weekday === 'Sat' ? 'Saturday' : 'Sunday'})`,
      badgeText: 'Closed (Weekend)',
      timeIST: timeStr,
      sessionHours,
      message: 'Live market is closed for the weekend. Price fetching resumes Monday at 9:00 AM IST.',
    };
  }

  if (totalSeconds < marketOpenSeconds) {
    return {
      isOpen: false,
      status: 'CLOSED',
      statusText: 'Market Closed (Pre-market)',
      badgeText: 'Opens at 9:00 AM',
      timeIST: timeStr,
      sessionHours,
      message: 'Market is currently closed. Live price fetching will begin at 9:00 AM IST.',
    };
  }

  if (totalSeconds > marketCloseSeconds) {
    return {
      isOpen: false,
      status: 'CLOSED',
      statusText: 'Market Closed (Session Ended)',
      badgeText: 'Closed (After 3:30 PM)',
      timeIST: timeStr,
      sessionHours,
      message: 'Market closed at 3:30 PM IST. Live price fetching is stopped until 9:00 AM next trading day.',
    };
  }

  return {
    isOpen: true,
    status: 'OPEN',
    statusText: 'Live Market Open',
    badgeText: 'Live (9:00 AM - 3:30 PM)',
    timeIST: timeStr,
    sessionHours,
    message: 'Market is open. Live prices are actively refreshing.',
  };
}
