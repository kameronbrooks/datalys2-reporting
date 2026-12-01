/**
 * Utility functions for date manipulation
 */
/**
 * Creates a Date object from an ISO string.
 *
 * Date-time strings without a zone designator are read as UTC (the Date
 * constructor would read them as local time, shifting them by the viewer's
 * UTC offset — the library prints and buckets dates in UTC). Date-only
 * strings already parse as UTC, and strings carrying `Z` or an offset keep
 * their meaning.
 * @param isoString The ISO date string
 * @returns A Date object
 */
export declare function fromISOString(isoString: string): Date;
/**
 * Creates a Date from a string (could be ISO or other formats)
 * @param dateString The date string
 * @returns A Date object
 */
export declare function fromDateString(dateString: string): Date;
/**
 * Creates a Date object from a Unix timestamp (seconds)
 * @param timestamp The Unix timestamp in seconds
 * @returns A Date object
 */
export declare function fromUnixTimestamp(timestamp: number): Date;
/**
 * Creates a Date object from a Unix timestamp in milliseconds
 * @param timestampMs The Unix timestamp in milliseconds
 * @returns A Date object
 */
export declare function fromUnixTimestampMs(timestampMs: number): Date;
/**
 * Checks if a value is a Date object
 * @param value The value to check
 * @returns True if the value is a Date object
 */
export declare function isDate(value: any): value is Date;
/** Formats a Date based on the provided format string.
 * Supported tokens:
 * YYYY - 4-digit year
 * MM - 2-digit month (01-12)
 * DD - 2-digit day of month (01-31)
 * hh - 2-digit hour (00-23)
 * mm - 2-digit minute (00-59)
 * ss - 2-digit second (00-59)
 * @param date The Date object to format
 * @param format The format string
 * @param useUTC If true (default), formats in UTC time — dataset dates are
 * parsed as UTC, so local time would shift them by the viewer's offset.
 * Pass false to format in local time.
 * @returns The formatted date string
 */
export declare function formatDate(date: Date, format: string, useUTC?: boolean): string;
/**
 * A wrapper to print a date as a datetime string in the specified format.
 * @param date
 * @param format
 * @param useUTC If true (default), formats in UTC time; pass false for local time
 * @returns
 */
export declare function printDatetime(date: Date, format?: string, useUTC?: boolean): string;
/**
 * A wrapper to print a date as a short date string in the specified format.
 * @param date
 * @param format
 * @param useUTC If true (default), formats in UTC time; pass false for local time
 * @returns
 */
export declare function printDate(date: Date, format?: string, useUTC?: boolean): string;
/** Full month names, January first. */
export declare const MONTH_NAMES: string[];
/** Abbreviated month names, Jan first. */
export declare const MONTH_NAMES_SHORT: string[];
/** Full weekday names, Sunday first (matches Date.getUTCDay()). */
export declare const WEEKDAY_NAMES: string[];
/** Abbreviated weekday names, Sun first. */
export declare const WEEKDAY_NAMES_SHORT: string[];
/**
 * Returns UTC midnight of the given date's UTC calendar day.
 */
export declare function startOfUTCDay(date: Date): Date;
/**
 * Adds a number of days (may be negative) in UTC.
 */
export declare function addUTCDays(date: Date, days: number): Date;
/**
 * Adds a number of months (may be negative) in UTC, clamping the day of month
 * (Jan 31 + 1 month → Feb 28/29).
 */
export declare function addUTCMonths(date: Date, months: number): Date;
/**
 * Returns UTC midnight of the first day of the week containing the date.
 * @param weekStartsOn 0 = Sunday (default), 1 = Monday
 */
export declare function startOfUTCWeek(date: Date, weekStartsOn?: 0 | 1): Date;
/**
 * Returns UTC midnight of the first day of the date's month.
 */
export declare function startOfUTCMonth(date: Date): Date;
/**
 * Returns UTC midnight of the last day of the date's month.
 */
export declare function endOfUTCMonth(date: Date): Date;
/**
 * True when both dates fall on the same UTC calendar day.
 */
export declare function isSameUTCDay(a: Date, b: Date): boolean;
/**
 * Stable YYYY-MM-DD key for the date's UTC calendar day.
 */
export declare function dateKeyUTC(date: Date): string;
/**
 * Whole days from a's UTC midnight to b's UTC midnight (b - a).
 */
export declare function diffUTCDays(a: Date, b: Date): number;
/**
 * Formats a time-of-day label, e.g. (9, 30, '12h') → "9:30 AM",
 * (9, 0, '24h') → "09:00". Minutes are omitted in 12h format when zero
 * ("9 AM") to keep hour-gutter labels compact.
 */
export declare function formatHourLabel(hours: number, minutes: number, format?: '12h' | '24h'): string;
/**
 * Formats a Date's UTC time of day using formatHourLabel.
 */
export declare function formatTimeUTC(date: Date, format?: '12h' | '24h'): string;
