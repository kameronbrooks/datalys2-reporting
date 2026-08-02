import { downloadBlob } from "./export-utility";

/**
 * Exports a rendered chart <svg> as a standalone SVG or PNG file.
 *
 * Charts style themselves with CSS custom properties (`stroke="var(--dl2-text-main)"`,
 * `currentColor`, ...). Those resolve against the document's :root cascade, which a
 * detached or downloaded SVG no longer has — so every exported node carries its
 * computed paint values inline.
 */

/** Style properties copied from the live DOM onto the exported clone. */
const INLINED_STYLES = [
    'fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity',
    'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin',
    'stop-color', 'stop-opacity', 'color', 'opacity',
    'font-family', 'font-size', 'font-weight', 'font-style',
    'text-anchor', 'dominant-baseline', 'letter-spacing', 'visibility'
];

/** Fallback when a CSS variable is undefined and the computed value comes back empty. */
const FALLBACK_INK = '#6b7280';

/** Reads a CSS custom property as resolved for the given element. */
function cssVar(element: Element, name: string): string {
    return getComputedStyle(element).getPropertyValue(name).trim();
}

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
export function serializeSvg(svgEl: SVGSVGElement, options: SerializeSvgOptions = {}): string {
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    const liveNodes = [svgEl, ...Array.from(svgEl.querySelectorAll('*'))];
    const cloneNodes = [clone, ...Array.from(clone.querySelectorAll('*'))];
    const inkFallback = cssVar(svgEl, '--dl2-text-main') || FALLBACK_INK;

    // cloneNode preserves document order, so the two lists line up 1:1.
    for (let i = 0; i < liveNodes.length && i < cloneNodes.length; i++) {
        const computed = getComputedStyle(liveNodes[i]);
        const target = cloneNodes[i] as SVGElement;
        const declarations: string[] = [];
        for (const property of INLINED_STYLES) {
            let value = computed.getPropertyValue(property).trim();
            if (!value) continue;
            // An undefined custom property leaves the paint unresolved.
            if (value.includes('var(') || value === 'currentcolor') {
                value = inkFallback;
            }
            declarations.push(`${property}:${value}`);
        }
        if (declarations.length > 0) {
            target.setAttribute('style', declarations.join(';'));
        }
        // Presentation attributes referencing CSS vars would override the
        // inlined style in some renderers — drop them once resolved.
        for (const attribute of ['fill', 'stroke', 'color', 'stop-color']) {
            const raw = target.getAttribute(attribute);
            if (raw && raw.includes('var(')) target.removeAttribute(attribute);
        }
    }

    const rect = svgEl.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width || svgEl.clientWidth || 600));
    const height = Math.max(1, Math.round(rect.height || svgEl.clientHeight || 400));

    if (!clone.getAttribute('viewBox')) {
        clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
    }
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');

    const fontFamily = cssVar(svgEl, '--dl2-font-family') || getComputedStyle(svgEl).fontFamily;
    if (fontFamily) {
        clone.style.fontFamily = fontFamily;
    }

    const background = options.background ?? (cssVar(svgEl, '--dl2-bg-visual') || '#ffffff');
    if (background !== 'transparent') {
        const backdrop = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        backdrop.setAttribute('x', '0');
        backdrop.setAttribute('y', '0');
        backdrop.setAttribute('width', '100%');
        backdrop.setAttribute('height', '100%');
        backdrop.setAttribute('fill', background);
        clone.insertBefore(backdrop, clone.firstChild);
    }

    return new XMLSerializer().serializeToString(clone);
}

/**
 * Downloads a chart as a standalone .svg file.
 * @param svgEl The chart's <svg> element.
 * @param filename Base filename; ".svg" is appended when missing.
 */
export function exportSVG(svgEl: SVGSVGElement, filename: string, options: SerializeSvgOptions = {}): void {
    const markup = serializeSvg(svgEl, options);
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
    downloadBlob(filename.endsWith('.svg') ? filename : `${filename}.svg`, blob);
}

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
export async function exportPNG(svgEl: SVGSVGElement, filename: string, options: PngExportOptions = {}): Promise<void> {
    const scale = options.scale && options.scale > 0 ? options.scale : 2;
    const rect = svgEl.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width || svgEl.clientWidth || 600));
    const height = Math.max(1, Math.round(rect.height || svgEl.clientHeight || 400));
    const background = options.background ?? (cssVar(svgEl, '--dl2-bg-visual') || '#ffffff');

    // The canvas already paints the background; a second one inside the SVG
    // would be redundant.
    const markup = serializeSvg(svgEl, { background: 'transparent' });
    // A data: URL keeps the canvas untainted, so this also works from file://.
    const source = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;

    const image = new Image();
    image.width = width;
    image.height = height;

    await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('the chart could not be rasterized'));
        image.src = source;
    });

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas 2d context unavailable');

    context.scale(scale, scale);
    if (background !== 'transparent') {
        context.fillStyle = background;
        context.fillRect(0, 0, width, height);
    }
    context.drawImage(image, 0, 0, width, height);

    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('PNG encoding failed');
    downloadBlob(filename.endsWith('.png') ? filename : `${filename}.png`, blob);
}
