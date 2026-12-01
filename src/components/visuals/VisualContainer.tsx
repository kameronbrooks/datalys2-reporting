import React from "react";
import { LayoutElement } from "../../lib/types";

export interface VisualContainerProps extends Pick<LayoutElement, 'padding' | 'margin' | 'border' | 'shadow' | 'flex'> {
    title?: string;
    description?: string;
    className?: string;
    /** Extra styles merged over the container defaults. */
    style?: React.CSSProperties;
    children?: React.ReactNode;
}

/**
 * Default inner padding of a visual's card. A theme sets it with
 * `--dl2-card-padding`; a visual's own `padding` always wins.
 */
export const DEFAULT_CARD_PADDING = 'var(--dl2-card-padding, 16px)';

/**
 * Resolves the `border` layout prop: `true` is the standard theme border, a
 * string is used verbatim as the CSS `border` value.
 */
export const resolveBorder = (border: LayoutElement['border']): string | undefined =>
    typeof border === 'string' ? border : (border ? '1px solid var(--dl2-border-main)' : undefined);

/**
 * Resolves the `shadow` layout prop: `true` is the theme's raised shadow, a
 * string is used verbatim as the CSS `box-shadow` value (so `"none"` removes
 * the card's own soft shadow). Unset leaves the stylesheet's card shadow.
 */
export const resolveShadow = (shadow: LayoutElement['shadow']): string | undefined =>
    typeof shadow === 'string'
        ? shadow
        : (shadow ? 'var(--dl2-elevation-raised, 2px 2px 5px var(--dl2-shadow))' : undefined);

/**
 * Shared outer container for all visuals: applies the standard box-model
 * props (padding/margin/border/shadow/flex) and the optional
 * title/description. The card surface itself (background, radius, soft
 * shadow) comes from the `dl2-visual-container` class.
 *
 * Spacing note: visuals default to margin 0 — spacing between visuals is
 * owned by the layout `gap`.
 */
export const VisualContainer: React.FC<VisualContainerProps> = ({
    padding,
    margin,
    border,
    shadow,
    flex,
    title,
    description,
    className,
    style,
    children
}) => {
    return (
        <div
            className={`dl2-visual-container${className ? ` ${className}` : ''}`}
            style={{
                padding: padding ?? DEFAULT_CARD_PADDING,
                margin: margin ?? 0,
                border: resolveBorder(border),
                boxShadow: resolveShadow(shadow),
                flex: flex ?? 1,
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                minWidth: 0,
                ...style
            }}
        >
            {title && <h3 className="dl2-visual-title">{title}</h3>}
            {children}
            {description && <div className="dl2-visual-description">{description}</div>}
        </div>
    );
};
