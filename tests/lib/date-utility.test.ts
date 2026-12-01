import { describe, it, expect } from 'vitest';
import { formatDate, fromISOString, printDate, printDatetime } from '../../src/lib/date-utility';
import { convertToDate, processDatasetDates } from '../../src/lib/dataset-utility';
import { Dataset } from '../../src/lib/types';

describe('fromISOString — zone-less date-times are UTC', () => {
    it.each([
        ['2026-02-01T00:00:00', '2026-02-01T00:00:00.000Z'],
        ['2026-02-01T14:30:00', '2026-02-01T14:30:00.000Z'],
        ['2026-02-01T14:30', '2026-02-01T14:30:00.000Z'],
        ['2026-02-01 00:00', '2026-02-01T00:00:00.000Z'],
        ['2026-02-01 14:30:15', '2026-02-01T14:30:15.000Z'],
        ['2026-02-01T14:30:15.5', '2026-02-01T14:30:15.500Z'],
        ['2026-02-01T14:30:15.123456', '2026-02-01T14:30:15.123Z'],
        ['  2026-02-01T14:30:00  ', '2026-02-01T14:30:00.000Z']
    ])('%s → %s', (input, expected) => {
        expect(fromISOString(input).toISOString()).toBe(expected);
    });

    it('keeps the meaning of strings that carry Z or an offset', () => {
        expect(fromISOString('2026-02-01T14:30:00Z').toISOString()).toBe('2026-02-01T14:30:00.000Z');
        expect(fromISOString('2026-02-01T14:30:00-05:00').toISOString()).toBe('2026-02-01T19:30:00.000Z');
        expect(fromISOString('2026-02-01T14:30:00+02:00').toISOString()).toBe('2026-02-01T12:30:00.000Z');
    });

    it('still reads date-only strings as UTC midnight', () => {
        expect(fromISOString('2026-02-01').toISOString()).toBe('2026-02-01T00:00:00.000Z');
    });

    it('returns an invalid date for text that is not a date', () => {
        expect(isNaN(fromISOString('not a date').getTime())).toBe(true);
    });
});

describe('convertToDate', () => {
    it('reads zone-less date-times as UTC', () => {
        expect(convertToDate('2026-02-01T00:00:00').toISOString()).toBe('2026-02-01T00:00:00.000Z');
        expect(convertToDate('2026-02-01 00:00').toISOString()).toBe('2026-02-01T00:00:00.000Z');
    });

    it('keeps the documented forms working', () => {
        expect(convertToDate('2026-02-01').toISOString()).toBe('2026-02-01T00:00:00.000Z');
        expect(convertToDate('2026-02-01T14:30:00-05:00').toISOString()).toBe('2026-02-01T19:30:00.000Z');
        // Numeric strings and numbers are unix timestamps (seconds, or millis when large).
        expect(convertToDate('1767225600').toISOString()).toBe('2026-01-01T00:00:00.000Z');
        expect(convertToDate(1767225600).toISOString()).toBe('2026-01-01T00:00:00.000Z');
        expect(convertToDate(1767225600000).toISOString()).toBe('2026-01-01T00:00:00.000Z');
    });

    it('passes empty and unparseable values through unchanged', () => {
        expect(convertToDate(null)).toBeNull();
        expect(convertToDate('')).toBe('');
        expect(convertToDate('n/a')).toBe('n/a');
    });

    it('converts the date columns of a dataset the same way', () => {
        const dataset: Dataset = {
            id: 'd',
            format: 'records',
            columns: ['created', 'value'],
            dtypes: ['datetime', 'float'],
            data: [{ created: '2026-02-01T23:30:00', value: 1 }]
        };
        processDatasetDates(dataset);
        expect(dataset.data[0].created.toISOString()).toBe('2026-02-01T23:30:00.000Z');
    });
});

describe('printDate / printDatetime / formatDate defaults', () => {
    // No timezone other than UTC prints both of these as 2026-02-01.
    const early = new Date('2026-02-01T00:30:00Z');
    const late = new Date('2026-02-01T23:30:00Z');

    it('prints in UTC when the flag is omitted', () => {
        expect(printDate(early)).toBe('2026-02-01');
        expect(printDate(late)).toBe('2026-02-01');
        expect(printDatetime(early)).toBe('2026-02-01 00:30:00');
        expect(printDatetime(late)).toBe('2026-02-01 23:30:00');
        expect(formatDate(late, 'YYYY-MM-DD hh:mm')).toBe('2026-02-01 23:30');
    });

    it('still prints local time when asked to', () => {
        const pad = (n: number) => String(n).padStart(2, '0');
        const local = `${late.getFullYear()}-${pad(late.getMonth() + 1)}-${pad(late.getDate())} ${pad(late.getHours())}:${pad(late.getMinutes())}`;
        expect(formatDate(late, 'YYYY-MM-DD hh:mm', false)).toBe(local);
    });
});
