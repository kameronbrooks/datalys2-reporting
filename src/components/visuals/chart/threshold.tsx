import React, { useMemo } from "react";
import type { ThresholdConfig } from "../../../lib/types";
import {
    areaPath,
    buildThresholdBands,
    passesThreshold,
    polylinePath,
    slicePolyline,
    type Point,
    type ThresholdBand,
    type ThresholdMode
} from "../../../lib/threshold-geometry";
import { chartTheme, lineStyleDash } from "./chart-theme";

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
export function resolveThreshold(threshold: ThresholdConfig | undefined): ResolvedThreshold | null {
    if (!threshold) return null;
    const value = Number(threshold.value);
    if (!Number.isFinite(value)) return null;

    const mode: ThresholdMode = threshold.mode === 'below' || threshold.mode === 'equals' ? threshold.mode : 'above';
    const passColor = threshold.passColor || chartTheme.passColor;
    const failColor = threshold.failColor || chartTheme.failColor;
    const applyTo = threshold.applyTo === 'markers' || threshold.applyTo === 'lines' ? threshold.applyTo : 'both';
    const rawBlend = Number(threshold.blendWidth ?? 5);
    const passes = (candidate: number) => passesThreshold(candidate, value, mode);

    return {
        value,
        passColor,
        failColor,
        mode,
        showLine: threshold.showLine !== false,
        lineStyle: threshold.lineStyle || 'dashed',
        blendWidth: Math.max(0, Math.min(50, Number.isFinite(rawBlend) ? rawBlend : 5)),
        applyTo,
        colorsLines: applyTo === 'both' || applyTo === 'lines',
        colorsMarkers: applyTo === 'both' || applyTo === 'markers',
        passes,
        colorFor: (candidate: number) => (passes(candidate) ? passColor : failColor)
    };
}

/** The horizontal reference line drawn at the threshold value. */
export const ThresholdLine: React.FC<{ y: number; width: number; lineStyle: ResolvedThreshold['lineStyle'] }> = ({ y, width, lineStyle }) => (
    <line
        className="dl2-threshold-line"
        x1={0}
        x2={width}
        y1={y}
        y2={y}
        stroke={chartTheme.referenceLineColor}
        strokeWidth={1.5}
        strokeDasharray={lineStyleDash(lineStyle)}
        opacity={0.7}
    />
);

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

/** Slight overlap between neighbouring bands, hidden by the group opacity, that removes hairline seams. */
const SEAM_OVERLAP = 0.5;

/**
 * Draws one series with pass/fail coloring.
 *
 * The series is cut into bands along x. Each band is its own shape with
 * either one flat color or a two-stop fade centred on a threshold crossing,
 * so no shape ever needs more than a simple gradient. The gradients are
 * defined in plot pixels and start and end exactly at the band's fade.
 */
export const ThresholdSeries: React.FC<ThresholdSeriesProps> = ({
    runs,
    thresholdY,
    threshold,
    plotWidth,
    baselineY,
    fillOpacity = 0,
    showLine = true,
    strokeWidth = chartTheme.lineWidth,
    idPrefix
}) => {
    const pieces = useMemo(() => {
        const blendHalfWidth = (threshold.blendWidth / 100) * plotWidth;
        const out: Array<{ band: ThresholdBand; points: Point[]; paint: string; gradientId?: string }> = [];

        runs.forEach((run, runIndex) => {
            const bands = buildThresholdBands(run, thresholdY, blendHalfWidth, threshold.mode);
            bands.forEach((band, bandIndex) => {
                const x0 = bandIndex > 0 ? band.x0 - SEAM_OVERLAP : band.x0;
                const x1 = bandIndex < bands.length - 1 ? band.x1 + SEAM_OVERLAP : band.x1;
                const points = slicePolyline(run, x0, x1);
                if (points.length < 2) return;

                if (band.kind === 'solid') {
                    out.push({ band, points, paint: band.fromPass ? threshold.passColor : threshold.failColor });
                } else {
                    const gradientId = `${idPrefix}-r${runIndex}b${bandIndex}`;
                    out.push({ band, points, paint: `url(#${gradientId})`, gradientId });
                }
            });
        });
        return out;
    }, [runs, thresholdY, threshold, plotWidth, idPrefix]);

    const hasFill = baselineY !== undefined && fillOpacity > 0;
    const color = (pass: boolean) => (pass ? threshold.passColor : threshold.failColor);

    return (
        <g className="dl2-threshold-series">
            <defs>
                {pieces.filter(piece => piece.gradientId).map(({ band, gradientId }) => (
                    <linearGradient
                        key={gradientId}
                        id={gradientId}
                        gradientUnits="userSpaceOnUse"
                        x1={band.gradientX0}
                        x2={band.gradientX1}
                        y1={0}
                        y2={0}
                    >
                        <stop offset="0" stopColor={color(band.fromPass)} />
                        <stop offset="1" stopColor={color(band.toPass)} />
                    </linearGradient>
                ))}
            </defs>

            {/* Bands are opaque inside one translucent group, so their overlap never shows. */}
            {hasFill && (
                <g className="dl2-threshold-fill" opacity={fillOpacity}>
                    {pieces.map(({ points, paint }, i) => (
                        <path key={i} d={areaPath(points, baselineY as number)} fill={paint} stroke="none" />
                    ))}
                </g>
            )}

            {showLine && (
                <g className="dl2-threshold-stroke" fill="none" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
                    {pieces.map(({ points, paint }, i) => (
                        <path key={i} d={polylinePath(points)} stroke={paint} />
                    ))}
                </g>
            )}
        </g>
    );
};
