import { describe, it, expect } from 'vitest';
import {
    areaPath,
    buildThresholdBands,
    findCrossings,
    flattenCurve,
    passesAtPixel,
    passesThreshold,
    polylinePath,
    slicePolyline,
    splitRuns,
    type Point,
    type ThresholdBand
} from '../../src/lib/threshold-geometry';

/** Pixel y for a value on a 0..100 axis drawn 100px tall (value 100 at y 0). */
const y = (value: number) => 100 - value;
const pts = (values: number[], spacing = 100): Point[] => values.map((v, i) => ({ x: i * spacing, y: y(v) }));
const T = y(50);

/** Bands must tile the run exactly: no gaps, no overlaps, in order. */
const expectTiling = (bands: ThresholdBand[], xStart: number, xEnd: number) => {
    expect(bands.length).toBeGreaterThan(0);
    expect(bands[0].x0).toBeCloseTo(xStart);
    expect(bands[bands.length - 1].x1).toBeCloseTo(xEnd);
    for (let i = 0; i < bands.length; i++) {
        expect(bands[i].x1).toBeGreaterThan(bands[i].x0);
        if (i > 0) {
            expect(bands[i].x0).toBeCloseTo(bands[i - 1].x1);
            // Across a fade, neighbours agree on the color at their shared
            // edge. Two solid bands meeting is a hard edge and must differ.
            if (bands[i].kind === 'blend' || bands[i - 1].kind === 'blend') {
                expect(bands[i].fromPass).toBe(bands[i - 1].toPass);
            } else {
                expect(bands[i].fromPass).not.toBe(bands[i - 1].toPass);
            }
        }
    }
};

describe('passesThreshold', () => {
    it('is inclusive for above and below, exact for equals', () => {
        expect(passesThreshold(50, 50, 'above')).toBe(true);
        expect(passesThreshold(49.9, 50, 'above')).toBe(false);
        expect(passesThreshold(50, 50, 'below')).toBe(true);
        expect(passesThreshold(50.1, 50, 'below')).toBe(false);
        expect(passesThreshold(50, 50, 'equals')).toBe(true);
        expect(passesThreshold(50.0001, 50, 'equals')).toBe(false);
        expect(passesThreshold(60, 50)).toBe(true);
    });
});

describe('passesAtPixel', () => {
    it('treats smaller pixel y as a higher value', () => {
        expect(passesAtPixel(y(60), T, 'above')).toBe(true);
        expect(passesAtPixel(y(40), T, 'above')).toBe(false);
        expect(passesAtPixel(y(40), T, 'below')).toBe(true);
        expect(passesAtPixel(y(60), T, 'below')).toBe(false);
    });

    it('counts a point on the line as passing for above and below', () => {
        expect(passesAtPixel(T, T, 'above')).toBe(true);
        expect(passesAtPixel(T, T, 'below')).toBe(true);
        expect(passesAtPixel(T + 1e-9, T, 'above')).toBe(true);
    });

    it('passes only on the line for equals', () => {
        expect(passesAtPixel(T, T, 'equals')).toBe(true);
        expect(passesAtPixel(y(51), T, 'equals')).toBe(false);
    });
});

describe('findCrossings', () => {
    it('finds none when the series stays on one side', () => {
        expect(findCrossings(pts([60, 70, 80]), T)).toEqual([]);
        expect(findCrossings(pts([10, 20, 30]), T)).toEqual([]);
    });

    it('places a crossing where the segment meets the threshold', () => {
        const crossings = findCrossings(pts([60, 40]), T);
        expect(crossings).toHaveLength(1);
        expect(crossings[0].x).toBeCloseTo(50);
        expect(crossings[0].toPass).toBe(false);
    });

    it('is not fooled by unequal distances from the threshold', () => {
        // 90 -> 40 crosses 50 four fifths of the way along.
        expect(findCrossings(pts([90, 40]), T)[0].x).toBeCloseTo(80);
    });

    it('handles a point exactly on the threshold without a spurious crossing', () => {
        // 60 -> 50 -> 60: touches the line, never fails.
        expect(findCrossings(pts([60, 50, 60]), T)).toEqual([]);
        // 60 -> 50 -> 40: leaves the passing side at the touching point.
        const crossings = findCrossings(pts([60, 50, 40]), T);
        expect(crossings).toHaveLength(1);
        expect(crossings[0].x).toBeCloseTo(100);
    });

    it('supports below mode', () => {
        const crossings = findCrossings(pts([40, 60]), T, 'below');
        expect(crossings).toHaveLength(1);
        expect(crossings[0].toPass).toBe(false);
    });
});

describe('buildThresholdBands', () => {
    it('returns one solid band when nothing crosses', () => {
        const bands = buildThresholdBands(pts([60, 70, 80]), T, 20);
        expect(bands).toHaveLength(1);
        expect(bands[0]).toMatchObject({ kind: 'solid', fromPass: true, toPass: true, x0: 0, x1: 200 });
    });

    it('returns nothing drawable for an empty or single-point run', () => {
        expect(buildThresholdBands([], T, 20)).toEqual([]);
        expect(buildThresholdBands(pts([60]), T, 20)).toEqual([]);
    });

    it('produces solid, blend, solid around one crossing', () => {
        const bands = buildThresholdBands(pts([60, 40], 200), T, 20);
        expect(bands.map(b => b.kind)).toEqual(['solid', 'blend', 'solid']);
        expectTiling(bands, 0, 200);
        const blend = bands[1];
        expect(blend.x0).toBeCloseTo(80);
        expect(blend.x1).toBeCloseTo(120);
        expect(blend.gradientX0).toBeCloseTo(80);
        expect(blend.gradientX1).toBeCloseTo(120);
        expect(blend.fromPass).toBe(true);
        expect(blend.toPass).toBe(false);
    });

    it('gives hard edges, and only solid bands, when the blend width is 0', () => {
        const bands = buildThresholdBands(pts([60, 40, 60]), T, 0);
        expect(bands.map(b => b.kind)).toEqual(['solid', 'solid', 'solid']);
        expect(bands.map(b => b.fromPass)).toEqual([true, false, true]);
        expectTiling(bands, 0, 200);
        expect(bands[0].x1).toBeCloseTo(50);
        expect(bands[1].x1).toBeCloseTo(150);
    });

    it('never lets blend bands overlap when crossings are close together', () => {
        // Crossings at x=50 and x=150; a 200px fade would overlap massively.
        const bands = buildThresholdBands(pts([60, 40, 60]), T, 200);
        expectTiling(bands, 0, 200);
        const blends = bands.filter(b => b.kind === 'blend');
        expect(blends).toHaveLength(2);
        // Each fade is cut to half the 100px gap between the crossings.
        expect(blends[0].x1).toBeCloseTo(100);
        expect(blends[1].x0).toBeCloseTo(100);
        expect(blends[0].gradientX1 - blends[0].gradientX0).toBeCloseTo(100);
    });

    it('keeps bands tiled through many rapid crossings', () => {
        const bands = buildThresholdBands(pts([60, 40, 60, 40, 60, 40, 60], 10), T, 25);
        expectTiling(bands, 0, 60);
        expect(bands.filter(b => b.kind === 'blend')).toHaveLength(6);
    });

    it('keeps a fade centred on its crossing when the series ends inside it', () => {
        // Crossing at x=10 of a 100px run, 30px fade: the shape is cut at 0
        // but the gradient still spans -20..40.
        const bands = buildThresholdBands(pts([55, 5], 100), T, 30);
        const blend = bands.find(b => b.kind === 'blend')!;
        expect(blend.x0).toBeCloseTo(0);
        expect(blend.gradientX0).toBeCloseTo(-20);
        expect(blend.gradientX1).toBeCloseTo(40);
        expectTiling(bands, 0, 100);
    });

    it('colors a flat series by its side of the threshold', () => {
        expect(buildThresholdBands(pts([50, 50, 50]), T, 10)).toMatchObject([{ kind: 'solid', fromPass: true }]);
        expect(buildThresholdBands(pts([70, 70, 70]), T, 10)).toMatchObject([{ kind: 'solid', fromPass: true }]);
        expect(buildThresholdBands(pts([30, 30, 30]), T, 10)).toMatchObject([{ kind: 'solid', fromPass: false }]);
    });

    it('works with negative values and a negative threshold', () => {
        const scale = (value: number) => 100 - (value + 100) / 2; // -100..100 over 100px
        const polyline = [-80, -20, -80].map((v, i) => ({ x: i * 100, y: scale(v) }));
        const bands = buildThresholdBands(polyline, scale(-50), 10);
        expectTiling(bands, 0, 200);
        expect(bands.map(b => b.kind)).toEqual(['solid', 'blend', 'solid', 'blend', 'solid']);
        expect(bands[0].fromPass).toBe(false);
        expect(bands[2].fromPass).toBe(true);
    });

    it('treats only on-the-line stretches as passing in equals mode', () => {
        const bands = buildThresholdBands(pts([40, 50, 50, 60]), T, 0, 'equals');
        expectTiling(bands, 0, 300);
        expect(bands.map(b => b.fromPass)).toEqual([false, true, false]);
        expect(bands[1].x0).toBeCloseTo(100);
        expect(bands[1].x1).toBeCloseTo(200);
    });
});

describe('flattenCurve', () => {
    it('returns straight series unchanged', () => {
        const points = pts([10, 90, 10]);
        expect(flattenCurve(points, false)).toEqual(points);
    });

    it('samples a smooth series densely, through every data point, in x order', () => {
        const points = pts([10, 90, 30, 70]);
        const flat = flattenCurve(points, true, 2);
        expect(flat.length).toBeGreaterThan(100);
        for (const p of points) {
            expect(flat.some(q => Math.abs(q.x - p.x) < 1e-9 && Math.abs(q.y - p.y) < 1e-9)).toBe(true);
        }
        for (let i = 1; i < flat.length; i++) {
            expect(flat[i].x).toBeGreaterThanOrEqual(flat[i - 1].x);
        }
    });

    it('puts smooth crossings on the curve, not on the straight chord', () => {
        // 100 -> 100 -> 0: the monotone curve holds near 100 longer than the
        // chord does, so it meets 50 later than the chord midpoint (x=150).
        const points = pts([100, 100, 0]);
        const smoothX = findCrossings(flattenCurve(points, true, 1), T)[0].x;
        const straightX = findCrossings(points, T)[0].x;
        expect(straightX).toBeCloseTo(150);
        expect(smoothX).toBeGreaterThan(151);
        expect(smoothX).toBeLessThan(200);
    });
});

describe('slicePolyline', () => {
    const polyline = pts([0, 100, 0]); // (0,100) (100,0) (200,100)

    it('interpolates the end points', () => {
        expect(slicePolyline(polyline, 50, 150)).toEqual([
            { x: 50, y: 50 },
            { x: 100, y: 0 },
            { x: 150, y: 50 }
        ]);
    });

    it('returns the whole polyline for a covering range', () => {
        expect(slicePolyline(polyline, -10, 500)).toEqual(polyline);
    });

    it('returns nothing outside the polyline', () => {
        expect(slicePolyline(polyline, 300, 400)).toEqual([]);
    });

    it('keeps vertical steps (repeated x)', () => {
        const stepped = [{ x: 0, y: 10 }, { x: 50, y: 10 }, { x: 50, y: 80 }, { x: 100, y: 80 }];
        expect(slicePolyline(stepped, 25, 75)).toEqual([
            { x: 25, y: 10 }, { x: 50, y: 10 }, { x: 50, y: 80 }, { x: 75, y: 80 }
        ]);
    });
});

describe('paths', () => {
    it('writes polylines and closed areas', () => {
        const points = [{ x: 0, y: 10 }, { x: 10.123456, y: 20 }];
        expect(polylinePath(points)).toBe('M0,10L10.12,20');
        expect(areaPath(points, 100)).toBe('M0,10L10.12,20L10.12,100L0,100Z');
    });

    it('writes nothing for fewer than two points', () => {
        expect(polylinePath([{ x: 1, y: 1 }])).toBe('');
        expect(areaPath([], 100)).toBe('');
    });
});

describe('splitRuns', () => {
    it('breaks a series at missing values', () => {
        const runs = splitRuns([1, 2, null, 3, null, null, 4, 5], v => v !== null);
        expect(runs).toEqual([[1, 2], [3], [4, 5]]);
    });

    it('returns no runs when nothing is defined', () => {
        expect(splitRuns([null, null], v => v !== null)).toEqual([]);
    });
});
