import React from "react";
import type { ReportVisual, ReportVisualElement, ColorProperty } from "../../lib/types";
import { ChartExportProps } from "./useChartExport";
export interface ScatterPlotProps extends ReportVisual, ChartExportProps {
    otherElements?: ReportVisualElement[];
    xColumn?: string | number;
    yColumn?: string | number;
    categoryColumn?: string | number;
    title?: string;
    width?: number;
    height?: number;
    minX?: number;
    maxX?: number;
    minY?: number;
    maxY?: number;
    xAxisLabel?: string;
    yAxisLabel?: string;
    chartMargin?: Partial<Record<"top" | "right" | "bottom" | "left", number>>;
    colors?: ColorProperty;
    showLegend?: boolean;
    legendTitle?: string;
    pointSize?: number;
    showTrendline?: boolean;
    showCorrelation?: boolean;
}
/**
 * Scatter Plot Component
 * One point per row on two numeric axes, optionally colored by category,
 * with an optional regression trendline and correlation statistics.
 */
export declare const ScatterPlot: React.FC<ScatterPlotProps>;
