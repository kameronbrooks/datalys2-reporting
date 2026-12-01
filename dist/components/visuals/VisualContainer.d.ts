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
export declare const DEFAULT_CARD_PADDING = "var(--dl2-card-padding, 16px)";
/**
 * Resolves the `border` layout prop: `true` is the standard theme border, a
 * string is used verbatim as the CSS `border` value.
 */
export declare const resolveBorder: (border: LayoutElement["border"]) => string | undefined;
/**
 * Resolves the `shadow` layout prop: `true` is the theme's raised shadow, a
 * string is used verbatim as the CSS `box-shadow` value (so `"none"` removes
 * the card's own soft shadow). Unset leaves the stylesheet's card shadow.
 */
export declare const resolveShadow: (shadow: LayoutElement["shadow"]) => string | undefined;
/**
 * Shared outer container for all visuals: applies the standard box-model
 * props (padding/margin/border/shadow/flex) and the optional
 * title/description. The card surface itself (background, radius, soft
 * shadow) comes from the `dl2-visual-container` class.
 *
 * Spacing note: visuals default to margin 0 — spacing between visuals is
 * owned by the layout `gap`.
 */
export declare const VisualContainer: React.FC<VisualContainerProps>;
