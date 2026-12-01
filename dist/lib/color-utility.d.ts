import { ColorProperty } from "./types";
/**
 * The default series colors, used when a visual sets no `colors`.
 *
 * They are the theme's `--dl2-series-1` to `--dl2-series-8` variables, so a
 * report follows the light/dark theme and a custom stylesheet can change
 * them. The fallbacks are the light-theme values, for stylesheets that do
 * not define the variables.
 */
export declare const DEFAULT_SERIES_COLORS: readonly string[];
/** The color of a single-series mark (histogram bars, box plots) when none is configured. */
export declare const DEFAULT_SERIES_COLOR: string;
/**
 * The colors to draw series with: the configured `colors` when there are
 * any, otherwise the theme's default series colors.
 */
export declare function seriesColors(color: ColorProperty | undefined): string[];
/**
 * Resolves a ColorProperty into an array of color strings.
 * If the property is a d3 scheme name, it returns the colors from that scheme.
 * If it's a single color string, it returns an array with that single color.
 * If it's already an array, it returns it as is.
 *
 * @param color The color property to resolve
 * @returns An array of color strings
 */
export declare function resolveColors(color: ColorProperty | undefined): string[];
/**
 * Resolves a ColorProperty into an interpolator function (t: number) => string.
 * Useful for heatmaps and continuous scales.
 *
 * @param color The color property to resolve
 * @returns An interpolator function
 */
export declare function resolveInterpolator(color: ColorProperty | undefined): (t: number) => string;
/**
 * Gets a color from a resolved array of colors using modulo-based indexing.
 *
 * @param colors Array of color strings
 * @param index The index of the element
 * @param defaultColor Color to return if the array is empty
 * @returns A color string
 */
export declare function getColor(colors: string[], index: number, defaultColor?: string): string;
