import React from "react";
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
export declare const tabId: (id: string, index: number) => string;
/** DOM id of the panel shown by the strip with the given id. */
export declare const tabPanelId: (id: string) => string;
/**
 * The tab-header strip used by the page-level TabGroup and the 'tabs'
 * container visual. Renders the titles and highlights the active tab.
 *
 * Keyboard: the strip is one Tab stop (the active tab); the arrow keys, Home
 * and End move to another tab and show it.
 */
export declare const TabStrip: React.FC<TabStripProps>;
