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
export function rovingIndex(
    key: string,
    current: number,
    count: number,
    orientation: 'horizontal' | 'vertical' = 'horizontal',
    enabled: (index: number) => boolean = () => true
): number | null {
    if (count <= 0) return null;
    const nextKey = orientation === 'horizontal' ? 'ArrowRight' : 'ArrowDown';
    const previousKey = orientation === 'horizontal' ? 'ArrowLeft' : 'ArrowUp';

    /** First enabled index from `start`, stepping by `step`, looking at each item once. */
    const scan = (start: number, step: 1 | -1): number | null => {
        for (let offset = 0; offset < count; offset++) {
            const index = ((start + step * offset) % count + count) % count;
            if (enabled(index)) return index;
        }
        return null;
    };

    switch (key) {
        case nextKey:
            return scan(current < 0 ? 0 : current + 1, 1);
        case previousKey:
            return scan(current < 0 ? count - 1 : current - 1, -1);
        case 'Home':
            return scan(0, 1);
        case 'End':
            return scan(count - 1, -1);
        default:
            return null;
    }
}

/**
 * Key handler that runs `action` on Enter or Space, for an element that is
 * clickable but is not a native button. Keys pressed inside a nested control
 * (a checkbox in a row, a button in a cell) are left to that control.
 */
export function activateOnKey<E extends KeyLike>(action: (event: E) => void): (event: E) => void {
    return (event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            action(event);
        }
    };
}

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
].join(',');

/** The elements inside `root` that Tab can reach, in document order. */
export function focusableWithin(root: HTMLElement): HTMLElement[] {
    return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
        // Not rendered (display: none, or inside a collapsed parent): Tab skips it.
        .filter(element => element.getClientRects().length > 0);
}

/**
 * Where Tab should go so that focus stays inside a container: the element to
 * focus, or null when the browser's own Tab order already does the right thing.
 */
export function trapTabTarget<T>(
    focusables: T[],
    active: T | null,
    container: T,
    activeIsInside: boolean,
    backwards: boolean
): T | null {
    if (focusables.length === 0) return container;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (!activeIsInside) return backwards ? last : first;
    if (backwards && (active === first || active === container)) return last;
    if (!backwards && active === last) return first;
    return null;
}
