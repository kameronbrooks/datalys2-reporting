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
export declare class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
    state: ErrorBoundaryState;
    static getDerivedStateFromError(error: Error): ErrorBoundaryState;
    componentDidCatch(error: Error): void;
    componentDidUpdate(prevProps: ErrorBoundaryProps): void;
    render(): string | number | bigint | boolean | React.JSX.Element | Iterable<React.ReactNode> | Promise<string | number | bigint | boolean | React.ReactPortal | React.ReactElement<unknown, string | React.JSXElementConstructor<any>> | Iterable<React.ReactNode> | null | undefined> | null | undefined;
}
export {};
