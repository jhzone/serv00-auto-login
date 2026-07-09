// scripts/login.js - Serv00 Auto Login
// SITES format (env): {"https://panel11.serv00.com":{"username":"mzone","password":"Jh@123456"},"https://panel12.serv00.com":{"username":"jhzone995","password":"Jh@123456"}}
import { chromium } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import fs from 'fs';

chromium.use(StealthPlugin());

const MAX_RETRIES = 2;
const NAV_TIMEOUT = 60000;

function envOrThrow(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Environment variable ${name} not set`);
  return v;
}

async function smartWait(page, condition, timeout = 30000, checkInterval = 1000) {
  const startTime = Date.now();
  while (Date.now() - startTime < timeout) {
    try {
      const result = await condition();
      if (result) return result;
    } catch (e) {}
    await page.waitForTimeout(checkInterval);
  }
  return false;
}

async function loginToSite(browser, siteUrl, username, password, index) {
  console.log(`\n=== [${siteUrl}] Starting login for ${username} ===`);
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36',
    locale: 'en-US', timezoneId: 'Asia/Shanghai'
  });
  const page = await context.newPage();

  const safeName = siteUrl.replace(/https?:\/\//, '').replace(/[.\/]/g, '_');
  const screenshot = (name) => `./${index}-${safeName}-${name}.png`;

  try {
    console.log(`[${siteUrl}] Opening page...`);
    await page.goto(siteUrl, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT });
    await page.waitForTimeout(3000);

    // Check for Cloudflare / human check
    const hc = page.locator('text=/Verify you are human|review the security|Cloudflare|Turnstile/i').first();
    if (await hc.count() > 0) {
      const sp = screenshot('human-check');
      try { await page.screenshot({ path: sp, fullPage: true }); } catch {}
      console.log(`[${siteUrl}] Cloudflare/Turnstile detected`);
      await context.close();
      return { success: false, siteUrl, username, message: 'human check page' };
    }

    console.log(`[${siteUrl}] Waiting for login form...`);

    // Find username input - try common selectors
    const userInput = page.locator('input[type="text"][name="username"], input[name="username"]').first();
    const passInput = page.locator('input[type="password"]').first();
    const submitBtn = page.locator('button[type="submit"], input[type="submit"]').first();

    await smartWait(page, async () => {
      return await userInput.isVisible() && await passInput.isVisible();
    }, 30000);

    // Fill credentials
    await userInput.click({ timeout: 10000 });
    await userInput.evaluate(el => el.value = '');
    await userInput.fill(username, { timeout: 10000 });

    await passInput.click({ timeout: 10000 });
    await passInput.evaluate(el => el.value = '');
    await passInput.fill(password, { timeout: 10000 });

    const spBefore = screenshot('before-submit');
    try { await page.screenshot({ path: spBefore, fullPage: true }); } catch {}

    console.log(`[${siteUrl}] Submitting login...`);
    const navPromise = page.waitForURL(u => !u.toString().includes('/login'), { timeout: NAV_TIMEOUT }).catch(e => {
      console.log(`[${siteUrl}] Navigation timeout: ${e.message}`);
      return null;
    });

    // Submit via JavaScript to bypass any overlay/visibility issues
    try {
      await page.evaluate(() => {
        const form = document.querySelector('form[action="/login/"]');
        if (form) {
          form.submit();
          return;
        }
        const btn = document.querySelector('button[type="submit"], input[type="submit"]');
        if (btn) btn.click();
      });
    } catch { await submitBtn.click({ timeout: 5000, force: true }); }
    await navPromise;
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(3000);

    const url = page.url();
    const spAfter = screenshot('after-submit');
    try { await page.screenshot({ path: spAfter, fullPage: true }); } catch {}

    console.log(`[${siteUrl}] URL after login: ${url}`);

    // Check if still on login page
    if (/\/login/i.test(url)) {
      console.log(`[${siteUrl}] Login failed`);
      await context.close();
      return { success: false, siteUrl, username, message: 'login failed' };
    }

    console.log(`[${siteUrl}] Login success!`);
    await context.close();
    return { success: true, siteUrl, username, message: 'ok' };

  } catch (e) {
    console.log(`[${siteUrl}] Error:`, e.message);
    const sp = screenshot('error');
    try { await page.screenshot({ path: sp, fullPage: true }); } catch {}
    await context.close();
    return { success: false, siteUrl, username, message: e.message };
  }
}

async function main() {
  try {
    const raw = envOrThrow('SITES');
    let sites;
    try {
      sites = JSON.parse(raw);
    } catch {
      throw new Error('SITES format error, should be valid JSON');
    }
    if (typeof sites !== 'object' || sites === null) {
      throw new Error('SITES should be an object');
    }
    const entries = Object.entries(sites);
    if (entries.length === 0) {
      throw new Error('No sites found');
    }

    console.log(`Found ${entries.length} site(s) to login`);

    // Launch browser once for all sites
    const browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-blink-features=AutomationControlled', '--window-size=1920,1080', '--use-gl=swiftshader']
    });

    const results = [];
    for (let i = 0; i < entries.length; i++) {
      const [siteUrl, creds] = entries[i];
      const username = creds.username || creds;
      const password = creds.password || '';
      console.log(`\n=== Site ${i + 1}/${entries.length}: ${siteUrl} ===`);
      const result = await loginToSite(browser, siteUrl, username, password, i);
      results.push(result);
      console.log(`=== Done ${i + 1}/${entries.length}: ${siteUrl} ===`);
      if (i < entries.length - 1) {
        const w = 5000 + Math.random() * 5000;
        console.log(`Wait ${Math.round(w / 1000)}s for next site...`);
        await new Promise(resolve => setTimeout(resolve, w));
      }
    }

    await browser.close();

    // Print summary
    console.log('\n=== Summary ===');
    for (const r of results) {
      console.log(`${r.siteUrl}: ${r.success ? '✅ Success' : '❌ Failed'} (${r.message})`);
    }

    const hasFail = results.some(r => !r.success);
    if (hasFail) {
      console.log('Some sites failed');
      process.exitCode = 1;
    } else {
      console.log('All sites succeeded');
    }

  } catch (e) {
    console.error('[ERROR]', e.message);
    process.exitCode = 1;
  }
}

await main();
