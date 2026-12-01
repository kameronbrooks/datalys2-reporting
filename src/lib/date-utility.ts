/**
 * Utility functions for date manipulation
 */

/**
 * ISO-like date-time with no zone designator: "2026-02-01T14:30",
 * "2026-02-01 14:30:00", "2026-02-01T14:30:00.123".
 */
const ZONELESS_DATETIME = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?$/;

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
export function fromISOString(isoString: string): Date {
    const match = typeof isoString === 'string' ? ZONELESS_DATETIME.exec(isoString.trim()) : null;
    if (match) {
        const [, year, month, day, hours, minutes, seconds, fraction] = match;
        const millis = (fraction ?? '').slice(0, 3).padEnd(3, '0');
        const utc = new Date(`${year}-${month}-${day}T${hours}:${minutes}:${seconds ?? '00'}.${millis}Z`);
        if (!isNaN(utc.getTime())) return utc;
    }
    return new Date(isoString);
}

/**
 * Creates a Date from a string (could be ISO or other formats)
 * @param dateString The date string
 * @returns A Date object
 */
export function fromDateString(dateString: string): Date {
    return new Date(dateString);
}

/**
 * Creates a Date object from a Unix timestamp (seconds)
 * @param timestamp The Unix timestamp in seconds
 * @returns A Date object
 */
export function fromUnixTimestamp(timestamp: number): Date {
    return new Date(timestamp * 1000);
}

/**
 * Creates a Date object from a Unix timestamp in milliseconds
 * @param timestampMs The Unix timestamp in milliseconds
 * @returns A Date object
 */
export function fromUnixTimestampMs(timestampMs: number): Date {
    return new Date(timestampMs);
}

/**
 * Checks if a value is a Date object
 * @param value The value to check
 * @returns True if the value is a Date object
 */
export function isDate(value: any): value is Date {
    return value instanceof Date && !isNaN(value.getTime());
}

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
export function formatDate(date: Date, format: string, useUTC: boolean = true): string {
    const pad = (num: number, size: number) => {
        let s = num.toString();
        while (s.length < size) s = "0" + s;
        return s;
    }

    return format.replace(/YYYY|MM|DD|hh|mm|ss/g, (match) => {
        switch (match) {
            case 'YYYY': return useUTC ? date.getUTCFullYear().toString() : date.getFullYear().toString();
            case 'MM': return pad(useUTC ? date.getUTCMonth() + 1 : date.getMonth() + 1, 2);
            case 'DD': return pad(useUTC ? date.getUTCDate() : date.getDate(), 2);
            case 'hh': return pad(useUTC ? date.getUTCHours() : date.getHours(), 2);
            case 'mm': return pad(useUTC ? date.getUTCMinutes() : date.getMinutes(), 2);
            case 'ss': return pad(useUTC ? date.getUTCSeconds() : date.getSeconds(), 2);
            default: return match;
        }
    });
}

/**
 * A wrapper to print a date as a datetime string in the specified format.
 * @param date 
 * @param format 
 * @param useUTC If true (default), formats in UTC time; pass false for local time
 * @returns
 */
export function printDatetime(date: Date, format: string = 'YYYY-MM-DD hh:mm:ss', useUTC: boolean = true): string {
    return formatDate(date, format, useUTC);
}

/**
 * A wrapper to print a date as a short date string in the specified format.
 * @param date
 * @param format
 * @param useUTC If true (default), formats in UTC time; pass false for local time
 * @returns
 */
export function printDate(date: Date, format: string = 'YYYY-MM-DD', useUTC: boolean = true): string {
    return formatDate(date, format, useUTC);
}

/* ------------------------------------------------------------------ */
/* UTC calendar math                                                   */
/*                                                                     */
/* Date-only values in datasets parse as UTC midnight, so all calendar */
/* bucketing must use UTC accessors — mixing in local time would shift */
/* events by a day for viewers west of UTC.                            */
/* ------------------------------------------------------------------ */

/** Full month names, January first. */
export const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
];

/** Abbreviated month names, Jan first. */
export const MONTH_NAMES_SHORT = MONTH_NAMES.map(m => m.slice(0, 3));

/** Full weekday names, Sunday first (matches Date.getUTCDay()). */
export const WEEKDAY_NAMES = [
    'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'
];

/** Abbreviated weekday names, Sun first. */
export const WEEKDAY_NAMES_SHORT = WEEKDAY_NAMES.map(d => d.slice(0, 3));

/**
 * Returns UTC midnight of the given date's UTC calendar day.
 */
export function startOfUTCDay(date: Date): Date {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/**
 * Adds a number of days (may be negative) in UTC.
 */
export function addUTCDays(date: Date, days: number): Date {
    const result = new Date(date.getTime());
    result.setUTCDate(result.getUTCDate() + days);
    return result;
}

/**
 * Adds a number of months (may be negative) in UTC, clamping the day of month
 * (Jan 31 + 1 month → Feb 28/29).
 */
export function addUTCMonths(date: Date, months: number): Date {
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + months;
    const day = date.getUTCDate();
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(day, lastDay),
        date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(), date.getUTCMilliseconds()));
}

/**
 * Returns UTC midnight of the first day of the week containing the date.
 * @param weekStartsOn 0 = Sunday (default), 1 = Monday
 */
export function startOfUTCWeek(date: Date, weekStartsOn: 0 | 1 = 0): Date {
    const day = startOfUTCDay(date);
    const diff = (day.getUTCDay() - weekStartsOn + 7) % 7;
    return addUTCDays(day, -diff);
}

/**
 * Returns UTC midnight of the first day of the date's month.
 */
export function startOfUTCMonth(date: Date): Date {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

/**
 * Returns UTC midnight of the last day of the date's month.
 */
export function endOfUTCMonth(date: Date): Date {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
}

/**
 * True when both dates fall on the same UTC calendar day.
 */
export function isSameUTCDay(a: Date, b: Date): boolean {
    return a.getUTCFullYear() === b.getUTCFullYear()
        && a.getUTCMonth() === b.getUTCMonth()
        && a.getUTCDate() === b.getUTCDate();
}

/**
 * Stable YYYY-MM-DD key for the date's UTC calendar day.
 */
export function dateKeyUTC(date: Date): string {
    return formatDate(date, 'YYYY-MM-DD', true);
}

/**
 * Whole days from a's UTC midnight to b's UTC midnight (b - a).
 */
export function diffUTCDays(a: Date, b: Date): number {
    return Math.round((startOfUTCDay(b).getTime() - startOfUTCDay(a).getTime()) / 86400000);
}

/**
 * Formats a time-of-day label, e.g. (9, 30, '12h') → "9:30 AM",
 * (9, 0, '24h') → "09:00". Minutes are omitted in 12h format when zero
 * ("9 AM") to keep hour-gutter labels compact.
 */
export function formatHourLabel(hours: number, minutes: number, format: '12h' | '24h' = '12h'): string {
    const pad2 = (n: number) => (n < 10 ? '0' : '') + n;
    if (format === '24h') {
        return `${pad2(hours)}:${pad2(minutes)}`;
    }
    const period = hours < 12 ? 'AM' : 'PM';
    const hour12 = hours % 12 === 0 ? 12 : hours % 12;
    return minutes === 0 ? `${hour12} ${period}` : `${hour12}:${pad2(minutes)} ${period}`;
}

/**
 * Formats a Date's UTC time of day using formatHourLabel.
 */
export function formatTimeUTC(date: Date, format: '12h' | '24h' = '12h'): string {
    return formatHourLabel(date.getUTCHours(), date.getUTCMinutes(), format);
}

