import React from "react";
import { LineAreaChart, LineAreaChartProps } from "./LineAreaChart";

/**
 * Props for the LineChart component.
 */
export interface LineChartProps extends Omit<LineAreaChartProps, "fillOpacity" | "showLine" | "showMarkers"> {}

/**
 * LineChart Component
 * Renders a multi-series line chart with optional smoothing and interactive points.
 * Supports threshold-based pass/fail coloring.
 */
export const LineChart: React.FC<LineChartProps> = (props) => <LineAreaChart {...props} variant="line" />;
