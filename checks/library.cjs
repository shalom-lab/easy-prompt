// Exercise both extension views in a temporary profile. No user library is loaded.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

test('local card library', { timeout: 90000 }, async t => {
  const dir = resolve(__dirname, '..');
  const browser = await chromium.launchPersistentContext('', {
    channel: 'chromium', executablePath: process.env.CHROMIUM_PATH, headless: true,
    args: ['--headless=new', '--disable-extensions-except=' + dir, '--load-extension=' + dir],
    viewport: { width: 360, height: 600 }
  });
  t.after(() => browser.close());
  browser.setDefaultTimeout(7500);
  const errors = [];
  browser.on('weberror', e => errors.push(e.error().message));
  const worker = browser.serviceWorkers()[0] || await browser.waitForEvent('serviceworker');
  const popup = await browser.newPage();
  const saved = () => popup.evaluate(async () => (await chrome.storage.local.get('prompts')).prompts);
  await popup.goto(new URL('popup.html', worker.url()).href);
  await popup.waitForSelector('.prompt-item');
  await popup.evaluate(() => chrome.storage.local.set({
    prompts: [
      { id: 'a', text: 'first\r\nline', category: 'Work', tags: ['two words'], pinned: true },
      { id: 'b', text: 'second', category: 'Work', favorite: true, pinned: false },
      { id: 'c', text: 'third', category: 'Code', pinned: true }
    ],
    categories: ['未分类', 'Work', 'Draft']
  }));
  await popup.click('#pin-filter');
  const [page] = await Promise.all([browser.waitForEvent('page'), popup.click('#open-library')]);
  await page.setViewportSize({ width: 1366, height: 820 });
  await page.waitForURL(new URL('library.html', worker.url()).href);
  const cards = page.locator('.card');
  const count = n => page.waitForFunction(n => document.querySelectorAll('.card').length === n, n);
  const view = text => cards.filter({ hasText: text }).first();
  await count(3);

  await t.test('edit in a modal without reflowing the grid, preserve CRLF, and update the popup', async () => {
    const before = await cards.last().boundingBox();
    await view('first').locator('.preview').click();
    assert.equal(await page.isVisible('#editor:modal'), true);
    assert.deepEqual(await cards.last().boundingBox(), before);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'body');
    assert.equal(await page.inputValue('#body'), 'first\nline');
    await page.selectOption('#category', 'Draft');
    await page.fill('#tags', 'meeting ');
    await page.click('#editor-star');
    await page.press('#body', 'Control+Enter');
    await page.waitForSelector('#editor', { state: 'hidden' });
    await popup.waitForSelector('.favorite-btn[aria-pressed=true]');
    const item = (await saved())[0];
    assert.equal(item.text, 'first\r\nline');
    assert.equal(item.category, 'Draft');
    assert.equal(item.favorite, true);
    assert.deepEqual(item.tags, ['two words', 'meeting']);
    await page.click('#favorites');
    await page.click('[data-scope=pinned]');
    await count(1);
    await page.click('[data-scope=all]');
    await page.click('#categories [title=Draft]');
    await count(1);
    await page.click('[data-scope=all]');
    await page.fill('#search', 'TWO WORDS');
    await count(1);
    await page.fill('#search', '');
    await count(3);
  });

  await t.test('Escape, backdrop and close protect unsaved changes', async () => {
    await view('second').locator('.preview').click();
    await page.fill('#body', 'unsaved change');
    await page.keyboard.press('Escape');
    await page.click('#discard .cancel');
    assert.equal(await page.inputValue('#body'), 'unsaved change');
    await page.mouse.click(10, 10);
    await page.waitForSelector('#discard:modal');
    await page.keyboard.press('Escape');
    await page.click('#editor-close');
    await page.click('#discard .cancel');
    await page.click('#cancel');
    await page.click('#discard .danger');
    await page.waitForSelector('#editor', { state: 'hidden' });
    assert.equal((await saved())[1].text, 'second');
  });

  await t.test('popup changes preserve the open draft, including when the same ID disappears', async () => {
    await view('second').locator('.preview').click();
    await page.fill('#body', 'draft from cards');
    await popup.locator('.prompt-item').nth(1).hover();
    await popup.locator('.prompt-item').nth(1).locator('.pin-btn').click();
    await page.waitForSelector('#conflict');
    assert.equal(await page.inputValue('#body'), 'draft from cards');
    await page.click('#save');
    await count(4);
    const items = await saved();
    assert.equal(items[1].text, 'second');
    assert.equal(items[1].pinned, true);
    assert.equal(items[3].text, 'draft from cards');
    assert.equal(items[3].pinned, false);
  });

  await t.test('create, pin, favorite, reorder and copy', async () => {
    await page.click('#new');
    assert.equal(await page.isVisible('#editor:modal'), true);
    await page.fill('#body', 'new prompt');
    await page.fill('#tags', 'hello');
    await page.click('#save');
    await count(5);
    assert.equal((await saved())[4].pinned, false);
    await view('new prompt').locator('.pin').click();
    await view('new prompt').locator('.pin[aria-pressed=true]').waitFor();
    await view('new prompt').locator('.star').click();
    await view('new prompt').locator('.star[aria-pressed=true]').waitFor();
    await page.bringToFront();
    await view('new prompt').locator('.copy').click();
    await page.getByText('Copied to clipboard', { exact: true }).waitFor();
    await view('new prompt').locator('.grip').dragTo(cards.first().locator('.preview'));
    await page.waitForFunction(() => document.querySelector('.preview').textContent === 'new prompt');
    assert.equal((await saved())[0].text, 'new prompt');
    await popup.waitForFunction(() => document.querySelector('.prompt-text').textContent === 'new prompt');
  });

  await t.test('single and filtered bulk deletion respect cancellation and exclude hidden items', async () => {
    await view('new prompt').hover();
    await view('new prompt').locator('.trash').click();
    await page.click('#delete .cancel');
    assert.equal((await saved()).length, 5);
    await page.click('#select');
    await page.check('#all');
    await page.fill('#search','draft from cards');
    await count(1);
    assert.equal(await page.textContent('#selected'), '1 selected');
    await page.click('#remove');
    assert.match(await page.textContent('#delete-preview'), /draft from cards/);
    await page.click('.confirm-delete');
    await page.waitForSelector('#selection', { state: 'hidden' });
    assert.equal((await saved()).length, 4);
    await page.fill('#search','');
    await count(4);
    await view('third').locator('.preview').click();
    await page.click('#editor-delete');
    await page.click('#delete .cancel');
    assert.equal(await page.isVisible('#editor:modal'), true);
    await page.click('#editor-delete');
    await page.click('.confirm-delete');
    await count(3);
    assert.equal(await page.isVisible('#editor'), false);
  });

  await t.test('backups, settings, and compact screen', async () => {
    const upload = () => page.setInputFiles('#import-file', {
      name: 'prompts.json', mimeType: 'application/json', buffer: Buffer.from('["imported"]')
    });
    await upload();
    await page.click('#import .cancel');
    assert.equal((await saved()).length, 3);
    await upload();
    await page.click('#import .confirm-import');
    await count(4);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-btn')]);
    const items = JSON.parse(readFileSync(await download.path(), 'utf8'));
    assert.equal(items.length, 4);
    assert.ok(items.every(item => !item.id));
    await page.click('#manage');
    await page.fill('#category-options', 'Work\nWriting');
    await page.click('#settings-back');
    await page.waitForSelector('#categories [title=Writing]');
    await page.setViewportSize({ width: 390, height: 800 });
    assert.equal(await page.evaluate(() => document.body.scrollWidth), 390);
    await page.fill('#search', 'e');
    await cards.last().scrollIntoViewIfNeeded();
    const scrollTop = () => page.locator('#scroll').evaluate(el => el.scrollTop);
    const before = await scrollTop();
    assert.ok(before > 0);
    await cards.last().locator('.preview').click();
    assert.equal(await page.isVisible('main'), true);
    assert.equal(await page.isVisible('#editor:modal'), true);
    assert.equal(await scrollTop(), before);
    assert.equal(await page.isVisible('#body'), true);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#editor', { state: 'hidden' });
    assert.equal(await scrollTop(), before);
    assert.equal(await page.inputValue('#search'), 'e');
  });
  assert.deepEqual(errors, []);
});
