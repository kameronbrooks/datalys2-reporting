import React, { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { flushSync } from 'react-dom';
import { AppContext, DatasetStatus, ModalContext } from './components/context/AppContext';
import { Headbar } from './components/Headbar';
import { TabGroup } from './components/TabGroup';
import { Modal } from './components/Modal';
import { ApplicationData, Dataset, ReportModal } from './lib/types';
import { materializeLocalDatasets, resolveDerivedDatasets } from './lib/dataset-utility';
import { fetchRemoteDataset, hydrateRemoteDatasets, isRemoteDataset, pendingPlaceholder, remotePendingIds } from './lib/remote-dataset-utility';
import { decompressGzipB64ToObject } from './lib/compression-utility';
import { validateAppData } from './lib/validation-utility';
import { getDatasetlessTypes, getKnownVisualTypes } from './components/component-registry';
import { findPageIndexForTarget, requestNavigation, scrollToVisual } from './lib/navigation-utility';

/**
 * Substitutes empty stand-ins for datasets whose data has not arrived (or
 * failed to). Visuals run their hooks before reaching the load-state guard,
 * so every id they may reference must resolve to a structurally valid dataset.
 * @param resolved The resolved dataset record.
 * @param declarations The pristine declarations (for columns/format hints).
 * @param pending Ids that are loading or failed.
 */
function withPlaceholders(
    resolved: Record<string, Dataset>,
    declarations: Record<string, Dataset>,
    pending: Set<string>
): Record<string, Dataset> {
    const next = { ...resolved };
    pending.forEach(id => {
        next[id] = pendingPlaceholder(declarations[id] || ({} as Dataset), id);
    });
    return next;
}

function App() {
    const [datasets, setDatasets] = useState<Record<string, Dataset>>({});
    const [datasetStatus, setDatasetStatus] = useState<Record<string, DatasetStatus>>({});
    const [isLoaded, setIsLoaded] = useState(false);
    const [printMode, setPrintMode] = useState(false);
    const [activeModal, setActiveModal] = useState<ReportModal | null>(null);
    const [modalContext, setModalContext] = useState<ModalContext | null>(null);
    const [appData, setAppData] = useState<ApplicationData>({ pages: [], datasets: {} });

    /**
     * Dataset declarations after local materialization: remote datasets still
     * hold only their `url`, and derived datasets keep `source`/`filter`/
     * `aggregate` (resolveDerivedDatasets drops those from its output, so
     * refreshes must re-derive from these pristine declarations).
     */
    const pristineRef = useRef<Record<string, Dataset>>({});
    /** Most recent successful fetch per remote dataset id. */
    const remoteRef = useRef<Record<string, Dataset>>({});
    /** Ids whose fetch failed and has not since succeeded. */
    const failedRef = useRef<Set<string>>(new Set());

    const openModal = (modalOrId: ReportModal | string, context?: ModalContext) => {
        setModalContext(context || null);
        if (typeof modalOrId === 'string') {
            const found = (appData.modals || []).find(m => m.id === modalOrId);
            if (found) {
                setActiveModal(found);
            } else {
                console.warn(`[datalys2] Modal "${modalOrId}" not found.`);
            }
        } else {
            // If the object passed doesn't have rows, try to find it in global modals by ID
            if (!modalOrId.rows && modalOrId.id) {
                const found = (appData.modals || []).find(m => m.id === modalOrId.id);
                if (found) {
                    setActiveModal(found);
                    return;
                }
            }
            setActiveModal(modalOrId);
        }
    };
    const closeModal = () => {
        setActiveModal(null);
        setModalContext(null);
    };

    const [activePageIndex, setActivePageIndex] = useState(0);

    /**
     * Navigates to a visual by id: closes any open modal, switches to the
     * page containing it, lets tab containers activate the right tab, then
     * scrolls to and highlights the element.
     */
    const navigateTo = (targetId: string) => {
        if (!targetId) return;
        setActiveModal(null);
        setModalContext(null);
        const pageIndex = findPageIndexForTarget(appData.pages || [], targetId);
        if (pageIndex >= 0) {
            setActivePageIndex(pageIndex);
        }
        requestNavigation(targetId);
        scrollToVisual(targetId);
    };
    const navigateToRef = useRef(navigateTo);
    navigateToRef.current = navigateTo;

    // #hash navigation: plain anchors like <a href="#visual-id"> (e.g. in
    // markdown cards) navigate across pages too.
    useEffect(() => {
        if (!isLoaded) return;
        const handleHash = () => {
            const hash = decodeURIComponent(location.hash.slice(1));
            if (hash) navigateToRef.current(hash);
        };
        window.addEventListener('hashchange', handleHash);
        if (location.hash) {
            // Initial-load deep link
            setTimeout(handleHash, 100);
        }
        return () => window.removeEventListener('hashchange', handleHash);
    }, [isLoaded]);

    const documentTitle = document.title || 'Datalys2 Report';
    const documentDescription = document.querySelector('meta[name="description"]')?.getAttribute('content') || '';
    const documentAuthor = document.querySelector('meta[name="author"]')?.getAttribute('content') || '';
    const documentLastUpdated = document.querySelector('meta[name="last-updated"]')?.getAttribute('content') || '';
    
    useEffect(() => {
        const abortController = new AbortController();

        const loadData = async () => {
            const dataElement = document.getElementById('report-data');
            if (!dataElement) {
                setIsLoaded(true);
                return;
            }

            // Parse data (with decompression if needed)
            let parsedData: ApplicationData;
            if (dataElement.getAttribute('type') === 'text/b64-gzip') {
                parsedData = await decompressGzipB64ToObject<ApplicationData>(dataElement.textContent || '');
            } else {
                parsedData = JSON.parse(dataElement.textContent || '{}');
            }

            // Clear data element if GC is enabled
            const shouldGC = document.querySelector('meta[name="gc-compressed-data"]')?.getAttribute('content') === 'true';
            if (shouldGC) {
                dataElement.textContent = '';
            }

            setAppData(parsedData);

            // Validate the config and warn about common mistakes.
            // Opt out with <meta name="dl2-validate" content="false">.
            const validateOptOut = document.querySelector('meta[name="dl2-validate"]')?.getAttribute('content') === 'false';
            const validate = (ds: Record<string, Dataset>) => {
                if (validateOptOut) return;
                validateAppData({ ...parsedData, datasets: ds }, {
                    knownVisualTypes: getKnownVisualTypes(),
                    datasetlessTypes: getDatasetlessTypes()
                });
            };

            // Materialize inline/compressed datasets and parse their dates.
            const pristine = await materializeLocalDatasets(parsedData.datasets || {}, shouldGC);
            pristineRef.current = pristine;

            const remoteIds = Object.keys(pristine).filter(id => isRemoteDataset(pristine[id]));

            if (remoteIds.length === 0) {
                const resolved = resolveDerivedDatasets(pristine);
                setDatasets(resolved);
                validate(resolved);
                setIsLoaded(true);
                return;
            }

            // Render the report immediately; remote datasets hydrate after.
            const pending = remotePendingIds(pristine, remoteIds);
            setDatasetStatus(Object.fromEntries([...pending].map(id => [id, { state: 'loading' as const }])));
            setDatasets(withPlaceholders(resolveDerivedDatasets(pristine, pending), pristine, pending));
            setIsLoaded(true);

            const { hydrated, errors } = await hydrateRemoteDatasets(pristine, abortController.signal);
            if (abortController.signal.aborted) return;

            remoteRef.current = hydrated;
            failedRef.current = new Set(Object.keys(errors));
            const failed = remotePendingIds(pristine, failedRef.current);
            const resolved = withPlaceholders(
                resolveDerivedDatasets({ ...pristine, ...hydrated }, failed), pristine, failed);
            setDatasets(resolved);
            setDatasetStatus(Object.fromEntries([...failed].map(id => [id, {
                state: 'error' as const,
                message: errors[id] || `source dataset could not be loaded`
            }])));

            // Config validation runs once the real columns exist — validating
            // a not-yet-fetched dataset would flag every column as unknown.
            validate(resolved);
        };

        loadData();
        return () => abortController.abort();
    }, []);

    /**
     * Auto-refresh for remote datasets declaring a `refreshInterval`.
     * Each tick builds new dataset objects (visuals memoize on identity) and
     * re-derives dependents; a failed tick keeps the last good data.
     */
    useEffect(() => {
        if (!isLoaded) return;
        const pristine = pristineRef.current;
        const timers: number[] = [];

        for (const id of Object.keys(pristine)) {
            const declaration = pristine[id];
            if (!isRemoteDataset(declaration)) continue;
            const seconds = declaration.refreshInterval;
            if (typeof seconds !== 'number' || seconds <= 0) continue;

            timers.push(window.setInterval(async () => {
                try {
                    const fresh = await fetchRemoteDataset(declaration);
                    remoteRef.current = { ...remoteRef.current, [id]: fresh };
                    failedRef.current.delete(id);
                    const failed = remotePendingIds(pristine, failedRef.current);
                    setDatasets(withPlaceholders(
                        resolveDerivedDatasets({ ...pristine, ...remoteRef.current }, failed), pristine, failed));
                    setDatasetStatus(prev => {
                        const next: Record<string, DatasetStatus> = {};
                        for (const key of Object.keys(prev)) {
                            if (!failed.has(key)) continue;
                            next[key] = prev[key];
                        }
                        return next;
                    });
                } catch (error) {
                    // Keep showing the last good data rather than flashing an error.
                    console.warn(`[datalys2] Refresh failed for dataset "${id}":`, error);
                }
            }, seconds * 1000));
        }

        return () => timers.forEach(timer => window.clearInterval(timer));
    }, [isLoaded]);

    /**
     * Print mode: render the whole report (all pages, all tabs, no scroll
     * containers) while the browser is printing. flushSync commits the
     * expanded DOM before the print snapshot is taken.
     */
    useEffect(() => {
        const enterPrint = () => flushSync(() => {
            setPrintMode(true);
            setActiveModal(null);
            setModalContext(null);
        });
        const exitPrint = () => setPrintMode(false);
        const printQuery = window.matchMedia('print');
        // matchMedia covers headless/programmatic printing, which does not
        // always fire beforeprint.
        const handleMediaChange = (event: MediaQueryListEvent) => event.matches ? enterPrint() : exitPrint();

        window.addEventListener('beforeprint', enterPrint);
        window.addEventListener('afterprint', exitPrint);
        printQuery.addEventListener?.('change', handleMediaChange);
        return () => {
            window.removeEventListener('beforeprint', enterPrint);
            window.removeEventListener('afterprint', exitPrint);
            printQuery.removeEventListener?.('change', handleMediaChange);
        };
    }, []);

    if (!isLoaded) {
        return <div>Loading report data...</div>;
    }

    return (
        <AppContext.Provider value={{
            datasets: datasets,
            modals: appData.modals || [],
            openModal,
            closeModal,
            modalContext,
            navigateTo,
            datasetStatus,
            printMode
        }}>
            <div className="dl2-report-root">
                <Headbar
                    title={documentTitle}
                    description={documentDescription}
                    author={documentAuthor}
                    lastUpdated={documentLastUpdated}
                />
                <div>
                    <TabGroup
                        pages={appData.pages || []}
                        activeIndex={activePageIndex}
                        onSelect={setActivePageIndex}
                    />
                </div>
                {activeModal && <Modal modal={activeModal} />}
            </div>
        </AppContext.Provider>
    );
}

// Mount the React app to the root div
const rootElement = document.getElementById('root');
if (rootElement) {
    const root = ReactDOM.createRoot(rootElement);
    root.render(<App />);
}
