import React from "react";

export interface ErrorBoundaryProps {
    /** What failed, for the message and the console, e.g. `table "orders"`. */
    label: string;
    /**
     * When this value changes, a caught error is cleared and the children are
     * rendered again. Visuals pass their dataset, so a visual that failed on
     * one refresh gets another try when new data arrives.
     */
    resetKey?: unknown;
    /** Extra styles for the fallback box (e.g. the visual's flex sizing). */
    style?: React.CSSProperties;
    children?: React.ReactNode;
}

interface ErrorBoundaryState {
    error: Error | null;
}

/**
 * Contains a render failure to the part of the report that caused it.
 *
 * Without a boundary, one visual throwing while rendering unmounts the whole
 * report and leaves a blank page. With it, the failing part shows a short
 * inline message and everything else keeps working.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
    state: ErrorBoundaryState = { error: null };

    static getDerivedStateFromError(error: Error): ErrorBoundaryState {
        return { error };
    }

    componentDidCatch(error: Error) {
        console.error(`[datalys2] Failed to render ${this.props.label}:`, error);
    }

    componentDidUpdate(prevProps: ErrorBoundaryProps) {
        if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
            this.setState({ error: null });
        }
    }

    render() {
        const { error } = this.state;
        if (!error) return this.props.children;

        return (
            <div
                className="dl2-visual-container dl2-render-error"
                role="alert"
                style={{ padding: 'var(--dl2-card-padding, 16px)', minWidth: 0, ...this.props.style }}
            >
                Could not render {this.props.label}{error.message ? `: ${error.message}` : '.'}
            </div>
        );
    }
}
