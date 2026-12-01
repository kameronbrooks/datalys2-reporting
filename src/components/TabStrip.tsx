import React, { useRef } from "react";
import { rovingIndex } from "../lib/focus-utility";

export interface TabStripProps {
    titles: string[];
    activeIndex: number;
    onSelect: (index: number) => void;
    /**
     * Id shared with the panel the tabs switch: tab `n` gets the id
     * `tabId(id, n)` and points at the panel `tabPanelId(id)`.
     */
    id?: string;
}

/** DOM id of tab `index` in the strip with the given id. */
export const tabId = (id: string, index: number) => `${id}-tab-${index}`;
/** DOM id of the panel shown by the strip with the given id. */
export const tabPanelId = (id: string) => `${id}-panel`;

/**
 * The tab-header strip used by the page-level TabGroup and the 'tabs'
 * container visual. Renders the titles and highlights the active tab.
 *
 * Keyboard: the strip is one Tab stop (the active tab); the arrow keys, Home
 * and End move to another tab and show it.
 */
export const TabStrip: React.FC<TabStripProps> = ({ titles, activeIndex, onSelect, id }) => {
    const tabRefs = useRef<(HTMLDivElement | null)[]>([]);

    /**
     * Returns the appropriate shadow class for tabs adjacent to the active tab.
     * @param index
     * @returns
     */
    const getTabShadowClass = (index: number) => {
        if (index == activeIndex) {
            return " dl2-tab-inset-shadow-none";
        }
        else if (index == activeIndex - 1) {
            return " dl2-tab-inset-shadow-right";
        } else if (index == activeIndex + 1) {
            return " dl2-tab-inset-shadow-left";
        }
        return " dl2-tab-inset-shadow-bottom";
    }

    const handleKeyDown = (event: React.KeyboardEvent, index: number) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onSelect(index);
            return;
        }
        const next = rovingIndex(event.key, index, titles.length);
        if (next === null) return;
        event.preventDefault();
        onSelect(next);
        tabRefs.current[next]?.focus();
    };

    return (
        <div className="dl2-tab-group" role="tablist">
            {titles.map((title, index) => (
                <div
                    key={index}
                    ref={(element) => { tabRefs.current[index] = element; }}
                    id={id ? tabId(id, index) : undefined}
                    role="tab"
                    aria-selected={activeIndex === index}
                    aria-controls={id ? tabPanelId(id) : undefined}
                    tabIndex={activeIndex === index ? 0 : -1}
                    onClick={() => onSelect(index)}
                    onKeyDown={(event) => handleKeyDown(event, index)}
                    className={"dl2-tab" + (activeIndex === index ? " dl2-tab--active" : "") + getTabShadowClass(index)}
                >
                    {title}
                </div>
            ))}
            <div className="dl2-tab-group-remaining-border"></div>
        </div>
    );
};
