const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { webcrypto } = require('node:crypto');

const source = fs.readFileSync(require.resolve('./background.js'), 'utf8');

function extension(prompts) {
  const state = { prompts };
  const menus = new Map();
  const calls = [];
  const notifications = [];
  const event = () => ({ addListener(fn) { this.fire = fn; } });
  const chrome = {
    runtime: { onMessage: event(), onInstalled: event(), onStartup: event() },
    contextMenus: {
      onClicked: event(),
      create(options, done) { menus.set(options.id, options); done(); },
      removeAll(done) { menus.clear(); done(); }
    },
    storage: {
      onChanged: event(),
      local: {
        async get() { return structuredClone(state); },
        async set(data) { Object.assign(state, structuredClone(data)); }
      }
    },
    notifications: { create({ message }) { notifications.push(message); } },
    scripting: { async executeScript(options) { calls.push(options); return [{ result: true }]; } }
  };
  const context = vm.createContext({ chrome, crypto: webcrypto, console });
  vm.runInContext(source, context);
  const run = context.run;
  const list = () => run({ type: 'list' });
  const click = (id, info) => chrome.contextMenus.onClicked.fire({ menuItemId: id, ...info }, { id: 9 });
  return { chrome, state, run, list, click, menus, calls, notifications, context };
}

test('first install seeds once and an empty list stays empty', async () => {
  const { list, state } = extension();
  assert.equal((await list()).length, 2);
  assert.deepEqual(await list(), await list());
  state.prompts = [];
  assert.equal((await list()).length, 0);
});

test('legacy entries retain pin state and get distinct stable IDs', async () => {
  const { list } = extension(['a', { text: 'b', pinned: false, id: 'dup' }, { text: 'c', id: 'dup', pinned: true }]);
  const items = await list();
  assert.deepEqual(Array.from(items, p => p.pinned), [true, false, true]);
  assert.equal(new Set(items.map(p => p.id)).size, 3);
  assert.deepEqual(await list(), items);
});

test('append preserves existing duplicates and distinguishes pin states', async () => {
  const { run, list } = extension(['a', 'a']);
  await run({ type: 'append', items: ['a', 'b', 'b', { text: 'a', tags: ['x'] }, { text: 'a', pinned: false }] });
  assert.deepEqual(Array.from(await list(), p => [p.text, p.pinned]), [
    ['a', true], ['a', true], ['b', true], ['a', false]
  ]);
});

test('invalid imports never partly overwrite the list', async () => {
  const { run, list } = extension(['a']);
  const before = await list();
  for (const items of [[], ['ok', null], [{ text: {} }], ['  '], [{ text: 'x', pinned: 'false' }]]) {
    await assert.rejects(run({ type: 'replace', ids: [before[0].id], items }));
    assert.deepEqual(await list(), before);
  }
});

test('invalid storage needs explicit recovery and preserves the raw backup until then', async () => {
  const { run, state, list } = extension(['ok', null]);
  await assert.rejects(list(), /Export/);
  await assert.rejects(run({ type: 'replace', ids: [], items: ['a'] }));
  assert.deepEqual(state.prompts, ['ok', null]);
  await run({ type: 'replace', ids: null, items: ['a', 'a'] });
  assert.equal((await list()).length, 2);
});

test('concurrent selection saves, adds and a move preserve all records', async () => {
  const { run, list, click } = extension(['a', 'b']);
  const [a, b] = await list();
  await Promise.all([
    click('savePrompt', { selectionText: 'saved' }),
    run({ type: 'move', id: a.id, target: b.id }),
    ...Array.from({ length: 25 }, (_, i) => run({ type: 'add', item: { text: String(i) } }))
  ]);
  const items = await list();
  assert.deepEqual(Array.from(items.slice(0, 3), p => p.text), ['b', 'a', 'saved']);
  assert.equal(new Set(items.map(p => p.text)).size, 28);
  assert.ok(items.slice(2).every(p => !p.pinned));
});

test('stale menu, edit, delete and replace cannot target changed data', async () => {
  const { run, list, click, calls } = extension(['a', 'b']);
  const [a, b] = await list();
  await run({ type: 'edit', id: a.id, item: { text: 'new' } });
  await click('insert_prompt_' + a.id);
  assert.equal(calls.length, 0);
  await assert.rejects(run({ type: 'edit', id: a.id, item: { text: 'bad' } }), /changed/);
  await assert.rejects(run({ type: 'delete', id: a.id }), /changed/);
  await assert.rejects(run({ type: 'replace', ids: [a.id, b.id], items: ['bad'] }), /changed/);
  assert.equal((await list())[0].text, 'new');
});

test('only pinned entries appear, and insertion targets the selected frame after a move', async () => {
  const { run, list, context, menus, calls, click } = extension(['a', { text: 'b', pinned: false }]);
  const [a, b] = await list();
  await context.scheduleMenus();
  assert.deepEqual([...menus.keys()], ['savePrompt', 'insertPromptParent', 'insert_prompt_' + a.id]);
  await run({ type: 'move', id: a.id, target: b.id });
  await click('insert_prompt_' + b.id);
  await click('insert_prompt_' + a.id, { frameId: 4 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].args[0], 'a');
  assert.equal(calls[0].target.frameIds[0], 4);
});

test('a rejected write reports failure and the queue recovers', async () => {
  const { chrome, run, list } = extension([]);
  const set = chrome.storage.local.set;
  chrome.storage.local.set = async () => { throw new Error('quota'); };
  await assert.rejects(run({ type: 'add', item: { text: 'failed' } }), /quota/);
  chrome.storage.local.set = set;
  await run({ type: 'add', item: { text: 'ok' } });
  assert.deepEqual(Array.from(await list(), p => p.text), ['ok']);
});

test('a duplicate-only append reports zero without writing to storage', async () => {
  const { list, run, chrome } = extension(['a']);
  await list();
  let writes = 0;
  const set = chrome.storage.local.set;
  chrome.storage.local.set = data => { writes++; return set(data); };
  assert.equal((await run({ type: 'append', items: ['a'] })).added, 0);
  assert.equal(writes, 0);
  assert.equal((await run({ type: 'append', items: ['a', 'b', 'b'] })).added, 1);
  assert.equal(writes, 1);
  await assert.rejects(run({ type: 'append', items: ['c', null] }), /item 2/);
  assert.equal(writes, 1);
});

test('repeated tags and truncated menus are distinguishable and insert the right text', async () => {
  const prefix = '📝'.repeat(32);
  const entries = [{ text: 'one', tags: ['work'] }, { text: 'two', tags: ['work'] },
    prefix + 'A', prefix + 'B', { text: 'unique', tags: ['my', 'label'] }];
  const { list, context, menus, click, calls } = extension(entries);
  await context.scheduleMenus();
  const items = await list();
  const titles = [];
  for (const item of items) {
    const id = 'insert_prompt_' + item.id;
    titles.push(menus.get(id).title);
    await click(id);
    assert.equal(calls.at(-1).args[0], item.text);
  }
  assert.equal(new Set(titles).size, entries.length);
  assert.ok(titles.every(title => Array.from(title).length <= 30));
  assert.match(titles[0], /one/);
  assert.match(titles[1], /two/);
  assert.equal(titles.at(-1), 'my label');
});

test('the popup receives the saved ID and failures only after storage finishes', async () => {
  const { chrome, state } = extension([]);
  chrome.runtime.id = 'extension';
  chrome.runtime.getURL = path => 'chrome-extension://extension/' + path;
  const sender = { id: 'extension', url: chrome.runtime.getURL('popup.html') };
  const message = action => new Promise(reply => chrome.runtime.onMessage.fire(action, sender, reply));
  const result = await message({ type: 'add', item: { text: '    indented\n' } });
  assert.equal(state.prompts[0].id, result.id);
  assert.equal((await message({ type: 'list' }))[0].text, '    indented\n');
  chrome.storage.local.set = async () => { throw new Error('quota'); };
  assert.equal((await message({ type: 'delete', id: result.id })).error, 'quota');
  assert.equal(state.prompts.length, 1);
});

test('batch delete removes exactly the selected IDs in one write, including duplicates by text', async () => {
  const { list, run, chrome } = extension(['same', 'same', 'third', 'fourth']);
  const [a, b, c, d] = await list();
  const set = chrome.storage.local.set;
  let writes = 0;
  chrome.storage.local.set = data => { writes++; return set(data); };
  await run({ type: 'delete', ids: [a.id, c.id] });
  assert.equal(writes, 1);
  assert.deepEqual(Array.from(await list(), item => item.id), [b.id, d.id]);
});

test('a stale selection or failed batch write never partially deletes prompts', async () => {
  const { list, run, chrome } = extension(['first', 'second', 'third']);
  const [a, b, c] = await list();
  await run({ type: 'edit', id: b.id, item: { text: 'changed' } });
  const before = await list();
  for (const ids of [[], [a.id, b.id], [c.id, 'missing']]) {
    await assert.rejects(run({ type: 'delete', ids }), /changed/);
    assert.deepEqual(await list(), before);
  }
  chrome.storage.local.set = async () => { throw new Error('quota'); };
  await assert.rejects(run({ type: 'delete', ids: [a.id, c.id] }), /quota/);
  assert.deepEqual(await list(), before);
});

function syncFixture() {
  const env = extension([
    { text: '中文 ✨', tags: ['A'], pinned: true },
    { text: 'draft', pinned: false }
  ]);
  const requests = [];
  const uploads = [];
  let remote;
  const config = { enabled: true, token: 'mock', repo: 'https://github.com/User/Vault.git', scope: 'pinned' };
  Object.assign(env.context, {
    TextEncoder, TextDecoder, atob, btoa, AbortSignal, setTimeout,
    async fetch(url, options) {
      assert.equal(options.headers.Authorization, 'Bearer mock');
      const base = 'https://api.github.com/repos/user/vault';
      requests.push(url);
      if (url === base) return Response.json({ private: true });
      assert.equal(url, base + '/contents/easy-prompts-data/prompts.json');
      if (!options.method) return remote ? Response.json(remote) : new Response(null, { status: 404 });
      const { content, sha } = JSON.parse(options.body);
      assert.equal(sha, remote?.sha);
      uploads.push(JSON.parse(Buffer.from(content, 'base64').toString()));
      remote = { type: 'file', encoding: 'base64', content, sha: String(uploads.length) };
      return Response.json({ content: remote });
    }
  });
  env.chrome.storage.local.remove = keys => keys.forEach(key => delete env.state[key]);
  return { ...env, config, requests, uploads, sync: env.context.queueSync };
}

test('sync is opt-in, filters snapshots and skips unchanged commits', async () => {
  const { config, sync, uploads, requests, state } = syncFixture();
  await sync();
  assert.equal(requests.length, 0);
  await sync(config);
  await sync();
  assert.deepEqual(uploads, [[{ text: '中文 ✨', pinned: true, category: '', tags: ['A'] }]]);
  await sync({ ...config, scope: 'unpinned', token: '' });
  assert.deepEqual(uploads[1], [...uploads[0], { text: 'draft', pinned: false, category: '', tags: [] }]);
  await sync({ ...config, scope: 'all' });
  assert.equal(uploads.length, 2);
  await sync({ enabled: false });
  assert.equal(state.githubSync, undefined);
  const count = requests.length;
  await sync();
  assert.equal(requests.length, count);
});

test('sync rejects arbitrary hosts, public repos and malformed remote data', async () => {
  const { config, context, sync, requests, uploads, state } = syncFixture();
  await assert.rejects(sync({ ...config, repo: 'https://example.com/u/r' }), /repository/);
  assert.equal(requests.length, 0);
  const fetch = context.fetch;
  context.fetch = () => Response.json({ private: false });
  await assert.rejects(sync(config), /private/);
  context.fetch = fetch;
  await sync(config);
  context.fetch = async (url, options) => url.includes('/contents/')
    ? Response.json({ type: 'file', sha: 'other', encoding: 'base64', content: 'e30=' })
    : fetch(url, options);
  await assert.rejects(sync({ ...config, scope: 'all' }), /Invalid/);
  assert.equal(uploads.length, 1);
});

test('local writes finish during a slow upload and the next snapshot catches up', async () => {
  const { config, context, sync, run, uploads } = syncFixture();
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  const fetch = context.fetch;
  context.fetch = async (url, options) => {
    if (options.method === 'PUT') {
      started.resolve();
      await release.promise;
    }
    return fetch(url, options);
  };
  const first = sync({ ...config, scope: 'all' });
  await started.promise;
  await run({ type: 'add', item: { text: 'later' } });
  const next = sync();
  release.resolve();
  await Promise.all([first, next]);
  assert.deepEqual(uploads.map(a => a.length), [2, 3]);
  assert.equal(uploads[1][2].text, 'later');
});

test('pull preserves local entries and repeated pulls do not duplicate remote entries', async () => {
  const { sync, config, state, uploads } = syncFixture();
  await sync(config);
  state.prompts = [state.prompts[1]];
  const localId = state.prompts[0].id;
  const pull = { pull: true, repo: 'user/vault' };
  assert.equal((await sync(pull)).added, 1);
  assert.equal((await sync(pull)).added, 0);
  assert.equal(state.prompts[0].id, localId);
  assert.equal(state.prompts[1].text, '中文 ✨');
  assert.equal(uploads.length, 1);
});

test('a concurrent writer triggers a fresh merge using the latest remote SHA', async () => {
  const { sync, config, context } = syncFixture();
  const fetch = context.fetch;
  let attempts = 0;
  const extra = { text: 'from another device', pinned: false, category: '', tags: [] };
  context.fetch = async (url, options) => {
    if (!url.includes('/contents/')) return fetch(url, options);
    if (options.method !== 'PUT') {
      if (!attempts) return new Response(null, { status: 404 });
      return Response.json({ type: 'file', encoding: 'base64', sha: 'new',
        content: Buffer.from(JSON.stringify([extra])).toString('base64') });
    }
    if (!attempts++) return new Response(null, { status: 409 });
    const body = JSON.parse(options.body);
    assert.equal(body.sha, 'new');
    const merged = JSON.parse(Buffer.from(body.content, 'base64').toString());
    assert.deepEqual(merged, [extra, { text: '中文 ✨', pinned: true, category: '', tags: ['A'] }]);
    return Response.json({});
  };
  await sync(config);
  assert.equal(attempts, 2);
});

test('empty local lists never clear the remote file, and pulls restore only missing records', async () => {
  const { config, sync, uploads, state } = syncFixture();
  await sync({ ...config, scope: 'all' });
  state.prompts = [];
  await sync();
  assert.equal(uploads.length, 1);
  const pull = { pull: true, repo: 'user/vault' };
  assert.equal((await sync(pull)).added, 2);
  assert.equal((await sync(pull)).added, 0);
  assert.deepEqual(state.prompts.map(({ id, ...item }) => item), uploads[0]);
  await sync();
  assert.equal(uploads.length, 1);
});

test('an empty remote file cannot clear local prompts on pull', async () => {
  const { config, sync, state, uploads } = syncFixture();
  state.prompts = [];
  await sync(config);
  state.prompts = [{ id: 'kept', text: 'local copy', pinned: false }];
  assert.equal((await sync({ pull: true, repo: 'user/vault' })).added, 0);
  assert.equal(state.prompts[0].id, 'kept');
  assert.deepEqual(uploads, [[]]);
});

test('old backups and featured prompt imports retain the original defaults and explicit states', async () => {
  const saved = { text: 'saved', category: 'Work', tags: ['notes'], favorite: true, favoriteUpdatedAt: 42 };
  const { list, run } = extension([saved]);
  await run({ type: 'append', items: [
    { prompt: 'old', category: 'Design', keywords: ['Web design'] },
    { text: 'new', category: 'Design', tags: ['Web design'] },
    { text: 'personal', category: '', tags: [], pinned: false, favorite: true, favoriteUpdatedAt: 50 }
  ] });
  const items = await list();
  assert.deepEqual(Array.from(items, p => [p.text, p.pinned, !!p.favorite, p.favoriteUpdatedAt]), [
    ['saved', true, true, 42], ['old', true, false, undefined], ['new', true, false, undefined], ['personal', false, true, 50]
  ]);
  for (const item of items.slice(1, 3)) assert.deepEqual(Array.from(item.tags), ['Web design']);
});

test('tags are deduplicated and market imports retain multiword tags', async () => {
  const { list, run } = extension([
    { text: 'legacy', tags: [' 文档', '工作 ', '文档'], pinned: false },
    { text: 'cleared', pinned: true, tags: [] }
  ]);
  await run({ type: 'append', items: [{ text: 'market', category: 'Design', tags: ['UI', 'Web design'] }] });
  const items = await list();
  assert.deepEqual(Array.from(items[0].tags), ['文档', '工作']);
  assert.equal(items[1].tags.length, 0);
  assert.deepEqual(Array.from(items[2].tags), ['UI', 'Web design']);
  assert.equal(items[2].category, 'Design');
  await run({ type: 'edit', id: items[0].id, item: {text: 'legacy', tags: ['new', 'tags']} });
  assert.deepEqual(Array.from((await list())[0].tags), ['new', 'tags']);
});

test('pull refreshes metadata without duplicating or overwriting remote changes on upload', async () => {
  const { config, sync, context, list, run, uploads } = syncFixture();
  await sync(config);
  const old = (await list())[0];
  const updated = { ...uploads[0][0], category: 'Work', tags: ['meeting', 'review'] };
  const fetch = context.fetch;
  context.fetch = async (url, options) => {
    if (!url.includes('/contents/')) return fetch(url, options);
    assert.notEqual(options.method, 'PUT');
    return Response.json({ type: 'file', encoding: 'base64', sha: 'edited',
      content: Buffer.from(JSON.stringify([updated])).toString('base64') });
  };
  await sync();
  const pull = { pull: true, repo: 'user/vault' };
  const result = await sync(pull);
  assert.equal(result.added, 0);
  assert.equal(result.updated, 1);
  assert.equal((await sync(pull)).updated, 0);
  await sync();
  const items = await list();
  assert.equal(items.length, 2);
  assert.equal(items[0].id, old.id);
  assert.equal(items[0].category, 'Work');
  assert.deepEqual(Array.from(items[0].tags), ['meeting', 'review']);
  await run({ type: 'pin', id: old.id });
  const first = (await list())[0];
  await run({ type: 'edit', id: first.id, item: {text: 'revised'} });
  assert.deepEqual(Array.from((await list())[0].tags), ['meeting', 'review']);
  assert.equal((await list())[0].category, 'Work');
});

test('favorites sync independently from pin state and do not overwrite newer changes', async () => {
  const { config, sync, list, run, uploads, state } = syncFixture();
  await sync(config);
  const [first] = await list();
  await run({ type: 'edit', id: first.id, item: { favorite: true } });
  await sync();
  const remote = uploads[1][0];
  assert.equal(remote.favorite, true);
  assert.equal(remote.pinned, true);
  assert.equal(uploads[1].length, 1);
  state.prompts[0].favoriteUpdatedAt = 1;
  state.prompts[0].favorite = false;
  await sync();
  assert.equal(uploads.length, 2);
  await sync({ pull: true, repo: 'user/vault' });
  assert.equal(state.prompts[0].favorite, true);
  await run({ type: 'edit', id: state.prompts[0].id, item: { favorite: false } });
  await sync();
  assert.equal(uploads[2][0].favorite, false);
  assert.equal(uploads[2][0].pinned, true);
});
