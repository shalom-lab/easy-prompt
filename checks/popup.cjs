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
    args: ['--headless=new', '--disable-extensions-except=' + dir, '--load-extension=' + dir],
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

  await t.test('Prompt Hub URL is local, validated, persistent and resettable', async () => {
    const link = page.locator('.btn-market');
    const field = page.locator('#market-url');
    assert.equal(await link.getAttribute('title'), 'Prompt Hub');
    assert.equal(await link.getAttribute('aria-label'), 'Prompt Hub');
    const original = 'https://shalom-lab.github.io/awesome-prompt/';
    const custom = 'https://demo.github.io/awesome-prompt/#prompts=1234567890abcdef';
    assert.equal(await link.getAttribute('href'), original);
    await page.click('#settings-btn');
    assert.equal(await field.inputValue(), original);
    await field.fill(custom);
    await field.press('Enter');
    assert.equal(await link.getAttribute('href'), custom);
    await page.reload();
    assert.equal(await link.getAttribute('href'), custom);
    assert.equal(await link.getAttribute('rel'), 'noopener noreferrer');
    await browser.route('https://demo.github.io/**', route => route.fulfill({ body: 'Demo' }), { times: 1 });
    const opened = browser.waitForEvent('page', { timeout: 6000 });
    await link.click();
    const target = await opened;
    await target.waitForURL(custom, { timeout: 6000 });
    assert.ok(await target.evaluate(() => !document.referrer && !window.opener));
    await target.close();
    await page.click('#settings-btn');
    for (const value of ['', 'not a URL', 'javascript:void(0)', 'https://user:pass@example.org/', 'http://example.org']) {
      await field.fill(value);
      await field.press('Enter');
      await page.waitForSelector('#market-status.error:visible');
      assert.equal(await link.getAttribute('href'), custom);
    }
    await field.fill('https://example.org/prompts');
    await page.click('#settings-back');
    assert.equal(await link.getAttribute('href'), 'https://example.org/prompts');
    await page.click('#settings-btn');
    await page.click('#market-reset');
    assert.equal(await field.inputValue(), original);
    await page.reload();
    assert.equal(await link.getAttribute('href'), original);
    assert.deepEqual(await page.evaluate(() => chrome.storage.local.get('githubSync')), {});
    await count(2);
  });

  await t.test('add preserves whitespace and settings preserve the draft', async () => {
    const code = '    line 1\n    line 2\n';
    await page.fill('#new-prompt', code);
    await page.click('#settings-btn');
    await page.waitForSelector('#site-access[aria-disabled="false"]');
    assert.equal(await page.isVisible('#app'), false);
    assert.equal(await page.getAttribute('#site-access', 'aria-checked'), 'false');
    assert.equal(await page.getAttribute('#sync-enabled', 'aria-checked'), 'false');
    await page.click('#sync-enabled');
    assert.equal(await page.inputValue('#sync-scope'), 'pinned');
    await page.keyboard.press('Escape');
    await page.waitForFunction(value => document.querySelector('#new-prompt').value === value, code);
    await page.press('#new-prompt', 'Control+Enter');
    await count(3);
    assert.equal((await saved())[2].text, code);
  });

  await t.test('import waits for confirmation, cancels safely and never replaces existing records', async () => {
    const before = await saved();
    const file = [before[0], 'unique item', 'unique item'];
    await upload(file);
    await page.waitForSelector('#import[open]');
    assert.deepEqual(await page.locator('#import button').allTextContents(), ['Cancel', 'Confirm']);
    assert.deepEqual(await saved(), before);
    await page.click('#import .cancel');
    assert.deepEqual(await saved(), before);
    await upload(file);
    await page.click('#import .confirm-import');
    await count(before.length + 1);
    const after = await saved();
    assert.deepEqual(after.slice(0, before.length), before);
    assert.equal(after.at(-1).text, 'unique item');
    await upload(['must not be saved', null]);
    await page.click('#import .confirm-import');
    await page.waitForSelector('#import .toast.error');
    assert.deepEqual(await saved(), after);
    await page.keyboard.press('Escape');
  });

  // Reset only the temporary browser profile between independent test scenarios.
  const emptyProfile = async () => {
    await page.evaluate(() => chrome.storage.local.set({ prompts: [] }));
    await count(0);
  };

  await t.test('editing only a tag preserves CRLF, export round-trips and append skips duplicates', async () => {
    const items = ['one', 'two', 'a\r\nb\r\n'].map(text => ({ text, tags: ['Work'], pinned: false }));
    await emptyProfile();
    await upload(items);
    await page.click('.confirm-import');
    await page.waitForSelector('#import', { state: 'hidden' });
    await page.getByText('one', { exact: true }).waitFor();
    await rows.last().hover();
    await rows.last().locator('.edit-btn').click();
    items[2].tags = ['Code'];
    await page.click('#edit .tag-editor button');
    await page.fill('.modal-tags', items[2].tags[0]);
    await page.click('#edit .save');
    await page.waitForSelector('#edit', { state: 'hidden' });
    const download = page.waitForEvent('download');
    await page.click('#export-btn');
    const backup = JSON.parse(readFileSync(await (await download).path(), 'utf8'));
    assert.deepEqual(backup, items.map(item => ({ ...item, category: '' })));
    await upload(backup);
    await page.click('.confirm-import');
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

  await t.test('search width stays fixed and the filter menu opens on demand', async () => {
    const search = page.locator('#search-input');
    const initial = await search.boundingBox();
    await page.hover('#pin-filter');
    assert.equal(await page.isVisible('#filter-menu'), false);
    await search.fill('one');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'pin-filter');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#filter-menu');
    assert.equal((await search.boundingBox()).width, initial.width);
    await page.keyboard.press('Escape');
    assert.equal(await page.isVisible('#filter-menu'), false);
    await search.fill('');
  });

  await t.test('multi-select deletes only visible matches after explicit confirmation', async () => {
    const bounds = await page.locator('.search-container').boundingBox();
    await page.mouse.move(bounds.x + bounds.width - 10, bounds.y + 10);
    await page.click('#pin-filter');
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    assert.equal(await page.getAttribute('#pin-filter', 'value'), 'unpinned');
    await page.mouse.move(1, 1);
    await page.mouse.move(bounds.x + bounds.width - 10, bounds.y + 10);
    await page.click('#pin-filter');
    await page.click('#select-mode');
    await page.mouse.move(1, 1);
    assert.equal(await page.isVisible('#selection-bar'), true);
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
    assert.deepEqual((await saved()).map(item => item.tags[0]), ['Code']);
    await page.fill('#search-input', '');
    await count(1);
    await rows.first().click();
    await page.keyboard.press('Delete');
    await page.keyboard.press('Enter');
    await count(0);
    assert.deepEqual(await saved(), []);
  });

  await t.test('sync drafts survive popup teardown without activating sync or leaking credentials into links', async () => {
    const reopen = async () => {
      await page.reload();
      await page.click('#settings-btn');
      await page.waitForSelector('#sync-enabled:enabled');
    };
    await page.click('#settings-btn');
    await page.click('#sync-enabled');
    for (const value of ['owner', 'https://example.com/org/repo', 'org/..', 'org/repo?secret=1']) {
      await page.fill('#sync-repo', value);
      assert.equal(await page.getAttribute('#repo-link', 'href'), null);
      assert.equal(await page.isVisible('#repo-link'), false);
    }
    await page.fill('#sync-repo', 'https://github.com/Org/Vault.git/');
    await reopen();
    assert.equal(await page.getAttribute('#repo-link', 'href'), 'https://github.com/Org/Vault');
    assert.ok(await page.isVisible('#repo-link'));
    await page.selectOption('#sync-scope', 'all');
    await page.fill('#sync-token', 'temporary');
    await page.click('#settings-back');
    await page.click('#settings-btn');
    await page.waitForSelector('#sync-enabled:enabled');
    assert.equal(await page.inputValue('#sync-token'), 'temporary');
    await page.evaluate(() => { chrome.permissions.request = async () => false; });
    await page.click('#sync-form button[type=submit]');
    await page.waitForSelector('#sync-status.error');
    await reopen();
    assert.equal(await page.inputValue('#sync-token'), 'temporary');
    assert.equal(await page.inputValue('#sync-scope'), 'all');
    assert.equal(await page.getAttribute('#repo-link', 'href'), 'https://github.com/Org/Vault');
    assert.deepEqual(await page.evaluate(() => chrome.storage.local.get(['syncDraft', 'githubSync'])), {});
    await page.click('#sync-enabled');
    await reopen();
    assert.deepEqual(await page.evaluate(() => chrome.storage.session.get('syncDraft')), {});
    assert.equal(await page.isVisible('#sync-repo'), false);
    await page.click('#settings-back');
  });

  await t.test('popup syncs after leaving settings and forgets credentials when disabled', async () => {
    await worker.evaluate(() => {
      globalThis.writes = [];
      let file;
      globalThis.fetch = async (url, options) => {
        if (!url.includes('/contents/')) return Response.json({ private: true });
        if (options.method === 'PUT') {
          const { content } = JSON.parse(options.body);
          writes.push(content);
          file = { type: 'file', encoding: 'base64', content, sha: String(writes.length) };
          return Response.json({ content: file });
        }
        return file ? Response.json(file) : new Response(null, { status: 404 });
      };
    });
    await page.click('#settings-btn');
    await page.evaluate(() => { chrome.permissions.request = async () => true; });
    await page.click('#sync-enabled');
    await page.fill('#sync-repo', 'owner/vault');
    await page.fill('#sync-token', 'mock');
    await page.selectOption('#sync-scope', 'unpinned');
    await page.click('button[type=submit]');
    await page.getByText('0 synced', { exact: false }).waitFor();
    await page.click('#settings-back');
    await page.fill('#new-prompt', 'background test');
    await page.click('#add-btn');
    await page.click('#settings-btn');
    await page.getByText('1 synced', { exact: false }).waitFor();
    const uploads = await worker.evaluate(() => writes);
    assert.deepEqual(uploads.map(s => JSON.parse(Buffer.from(s, 'base64').toString())), [
      [], [{ text: 'background test', pinned: false, category: '', tags: [] }]
    ]);
    assert.equal(await page.inputValue('#sync-token'), '');
    assert.deepEqual(await page.evaluate(() => chrome.storage.session.get('syncDraft')), {});
    assert.equal(await page.getAttribute('#repo-link', 'href'), 'https://github.com/owner/vault');
    await page.click('#sync-pull');
    await page.getByText('0 added locally', { exact: false }).waitFor();
    await page.fill('#sync-repo', 'another/vault');
    assert.ok(await page.isDisabled('#sync-pull'));
    assert.ok(await page.locator('#sync-token').evaluate(input => input.required));
    await page.fill('#sync-token', 'replacement');
    await page.reload();
    await page.click('#settings-btn');
    await page.waitForSelector('#sync-enabled:enabled');
    assert.equal(await page.inputValue('#sync-token'), 'replacement');
    assert.equal(await page.evaluate(async () => (await chrome.storage.local.get('githubSync')).githubSync.repo), 'owner/vault');
    await page.click('#sync-enabled');
    await page.waitForSelector('#sync-enabled[aria-checked="false"]');
    assert.deepEqual(await page.evaluate(() => chrome.storage.local.get('githubSync')), {});
    assert.deepEqual(await page.evaluate(() => chrome.storage.session.get('syncDraft')), {});
    await page.click('#settings-back');
  });

  await t.test('market JSON preserves searchable categories and tag chips', async () => {
    await page.reload();
    await count(1);
    await upload([{text: 'example', category: 'Graphics', tags: ['UI', 'Web design', 'Draft']}]);
    await page.click('.confirm-import');
    await page.fill('#search-input', 'graphics');
    await count(1);
    assert.deepEqual(await page.locator('.prompt-tags > span').allTextContents(), ['UI', 'Web design', 'Draft']);
    await page.fill('#search-input', 'draft');
    await count(1);
    assert.equal(await page.textContent('.prompt-text'), 'example');
  });

  await t.test('space creates unique chips, excess tags cannot be saved, and Backspace removes a chip', async () => {
    await page.fill('#search-input', '');
    await page.fill('#new-prompt', 'tag limit test');
    await page.fill('#new-tags', 'one one　two three ');
    const chips = page.locator('#composer-panel .tag-editor button');
    assert.equal(await chips.count(), 3);
    await page.fill('#new-tags', 'four');
    await page.click('#add-btn');
    assert.equal((await saved()).some(p => p.text === 'tag limit test'), false);
    await page.fill('#new-tags', '');
    await page.press('#new-tags', 'Backspace');
    assert.equal(await chips.count(), 2);
    await page.fill('#new-tags', 'last');
    await page.click('#add-btn');
    await page.waitForSelector('#composer-panel .tag-editor button', { state: 'hidden' });
    assert.deepEqual((await saved()).at(-1).tags, ['one', 'two', 'last']);
  });

  await t.test('recent inserts are independently switchable and the actual shortcut is displayed', async () => {
    await page.click('#settings-btn');
    const command = await page.evaluate(async () => (await chrome.commands.getAll())
      .find(item => item.name === 'search-prompts'));
    assert.ok(command);
    await page.waitForSelector('#insert-shortcut');
    assert.equal(await page.textContent('#insert-shortcut'), command.shortcut || 'Not assigned');
    await page.waitForSelector('#recent-insert[aria-checked=true]:enabled');
    await page.click('#recent-insert');
    await page.waitForSelector('#recent-insert[aria-checked=false]');
    await page.reload();
    await page.click('#settings-btn');
    await page.waitForSelector('#recent-insert[aria-checked=false]:enabled');
    assert.equal(await page.getAttribute('#group-insert', 'aria-checked'), 'false');
    await page.click('#recent-insert');
    await page.waitForSelector('#recent-insert[aria-checked=true]');
    await page.click('#settings-back');
  });

  await t.test('an unassigned shortcut still opens the browser editor and reads back a new binding', async () => {
    // All shortcut changes are confined to the temporary Chromium profile.
    await page.evaluate(() => {
      const commands = (globalThis.browser ?? chrome).commands;
      window.readCommands = commands.getAll.bind(commands);
      commands.getAll = async () => [{ name: 'search-prompts', shortcut: '' }];
    });
    await page.click('#settings-btn');
    await page.waitForSelector('#edit-shortcut.unassigned');
    assert.equal(await page.textContent('#insert-shortcut'), 'Not assigned');
    const [editor] = await Promise.all([
      browser.waitForEvent('page', { timeout: 6000 }),
      page.click('#edit-shortcut')
    ]);
    editor.setDefaultTimeout(6000);
    await editor.waitForURL('chrome://extensions/shortcuts');
    await editor.getByRole('button', { name: /Search and insert a pinned prompt/ }).click();
    await editor.keyboard.press('Alt+Shift+Y');
    await page.waitForFunction(async () => (await window.readCommands())
      .some(item => item.name === 'search-prompts' && item.shortcut === 'Alt+Shift+Y'));
    await editor.close();
    await page.bringToFront();
    await page.reload();
    await page.click('#settings-btn');
    await page.waitForFunction(() => document.querySelector('#insert-shortcut').textContent === 'Alt+Shift+Y');
    assert.equal(await page.isVisible('#edit-shortcut.unassigned'), false);
    await page.click('#settings-back');
  });

  await t.test('categories use one line per option and preserve imported categories and tags', async () => {
    await page.click('#settings-btn');
    const field = page.locator('#category-options');
    const group = page.locator('#group-insert');
    assert.equal(await group.getAttribute('aria-checked'), 'false');
    await group.click();
    await page.waitForSelector('#group-insert[aria-checked=true]');
    assert.equal(await field.inputValue(), '未分类');
    await field.fill(' 工作 \n写作\n工作\n\n');
    await page.click('#settings-back');
    await page.reload();
    await page.fill('#search-input', 'tag limit test');
    await count(1);
    const editRow = async () => {
      await rows.first().hover();
      await rows.first().locator('.edit-btn').click();
      await page.waitForSelector('#edit[open]');
    };
    await editRow();
    assert.deepEqual(await page.locator('#edit-category option').allTextContents(), ['未分类', '工作', '写作']);
    assert.equal(await page.inputValue('#edit-category'), '');
    await page.selectOption('#edit-category', '工作');
    await page.click('#edit .save');
    await page.waitForSelector('#edit', { state: 'hidden' });
    const item = (await saved()).at(-1);
    assert.equal(item.category, '工作');
    assert.deepEqual(item.tags, ['one', 'two', 'last']);
    assert.equal(item.pinned, false);
    await page.fill('#search-input', 'graphics');
    await count(1);
    await editRow();
    assert.equal(await page.inputValue('#edit-category'), 'Graphics');
    await page.keyboard.press('Escape');
    await page.click('#settings-btn');
    assert.equal(await group.getAttribute('aria-checked'), 'true');
    await group.click();
    await page.waitForSelector('#group-insert[aria-checked=false]');
    await field.fill('');
    assert.match(await field.getAttribute('placeholder'), /每行一个分类/);
    await page.click('#settings-back');
    await page.fill('#search-input', 'tag limit test');
    await editRow();
    assert.equal(await page.inputValue('#edit-category'), '工作');
    await page.keyboard.press('Escape');
  });

  await t.test('favorites can be combined with both pin states without changing them', async () => {
    await page.reload();
    await emptyProfile();
    await upload([{ text: 'pinned favorite', pinned: true }, { text: 'other favorite', pinned: false }, 'ordinary']);
    await page.click('.confirm-import');
    await count(3);
    await rows.first().locator('.favorite-btn').click();
    await rows.first().locator('.favorite-btn[aria-pressed=true]').waitFor();
    await rows.nth(1).hover();
    await rows.nth(1).locator('.edit-btn').click();
    await page.click('#edit-favorite');
    await page.click('#edit .save');
    await page.waitForSelector('#edit', {state:'hidden'});
    await page.click('#pin-filter');
    await page.click('#only-favorites');
    await count(2);
    for (const [scope, text] of [['pinned','pinned favorite'], ['unpinned','other favorite']]) {
      await page.click('#filter-menu [value=' + scope + ']');
      await count(1);
      assert.equal(await page.textContent('.prompt-text'), text);
      await page.click('#pin-filter');
      assert.equal(await page.getAttribute('#only-favorites','aria-checked'), 'true');
    }
    await page.click('#only-favorites');
    assert.equal(await page.getAttribute('#pin-filter','value'),'unpinned');
    await page.keyboard.press('Escape');
    assert.deepEqual((await saved()).map(p => [p.pinned, !!p.favorite]), [[true,true],[false,true],[true,false]]);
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
    assert.equal(await target.evaluate(() => {
      document.querySelector('textarea').focus();
      insertTextIntoActiveElement(null, 'original');
      document.querySelector('div').focus();
      return insertTextIntoActiveElement('wrong field', 'original');
    }), false);
    await target.close();
  });

  await t.test('insert search filters pins, navigates and closes without changing the library', async () => {
    await page.bringToFront();
    await page.reload();
    await emptyProfile();
    await upload([{ text: 'one', category: '工作', tags: ['会议'] },
      { text: 'two', category: '工作', tags: ['复盘'] }, { text: 'draft', pinned: false }]);
    await page.click('.confirm-import');
    await count(3);
    const before = await saved();
    // Simulate the menu handoff without granting site access to the test extension.
    await worker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      insertTargets.set(tab.id, { target: { tabId: tab.id, frameId: 0, token: 'test' }, expires: Date.now() + 5000 });
    });
    await page.reload();
    await page.waitForSelector('.insert-mode #search-input:focus');
    await count(2);
    assert.equal(await page.isVisible('#composer-panel'), false);
    const search = page.locator('#search-input');
    await search.fill('draft');
    await count(0);
    await search.press('Enter');
    await search.fill('会议');
    await count(1);
    await search.fill('工作');
    await count(2);
    const selected = page.locator('[role=option][aria-selected=true] .prompt-text');
    assert.equal(await selected.textContent(), 'one');
    await search.press('ArrowDown');
    assert.equal(await selected.textContent(), 'two');
    await search.press('ArrowUp');
    assert.equal(await selected.textContent(), 'one');
    await search.fill('TWO');
    await count(1);
    await page.evaluate(() => { window.close = () => document.body.dataset.closed = 'true'; });
    await search.press('Escape');
    assert.equal(await page.getAttribute('body', 'data-closed'), 'true');
    await page.reload();
    await count(3);
    assert.deepEqual(await saved(), before);
  });
  assert.deepEqual(errors, []);
});
