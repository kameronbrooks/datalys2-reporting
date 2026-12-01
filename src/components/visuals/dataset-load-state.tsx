import React from "react";
import { AppContextProps } from "../context/AppContext";

/**
 * Returns the placeholder a visual should render while its dataset is being
 * fetched (or after the fetch failed), or null when the dataset is ready —
 * which is always the case for inline datasets.
 *
 * Visuals call this at the top of their existing missing/empty-data guard:
 *   {datasetLoadState(ctx, datasetId) ?? <div className="dl2-chart-empty">No data available.</div>}
 *
 * @param ctx The app context (only datasetStatus is read).
 * @param datasetId The dataset the visual is bound to.
 */
export function datasetLoadState(
    ctx: Pick<AppContextProps, 'datasetStatus'>,
    datasetId: string
): React.ReactElement | null {
    const status = ctx.datasetStatus?.[datasetId];
    if (!status) return null;

    if (status.state === 'loading') {
        return <div className="dl2-chart-empty dl2-dataset-loading">Loading data…</div>;
    }

    return (
        <div className="dl2-chart-empty dl2-dataset-error">
            Could not load dataset '{datasetId}'{status.message ? `: ${status.message}` : ''}
        </div>
    );
}
