import * as d3 from "d3";
import { ColorProperty } from "./types";

/**
 * The default series colors, used when a visual sets no `colors`.
 *
 * They are the theme's `--dl2-series-1` to `--dl2-series-8` variables, so a
 * report follows the light/dark theme and a custom stylesheet can change
 * them. The fallbacks are the light-theme values, for stylesheets that do
 * not define the variables.
 */
export const DEFAULT_SERIES_COLORS: readonly string[] = [
    'var(--dl2-series-1, #257de0)',
    'var(--dl2-series-2, #f47230)',
    'var(--dl2-series-3, #00b894)',
    'var(--dl2-series-4, #f2a600)',
    'var(--dl2-series-5, #ee7fac)',
    'var(--dl2-series-6, #008a17)',
    'var(--dl2-series-7, #6a4ce2)',
    'var(--dl2-series-8, #ec4647)'
];

/** The color of a single-series mark (histogram bars, box plots) when none is configured. */
export const DEFAULT_SERIES_COLOR = DEFAULT_SERIES_COLORS[0];

/**
 * The colors to draw series with: the configured `colors` when there are
 * any, otherwise the theme's default series colors.
 */
export function seriesColors(color: ColorProperty | undefined): string[] {
    const resolved = resolveColors(color);
    return resolved.length > 0 ? resolved : [...DEFAULT_SERIES_COLORS];
}

/**
 * Looks up a d3 color scheme by its exact export name ("schemeTableau10").
 * Only `scheme*` exports qualify — other d3 exports that happen to share a
 * name with a CSS color (d3.gray, d3.rgb, ...) must not match.
 * Nested schemes (schemeBlues) resolve to their largest variant.
 */
function findScheme(name: string): string[] | undefined {
    if (!/^scheme[A-Z]/.test(name)) return undefined;
    const val = (d3 as any)[name];
    if (!Array.isArray(val)) return undefined;
    return Array.isArray(val[val.length - 1]) ? val[val.length - 1] : val;
}

/**
 * Looks up a d3 color interpolator by its exact export name
 * ("interpolateViridis"). Only `interpolate*` exports that map a number to
 * a color string qualify — interpolator factories such as interpolateRgb
 * take two colors and are not ramps.
 */
function findInterpolator(name: string): ((t: number) => string) | undefined {
    if (!/^interpolate[A-Z]/.test(name)) return undefined;
    const val = (d3 as any)[name];
    if (typeof val !== 'function') return undefined;
    try {
        return typeof val(0.5) === 'string' ? val : undefined;
    } catch (e) {
        return undefined;
    }
}

/** Capitalizes a name and adds a d3 export prefix: ("scheme", "set2") → "schemeSet2". */
function prefixed(prefix: string, name: string): string {
    return prefix + name.charAt(0).toUpperCase() + name.slice(1);
}

/** A white-to-color ramp, or undefined when d3 cannot parse the color (e.g. "var(--x)"). */
function rampFromWhite(color: string): ((t: number) => string) | undefined {
    return d3.color(color) ? d3.interpolateRgb("white", color) : undefined;
}

/**
 * Resolves a ColorProperty into an array of color strings.
 * If the property is a d3 scheme name, it returns the colors from that scheme.
 * If it's a single color string, it returns an array with that single color.
 * If it's already an array, it returns it as is.
 * 
 * @param color The color property to resolve
 * @returns An array of color strings
 */
export function resolveColors(color: ColorProperty | undefined): string[] {
    if (!color) return [];
    
    if (Array.isArray(color)) {
        return color;
    }
    
    // Try to find a d3 scheme with this name
    // d3-scale-chromatic schemes are usually named like schemeCategory10, schemeTableau10, etc.

    // Exact match (e.g. "schemeCategory10"), then without the "scheme"
    // prefix (e.g. "Category10"). Nested schemes pick their largest variant.
    const scheme = findScheme(color) ?? findScheme(prefixed("scheme", color));
    if (scheme) return scheme;

    // Interpolators (cyclical/sequential), exact ("interpolateViridis") or
    // without the prefix ("Viridis"): create a 10-color discrete version.
    const interpolator = findInterpolator(color) ?? findInterpolator(prefixed("interpolate", color));
    if (interpolator) {
        return Array.from({ length: 10 }, (_, i) => interpolator(i / 9));
    }

    // Check for common lowercase names
    const commonSchemes: Record<string, string[]> = {
        "tableau10": d3.schemeTableau10 as string[],
        "category10": d3.schemeCategory10 as string[],
        "accent": d3.schemeAccent as string[],
        "dark2": d3.schemeDark2 as string[],
        "paired": d3.schemePaired as string[],
        "pastel1": d3.schemePastel1 as string[],
        "pastel2": d3.schemePastel2 as string[],
        "set1": d3.schemeSet1 as string[],
        "set2": d3.schemeSet2 as string[],
        "set3": d3.schemeSet3 as string[],
        "viridis": Array.from({ length: 10 }, (_, i) => d3.interpolateViridis(i / 9)),
        "inferno": Array.from({ length: 10 }, (_, i) => d3.interpolateInferno(i / 9)),
        "magma": Array.from({ length: 10 }, (_, i) => d3.interpolateMagma(i / 9)),
        "plasma": Array.from({ length: 10 }, (_, i) => d3.interpolatePlasma(i / 9)),
        "warm": Array.from({ length: 10 }, (_, i) => d3.interpolateWarm(i / 9)),
        "cool": Array.from({ length: 10 }, (_, i) => d3.interpolateCool(i / 9)),
        "rainbow": Array.from({ length: 10 }, (_, i) => d3.interpolateRainbow(i / 9)),
        "sinebow": Array.from({ length: 10 }, (_, i) => d3.interpolateSinebow(i / 9))
    };

    if (commonSchemes[color.toLowerCase()]) {
        return commonSchemes[color.toLowerCase()];
    }
    
    // Otherwise it's a single color
    return [color];
}

/**
 * Resolves a ColorProperty into an interpolator function (t: number) => string.
 * Useful for heatmaps and continuous scales.
 * 
 * @param color The color property to resolve
 * @returns An interpolator function
 */
export function resolveInterpolator(color: ColorProperty | undefined): (t: number) => string {
    const defaultInterpolator = d3.interpolateYlOrRd;

    if (!color) return defaultInterpolator;

    if (Array.isArray(color)) {
        // Colors d3 cannot parse (e.g. CSS variables) would turn the ramp into NaN channels.
        const colors = color.filter(c => d3.color(c) !== null);
        if (colors.length === 0) return defaultInterpolator;
        // One color: same white-to-color ramp as the single-string form.
        if (colors.length === 1) return rampFromWhite(colors[0]) ?? defaultInterpolator;
        return d3.interpolateRgbBasis(colors);
    }

    // Exact match (e.g. "interpolateViridis"), then without the
    // "interpolate" prefix (e.g. "Viridis")
    const interpolator = findInterpolator(color) ?? findInterpolator(prefixed("interpolate", color));
    if (interpolator) return interpolator;

    // Check for schemes that can be converted to interpolators
    const scheme = findScheme(color) ?? findScheme(prefixed("scheme", color));
    if (scheme) return d3.interpolateRgbBasis(scheme);

    // Fallback to single color interpolation (from white to color); a color
    // d3 cannot parse would give an all-white ramp, so use the default.
    return rampFromWhite(color) ?? defaultInterpolator;
}

/**
 * Gets a color from a resolved array of colors using modulo-based indexing.
 * 
 * @param colors Array of color strings
 * @param index The index of the element
 * @param defaultColor Color to return if the array is empty
 * @returns A color string
 */
export function getColor(colors: string[], index: number, defaultColor: string = DEFAULT_SERIES_COLOR): string {
    if (!colors || colors.length === 0) return defaultColor;
    return colors[index % colors.length];
}
