// Optional end-to-end checks. Playwright creates a temporary profile for this extension.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

test('Chromium extension', { timeout: 60000 }, async t => {
  const dir = resolve(__dirname, '..');
  const browser = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    executablePath: process.env.CHROMIUM_PATH,
    headless: true,
    args: ['--disable-extensions-except=' + dir, '--load-extension=' + dir],
    viewport: { width: 360, height: 600 }
  });
  t.after(() => browser.close());
  const worker = browser.serviceWorkers()[0] || await browser.waitForEvent('serviceworker');
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(6000);
  await page.goto(new URL('popup.html', worker.url()).href);
  const rows = page.locator('.prompt-item');
  const count = n => page.waitForFunction(n => document.querySelectorAll('.prompt-item').length === n, n);
  const saved = () => page.evaluate(async () => (await chrome.storage.local.get('prompts')).prompts);
  const upload = async items => {
    const dialog = page.waitForEvent('filechooser');
    await page.click('#import-btn');
    await (await dialog).setFiles({
      name: 'sample.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(items))
    });
  };
  await count(2);

  await t.test('add preserves whitespace and settings preserve the draft', async () => {
    const code = '    line 1\n    line 2\n';
    await page.fill('#new-prompt', code);
    await page.click('#settings-btn');
    await page.waitForSelector('#site-access[aria-disabled="false"]');
    assert.equal(await page.getAttribute('#site-access', 'aria-checked'), 'false');
    await page.keyboard.press('Escape');
    await page.press('#new-prompt', 'Control+Enter');
    await count(3);
    assert.equal((await saved())[2].text, code);
  });

  await t.test('editing only a tag preserves CRLF, export round-trips and append skips duplicates', async () => {
    const items = ['one', 'two', 'a\r\nb\r\n'].map(text => ({ text, remark: 'Work', pinned: false }));
    await upload(items);
    await page.click('.import-replace-btn');
    await page.waitForSelector('#import', { state: 'hidden' });
    await page.getByText('one', { exact: true }).waitFor();
    await rows.last().hover();
    await rows.last().locator('.edit-btn').click();
    items[2].remark = 'Code';
    await page.fill('.modal-remark', items[2].remark);
    await page.click('#edit .save');
    await page.waitForSelector('#edit', { state: 'hidden' });
    const download = page.waitForEvent('download');
    await page.click('#export-btn');
    const backup = JSON.parse(readFileSync(await (await download).path(), 'utf8'));
    assert.deepEqual(backup, items);
    await upload(backup);
    await page.click('.import-append-btn');
    await page.getByText('All prompts already saved').waitFor();
    assert.equal((await saved()).length, 3);
  });

  await t.test('filter disables dragging, dropping in empty space moves the row to the end', async () => {
    await page.fill('#search-input', 'Work');
    await count(2);
    assert.equal(await page.locator('.drag-handle:visible').count(), 0);
    await page.fill('#search-input', '');
    await count(3);
    const first = await rows.first().boundingBox();
    const list = await page.locator('#prompt-list').boundingBox();
    await page.mouse.move(first.x + 12, first.y + 10);
    await page.mouse.down();
    await page.mouse.move(first.x + 12, list.y + list.height - 12, { steps: 8 });
    await page.mouse.up();
    await page.waitForFunction(async () => (await chrome.storage.local.get('prompts')).prompts[2].text === 'one');
    assert.deepEqual((await saved()).map(p => p.text), ['two', 'a\r\nb\r\n', 'one']);
  });

  await t.test('search tools appear on hover and keyboard focus without moving the list', async () => {
    const bar = page.locator('.search-container');
    const search = page.locator('#search-input');
    const width = async locator => (await locator.boundingBox()).width;
    await page.mouse.move(1, 1);
    const top = (await rows.first().boundingBox()).y;
    const full = await width(bar);
    if (await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches)) {
      assert.equal(await width(search), full);
    }
    await bar.hover();
    assert.ok(await width(search) < full);
    assert.equal((await rows.first().boundingBox()).y, top);
    await page.mouse.move(1, 1);
    await search.focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'pin-filter');
    assert.ok(await width(search) < full);
  });

  await t.test('multi-select deletes only visible matches after explicit confirmation', async () => {
    await page.hover('.search-container');
    await page.click('#pin-filter');
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    assert.equal(await page.getAttribute('#pin-filter', 'value'), 'unpinned');
    await page.mouse.move(1, 1);
    assert.equal(await page.locator('.filter').evaluate(el => getComputedStyle(el).opacity), '1');
    await page.click('#select-mode');
    await page.mouse.move(1, 1);
    assert.equal(await page.locator('#select-mode').evaluate(el => getComputedStyle(el).opacity), '1');
    await page.getByText('Select all', { exact: true }).click();
    assert.equal(await page.locator('.row-check:checked').count(), 3);
    await page.getByText('Unselect all', { exact: true }).click();
    assert.equal(await page.locator('.row-check:checked').count(), 0);
    await rows.first().click();
    assert.ok(await page.locator('#select-all').evaluate(box => box.indeterminate));
    await page.click('#clear-selection');
    assert.ok(await page.isDisabled('#delete-selected'));
    assert.equal(await page.locator('.row-check:checked').count(), 0);
    await page.keyboard.press('Control+a');
    assert.equal(await page.locator('.row-check:checked').count(), 3);
    await page.fill('#search-input', 'Work');
    await count(2);
    await page.keyboard.press('Delete');
    assert.equal(await page.isVisible('#delete'), false);
    await page.click('#delete-selected');
    assert.equal(await page.textContent('#delete-title'), 'Delete 2 prompts?');
    await page.keyboard.press('Escape');
    assert.equal((await saved()).length, 3);
    await rows.first().locator('.row-check').focus();
    await page.keyboard.press('Delete');
    await page.keyboard.press('Enter');
    await count(0);
    assert.deepEqual((await saved()).map(item => item.remark), ['Code']);
    await page.fill('#search-input', '');
    await count(1);
    await rows.first().click();
    await page.keyboard.press('Delete');
    await page.keyboard.press('Enter');
    await count(0);
    assert.deepEqual(await saved(), []);
  });

  await t.test('selection replacement, safe fields and one input event per edit', async () => {
    const target = await browser.newPage();
    await target.setContent('<textarea>abc</textarea><input type="email" value="old@example.org">' +
      '<input readonly value="abc"><input type="number" value="42"><div contenteditable>abc</div>');
    const source = await worker.evaluate(() => insertTextIntoActiveElement.toString());
    await target.addScriptTag({ content: source });
    const actual = await target.evaluate(() => [...document.querySelectorAll('textarea,input,div')].map(el => {
      el.focus();
      let events = 0;
      el.oninput = () => events++;
      if (el.isContentEditable) getSelection().setBaseAndExtent(el.firstChild, 1, el.firstChild, 2);
      else if (el.selectionStart !== null) el.setSelectionRange(1, 2);
      else if (el.type === 'email') el.select();
      const ok = insertTextIntoActiveElement(el.type === 'email' ? 'new@example.org' : 'X');
      return [ok, el.value ?? el.innerText, events];
    }));
    assert.deepEqual(actual, [[true, 'aXc', 1], [true, 'new@example.org', 1], [false, 'abc', 0],
      [false, '42', 0], [true, 'aXc', 1]]);
  });
  assert.deepEqual(errors, []);
});
