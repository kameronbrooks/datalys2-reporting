import React from "react";
import { chartTheme } from "./chart-theme";

/** Which end of a vertical bar is its data end (the one away from the baseline). */
export type BarEnd = 'top' | 'bottom' | 'none';

/**
 * Outline of a vertical bar with a rounded data end and a square baseline end.
 * The radius shrinks to fit narrow or short bars.
 */
export function barPath(x: number, y: number, width: number, height: number, end: BarEnd, radius: number = chartTheme.barRadius): string {
    const r = end === 'none' ? 0 : Math.max(0, Math.min(radius, width / 2, height));
    const right = x + width;
    const bottom = y + height;
    if (r === 0) return `M${x},${y}H${right}V${bottom}H${x}Z`;
    if (end === 'top') {
        return `M${x},${bottom}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}H${right - r}A${r},${r} 0 0 1 ${right},${y + r}V${bottom}Z`;
    }
    return `M${x},${y}H${right}V${bottom - r}A${r},${r} 0 0 1 ${right - r},${bottom}H${x + r}A${r},${r} 0 0 1 ${x},${bottom - r}Z`;
}

export interface BarProps extends Omit<React.SVGProps<SVGPathElement>, 'x' | 'y' | 'width' | 'height' | 'd' | 'radius' | 'end'> {
    x: number;
    y: number;
    width: number;
    height: number;
    /** The rounded end. Default "top" (a bar rising from the baseline). */
    end?: BarEnd;
    radius?: number;
}

/** One bar. Hover emphasis comes from the `dl2-bar` class in the stylesheet. */
export const Bar: React.FC<BarProps> = ({ x, y, width, height, end = 'top', radius, className, ...rest }) => (
    <path className={className ? `dl2-bar ${className}` : 'dl2-bar'} d={barPath(x, y, width, height, end, radius)} {...rest} />
);

export interface BarSlots {
    /** Width of each bar. */
    barWidth: number;
    /** Offset of bar `index` from the start of its band. */
    offset: (index: number) => number;
}

/**
 * Places `count` bars side by side inside a band: a small gap between
 * neighbours, a cap on how wide a bar gets, and the group centred in the band.
 */
export function barSlots(bandwidth: number, count: number): BarSlots {
    if (count <= 0 || !(bandwidth > 0)) return { barWidth: 0, offset: () => 0 };
    // The gap is dropped when the bars are too thin to spare it.
    const gap = bandwidth >= count * 3 + (count - 1) * chartTheme.barGap ? chartTheme.barGap : 0;
    const barWidth = Math.min(chartTheme.maxBarWidth, (bandwidth - gap * (count - 1)) / count);
    const start = (bandwidth - (barWidth * count + gap * (count - 1))) / 2;
    return { barWidth, offset: (index) => start + index * (barWidth + gap) };
}
