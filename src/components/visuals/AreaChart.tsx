import React from "react";
import { LineAreaChart, LineAreaChartProps } from "./LineAreaChart";

/**
 * Props for the AreaChart component.
 */
export interface AreaChartProps extends LineAreaChartProps {}

/**
 * AreaChart Component
 * Renders a multi-series area chart with filled regions below the lines.
 * Supports threshold-based pass/fail coloring.
 */
export const AreaChart: React.FC<AreaChartProps> = (props) => <LineAreaChart {...props} variant="area" />;
