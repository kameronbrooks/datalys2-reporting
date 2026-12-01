import React from "react";
import { FloatingTooltip } from "../Tooltip";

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
export const ChartTooltip: React.FC<ChartTooltipProps> = ({ x, y, title, rows, footnote }) => (
    <FloatingTooltip
        left={x}
        top={y}
        className="dl2-chart-tooltip"
        content={
            <>
                {title && <div className="dl2-chart-tooltip-title" style={{ marginBottom: rows.length ? 2 : 0 }}>{title}</div>}
                {rows.map((row, i) => (
                    <div key={i} className="dl2-chart-tooltip-row" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        {row.color && (
                            <span
                                className="dl2-chart-tooltip-swatch"
                                style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: row.color, flexShrink: 0 }}
                            />
                        )}
                        <span className="dl2-chart-tooltip-label">{row.label}</span>
                        <span className="dl2-chart-tooltip-value" style={{ marginLeft: "auto", paddingLeft: 12 }}>
                            {row.value}
                        </span>
                    </div>
                ))}
                {footnote && <div className="dl2-chart-tooltip-footnote" style={{ marginTop: 2 }}>{footnote}</div>}
            </>
        }
    />
);
