/**
 * Keyboard and focus helpers shared by the tab strip, the context menu, the
 * dialogs and the clickable parts of the table and calendar.
 */
/** Minimal shape of a keyboard event, so the helpers work with React and DOM events alike. */
export interface KeyLike {
    key: string;
    target: unknown;
    currentTarget: unknown;
    preventDefault: () => void;
}
/**
 * Index to move to for an arrow/Home/End key in a list of `count` items, or
 * null when the key does not move. Arrow keys wrap around.
 *
 * `enabled` marks the items that can take focus (a menu's separators and
 * disabled items cannot); they are skipped. Pass a current index of -1 when
 * nothing is focused yet: "next" then lands on the first item and "previous"
 * on the last.
 */
export declare function rovingIndex(key: string, current: number, count: number, orientation?: 'horizontal' | 'vertical', enabled?: (index: number) => boolean): number | null;
/**
 * Key handler that runs `action` on Enter or Space, for an element that is
 * clickable but is not a native button. Keys pressed inside a nested control
 * (a checkbox in a row, a button in a cell) are left to that control.
 */
export declare function activateOnKey<E extends KeyLike>(action: (event: E) => void): (event: E) => void;
/** The elements inside `root` that Tab can reach, in document order. */
export declare function focusableWithin(root: HTMLElement): HTMLElement[];
/**
 * Where Tab should go so that focus stays inside a container: the element to
 * focus, or null when the browser's own Tab order already does the right thing.
 */
export declare function trapTabTarget<T>(focusables: T[], active: T | null, container: T, activeIsInside: boolean, backwards: boolean): T | null;
