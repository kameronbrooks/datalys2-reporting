/**
 * Shared by the browser-driven checks (screenshots.js, keyboard-check.js):
 * finding a browser and making sure the local asset server is up.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const PORT = 8080;
const BASE = `http://localhost:${PORT}`;

function findBrowser() {
    const candidates = [
        process.env.CHROME_PATH,
        'C:/Program Files/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
        'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/usr/bin/google-chrome',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser'
    ].filter(Boolean);
    const found = candidates.find((candidate) => fs.existsSync(candidate));
    if (!found) throw new Error('No Chrome or Edge found. Set CHROME_PATH to a browser executable.');
    return found;
}

const serverResponds = () => new Promise((resolve) => {
    const request = http.get(`${BASE}/dl2-style.css`, (response) => {
        response.resume();
        resolve(response.statusCode === 200);
    });
    request.on('error', () => resolve(false));
    request.setTimeout(1500, () => { request.destroy(); resolve(false); });
});

/** Starts the asset server unless one is already listening. Returns a stop function. */
async function ensureServer() {
    if (await serverResponds()) return () => {};
    const child = spawn(process.execPath, [path.join(ROOT, 'dev-cdn-server.js')], { cwd: ROOT, stdio: 'ignore' });
    for (let attempt = 0; attempt < 40; attempt++) {
        if (await serverResponds()) return () => child.kill();
        await new Promise((resolve) => setTimeout(resolve, 150));
    }
    child.kill();
    throw new Error(`Asset server did not start on port ${PORT}.`);
}

module.exports = { ROOT, PORT, BASE, findBrowser, serverResponds, ensureServer };
