import React from "react";
import { chartTheme } from "./chart-theme";
import type { AxisTick } from "./axis-layout";

/**
 * Axis and grid building blocks shared by every chart with a plot area.
 * All of them draw inside the plot's coordinate space (origin at the top-left
 * of the plot, after the margin translate).
 */

/** Horizontal grid lines at the given y positions. */
export const HorizontalGrid: React.FC<{ positions: number[]; width: number }> = ({ positions, width }) => (
    <g className="dl2-grid dl2-grid--horizontal grid-lines">
        {positions.map((y, i) => (
            <line
                key={i}
                className="dl2-grid-line"
                x1={0}
                x2={width}
                y1={y}
                y2={y}
                stroke={chartTheme.gridColor}
                strokeDasharray={chartTheme.gridDash}
            />
        ))}
    </g>
);

/** Vertical grid lines at the given x positions. */
export const VerticalGrid: React.FC<{ positions: number[]; height: number }> = ({ positions, height }) => (
    <g className="dl2-grid dl2-grid--vertical grid-lines">
        {positions.map((x, i) => (
            <line
                key={i}
                className="dl2-grid-line"
                x1={x}
                x2={x}
                y1={0}
                y2={height}
                stroke={chartTheme.gridColor}
                strokeDasharray={chartTheme.gridDash}
            />
        ))}
    </g>
);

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
export const BottomAxis: React.FC<BottomAxisProps> = ({ y, width, ticks, label, labelOffset = chartTheme.bottomTickOffset + 19, rotate = false }) => (
    <g className="dl2-axis dl2-axis--bottom" transform={`translate(0, ${y})`}>
        <line className="dl2-axis-line" x1={0} x2={width} y1={0} y2={0} stroke={chartTheme.axisColor} />
        {ticks.map((tick, i) => (
            <g key={i} className="dl2-axis-tick" transform={`translate(${tick.position}, 0)`}>
                {chartTheme.tickLength > 0 && <line className="dl2-axis-tick-mark" y2={chartTheme.tickLength} stroke={chartTheme.axisColor} />}
                <text
                    className="dl2-axis-tick-text"
                    y={rotate ? 12 : chartTheme.bottomTickOffset}
                    textAnchor={rotate ? "end" : "middle"}
                    transform={rotate ? "rotate(-35)" : undefined}
                    fontSize={chartTheme.tickFontSize}
                    fill={chartTheme.tickTextColor}
                >
                    {tick.title && <title>{tick.title}</title>}
                    {tick.label}
                </text>
            </g>
        ))}
        {label && (
            <text
                className="dl2-axis-label"
                x={width / 2}
                y={labelOffset}
                textAnchor="middle"
                fontSize={chartTheme.axisLabelFontSize}
                fontWeight={500}
                fill={chartTheme.tickTextColor}
            >
                {label}
            </text>
        )}
    </g>
);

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
export const LeftAxis: React.FC<LeftAxisProps> = ({ height, ticks, label, marginLeft, showLine = false }) => (
    <g className="dl2-axis dl2-axis--left">
        {showLine && <line className="dl2-axis-line" y1={0} y2={height} stroke={chartTheme.axisColor} />}
        {ticks.map((tick, i) => (
            <g key={i} className="dl2-axis-tick" transform={`translate(0, ${tick.position})`}>
                {chartTheme.tickLength > 0 && <line className="dl2-axis-tick-mark" x2={-chartTheme.tickLength} stroke={chartTheme.axisColor} />}
                <text
                    className="dl2-axis-tick-text"
                    x={-(chartTheme.tickLength + 8)}
                    dy="0.32em"
                    textAnchor="end"
                    fontSize={chartTheme.tickFontSize}
                    fill={chartTheme.tickTextColor}
                >
                    {tick.title && <title>{tick.title}</title>}
                    {tick.label}
                </text>
            </g>
        ))}
        {label && (
            <text
                className="dl2-axis-label"
                transform="rotate(-90)"
                x={-height / 2}
                y={-(marginLeft - chartTheme.axisLabelFontSize - 2)}
                textAnchor="middle"
                fontSize={chartTheme.axisLabelFontSize}
                fontWeight={500}
                fill={chartTheme.tickTextColor}
            >
                {label}
            </text>
        )}
    </g>
);

/** A horizontal line across the plot at zero, drawn when the value axis extends below zero. */
export const ZeroLine: React.FC<{ y: number; width: number }> = ({ y, width }) => (
    <line className="dl2-axis-zero" x1={0} x2={width} y1={y} y2={y} stroke={chartTheme.axisColor} />
);
