import React from "react";
/** Which end of a vertical bar is its data end (the one away from the baseline). */
export type BarEnd = 'top' | 'bottom' | 'none';
/**
 * Outline of a vertical bar with a rounded data end and a square baseline end.
 * The radius shrinks to fit narrow or short bars.
 */
export declare function barPath(x: number, y: number, width: number, height: number, end: BarEnd, radius?: number): string;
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
export declare const Bar: React.FC<BarProps>;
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
export declare function barSlots(bandwidth: number, count: number): BarSlots;
