import React from "react";
import type { ReportVisual, ReportVisualElement, ColorProperty, ThresholdConfig } from "../../lib/types";
import { ChartExportProps } from "./useChartExport";
/**
 * Props shared by the line and area charts. The area chart adds a fill
 * below each line and lets the line and markers be switched off.
 */
export interface LineAreaChartProps extends ReportVisual, ChartExportProps {
    /** Additional visual elements like markers or trend lines. */
    otherElements?: ReportVisualElement[];
    /** Column for the X-axis (categories or time). */
    xColumn?: string | number;
    /** Column(s) for the Y-axis (numerical values). */
    yColumns?: string | string[];
    title?: string;
    width?: number;
    height?: number;
    /** Fixed minimum value for the Y-axis. */
    minY?: number;
    /** Fixed maximum value for the Y-axis. */
    maxY?: number;
    xAxisLabel?: string;
    yAxisLabel?: string;
    /** Custom margins for the chart area. */
    chartMargin?: Partial<Record<"top" | "right" | "bottom" | "left", number>>;
    /** Color or color palette for the series. */
    colors?: ColorProperty;
    /** Whether to show the legend. Defaults to true. */
    showLegend?: boolean;
    legendTitle?: string;
    /** Whether to show value labels above points. Defaults to false. */
    showLabels?: boolean;
    /** Whether to use monotone cubic interpolation for smooth curves. Defaults to false. */
    smooth?: boolean;
    /**
     * Optional threshold configuration for pass/fail coloring.
     * Lines, areas and markers are colored by whether values pass or fail,
     * with a fade at each point where the series crosses the threshold.
     */
    threshold?: ThresholdConfig;
    /** Area charts: opacity of the fill (0-1). Defaults to 0.3; 0 hides the fill. */
    fillOpacity?: number;
    /** Area charts: whether to draw the line on top of the fill. Defaults to true. */
    showLine?: boolean;
    /** Area charts: whether to draw point markers. Defaults to true. */
    showMarkers?: boolean;
}
interface LineAreaChartCoreProps extends LineAreaChartProps {
    variant: "line" | "area";
}
/**
 * Shared implementation of the line and area charts: a category x-axis, a
 * value y-axis and one line (optionally filled) per series.
 */
export declare const LineAreaChart: React.FC<LineAreaChartCoreProps>;
export {};
