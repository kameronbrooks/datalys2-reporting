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

/** Background for a legend swatch: one color, or equal hard-edged slices of several. */
const swatchBackground = (item: VisualLegendItem): string => {
    const colors = item.fills && item.fills.length > 1 ? item.fills : null;
    if (!colors) return item.fill;
    const slice = 100 / colors.length;
    return `linear-gradient(90deg, ${colors.map((color, i) => `${color} ${i * slice}% ${(i + 1) * slice}%`).join(', ')})`;
};

/** "1,234 (12.3%)", or whichever of the two parts the item has. */
const itemFigures = (item: VisualLegendItem): string => {
    const parts: string[] = [];
    if (item.value !== undefined && Number.isFinite(item.value)) parts.push(item.value.toLocaleString());
    if (item.percentage !== undefined && Number.isFinite(item.percentage)) {
        const share = `${item.percentage.toFixed(1)}%`;
        parts.push(parts.length > 0 ? `(${share})` : share);
    }
    return parts.join(' ');
};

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
export const VisualLegend: React.FC<VisualLegendProps> = ({ title, items, showValues = false }) => {
    if (!items || items.length === 0) {
        return null;
    }

    return (
        <div className="dl2-visual-legend">
            {title && <span className="dl2-visual-legend-title">{title}</span>}
            <ul className="dl2-visual-legend-list" style={{ display: 'flex', flexWrap: 'wrap', listStyle: 'none', margin: 0, padding: 0 }}>
                {items.map((item) => {
                    const figures = itemFigures(item);
                    return (
                        <li
                            key={item.key}
                            className="dl2-visual-legend-item"
                            title={!showValues && figures ? `${item.label}: ${figures}` : undefined}
                            style={{ display: 'inline-flex', alignItems: 'center' }}
                        >
                            <span
                                className="dl2-visual-legend-swatch"
                                style={{ background: swatchBackground(item), display: 'inline-block' }}
                            />
                            <span className="dl2-visual-legend-label">{item.label}</span>
                            {showValues && figures && <span className="dl2-visual-legend-value">{figures}</span>}
                        </li>
                    );
                })}
            </ul>
        </div>
    );
};
