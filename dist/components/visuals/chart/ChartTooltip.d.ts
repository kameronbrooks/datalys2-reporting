import React from "react";
export interface ChartTooltipRow {
    /** Swatch color; omit for rows that are not tied to a series. */
    color?: string;
    label: string;
    value: string;
}
export interface ChartTooltipProps {
    /** Pointer position in client coordinates. */
    x: number;
    y: number;
    /** Heading, usually the category or point name. */
    title?: string;
    rows: ChartTooltipRow[];
    /** Small print under the rows. */
    footnote?: string;
}
/**
 * The hover tooltip used by every chart: a heading, then one row per value
 * with a color swatch, the series name and the value. Text stays in the
 * normal text color; only the swatch carries the series color.
 */
export declare const ChartTooltip: React.FC<ChartTooltipProps>;
