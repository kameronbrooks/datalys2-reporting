import React from "react";
import type { ThresholdConfig } from "../../../lib/types";
import { type Point, type ThresholdMode } from "../../../lib/threshold-geometry";
/** A threshold config with every default filled in. */
export interface ResolvedThreshold {
    value: number;
    passColor: string;
    failColor: string;
    mode: ThresholdMode;
    showLine: boolean;
    lineStyle: 'solid' | 'dashed' | 'dotted';
    /** Fade distance on each side of a crossing, as a percentage of the plot width (0-50). */
    blendWidth: number;
    applyTo: 'both' | 'markers' | 'lines';
    /** Whether lines/areas take threshold colors. */
    colorsLines: boolean;
    /** Whether markers take threshold colors. */
    colorsMarkers: boolean;
    /** Whether a value passes. */
    passes: (value: number) => boolean;
    /** Pass or fail color for a value. */
    colorFor: (value: number) => string;
}
/**
 * Fills in the documented defaults of a threshold config. Returns null when
 * there is no usable threshold (none configured, or a non-numeric value).
 */
export declare function resolveThreshold(threshold: ThresholdConfig | undefined): ResolvedThreshold | null;
/** The horizontal reference line drawn at the threshold value. */
export declare const ThresholdLine: React.FC<{
    y: number;
    width: number;
    lineStyle: ResolvedThreshold['lineStyle'];
}>;
export interface ThresholdSeriesProps {
    /**
     * The series as drawn, in plot pixels: one polyline per unbroken run
     * (a missing value ends a run). Smooth series must already be flattened.
     */
    runs: Point[][];
    /** Pixel y of the threshold value. */
    thresholdY: number;
    threshold: ResolvedThreshold;
    /** Plot width, which the blend width is a percentage of. */
    plotWidth: number;
    /** y of the area's baseline. Omit for a line without a fill. */
    baselineY?: number;
    /** Opacity of the area fill (0-1). */
    fillOpacity?: number;
    /** Draw the line stroke. */
    showLine?: boolean;
    strokeWidth?: number;
    /** Unique id prefix for this series' gradients. */
    idPrefix: string;
}
/**
 * Draws one series with pass/fail coloring.
 *
 * The series is cut into bands along x. Each band is its own shape with
 * either one flat color or a two-stop fade centred on a threshold crossing,
 * so no shape ever needs more than a simple gradient. The gradients are
 * defined in plot pixels and start and end exactly at the band's fade.
 */
export declare const ThresholdSeries: React.FC<ThresholdSeriesProps>;
