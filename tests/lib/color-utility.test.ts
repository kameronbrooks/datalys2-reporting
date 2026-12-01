import { describe, it, expect } from 'vitest';
import * as d3 from 'd3';
import { resolveColors, resolveInterpolator } from '../../src/lib/color-utility';

const WHITE = 'rgb(255, 255, 255)';

describe('resolveColors', () => {
    it('treats CSS colors that share a name with a d3 export as a single color', () => {
        // d3.gray, d3.rgb, d3.hsl, d3.lab and d3.color are functions, not palettes.
        for (const name of ['gray', 'rgb', 'hsl', 'lab', 'color']) {
            expect(resolveColors(name)).toEqual([name]);
        }
    });

    it('does not treat interpolator factories as palettes', () => {
        // d3.interpolateRgb takes two colors — sampling it yields functions.
        expect(resolveColors('rgb')).toEqual(['rgb']);
        expect(resolveColors('interpolateRgb')).toEqual(['interpolateRgb']);
    });

    it('still resolves scheme names, with or without the prefix', () => {
        expect(resolveColors('schemeTableau10')).toEqual(d3.schemeTableau10);
        expect(resolveColors('Tableau10')).toEqual(d3.schemeTableau10);
        expect(resolveColors('tableau10')).toEqual(d3.schemeTableau10);
        expect(resolveColors('set2')).toEqual(d3.schemeSet2);
        expect(resolveColors('Blues')).toEqual(d3.schemeBlues[9]);
    });

    it('still resolves interpolator names to 10 color strings', () => {
        for (const name of ['viridis', 'Viridis', 'interpolateViridis', 'rainbow']) {
            const colors = resolveColors(name);
            expect(colors).toHaveLength(10);
            colors.forEach(c => expect(typeof c).toBe('string'));
        }
    });

    it('passes arrays and single colors through', () => {
        expect(resolveColors(['#fff', 'red'])).toEqual(['#fff', 'red']);
        expect(resolveColors('#4c9aff')).toEqual(['#4c9aff']);
        expect(resolveColors('var(--dl2-primary)')).toEqual(['var(--dl2-primary)']);
        expect(resolveColors(undefined)).toEqual([]);
    });
});

describe('resolveInterpolator', () => {
    it('ramps from white to a CSS color that shares a name with a d3 export', () => {
        const ramp = resolveInterpolator('gray');
        expect(ramp(0)).toBe(WHITE);
        expect(ramp(1)).toBe('rgb(128, 128, 128)');
    });

    it('ramps from white for a one-element array, like the single-string form', () => {
        const ramp = resolveInterpolator(['#ff0000']);
        expect(ramp(0)).toBe(WHITE);
        expect(ramp(1)).toBe('rgb(255, 0, 0)');
        expect(ramp(0.5)).toBe(resolveInterpolator('#ff0000')(0.5));
    });

    it('falls back to the default for an empty array', () => {
        expect(resolveInterpolator([])).toBe(d3.interpolateYlOrRd);
    });

    it('falls back to the default when the color cannot be parsed', () => {
        expect(resolveInterpolator('var(--x)')).toBe(d3.interpolateYlOrRd);
        expect(resolveInterpolator(['var(--x)'])).toBe(d3.interpolateYlOrRd);
        expect(resolveInterpolator('rgb')).toBe(d3.interpolateYlOrRd);
        expect(resolveInterpolator(undefined)).toBe(d3.interpolateYlOrRd);
    });

    it('never produces NaN channels from an array with an unparseable entry', () => {
        const ramp = resolveInterpolator(['#ffffff', 'var(--x)', '#0000ff']);
        for (const t of [0, 0.25, 0.5, 0.75, 1]) expect(ramp(t)).not.toContain('NaN');
        expect(ramp(1)).toBe('rgb(0, 0, 255)');
    });

    it('still resolves interpolator and scheme names', () => {
        expect(resolveInterpolator('interpolateViridis')).toBe(d3.interpolateViridis);
        expect(resolveInterpolator('Viridis')).toBe(d3.interpolateViridis);
        expect(resolveInterpolator('viridis')).toBe(d3.interpolateViridis);
        expect(resolveInterpolator('YlOrRd')).toBe(d3.interpolateYlOrRd);
        expect(resolveInterpolator('schemeTableau10')(0)).toBe(d3.rgb(d3.schemeTableau10[0]).toString());
        expect(resolveInterpolator(['#ffffff', '#000000'])(1)).toBe('rgb(0, 0, 0)');
    });
});
