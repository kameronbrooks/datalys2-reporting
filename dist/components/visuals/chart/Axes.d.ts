import React from "react";
import type { AxisTick } from "./axis-layout";
/**
 * Axis and grid building blocks shared by every chart with a plot area.
 * All of them draw inside the plot's coordinate space (origin at the top-left
 * of the plot, after the margin translate).
 */
/** Horizontal grid lines at the given y positions. */
export declare const HorizontalGrid: React.FC<{
    positions: number[];
    width: number;
}>;
/** Vertical grid lines at the given x positions. */
export declare const VerticalGrid: React.FC<{
    positions: number[];
    height: number;
}>;
export interface BottomAxisProps {
    /** y of the axis line, normally the plot height. */
    y: number;
    width: number;
    ticks: AxisTick[];
    /** Axis title, centred under the ticks. */
    label?: string;
    /** Distance from the axis line to the title's baseline. */
    labelOffset?: number;
    /** Draw tick labels at an angle (for long category names). */
    rotate?: boolean;
}
/** The axis along the bottom of the plot. */
export declare const BottomAxis: React.FC<BottomAxisProps>;
export interface LeftAxisProps {
    height: number;
    ticks: AxisTick[];
    /** Axis title, rotated and centred along the axis. */
    label?: string;
    /** Width of the left margin; the title is placed just inside its outer edge. */
    marginLeft: number;
    /** Draw the axis line itself. Default false: the grid lines carry the scale. */
    showLine?: boolean;
}
/** The axis along the left of the plot. */
export declare const LeftAxis: React.FC<LeftAxisProps>;
/** A horizontal line across the plot at zero, drawn when the value axis extends below zero. */
export declare const ZeroLine: React.FC<{
    y: number;
    width: number;
}>;
