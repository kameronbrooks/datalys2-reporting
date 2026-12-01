import React, { useMemo } from "react";
import type { TrendVisualElement as TrendVisualElementType } from "@/types";
import { chartTheme } from "../chart/chart-theme";

export type ScaleLike<T = any> = ((value: T) => number) & {
    domain?: () => any[];
    bandwidth?: () => number;
};

export interface TrendVisualElementProps {
    element: TrendVisualElementType;
    innerWidth: number;
    innerHeight: number;
    xScale: ScaleLike<number>;
    yScale: ScaleLike<number>;
    xDomain: [number, number];
    samples?: number;
}

type PixelPoint = [number, number];

const dashArray = (style: TrendVisualElementType["lineStyle"]): string | undefined => {
    if (style === "dashed") return "6 4";
    if (style === "dotted") return "2 4";
    return undefined;
};

const polyY = (x: number, coefficients: number[]): number => {
    // y = c0 + c1*x + c2*x^2 + ...
    let y = 0;
    let pow = 1;
    for (let i = 0; i < coefficients.length; i++) {
        y += coefficients[i] * pow;
        pow *= x;
    }
    return y;
};

const clamp = (value: number, max: number): number => Math.min(Math.max(value, 0), max);

/**
 * Clips the segment a-b to the plot rectangle [0, width] x [0, height]
 * (Liang-Barsky). Returns the visible part, with the crossing points
 * interpolated on the plot edges, or null when none of it is inside.
 * `entered` / `exited` say whether the start / end had to be moved.
 */
const clipSegment = (
    a: PixelPoint,
    b: PixelPoint,
    width: number,
    height: number
): { start: PixelPoint; end: PixelPoint; entered: boolean; exited: boolean } | null => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;

    let t0 = 0;
    let t1 = 1;
    // One [direction, distance] pair per edge: left, right, top, bottom.
    const edges: Array<[number, number]> = [
        [-dx, a[0]],
        [dx, width - a[0]],
        [-dy, a[1]],
        [dy, height - a[1]],
    ];
    for (const [p, q] of edges) {
        if (p === 0) {
            // Parallel to this edge: either wholly inside it or wholly outside.
            if (q < 0) return null;
            continue;
        }
        const t = q / p;
        if (p < 0) {
            if (t > t1) return null;
            if (t > t0) t0 = t;
        } else {
            if (t < t0) return null;
            if (t < t1) t1 = t;
        }
    }

    const entered = t0 > 0;
    const exited = t1 < 1;
    // A segment that only touches the edge from outside has nothing to draw.
    if ((entered || exited) && t0 >= t1) return null;

    // Unmoved ends are reused as they are, so consecutive segments join exactly.
    const start: PixelPoint = entered ? [clamp(a[0] + t0 * dx, width), clamp(a[1] + t0 * dy, height)] : a;
    const end: PixelPoint = exited ? [clamp(a[0] + t1 * dx, width), clamp(a[1] + t1 * dy, height)] : b;
    if (!Number.isFinite(start[0]) || !Number.isFinite(start[1]) || !Number.isFinite(end[0]) || !Number.isFinite(end[1])) return null;
    return { start, end, entered, exited };
};

export const TrendVisualElement: React.FC<TrendVisualElementProps> = ({
    element,
    innerWidth,
    innerHeight,
    xScale,
    yScale,
    xDomain,
    samples = 80,
}) => {
    const d = useMemo(() => {
        if (!(innerWidth > 0) || !(innerHeight > 0) || !Array.isArray(element.coefficients)) return "";

        const [xMin, xMax] = xDomain;
        const n = Math.max(2, Math.floor(samples) || 2);

        // The curve is confined to the plot: where it leaves, the path is cut
        // at the plot edge, and a new sub-path starts where it comes back in.
        const parts: string[] = [];
        let previous: PixelPoint | null = null;
        let drawing = false;

        for (let i = 0; i < n; i++) {
            const t = i / (n - 1);
            const x = xMin + (xMax - xMin) * t;
            const px = xScale(x);
            const py = yScale(polyY(x, element.coefficients));

            if (!Number.isFinite(px) || !Number.isFinite(py)) {
                // No position for this sample: leave a gap instead of bridging it.
                previous = null;
                drawing = false;
                continue;
            }

            const current: PixelPoint = [px, py];
            if (previous) {
                const visible = clipSegment(previous, current, innerWidth, innerHeight);
                if (visible) {
                    if (!drawing || visible.entered) parts.push(`M ${visible.start[0]} ${visible.start[1]}`);
                    parts.push(`L ${visible.end[0]} ${visible.end[1]}`);
                    drawing = !visible.exited;
                } else {
                    drawing = false;
                }
            }
            previous = current;
        }

        return parts.join(" ");
    }, [element.coefficients, innerHeight, innerWidth, samples, xDomain, xScale, yScale]);

    if (!d) return null;

    const stroke = element.color ?? chartTheme.inkColor;
    const strokeWidth = element.lineWidth ?? 2;

    return (
        <g className="dl2-rve-trend" aria-label={element.label ?? "trend"}>
            <path
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={strokeWidth}
                strokeDasharray={dashArray(element.lineStyle)}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
            />
        </g>
    );
};
