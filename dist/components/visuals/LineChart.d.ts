import React from "react";
import type { ReportVisual, ReportVisualElement, ColorProperty, ThresholdConfig } from "../../lib/types";
import { ChartExportProps } from "./useChartExport";
/**
 * Props for the LineChart component.
 */
export interface LineChartProps extends ReportVisual, ChartExportProps {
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
    /** Color or color palette for the lines. */
    colors?: ColorProperty;
    /** Whether to show the legend. Defaults to true. */
    showLegend?: boolean;
    legendTitle?: string;
    /** Whether to show value labels above points. Defaults to false. */
    showLabels?: boolean;
    /** Whether to use monotone cubic interpolation for smooth lines. Defaults to false. */
    smooth?: boolean;
    /**
     * Optional threshold configuration for pass/fail coloring.
     * When provided, lines and markers will be colored based on whether values pass or fail the threshold.
     * Lines will seamlessly blend colors at threshold crossing points.
     */
    threshold?: ThresholdConfig;
}
/**
 * LineChart Component
 * Renders a multi-series line chart with optional smoothing and interactive points.
 */
export declare const LineChart: React.FC<LineChartProps>;
