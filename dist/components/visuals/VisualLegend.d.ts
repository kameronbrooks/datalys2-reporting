import React from "react";
export interface VisualLegendItem {
    key: string;
    label: string;
    /** Total for the series. Shown beside the label only when `showValues` is set; otherwise on hover. */
    value?: number;
    /** Share of the whole, 0–100. Shown beside the label only when `showValues` is set; otherwise on hover. */
    percentage?: number;
    fill: string;
    /**
     * Two or more colors for a series that is drawn in several colors (e.g.
     * pass/fail threshold coloring). The swatch is split between them.
     */
    fills?: string[];
}
export interface VisualLegendProps {
    /** Optional heading shown before the keys. */
    title?: string;
    items: VisualLegendItem[];
    /**
     * Show each item's value and share beside its label (pie charts, where
     * the share is the point). Other charts leave this off and the figures
     * appear when a key is hovered.
     */
    showValues?: boolean;
}
/**
 * The legend under a chart: a compact, wrapping row of color keys.
 *
 * Labels are drawn in the normal text color; only the swatch carries the
 * series color.
 */
export declare const VisualLegend: React.FC<VisualLegendProps>;
