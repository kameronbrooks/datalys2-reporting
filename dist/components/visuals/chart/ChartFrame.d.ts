import React from "react";
import type { LayoutElement } from "../../../lib/types";
/**
 * Tracks the content width of a chart's container so the chart can redraw to
 * fit it.
 * @param ref Ref on the container element.
 * @param initial Width used until the first measurement.
 */
export declare function useChartWidth(ref: React.RefObject<HTMLElement | null>, initial: number): number;
/**
 * A document-unique id, safe to use in `url(#...)` references. Each chart
 * instance gets its own, so two charts with the same series names never
 * share a gradient or clip path.
 */
export declare function useSvgId(prefix?: string): string;
export interface ChartFrameProps extends Pick<LayoutElement, 'padding' | 'margin' | 'border' | 'shadow' | 'flex'> {
    /** The chart's own class, e.g. "dl2-line-chart". */
    className: string;
    title?: string;
    description?: string;
    /** Ref for width measurement and export; attached to the outer element. */
    containerRef?: React.Ref<HTMLDivElement>;
    onContextMenu?: (event: React.MouseEvent) => void;
    /** Rendered below the plot (the legend). */
    legend?: React.ReactNode;
    /** Rendered last (the export context menu). */
    footer?: React.ReactNode;
    /**
     * When set, shown in place of the plot: the loading, error or
     * no-data message.
     */
    emptyState?: React.ReactNode;
    /** Smallest height of the frame. Default 300px. */
    minHeight?: number | string;
    /** Extra styles merged over the frame defaults. */
    style?: React.CSSProperties;
    children?: React.ReactNode;
}
/**
 * The outer box every chart is drawn in: standard box-model props, title,
 * description, the plot (or an empty state), then the legend.
 *
 * The same root element is rendered in every state, so the width observer
 * and the export menu keep working when data arrives later.
 */
export declare const ChartFrame: React.FC<ChartFrameProps>;
