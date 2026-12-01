import React, { useContext } from "react";
import { LayoutElement } from "../../lib/types";
import { AppContext } from "../context/AppContext";

export interface LinkVisualProps extends LayoutElement {
    /** Id of the visual to navigate to (switches page/tab and scrolls to it). */
    targetId?: string;
    /** External URL alternative — opens in a new tab. */
    href?: string;
    /** The link text. Falls back to `text`, then the target/href. */
    label?: string;
    text?: string;
    /** Render as an inline link (default) or a button. */
    linkStyle?: 'link' | 'button';
}

/**
 * A link that navigates to another visual in the document by its `id` —
 * switching to the containing page (and tab) and scrolling to it — or to an
 * external URL when `href` is used instead.
 */
export const LinkVisual: React.FC<LinkVisualProps> = ({
    targetId,
    href,
    label,
    text,
    linkStyle = 'link',
    padding,
    margin,
    flex
}) => {
    const { navigateTo } = useContext(AppContext);
    const content = label || text || targetId || href || 'Link';
    const className = linkStyle === 'button' ? 'dl2-link-visual dl2-link-visual--button' : 'dl2-link-visual';
    // Unset or 0 both mean "natural width" for a link.
    const naturalWidth = flex == null || flex === 0;
    const style: React.CSSProperties = {
        // The button style has its own padding in the stylesheet.
        padding: padding ?? (linkStyle === 'button' ? undefined : 0),
        margin: margin ?? 0,
        // Natural size by default, and never narrower: a `flex` of 0 has a
        // zero basis, which wraps a multi-word link onto one word per line.
        flex: naturalWidth ? '0 0 auto' : flex,
        // A link with an `id` or a modal sits in a wrapper that sizes to the
        // link's minimum width; without this the link would overflow it.
        minWidth: naturalWidth ? 'max-content' : undefined,
        alignSelf: 'center'
    };

    if (!targetId && !href) {
        return <span className="dl2-render-error" style={style}>Link visual needs a "targetId" or "href".</span>;
    }

    if (href && !targetId) {
        return (
            <a className={className} style={style} href={href} target="_blank" rel="noopener noreferrer">
                {content}
            </a>
        );
    }

    return (
        <a
            className={className}
            style={style}
            href={`#${targetId}`}
            onClick={(e) => {
                e.preventDefault();
                navigateTo(targetId!);
            }}
        >
            {content}
        </a>
    );
};
