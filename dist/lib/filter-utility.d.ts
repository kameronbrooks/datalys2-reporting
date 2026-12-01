import { Dataset, FilterExpression } from "./types";
/**
 * Evaluates a filter expression against a row.
 * @returns true/false, or undefined when the expression is malformed and is
 * to be skipped (as if it had not been written). A malformed expression is
 * reported once with a console warning and never throws.
 */
export declare function evaluateFilter(row: any, filter: FilterExpression, dataset: Dataset): boolean | undefined;
/**
 * Returns true when a row matches the filter expression.
 * Malformed conditions (and malformed members of and/or/not groups) are
 * skipped with a one-time console warning rather than throwing.
 * @param row A row in table (array) or records (object) format.
 * @param filter The filter expression.
 * @param dataset The dataset the row belongs to (for column/dtype lookup).
 */
export declare function rowMatches(row: any, filter: FilterExpression, dataset: Dataset): boolean;
/**
 * Applies a filter to a dataset, returning a NEW dataset object with the
 * matching rows. Row objects/arrays are shared by reference (not cloned) and
 * the input dataset is never mutated.
 *
 * Supports 'table' and 'records' formats; 'list' and 'record' formats are
 * returned unchanged with a console warning.
 */
export declare function applyFilter(dataset: Dataset, filter: FilterExpression): Dataset;
