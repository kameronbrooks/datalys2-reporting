import React from "react";
import { LineAreaChartProps } from "./LineAreaChart";
/**
 * Props for the LineChart component.
 */
export interface LineChartProps extends Omit<LineAreaChartProps, "fillOpacity" | "showLine" | "showMarkers"> {
}
/**
 * LineChart Component
 * Renders a multi-series line chart with optional smoothing and interactive points.
 * Supports threshold-based pass/fail coloring.
 */
export declare const LineChart: React.FC<LineChartProps>;
