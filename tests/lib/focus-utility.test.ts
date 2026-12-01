import { describe, it, expect, vi } from 'vitest';
import { activateOnKey, rovingIndex, trapTabTarget } from '../../src/lib/focus-utility';

describe('rovingIndex', () => {
    it('moves with the arrow keys of its orientation and wraps around', () => {
        expect(rovingIndex('ArrowRight', 0, 3)).toBe(1);
        expect(rovingIndex('ArrowRight', 2, 3)).toBe(0);
        expect(rovingIndex('ArrowLeft', 0, 3)).toBe(2);
        expect(rovingIndex('ArrowDown', 1, 3, 'vertical')).toBe(2);
        expect(rovingIndex('ArrowUp', 0, 3, 'vertical')).toBe(2);
    });

    it('ignores the other orientation and unrelated keys', () => {
        expect(rovingIndex('ArrowDown', 0, 3)).toBeNull();
        expect(rovingIndex('ArrowRight', 0, 3, 'vertical')).toBeNull();
        expect(rovingIndex('a', 0, 3)).toBeNull();
    });

    it('jumps to the ends with Home and End', () => {
        expect(rovingIndex('Home', 2, 4)).toBe(0);
        expect(rovingIndex('End', 0, 4)).toBe(3);
    });

    it('skips items that cannot take focus', () => {
        // 0 enabled, 1 disabled, 2 separator, 3 enabled, 4 disabled
        const enabled = (index: number) => index === 0 || index === 3;
        expect(rovingIndex('ArrowDown', 0, 5, 'vertical', enabled)).toBe(3);
        expect(rovingIndex('ArrowDown', 3, 5, 'vertical', enabled)).toBe(0);
        expect(rovingIndex('ArrowUp', 0, 5, 'vertical', enabled)).toBe(3);
        expect(rovingIndex('End', 0, 5, 'vertical', enabled)).toBe(3);
        expect(rovingIndex('Home', 3, 5, 'vertical', enabled)).toBe(0);
    });

    it('starts at the first or last item when nothing is focused yet', () => {
        expect(rovingIndex('ArrowDown', -1, 3, 'vertical')).toBe(0);
        expect(rovingIndex('ArrowUp', -1, 3, 'vertical')).toBe(2);
        expect(rovingIndex('ArrowDown', -1, 3, 'vertical', (index) => index !== 0)).toBe(1);
    });

    it('returns null when there is nowhere to go', () => {
        expect(rovingIndex('ArrowRight', 0, 0)).toBeNull();
        expect(rovingIndex('ArrowDown', 0, 3, 'vertical', () => false)).toBeNull();
    });

    it('stays put on a single item', () => {
        expect(rovingIndex('ArrowRight', 0, 1)).toBe(0);
    });
});

describe('activateOnKey', () => {
    const keyEvent = (key: string, onSelf = true) => {
        const element = {};
        return { key, target: onSelf ? element : {}, currentTarget: element, preventDefault: vi.fn() };
    };

    it('runs the action on Enter and Space, and stops the page from scrolling', () => {
        const action = vi.fn();
        const handler = activateOnKey(action);
        const enter = keyEvent('Enter');
        const space = keyEvent(' ');
        handler(enter);
        handler(space);
        expect(action).toHaveBeenCalledTimes(2);
        expect(space.preventDefault).toHaveBeenCalled();
    });

    it('ignores other keys', () => {
        const action = vi.fn();
        const event = keyEvent('a');
        activateOnKey(action)(event);
        expect(action).not.toHaveBeenCalled();
        expect(event.preventDefault).not.toHaveBeenCalled();
    });

    it('leaves keys pressed in a nested control to that control', () => {
        const action = vi.fn();
        activateOnKey(action)(keyEvent('Enter', false));
        expect(action).not.toHaveBeenCalled();
    });
});

describe('trapTabTarget', () => {
    const container = 'container';
    const items = ['first', 'middle', 'last'];

    it('lets the browser move focus between controls inside', () => {
        expect(trapTabTarget(items, 'first', container, true, false)).toBeNull();
        expect(trapTabTarget(items, 'middle', container, true, true)).toBeNull();
    });

    it('wraps from the last control to the first, and back', () => {
        expect(trapTabTarget(items, 'last', container, true, false)).toBe('first');
        expect(trapTabTarget(items, 'first', container, true, true)).toBe('last');
    });

    it('treats the container itself as the position before the first control', () => {
        expect(trapTabTarget(items, container, container, true, true)).toBe('last');
        expect(trapTabTarget(items, container, container, true, false)).toBeNull();
    });

    it('pulls focus back in when it has left', () => {
        expect(trapTabTarget(items, 'outside', container, false, false)).toBe('first');
        expect(trapTabTarget(items, null, container, false, true)).toBe('last');
    });

    it('keeps focus on the container when it holds no controls', () => {
        expect(trapTabTarget([], container, container, true, false)).toBe(container);
    });
});
