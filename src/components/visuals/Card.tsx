import React, { useContext, useMemo } from "react";
import { ReportVisual } from "../../lib/types";
import { AppContext } from "../context/AppContext";
import { DEFAULT_CARD_PADDING, resolveBorder, resolveShadow } from "./VisualContainer";
import { renderTemplate, type TemplateValue } from "../../lib/template-utility";

/**
 * Content type for the card
 */
export type CardContentType = "text" | "html" | "md";

/**
 * Props for the Card component.
 * Uses TemplateValue for text and title to allow dynamic data injection.
 */
export interface CardProps extends ReportVisual {
    /** The main content of the card. Can include template placeholders. */
    text: TemplateValue;
    /** Optional title for the card. Can include template placeholders. */
    title?: TemplateValue;
    /** Content type for rendering (text, html, or markdown). Defaults to "text". */
    contentType?: CardContentType;
}

/** Stands in for a link URL while emphasis is processed. */
const URL_TOKEN = '\u0000';

/**
 * Simple markdown to HTML converter for basic markdown features
 */
const markdownToHtml = (markdown: string): string => {
    let html = markdown;

    // Links first, with the URL parked behind a token so the emphasis rules
    // below cannot rewrite underscores/asterisks inside it. The label stays
    // in place and still gets bold/italic.
    const urls: string[] = [];
    html = html.replace(/\[([^\]]+)\]\(([^\)]+)\)/g, (_match, label: string, url: string) => {
        urls.push(url);
        return `<a href="${URL_TOKEN}${urls.length - 1}${URL_TOKEN}">${label}</a>`;
    });

    // Headers (process before line breaks)
    html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

    // Bold (must come before italic to handle ** before *). Underscore
    // emphasis only counts at word boundaries, so snake_case identifiers
    // stay literal.
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/(^|[^\w])__(?=\S)(.*?\S)__(?!\w)/gm, '$1<strong>$2</strong>');

    // Italic. The opening marker must be followed by (and the closing one
    // preceded by) a non-space, so a leading "* " list marker and spaced
    // asterisks ("2 * 3 * 4") are not emphasis.
    html = html.replace(/\*(?=[^\s*])([^*]*?[^\s*])\*/g, '<em>$1</em>');
    html = html.replace(/(^|[^\w])_(?=[^\s_])([^_]*?[^\s_])_(?!\w)/gm, '$1<em>$2</em>');

    // Restore the link URLs
    html = html.replace(
        new RegExp(`${URL_TOKEN}(\\d+)${URL_TOKEN}`, 'g'),
        (match, index: string) => urls[Number(index)] ?? match
    );

    // Line breaks
    html = html.replace(/\n/g, '<br>');

    return html;
};

/**
 * Card Component
 * A simple container for displaying text or HTML content, with support for template rendering.
 */
export const Card: React.FC<CardProps> = ({ text, title, shadow, border, description, padding, margin, flex, contentType = "text" }) => {
    const ctx = useContext(AppContext) || { datasets: {} };

    // Prepare context for template rendering, including all available datasets
    // and, when inside a row-detail modal, the clicked row ({{ row.Column }}).
    const templateCtx = useMemo(
        () => ({ datasets: ctx.datasets, props: {}, row: (ctx as any).modalContext?.row }),
        [ctx.datasets, (ctx as any).modalContext]
    );

    // Render title template if provided
    const renderedTitle = useMemo(
        () => (title ? renderTemplate(title, templateCtx) : ""),
        [title, templateCtx]
    );

    // Render main text template. Placeholders are rendered before the
    // markdown/HTML conversion and may emit markup themselves (documented).
    const renderedText = useMemo(
        () => renderTemplate(text, templateCtx),
        [text, templateCtx]
    );

    // Process content based on contentType
    const processedContent = useMemo(() => {
        if (contentType === "html") {
            return renderedText;
        } else if (contentType === "md") {
            return markdownToHtml(renderedText);
        }
        return renderedText;
    }, [renderedText, contentType]);

    // Render content based on type
    const renderContent = () => {
        if (contentType === "html" || contentType === "md") {
            return <div dangerouslySetInnerHTML={{ __html: processedContent }} />;
        }
        return <p>{processedContent}</p>;
    };

    return (
        <div className="dl2-card" style={{
            padding: padding ?? DEFAULT_CARD_PADDING,
            margin: margin ?? 0,
            border: resolveBorder(border),
            boxShadow: resolveShadow(shadow),
            flex: flex ?? 1
        }}>
            {title && <h2>{renderedTitle}</h2>}
            {renderContent()}
        </div>
    );
}