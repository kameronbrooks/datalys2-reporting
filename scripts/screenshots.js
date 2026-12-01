/**
 * Visual regression and smoke harness.
 *
 * Opens every test page (and every complete config example from docs/) in
 * headless Chrome, in light and dark, clicks through each page tab, saves
 * full-page screenshots, moves the pointer across every chart, and fails if
 * any page throws, logs a render failure, or leaves "NaN" in the rendered
 * output.
 *
 *   npm run screenshots                 # writes .screenshots/current/
 *   npm run screenshots -- --label before
 *   npm run screenshots -- --only area  # pages whose name contains "area"
 *   npm run screenshots -- --no-docs    # skip the docs/ examples
 *
 * Needs an installed Chrome or Edge (set CHROME_PATH to override), and the
 * built bundle in dist/. Starts the local asset server on port 8080 if it is
 * not already running.
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const { ROOT, BASE, findBrowser, ensureServer } = require('./harness-utility');

const OUT_ROOT = path.join(ROOT, '.screenshots');
const VIEWPORT = { width: 1400, height: 900 };
const SCHEMES = ['light', 'dark'];
/** Upper bound for one page (both schemes, all tabs) before it is reported as hung. */
const PAGE_TIMEOUT_MS = 90000;
/** Number of browsers working through the page list at once. */
const BROWSERS = 3;

const args = process.argv.slice(2);
const argValue = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
};
const label = argValue('--label') || 'current';
const only = argValue('--only');
const includeDocs = !args.includes('--no-docs');

/** Writes one HTML page per complete config example found in docs/. */
function buildDocFixtures() {
    const fixtureDir = path.join(OUT_ROOT, 'fixtures');
    fs.rmSync(fixtureDir, { recursive: true, force: true });
    fs.mkdirSync(fixtureDir, { recursive: true });

    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);

    const pages = [];
    for (const file of walk(path.join(ROOT, 'docs')).filter((f) => f.endsWith('.md'))) {
        const text = fs.readFileSync(file, 'utf8');
        const blockPattern = /```json\r?\n([\s\S]*?)```/g;
        let match;
        let index = 0;
        while ((match = blockPattern.exec(text))) {
            let config;
            try { config = JSON.parse(match[1]); } catch { continue; }
            if (!config || !config.pages || !config.datasets) continue;
            index++;
            const name = `docs-${path.relative(path.join(ROOT, 'docs'), file).replace(/[\\/]/g, '-').replace(/\.md$/, '')}-${index}`;
            // "</" would end the script element early; "<\/" is the same JSON string.
            const json = JSON.stringify(config, null, 2).replace(/<\//g, '<\\/');
            const html = [
                '<!DOCTYPE html>',
                '<html lang="en"><head><meta charset="UTF-8">',
                `<title>${name}</title>`,
                `<link rel="stylesheet" href="${BASE}/dl2-style.css">`,
                '</head><body><div id="root"></div>',
                `<script id="report-data" type="application/json">${json}</script>`,
                `<script src="${BASE}/datalys2-reports.min.js"></script>`,
                '</body></html>'
            ].join('\n');
            fs.writeFileSync(path.join(fixtureDir, `${name}.html`), html);
            pages.push({ name, url: `${BASE}/.screenshots/fixtures/${name}.html` });
        }
    }
    return pages;
}

function listPages() {
    const testPages = fs.readdirSync(ROOT)
        .filter((file) => /^test.*\.html$/.test(file))
        .sort()
        .map((file) => ({ name: file.replace(/\.html$/, '').replace(/\s+/g, '-'), url: `${BASE}/${encodeURIComponent(file)}` }));
    const docPages = includeDocs ? buildDocFixtures() : [];
    return [...testPages, ...docPages].filter((page) => !only || page.name.includes(only));
}

/** Counts places where a failed number reached the page. */
const countNaN = () => {
    let count = 0;
    const samples = [];
    const note = (text) => { count++; if (samples.length < 3) samples.push(text.slice(0, 120)); };
    const root = document.getElementById('root');
    if (!root) return { count, samples };
    for (const element of root.querySelectorAll('svg *')) {
        for (const attribute of element.attributes) {
            if (/NaN|undefined/.test(attribute.value)) note(`<${element.tagName} ${attribute.name}="${attribute.value}">`);
        }
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        const text = walker.currentNode.textContent || '';
        if (/\bNaN\b/.test(text)) note(`text: ${text.trim()}`);
    }
    return { count, samples };
};

/** Runs capturePageInner with a hard time limit, so one stuck page cannot stall the run. */
async function capturePage(browser, pageInfo, outDir) {
    const result = { name: pageInfo.name, errors: [], warnings: [], nan: 0, nanSamples: [], shots: 0, charts: 0, chartsWithTooltip: 0 };
    let timer;
    const timeout = new Promise((resolve) => {
        timer = setTimeout(() => {
            result.errors.push(`harness: page did not finish within ${PAGE_TIMEOUT_MS / 1000}s`);
            resolve();
        }, PAGE_TIMEOUT_MS);
    });
    await Promise.race([capturePageInner(browser, pageInfo, outDir, result), timeout]);
    clearTimeout(timer);
    result.nanSamples = result.nanSamples.slice(0, 3);
    process.stderr.write(`  ${result.errors.length || result.nan ? 'FAIL' : 'ok  '} ${result.name}\n`);
    return result;
}

/**
 * Moves the pointer across every chart on the page, so hover handlers and
 * tooltips run. Returns how many charts showed a tooltip.
 */
async function hoverCharts(page, result) {
    let withTooltip = 0;
    const charts = await page.$$('svg.dl2-chart-svg');
    for (const chart of charts) {
        await chart.evaluate((element) => element.scrollIntoView({ block: 'center' }));
        const box = await chart.boundingBox();
        if (!box || box.width < 10 || box.height < 10) continue;
        let seen = false;
        for (const fy of [0.3, 0.5, 0.7]) {
            for (const fx of [0.2, 0.35, 0.5, 0.65, 0.8]) {
                await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy);
                if (!seen) {
                    seen = await page.evaluate(() => {
                        const tooltip = document.querySelector('.dl2-chart-tooltip');
                        if (!tooltip) return false;
                        // A tooltip must never show a failed number.
                        return /NaN|undefined/.test(tooltip.textContent || '') ? 'bad' : true;
                    });
                    if (seen === 'bad') {
                        result.errors.push('tooltip shows NaN/undefined');
                        seen = true;
                    }
                }
            }
        }
        if (seen) withTooltip++;
    }
    await page.mouse.move(0, 0);
    result.charts += charts.length;
    result.chartsWithTooltip += withTooltip;
}

async function capturePageInner(browser, pageInfo, outDir, result) {
    const page = await browser.newPage();
    await page.setViewport(VIEWPORT);
    page.on('pageerror', (error) => result.errors.push(`pageerror: ${error.message}`));
    page.on('console', (message) => {
        const text = message.text();
        if (message.type() === 'error') {
            // Failed fetches of deliberately missing resources are part of some test pages.
            if (/Failed to load resource/.test(text)) return;
            result.errors.push(text);
        } else if (message.type() === 'warn' || message.type() === 'warning') {
            result.warnings.push(text);
        }
    });

    try {
        for (const scheme of SCHEMES) {
            await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
            await page.goto(pageInfo.url, { waitUntil: 'load', timeout: 30000 });
            await page.waitForFunction(() => {
                const root = document.getElementById('root');
                return !!root && root.children.length > 0 && !root.querySelector('.dl2-report-loading');
            }, { timeout: 15000 }).catch(() => result.errors.push(`${scheme}: report did not finish loading`));

            const tabCount = await page.$$eval('.dl2-report-root > div > .dl2-tab-group .dl2-tab, .dl2-report-root .dl2-tab-group:first-of-type .dl2-tab', (tabs) => new Set(tabs).size).catch(() => 0);
            const steps = Math.max(1, tabCount);
            for (let tab = 0; tab < steps; tab++) {
                if (tabCount > 1) {
                    const tabs = await page.$$('.dl2-tab-group .dl2-tab');
                    if (tabs[tab]) await tabs[tab].click();
                }
                // Let gauges finish animating and resize observers settle.
                await new Promise((resolve) => setTimeout(resolve, 1000));
                const nan = await page.evaluate(countNaN);
                if (scheme === 'light') {
                    result.nan += nan.count;
                    result.nanSamples.push(...nan.samples);
                }
                const suffix = steps > 1 ? `__tab${tab + 1}` : '';
                await page.screenshot({ path: path.join(outDir, `${pageInfo.name}${suffix}-${scheme}.png`), fullPage: true });
                result.shots++;
                if (scheme === 'light') await hoverCharts(page, result);
            }
        }
    } catch (error) {
        result.errors.push(`harness: ${error.message}`);
    } finally {
        await page.close().catch(() => {});
    }
}

async function main() {
    const outDir = path.join(OUT_ROOT, label);
    fs.rmSync(outDir, { recursive: true, force: true });
    fs.mkdirSync(outDir, { recursive: true });

    const stopServer = await ensureServer();
    const pages = listPages();
    const executablePath = findBrowser();

    // Each browser shows one page at a time. Chrome pauses timers and
    // animation frames in background tabs, which stalls pages that are
    // loaded side by side in one window, so parallelism comes from running
    // several browsers instead.
    const launch = () => puppeteer.launch({
        executablePath,
        headless: true,
        args: [
            '--hide-scrollbars',
            '--disable-background-timer-throttling',
            '--disable-backgrounding-occluded-windows',
            '--disable-renderer-backgrounding'
        ]
    });
    const closeBrowser = async (browser) => {
        // A stuck page can keep close() waiting; do not let it hold the run.
        await Promise.race([browser.close(), new Promise((resolve) => setTimeout(resolve, 5000))]);
        const child = browser.process();
        if (child && !child.killed) child.kill();
    };

    const results = [];
    try {
        const queue = [...pages];
        const workers = Array.from({ length: Math.min(BROWSERS, queue.length || 1) }, async () => {
            let browser = await launch();
            try {
                while (queue.length) {
                    const pageInfo = queue.shift();
                    const result = await capturePage(browser, pageInfo, outDir);
                    results.push(result);
                    // After a hang the browser may be unusable; start a clean one.
                    if (result.errors.some((error) => error.startsWith('harness: page did not finish'))) {
                        await closeBrowser(browser);
                        browser = await launch();
                    }
                }
            } finally {
                await closeBrowser(browser);
            }
        });
        await Promise.all(workers);
    } finally {
        stopServer();
    }

    results.sort((a, b) => a.name.localeCompare(b.name));
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(results, null, 2));

    let failed = 0;
    for (const result of results) {
        const problems = [];
        if (result.errors.length) problems.push(`${result.errors.length} error(s): ${[...new Set(result.errors)].slice(0, 2).join(' | ').slice(0, 300)}`);
        if (result.nan) problems.push(`${result.nan} NaN/undefined in output, e.g. ${result.nanSamples[0]}`);
        if (problems.length) failed++;
        console.log(`${problems.length ? 'FAIL' : 'ok  '} ${result.name} (${result.shots} shots)${problems.length ? '\n       ' + problems.join('\n       ') : ''}`);
    }
    const shots = results.reduce((sum, result) => sum + result.shots, 0);
    const charts = results.reduce((sum, result) => sum + result.charts, 0);
    const hovered = results.reduce((sum, result) => sum + result.chartsWithTooltip, 0);
    console.log(`\n${results.length} pages, ${shots} screenshots in ${path.relative(ROOT, outDir)}; ${charts} charts hovered, ${hovered} showed a tooltip${failed ? `; ${failed} page(s) with problems` : '; no problems'}`);
    process.exit(failed ? 1 : 0);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
