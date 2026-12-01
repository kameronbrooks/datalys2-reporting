/**
 * Keyboard and dialog check.
 *
 * Drives test-keyboard.html in headless Chrome with the keyboard only (plus a
 * few pointer gestures that dialogs must survive) and fails if a control
 * cannot be reached or used, if a dialog lets focus out or does not give it
 * back, or if the page logs an error.
 *
 *   npm run test:keyboard
 *
 * Needs an installed Chrome or Edge (set CHROME_PATH to override), and the
 * built bundle in dist/. Starts the local asset server on port 8080 if it is
 * not already running.
 */
const puppeteer = require('puppeteer-core');
const { BASE, findBrowser, ensureServer } = require('./harness-utility');

const PAGE_URL = `${BASE}/test-keyboard.html`;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const results = [];
let currentGroup = '';
const group = (name) => { currentGroup = name; };
const check = (name, passed, detail = '') => {
    results.push({ group: currentGroup, name, passed: !!passed, detail });
    process.stderr.write(`  ${passed ? 'ok  ' : 'FAIL'} ${currentGroup}: ${name}${!passed && detail ? ` (${detail})` : ''}\n`);
};

async function main() {
    const stopServer = await ensureServer();
    // Scrollbars stay on (headless hides them by default): opening a dialog
    // removes the page's scrollbar, and the check is that nothing moves.
    const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true, ignoreDefaultArgs: ['--hide-scrollbars'] });
    const pageErrors = [];
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1400, height: 900 });
        page.on('pageerror', (error) => pageErrors.push(`pageerror: ${error.message}`));
        page.on('console', (message) => {
            if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) pageErrors.push(message.text());
        });
        await page.goto(PAGE_URL, { waitUntil: 'load', timeout: 30000 });
        await page.waitForFunction(() => {
            const root = document.getElementById('root');
            return !!root && root.children.length > 0 && !root.querySelector('.dl2-report-loading');
        }, { timeout: 15000 });
        await pause(500);

        // ---- Small helpers that run in the page --------------------------
        const focus = (selector, index = 0) => page.evaluate((s, i) => {
            const element = document.querySelectorAll(s)[i];
            if (!element) return false;
            element.focus();
            return document.activeElement === element;
        }, selector, index);
        const press = async (key, options) => { await page.keyboard.press(key, options); await pause(120); };
        const count = (selector) => page.evaluate((s) => document.querySelectorAll(s).length, selector);
        const activeMatches = (selector) => page.evaluate((s) => !!document.activeElement && document.activeElement.matches(s), selector);
        const activeText = () => page.evaluate(() => (document.activeElement?.textContent || '').trim());
        const activeInside = (selector) => page.evaluate((s) => {
            const containers = document.querySelectorAll(s);
            const container = containers[containers.length - 1];
            return !!container && container.contains(document.activeElement);
        }, selector);
        const attribute = (selector, name, index = 0) => page.evaluate((s, n, i) => document.querySelectorAll(s)[i]?.getAttribute(n) ?? null, selector, name, index);
        /**
         * Opens the context menu of the focused element the way Shift+F10 or
         * the Menu key does: a key press, then the browser's contextmenu event.
         */
        const openMenuFromKeyboard = async () => {
            await page.keyboard.down('Shift');
            await page.keyboard.press('F10');
            await page.keyboard.up('Shift');
            await pause(100);
            if (await count('.dl2-context-menu')) return 'native';
            await page.evaluate(() => {
                const element = document.activeElement;
                const rect = element.getBoundingClientRect();
                element.dispatchEvent(new MouseEvent('contextmenu', {
                    bubbles: true, cancelable: true, clientX: rect.left + 8, clientY: rect.bottom - 4
                }));
            });
            await pause(100);
            return 'dispatched';
        };

        // ---- Page tabs ----------------------------------------------------
        group('page tabs');
        const pageTabs = '.dl2-tab-group[role="tablist"]:first-of-type > .dl2-tab';
        check('the strip is a tablist of tabs', await count(pageTabs) === 3 && await attribute(pageTabs, 'role') === 'tab');
        check('only the active tab is a Tab stop', await page.evaluate((s) =>
            [...document.querySelectorAll(s)].map((tab) => tab.tabIndex).join(',') === '0,-1,-1', pageTabs));
        await focus(pageTabs, 0);
        await press('ArrowRight');
        check('ArrowRight shows and focuses the next page', await attribute(pageTabs, 'aria-selected', 1) === 'true'
            && await activeText() === 'Tabs, calendar, checklist' && await count('#inner-tabs') === 1);
        check('the content is the panel of the active tab', await page.evaluate((s) => {
            const tab = document.querySelectorAll(s)[1];
            const panel = document.getElementById(tab.getAttribute('aria-controls'));
            return !!panel && panel.getAttribute('role') === 'tabpanel' && panel.getAttribute('aria-labelledby') === tab.id;
        }, pageTabs));
        await press('End');
        check('End goes to the last page', await attribute(pageTabs, 'aria-selected', 2) === 'true' && await activeText() === 'Third page');
        await press('ArrowRight');
        check('ArrowRight wraps to the first page', await attribute(pageTabs, 'aria-selected', 0) === 'true' && await count('#orders-table') === 1);
        await press('ArrowLeft');
        await press('Home');
        check('ArrowLeft wraps back and Home returns', await attribute(pageTabs, 'aria-selected', 0) === 'true'
            && await activeText() === 'Tables and dialogs');
        await pause(300);

        // ---- Sortable headers ----------------------------------------------
        group('table headers');
        const unitsHeader = '#orders-table .dl2-table-container th:nth-child(4)';
        const firstUnits = () => page.evaluate(() => Number(document.querySelector('#orders-table tbody tr td:nth-child(4)').textContent));
        check('headers are Tab stops with a sort state', await page.evaluate((s) => {
            const header = document.querySelector(s);
            return header.tabIndex === 0 && header.getAttribute('aria-sort') === 'none';
        }, unitsHeader));
        await focus(unitsHeader);
        await press('Enter');
        check('Enter sorts ascending', await attribute(unitsHeader, 'aria-sort') === 'ascending' && await firstUnits() === 4, `first value ${await firstUnits()}`);
        await press('Space');
        check('Space sorts descending', await attribute(unitsHeader, 'aria-sort') === 'descending' && await firstUnits() === 25, `first value ${await firstUnits()}`);
        await press('Enter');
        check('a third press clears the sort', await attribute(unitsHeader, 'aria-sort') === 'none');
        check('focus stays on the header while sorting', await activeMatches(unitsHeader));

        // ---- Context menu --------------------------------------------------
        group('context menu');
        const how = await openMenuFromKeyboard();
        check(`opens from the keyboard (${how} contextmenu event)`, await count('.dl2-context-menu[role="menu"]') === 1);
        check('starts on the first item', await activeMatches('.dl2-context-menu-item') && await activeText() === 'Sort ascending', await activeText());
        await press('ArrowDown');
        check('ArrowDown moves to the next item', await activeText() === 'Sort descending', await activeText());
        // "Clear sort" is disabled (nothing is sorted) and a separator follows it.
        await press('ArrowDown');
        check('disabled items and separators are skipped', await activeText() === 'Hide "Units"', await activeText());
        await press('End');
        check('End goes to the last item', await activeText() === 'Reset view', await activeText());
        await press('ArrowDown');
        check('ArrowDown wraps to the first item', await activeText() === 'Sort ascending', await activeText());
        await press('ArrowDown');
        await press('Enter');
        check('Enter runs the item and closes the menu', await count('.dl2-context-menu') === 0 && await attribute(unitsHeader, 'aria-sort') === 'descending');
        check('focus returns to the header', await activeMatches(unitsHeader));
        await openMenuFromKeyboard();
        await press('Escape');
        check('Escape closes the menu and returns focus', await count('.dl2-context-menu') === 0 && await activeMatches(unitsHeader));
        await openMenuFromKeyboard();
        await press('Tab');
        check('Tab closes the menu', await count('.dl2-context-menu') === 0);

        // A menu opened with the pointer has no item highlighted until the pointer or a key picks one.
        const headerBox = await (await page.$('#orders-table .dl2-table-container th:nth-child(2)')).boundingBox();
        await page.mouse.click(headerBox.x + 10, headerBox.y + 10, { button: 'right' });
        await pause(150);
        check('opened with the pointer, the menu itself has focus', await count('.dl2-context-menu') === 1
            && await page.evaluate(() => document.querySelector('.dl2-context-menu').contains(document.activeElement)));
        await press('Escape');

        // ---- Long menu -----------------------------------------------------
        group('long menu');
        await focus('#wide-table .dl2-table-toolbar-btn');
        await press('Enter');
        const menuSize = await page.evaluate(() => {
            const menu = document.querySelector('.dl2-context-menu');
            if (!menu) return null;
            const rect = menu.getBoundingClientRect();
            return { top: rect.top, bottom: rect.bottom, scrollHeight: menu.scrollHeight, clientHeight: menu.clientHeight, viewport: window.innerHeight, items: menu.querySelectorAll('[role="menuitemcheckbox"]').length };
        });
        check('the Columns button opens a checkable menu', !!menuSize && menuSize.items === 40, JSON.stringify(menuSize));
        check('the menu fits the window and scrolls inside', !!menuSize && menuSize.top >= 0 && menuSize.bottom <= menuSize.viewport && menuSize.scrollHeight > menuSize.clientHeight, JSON.stringify(menuSize));
        await press('End');
        check('End reaches the last column without closing the menu', await count('.dl2-context-menu') === 1 && (await activeText()).endsWith('Metric 40'), await activeText());
        const menuBox = await (await page.$('.dl2-context-menu')).boundingBox();
        await page.mouse.move(menuBox.x + 30, menuBox.y + 60);
        await page.mouse.wheel({ deltaY: -200 });
        await pause(200);
        check('scrolling the menu with the wheel keeps it open', await count('.dl2-context-menu') === 1);
        await press('Escape');
        check('Escape closes it and focus returns to the button', await count('.dl2-context-menu') === 0 && await activeMatches('#wide-table .dl2-table-toolbar-btn'));

        // ---- Dialogs -------------------------------------------------------
        group('dialog');
        await page.evaluate(() => window.scrollTo(0, 0));
        const bodyLeftBefore = await page.evaluate(() => document.body.getBoundingClientRect().left);
        await focus('.dl2-modal-trigger-btn');
        await press('Enter');
        const dialog = '.dl2-modal-content[role="dialog"]';
        check('Enter on the button opens a labelled modal dialog', await page.evaluate((s) => {
            const element = document.querySelector(s);
            if (!element || element.getAttribute('aria-modal') !== 'true') return false;
            const label = document.getElementById(element.getAttribute('aria-labelledby'));
            return !!label && label.textContent === 'Orders';
        }, dialog));
        check('focus moves into the dialog', await activeInside(dialog));
        check('the close button has a name', await attribute('.dl2-modal-close-btn', 'aria-label') === 'Close');
        const lock = await page.evaluate(() => ({
            locked: document.documentElement.classList.contains('dl2-scroll-locked'),
            overflow: getComputedStyle(document.documentElement).overflowY,
            bodyLeft: document.body.getBoundingClientRect().left
        }));
        check('the page behind does not scroll', lock.locked && lock.overflow === 'hidden', JSON.stringify(lock));
        check('the page does not shift sideways', Math.abs(lock.bodyLeft - bodyLeftBefore) < 0.5, `${bodyLeftBefore} -> ${lock.bodyLeft}`);
        await page.mouse.move(700, 450);
        await page.mouse.wheel({ deltaY: 600 });
        await pause(200);
        check('the wheel does not scroll the page', await page.evaluate(() => window.scrollY) === 0);

        let escaped = false;
        const seen = new Set();
        for (let i = 0; i < 30; i++) {
            await page.keyboard.press('Tab');
            if (!(await activeInside(dialog))) escaped = true;
            seen.add(await page.evaluate(() => document.activeElement.className + '|' + (document.activeElement.textContent || '').slice(0, 20)));
        }
        check('Tab stays inside the dialog and cycles', !escaped && seen.size >= 3, `${seen.size} distinct stops`);
        await focus('.dl2-modal-close-btn');
        await page.keyboard.down('Shift');
        await press('Tab');
        await page.keyboard.up('Shift');
        check('Shift+Tab from the first control wraps to the last', await activeInside(dialog) && !(await activeMatches('.dl2-modal-close-btn')));

        // A dialog opened from inside the first one.
        const modalRow = '#modal-table tbody tr.dl2-table-row--openable';
        await focus(modalRow, 1);
        await press('Enter');
        check('Enter on a row opens its details on top', await count(dialog) === 2);
        check('focus is in the top dialog', await page.evaluate(() => document.querySelector('.dl2-row-detail-modal').contains(document.activeElement)));
        await press('Escape');
        check('Escape closes only the top dialog', await count(dialog) === 1);
        check('focus returns to the row', await page.evaluate((s) => document.activeElement === document.querySelectorAll(s)[1], modalRow));

        // Menu inside a dialog: Escape closes the menu, not the dialog.
        await focus('#modal-table .dl2-table-container th');
        await openMenuFromKeyboard();
        await press('Escape');
        check('Escape in a menu leaves the dialog open', await count('.dl2-context-menu') === 0 && await count(dialog) === 1);

        // Press inside, release on the backdrop (selecting text): the dialog stays.
        const box = await (await page.$(dialog)).boundingBox();
        await page.mouse.move(box.x + 60, box.y + 20);
        await page.mouse.down();
        await page.mouse.move(box.x - 40, box.y + 20, { steps: 4 });
        await page.mouse.up();
        await pause(150);
        check('dragging out of the dialog does not close it', await count(dialog) === 1);
        await press('Escape');
        check('Escape closes the dialog', await count(dialog) === 0);
        check('focus returns to the button that opened it', await activeMatches('.dl2-modal-trigger-btn'));
        check('the page scrolls again', await page.evaluate(() => !document.documentElement.classList.contains('dl2-scroll-locked')));

        await press('Enter');
        await page.mouse.click(20, 450);
        await pause(150);
        check('a click on the backdrop closes the dialog', await count(dialog) === 0);

        // ---- Rows, groups, icon trigger -------------------------------------
        group('rows and triggers');
        await focus('#orders-table tbody tr.dl2-table-row--openable', 0);
        await press('Enter');
        check('Enter on a table row opens its details', await page.evaluate(() =>
            document.querySelector('.dl2-row-detail-modal h2')?.textContent === 'Order details'));
        await press('Escape');

        const groupRow = '#grouped-table .dl2-table-group-row';
        await focus(groupRow, 0);
        const rowsBefore = await count('#grouped-table tbody tr');
        check('a group row says it is collapsed', await attribute(groupRow, 'aria-expanded') === 'false');
        await press('Enter');
        check('Enter expands the group', await attribute(groupRow, 'aria-expanded') === 'true' && await count('#grouped-table tbody tr') > rowsBefore);
        await press('Space');
        check('Space collapses it again', await attribute(groupRow, 'aria-expanded') === 'false' && await count('#grouped-table tbody tr') === rowsBefore);

        await page.keyboard.press('Tab'); // keyboard is the last input, so the focus ring shows
        await focus('.dl2-modal-icon-trigger');
        await pause(400);
        check('the details icon is visible when focused', await page.evaluate(() => {
            const trigger = document.querySelector('.dl2-modal-icon-trigger');
            return getComputedStyle(trigger).opacity === '1' && trigger.getAttribute('aria-label') === 'View details';
        }));
        await press('Enter');
        check('and opens its dialog', await count(dialog) === 1);
        await press('Escape');
        check('focus returns to the icon', await activeMatches('.dl2-modal-icon-trigger'));

        // ---- Second page: tabs visual, calendar, checklist -------------------
        await focus(pageTabs, 0);
        await press('ArrowRight');
        await pause(600);

        group('tabs visual');
        const innerTabs = '#inner-tabs .dl2-tab';
        await focus(innerTabs, 0);
        await press('ArrowRight');
        check('ArrowRight shows the next tab', await attribute(innerTabs, 'aria-selected', 1) === 'true' && await count('#inner-tabs .dl2-table') === 1);
        await press('Enter');
        check('the page tab did not change', await attribute(pageTabs, 'aria-selected', 1) === 'true');
        await press('Home');
        check('Home returns to the first tab', await attribute(innerTabs, 'aria-selected', 0) === 'true' && await count('#inner-tabs svg.dl2-chart-svg') === 1);

        group('calendar');
        const eventBar = '#deadline-calendar .dl2-calendar-event-bar';
        check('events that open details are buttons with a name', await page.evaluate((s) => {
            const bar = document.querySelector(s);
            return !!bar && bar.tabIndex === 0 && bar.getAttribute('role') === 'button' && /Submit budget/.test(bar.getAttribute('aria-label') || '');
        }, eventBar), await attribute(eventBar, 'aria-label'));
        await focus(eventBar, 0);
        await pause(150);
        check('focusing an event shows its tooltip', await count('.dl2-chart-tooltip') === 1);
        await press('Enter');
        check('Enter opens the event details', await page.evaluate(() =>
            document.querySelector('.dl2-row-detail-modal h2')?.textContent === 'Deadline'));
        await press('Escape');
        check('focus returns to the event', await page.evaluate((s) => document.activeElement === document.querySelector(s), eventBar));

        const dayNumber = '#deadline-calendar .dl2-calendar-day-number';
        check('day numbers are buttons named with the full date', await page.evaluate((s) => {
            const day = [...document.querySelectorAll(s)].find((element) => element.textContent === '14');
            return !!day && day.tabIndex === 0 && day.getAttribute('role') === 'button' && /Friday, August 14, 2026/.test(day.getAttribute('aria-label') || '');
        }, dayNumber));
        await page.evaluate((s) => [...document.querySelectorAll(s)].find((element) => element.textContent === '14').focus(), dayNumber);
        await press('Enter');
        check('Enter on a day opens the day view', await page.evaluate(() => {
            const pressed = document.querySelector('#deadline-calendar .dl2-calendar-view-btn[aria-pressed="true"]');
            return pressed?.textContent === 'Day' && /August|Aug/.test(document.querySelector('#deadline-calendar .dl2-calendar-range-label').textContent);
        }));
        await focus('#deadline-calendar .dl2-calendar-view-btn', 1);
        await press('Enter');
        const columnHeader = '#deadline-calendar .dl2-calendar-col-header';
        check('week view: day headers are buttons', await page.evaluate((s) => {
            const headers = [...document.querySelectorAll(s)];
            return headers.length === 7 && headers.every((header) => header.tabIndex === 0 && header.getAttribute('role') === 'button');
        }, columnHeader));
        await focus(columnHeader, 2);
        await press('Space');
        check('Space on a day header opens that day', await attribute('#deadline-calendar .dl2-calendar-view-btn[aria-pressed="true"]', 'aria-pressed') === 'true'
            && await page.evaluate(() => document.querySelector('#deadline-calendar .dl2-calendar-view-btn[aria-pressed="true"]').textContent === 'Day'));

        group('checklist');
        const taskRow = '#task-list tbody tr.dl2-table-row--openable';
        await focus(taskRow, 1);
        await press('Enter');
        check('Enter on a row opens the configured modal', await page.evaluate((s) => {
            const element = document.querySelector(s);
            return !!element && document.getElementById(element.getAttribute('aria-labelledby'))?.textContent === 'Task';
        }, dialog));
        await press('Escape');
        check('Escape closes it and focus returns to the row', await count(dialog) === 0
            && await page.evaluate((s) => document.activeElement === document.querySelectorAll(s)[1], taskRow));
        check('status chips say whether they are on', await attribute('#task-list .dl2-checklist-chip', 'aria-pressed') === 'true');

        group('page');
        check('no errors were logged', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | ').slice(0, 300));
    } finally {
        await Promise.race([browser.close(), pause(5000)]);
        stopServer();
    }

    const failed = results.filter((result) => !result.passed);
    console.log(`\n${results.length} keyboard checks, ${failed.length ? `${failed.length} failed` : 'all passed'}`);
    for (const result of failed) console.log(`FAIL ${result.group}: ${result.name}${result.detail ? ` (${result.detail})` : ''}`);
    process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
