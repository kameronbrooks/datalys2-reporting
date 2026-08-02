import React from "react";
/**
 * Export/context-menu props shared by every SVG chart. Names and defaults
 * mirror the table's export props.
 */
export interface ChartExportProps {
    /** Offer PNG/SVG export in the right-click menu. Default true. */
    enableExport?: boolean;
    /** Base filename for exports. Default: title, else datasetId, else the chart type. */
    exportFileName?: string;
    /** Enable the right-click context menu. Default true. */
    contextMenu?: boolean;
}
export interface UseChartExportOptions extends ChartExportProps {
    /** Ref on the chart's container div (the <svg> is found inside it). */
    containerRef: React.RefObject<HTMLDivElement | null>;
    /** Resolved base filename (no extension). */
    filename: string;
}
export interface ChartExportBindings {
    /** Spread onto the chart's container div. */
    onContextMenu: (event: React.MouseEvent) => void;
    /** Render inside the container; null when the menu is closed or disabled. */
    exportMenu: React.ReactNode;
}
/**
 * Adds "Export PNG" / "Export SVG" to a chart via a right-click menu.
 *
 * The chart's own <svg> is exported — the HTML title, description, and legend
 * that sit outside it are not part of the image.
 */
export declare function useChartExport({ containerRef, filename, enableExport, contextMenu }: UseChartExportOptions): ChartExportBindings;
