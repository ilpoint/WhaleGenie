import { chromium } from '@playwright/test';

const url = process.env['SPIKE_URL'] ?? 'http://localhost:5174/spike/index.html';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') {
    errors.push(message.text());
  }
});
page.on('pageerror', (error) => errors.push(String(error)));

try {
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 60_000 });
  const report = await page.evaluate(() => window.__spikeReport);
  await page.screenshot({ path: 'spike/spike.png', fullPage: false });
  console.log(JSON.stringify({ report, errors }, null, 2));
} finally {
  await browser.close();
}