import React from "react";
import type { ReportVisual, ReportVisualElement, ColorProperty } from "../../lib/types";
import { ChartExportProps } from "./useChartExport";
/**
 * Props for the StackedBarChart component.
 */
export interface StackedBarChartProps extends ReportVisual, ChartExportProps {
    /** Additional visual elements like markers or trend lines. */
    otherElements?: ReportVisualElement[];
    /** Column to use for the X-axis (categories). */
    xColumn?: string | number;
    /** Column(s) to use for the Y-axis (values). Each column is one layer of the stack. */
    yColumns?: string | string[];
    title?: string;
    width?: number;
    height?: number;
    /** Minimum value for the Y-axis. Defaults to 0, or lower when the data is negative. */
    minY?: number;
    /** Maximum value for the Y-axis. If not provided, the tallest stack. */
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
    /** Whether to show value labels inside the segments. Defaults to false. */
    showLabels?: boolean;
}
/**
 * StackedBarChart Component
 * Renders one bar per category with the series stacked on top of each other.
 * Positive values stack upward from zero and negative values downward.
 */
export declare const StackedBarChart: React.FC<StackedBarChartProps>;
