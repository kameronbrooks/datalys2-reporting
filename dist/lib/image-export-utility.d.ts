export interface SerializeSvgOptions {
    /**
     * Background fill painted behind the chart. Defaults to the visual's
     * background color so the export matches what is on screen (a transparent
     * export of a dark-theme chart is illegible on white). Pass 'transparent'
     * to omit it.
     */
    background?: string;
}
/**
 * Serializes a chart SVG into standalone markup with all paint values inlined
 * and explicit dimensions.
 * @param svgEl The live <svg> element to export.
 * @param options Background override.
 * @returns SVG markup that renders identically outside the document.
 */
export declare function serializeSvg(svgEl: SVGSVGElement, options?: SerializeSvgOptions): string;
/**
 * Downloads a chart as a standalone .svg file.
 * @param svgEl The chart's <svg> element.
 * @param filename Base filename; ".svg" is appended when missing.
 */
export declare function exportSVG(svgEl: SVGSVGElement, filename: string, options?: SerializeSvgOptions): void;
export interface PngExportOptions {
    /** Raster scale factor. Default 2 (crisp on high-DPI screens). */
    scale?: number;
    /**
     * Background fill. Defaults to the visual's background color; pass
     * 'transparent' for no fill.
     */
    background?: string;
}
/**
 * Rasterizes a chart to PNG and downloads it.
 * @param svgEl The chart's <svg> element.
 * @param filename Base filename; ".png" is appended when missing.
 * @param options Scale and background overrides.
 */
export declare function exportPNG(svgEl: SVGSVGElement, filename: string, options?: PngExportOptions): Promise<void>;
