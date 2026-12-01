import React, { useContext, useEffect, useId, useRef, useState } from "react";
import { Layout, LayoutElement } from "../../lib/types";
import { AppContext } from "../context/AppContext";
import { PageRow } from "../PageRow";
import { TabStrip, tabId, tabPanelId } from "../TabStrip";
import { VisualContainer } from "./VisualContainer";
import { loadVisualState, saveVisualState } from "../../lib/state-persistence";
import { elementTreeContainsId, getPendingNavigationTarget, NAVIGATE_EVENT } from "../../lib/navigation-utility";

/**
 * A single tab in a 'tabs' container visual. Provide either:
 * - `children`: an array of visuals/layouts (rendered as a row), or
 * - `layout`: a full Layout object for complete control.
 */
export interface TabsVisualTab {
    title: string;
    layout?: Layout;
    children?: LayoutElement[];
}

export interface TabsVisualProps extends LayoutElement {
    tabs: TabsVisualTab[];
    /** Index of the tab shown initially. Default 0. */
    defaultTab?: number;
    title?: string;
    description?: string;
    /** Unique id — enables remembering the active tab across reloads. */
    id?: string;
    /** Persist the active tab in the browser. Default true when `id` is set. */
    persistState?: boolean;
}

/**
 * Container visual that shows one child view at a time behind a tab strip.
 * Usable anywhere a visual can go, e.g. a row can contain a tab group that
 * switches between different visuals. Tabs may contain any layout/visual
 * config, including nested tab groups.
 *
 * Inactive tabs are unmounted, so charts re-measure correctly each time
 * their tab becomes visible.
 */
export const TabsVisual: React.FC<TabsVisualProps> = ({
    tabs,
    defaultTab = 0,
    title,
    description,
    padding,
    margin,
    border,
    shadow,
    flex,
    id,
    persistState
}) => {
    const validTabs = Array.isArray(tabs) ? tabs.filter(tab => tab && typeof tab === 'object') : [];
    const { printMode } = useContext(AppContext);
    const stripId = useId();
    const persistenceEnabled = (persistState ?? true) && !!id;
    const [activeIndex, setActiveIndex] = useState(() => {
        const saved = persistenceEnabled ? loadVisualState<{ activeTab?: number }>(id!) : null;
        const initial = saved?.activeTab ?? defaultTab;
        return Math.min(Math.max(initial, 0), Math.max(validTabs.length - 1, 0));
    });

    // Remember the active tab across reloads (skip the initial render).
    const didMountRef = useRef(false);
    useEffect(() => {
        if (!didMountRef.current) {
            didMountRef.current = true;
            return;
        }
        if (persistenceEnabled) saveVisualState(id!, { activeTab: activeIndex });
    }, [persistenceEnabled, id, activeIndex]);

    // Link navigation: when a navigation targets a visual inside one of our
    // tabs, activate that tab so the scroll can find it. Checked both on
    // mount (pending target — we may mount after the event fired) and on
    // every navigate event.
    const tabsRef = useRef(validTabs);
    tabsRef.current = validTabs;
    useEffect(() => {
        const activateTabContaining = (targetId: string) => {
            const index = tabsRef.current.findIndex(tab =>
                (tab.layout && elementTreeContainsId(tab.layout, targetId))
                || (Array.isArray(tab.children) && tab.children.some(child => elementTreeContainsId(child, targetId)))
            );
            if (index >= 0) setActiveIndex(index);
        };
        const pending = getPendingNavigationTarget();
        if (pending) activateTabContaining(pending);
        const onNavigate = (e: Event) => {
            const targetId = (e as CustomEvent).detail?.targetId;
            if (targetId) activateTabContaining(targetId);
        };
        window.addEventListener(NAVIGATE_EVENT, onNavigate);
        return () => window.removeEventListener(NAVIGATE_EVENT, onNavigate);
    }, []);

    if (validTabs.length === 0) {
        return (
            <VisualContainer padding={padding} margin={margin} border={border} shadow={shadow} flex={flex} title={title}>
                <div style={{ padding: 10, color: 'var(--dl2-error)' }}>
                    Tabs visual has no tabs. Add a "tabs" array with {'{ "title", "children" }'} entries.
                </div>
            </VisualContainer>
        );
    }

    const tabLayout = (tab: TabsVisualTab): Layout =>
        tab.layout ?? { type: 'layout', direction: 'row', children: tab.children ?? [] };

    const shownIndex = Math.min(activeIndex, validTabs.length - 1);

    // On screen only the active tab is rendered. Printing flattens the tab
    // strip into sequential titled sections so no tab's content is missing
    // from the page.
    //
    // Each tab's content is keyed by its tab index. Switching tabs therefore
    // remounts the content — otherwise React reuses same-positioned visuals
    // across tabs, leaking their runtime state (search, page, sort, hidden
    // columns) from one tab into the next and saving it under the wrong id.
    // The same key and element position are used on screen and in print, so
    // the active tab keeps its state when printing starts and ends.
    return (
        <VisualContainer
            className="dl2-tabs-visual"
            // The tabs visual is a group of cards, not a card: nothing to clip.
            style={{ overflow: 'visible' }}
            // Drawn as a box (border or shadow), it gets the card padding; otherwise its cards sit flush.
            padding={padding ?? (border || shadow ? undefined : 0)}
            margin={margin}
            border={border}
            shadow={shadow}
            flex={flex}
            title={title}
            description={description}
        >
            {!printMode && (
                <TabStrip
                    id={stripId}
                    titles={validTabs.map((tab, i) => tab.title || `Tab ${i + 1}`)}
                    activeIndex={shownIndex}
                    onSelect={setActiveIndex}
                />
            )}
            {validTabs.map((tab, index) => (printMode || index === shownIndex) && (
                <div
                    key={index}
                    id={printMode ? undefined : tabPanelId(stripId)}
                    role={printMode ? undefined : 'tabpanel'}
                    aria-labelledby={printMode ? undefined : tabId(stripId, index)}
                    className={printMode ? 'dl2-tabs-print-section' : 'dl2-tabs-visual-body'}
                    style={printMode ? undefined : { display: 'flex', flex: 1, minWidth: 0 }}
                >
                    {printMode && <h4 className="dl2-tabs-print-title">{tab.title || `Tab ${index + 1}`}</h4>}
                    <PageRow layout={tabLayout(tab)} />
                </div>
            ))}
        </VisualContainer>
    );
};
