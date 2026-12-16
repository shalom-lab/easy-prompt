const api = globalThis.browser ?? chrome;

const LEGACY_HOST_ORIGINS = [
  'https://chat.openai.com/*',
  'https://claude.ai/*',
  'https://gemini.google.com/*',
  'https://www.bing.com/*',
  'https://www.midjourney.com/*',
  'https://www.jasper.ai/*',
  'https://www.runwayml.com/*',
  'https://www.deepseek.com/*',
  'https://kimi.moonshot.cn/*',
  'https://qianwen.aliyun.com/*',
  'https://yiyan.baidu.com/*',
  'https://chatglm.cn/*',
  'https://xinghuo.xfyun.cn/*',
  'https://www.baichuan-ai.com/*',
  'https://www.minimax.chat/*',
  'https://www.doubao.com/*',
  'https://www.360kuai.com/*',
  'https://hunyuan.tencent.com/*',
  'https://www.groq.com/*'
];

const DEFAULT_PROMPTS = [
  {
    text: '开局一个碗，结局一根绳。发挥你的想象力，撰写一段波澜壮阔的关于一个王朝兴衰的历史故事',
    tags: [],
    pinned: true
  },
  {
    text: 'Begin with a bowl and end with a rope. Unleash your imagination to craft an epic historical tale.',
    tags: [],
    pinned: true
  }
];

function normalize(item) {
  if (typeof item === 'string') item = { text: item };
  // Public catalog exports use prompt/keywords. Private records use text/tags.
  const { text = item?.prompt, pinned = true, category = '', tags = item?.prompt === undefined ? [] : item.keywords ?? [] } = item ?? {};
  if (typeof text !== 'string' || !text.trim() || typeof pinned !== 'boolean') {
    throw new Error('Invalid prompt. Check the text and pinned fields.');
  }
  if (typeof category !== 'string' || !Array.isArray(tags) || tags.some(t => typeof t !== 'string')) {
    throw new Error('Expected a category string and an array of tags.');
  }
  const favorite = favoriteFields(item);
  return { text, pinned, ...favorite, category: category.trim(), tags: [...new Set(tags.map(t => t.trim()).filter(Boolean))] };
}

function favoriteFields(item) {
  if (item.favorite === undefined && item.favoriteUpdatedAt === undefined) return {};
  const { favorite, favoriteUpdatedAt = 0 } = item;
  if (typeof favorite !== 'boolean' || !Number.isSafeInteger(favoriteUpdatedAt) || favoriteUpdatedAt < 0) {
    throw new Error('Invalid favorite state.');
  }
  return { favorite, favoriteUpdatedAt };
}

function mergeFavorites(targets, sources) {
  const latest = new Map();
  for (const item of sources) {
    if (item.favorite === undefined) continue;
    const key = recordKey(item);
    if (!latest.has(key) || latest.get(key).favoriteUpdatedAt < item.favoriteUpdatedAt) latest.set(key, item);
  }
  let updated = 0;
  for (const target of targets) {
    const incoming = latest.get(recordKey(target));
    if (incoming && incoming.favoriteUpdatedAt > (target.favoriteUpdatedAt ?? -1)) {
      Object.assign(target, favoriteFields(incoming));
      updated++;
    }
  }
  return updated;
}

const recordKey = p => JSON.stringify([p.text, p.pinned]);

function appendUnique(items, incoming) {
  const keys = new Set(items.map(recordKey));
  const before = items.length;
  for (const item of incoming) {
    const value = recordKey(item);
    if (keys.has(value)) continue;
    items.push(item);
    keys.add(value);
  }
  return items.length - before;
}

function newItem(item) {
  return { ...normalize(item), id: crypto.randomUUID() };
}

// Serialize every read-modify-write, including saves from the context menu.
let pending = Promise.resolve();
function run(action) {
  const result = pending.then(() => applyAction(action));
  pending = result.catch(() => {});
  return result;
}

async function applyAction(action) {
  const { prompts: raw = DEFAULT_PROMPTS } = await api.storage.local.get('prompts');
  let changed = false;
  const seen = new Set();
  let expectedIds = action.ids;
  let prompts;
  try {
    prompts = raw.map(normalize);
  } catch {
    // Only a confirmed replacement from the recovery screen may overwrite invalid data.
    if (action.type !== 'replace' || action.ids !== null) {
      throw new Error('Invalid saved data. Export a backup, then use Import → Replace to restore a valid file.');
    }
    prompts = [];
    expectedIds = [];
  }
  prompts.forEach((item, i) => {
    const id = raw[i].id;
    if (typeof id !== 'string' || !id || seen.has(id) || typeof raw[i].pinned !== 'boolean') {
      item.id = crypto.randomUUID();
      changed = true;
    } else {
      item.id = id;
    }
    seen.add(item.id);
  });

  const result = {};
  const conflict = new Error('The list changed. Reopen the item and try again.');
  switch (action.type) {
    case 'list':
      if (changed) await api.storage.local.set({ prompts });
      return prompts;
    case 'add': {
      const item = newItem({ ...action.item, pinned: false });
      if (item.tags.length > 3) throw new Error('Up to 3 tags.');
      prompts.push(item);
      result.id = item.id;
      break;
    }
    case 'delete': {
      const ids = action.ids ?? [action.id];
      if (!Array.isArray(ids) || !ids.length || ids.some(id => !seen.has(id))) throw conflict;
      const selected = new Set(ids);
      prompts = prompts.filter(item => !selected.has(item.id));
      break;
    }
    case 'edit':
    case 'pin': {
      const index = prompts.findIndex(p => p.id === action.id);
      if (index < 0) throw conflict;
      const item = prompts[index];
      // A changed item gets a new ID so stale menus and dialogs cannot target it.
      if (action.type === 'edit') {
        const edited = newItem({ ...item, ...action.item, pinned: item.pinned });
        if (edited.tags.length > 3 && edited.tags.some(tag => !item.tags.includes(tag))) {
          throw new Error('Up to 3 tags.');
        }
        if (action.item.favorite !== undefined && action.item.favorite !== !!item.favorite) {
          edited.favoriteUpdatedAt = Math.max(Date.now(), (item.favoriteUpdatedAt ?? 0) + 1);
        }
        prompts[index] = edited;
      }
      if (action.type === 'pin') prompts[index] = newItem({ ...item, pinned: !item.pinned });
      break;
    }
    case 'move': {
      const index = prompts.findIndex(p => p.id === action.id);
      const target = prompts.findIndex(p => p.id === action.target);
      if (index < 0 || target < 0) throw conflict;
      const [moved] = prompts.splice(index, 1);
      prompts.splice(target, 0, moved);
      break;
    }
    case 'append':
    case 'replace': {
      if (!Array.isArray(action.items) || !action.items.length) throw new Error('No prompts to import.');
      const imported = action.items.map((item, i) => {
        try {
          return newItem(item);
        } catch {
          throw new Error('Invalid prompt at item ' + (i + 1) + '. Nothing was imported.');
        }
      });
      if (action.type === 'replace') {
        if (prompts.length !== expectedIds?.length || prompts.some((p, i) => p.id !== expectedIds[i])) {
          throw conflict;
        }
        prompts = imported;
        break;
      }
      if (action.fromRemote) {
        // Metadata is editable in Awesome Prompt. Never change the local text or pin.
        const metadata = new Map();
        imported.forEach((item, i) => {
          const source = action.items[i];
          if (!metadata.has(recordKey(item))) metadata.set(recordKey(item), {
            category: source.category === undefined ? undefined : item.category,
            tags: source.tags === undefined ? undefined : item.tags
          });
        });
        result.updated = mergeFavorites(prompts, imported);
        if (result.updated) changed = true;
        for (const item of prompts) {
          const patch = metadata.get(recordKey(item));
          if (!patch) continue;
          const category = patch.category ?? item.category;
          const tags = patch.tags ?? item.tags;
          if (category === item.category && JSON.stringify(tags) === JSON.stringify(item.tags)) continue;
          Object.assign(item, { category, tags });
          result.updated++;
          changed = true;
        }
      }
      result.added = appendUnique(prompts, imported);
      if (!changed && !result.added) return result;
      break;
    }
    default:
      throw new Error('Unknown action');
  }
  await api.storage.local.set({ prompts });
  return result;
}

chrome.runtime.onMessage.addListener((action, sender, reply) => {
  if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('popup.html')) return;
  const task = action.type === 'sync' ? queueSync(action) : run(action);
  task.then(
    reply,
    error => reply({ error: error.message })
  );
  return true;
});

async function bootstrap() {
  const { migratedHostsV1 } = await api.storage.local.get('migratedHostsV1');
  if (!migratedHostsV1) {
    try {
      await api.permissions.remove({ origins: LEGACY_HOST_ORIGINS });
      await api.storage.local.set({ migratedHostsV1: true });
    } catch (error) {
      console.error('Could not migrate permissions', error);
    }
  }
  scheduleMenus();
}

chrome.runtime.onInstalled.addListener(bootstrap);
chrome.runtime.onStartup.addListener(async () => { await bootstrap(); scheduleSync(); });

function insertTextIntoActiveElement(text) {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  if (!el) return false;
  if (el.isContentEditable) {
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (range && !el.contains(range.commonAncestorContainer)) return false;
    if (document.execCommand?.('insertText', false, text)) return true;
    const node = document.createTextNode(text);
    if (range) {
      range.deleteContents();
      range.insertNode(node);
    } else {
      el.append(node);
    }
    selection?.collapse(node, node.length);
  } else {
    const input = el.tagName === 'INPUT' && ['text', 'search', 'url', 'tel', 'email'].includes(el.type);
    if ((!input && el.tagName !== 'TEXTAREA') || el.readOnly || el.disabled) return false;
    text = text.replace(/\r\n?/g, '\n');
    if (input) text = text.replace(/\n/g, '');
    if (!text) return false;
    // Email fields do not expose selectionStart. Let the browser replace the selection.
    if (el.selectionStart === null) {
      if (el.maxLength >= 0 && el.value.length + text.length > el.maxLength) return false;
      return document.execCommand?.('insertText', false, text) === true;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const value = el.value.slice(0, start) + text + el.value.slice(end);
    if (el.maxLength >= 0 && value.length > el.maxLength) return false;
    el.value = value;
    el.setSelectionRange(start + text.length, start + text.length);
  }
  el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: text }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function notify(message) {
  return api.notifications.create({
    type: 'basic', iconUrl: 'icons/icon48.png', title: 'Easy Prompt', message
  });
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  try {
    if (info.menuItemId === 'savePrompt') {
      if (!info.selectionText?.trim()) return;
      await run({ type: 'add', item: { text: info.selectionText } });
      return notify('Saved as notepad (pin to enable insert)');
    }
    const prefix = 'insert_prompt_';
    if (!String(info.menuItemId).startsWith(prefix)) return;
    const id = info.menuItemId.slice(prefix.length);
    const prompts = await run({ type: 'list' });
    const item = prompts.find(p => p.id === id && p.pinned);
    if (!item) return notify('This prompt changed. Open the menu again.');
    const [result] = await api.scripting.executeScript({
      target: { tabId: tab.id, frameIds: [info.frameId ?? 0] },
      func: insertTextIntoActiveElement,
      args: [item.text]
    });
    if (!result?.result) return notify('Focus an editable text box with enough space and try again.');
  } catch (error) {
    console.error(error);
    return notify(info.menuItemId === 'savePrompt' ? 'Could not save the prompt.' : 'Cannot insert text on this page.');
  }
});

function menuCall(method, ...args) {
  return new Promise((resolve, reject) => {
    chrome.contextMenus[method](...args, () => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve();
    });
  });
}

function menuTitle(text) {
  const chars = Array.from(text.trim().replace(/\s+/g, ' '));
  return chars.length > 30 ? chars.slice(0, 27).join('') + '...' : chars.join('');
}

async function rebuildMenus() {
  const prompts = await run({ type: 'list' });
  await menuCall('removeAll');
  await menuCall('create', { id: 'savePrompt', title: 'Save to Easy Prompt', contexts: ['selection'] });
  const pinned = prompts.filter(p => p.pinned);
  if (!pinned.length) return;
  await menuCall('create', { id: 'insertPromptParent', title: 'Insert Prompt', contexts: ['editable'] });
  // Tags and truncated titles can match. Include a numbered preview only on collisions.
  const titles = pinned.map(item => menuTitle(item.tags.join(' ') || item.text));
  const seen = new Set();
  const duplicates = new Set();
  for (const title of titles) {
    if (seen.has(title)) duplicates.add(title);
    seen.add(title);
  }
  for (const [i, item] of pinned.entries()) {
    const label = titles[i];
    const prefix = item.tags.length ? label + ' · ' : '';
    await menuCall('create', {
      id: 'insert_prompt_' + item.id,
      parentId: 'insertPromptParent',
      title: duplicates.has(label) ? menuTitle((i + 1) + '. ' + prefix + item.text) : label,
      contexts: ['editable']
    });
  }
}

let updating = false;
let dirty = false;
async function scheduleMenus() {
  dirty = true;
  if (updating) return;
  updating = true;
  while (dirty) {
    dirty = false;
    try {
      await rebuildMenus();
    } catch (error) {
      console.error('Could not update menus', error);
    }
  }
  updating = false;
}

chrome.storage.onChanged.addListener(({ prompts }, area) => {
  if (area !== 'local' || !prompts) return;
  scheduleSync();
  const pinnedIds = items => Array.isArray(items) && items.filter(item => item?.pinned).map(item => [item.id, item.tags]);
  if (JSON.stringify(pinnedIds(prompts.oldValue)) !== JSON.stringify(pinnedIds(prompts.newValue))) {
    scheduleMenus();
  }
});

function decodeSnapshot(file) {
  try {
    if (!file.sha || file.type !== 'file' || file.encoding !== 'base64') throw new Error();
    const bytes = Uint8Array.from(atob(file.content), c => c.charCodeAt(0));
    const records = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!Array.isArray(records)) throw new Error();
    for (const item of records) {
      if (typeof item?.text !== 'string' || typeof item.pinned !== 'boolean') throw new Error();
      normalize(item);
    }
    return records;
  } catch {
    throw new Error('Invalid or oversized remote file. Nothing changed.');
  }
}

// Keep network requests off the local edit queue. Serialize snapshot writes.
let syncQueue = Promise.resolve();
function queueSync(config) {
  const task = syncQueue.then(() => syncSnapshot(config));
  syncQueue = task.catch(() => {});
  return task;
}

// Complete draft cleanup even if the popup closed while GitHub was responding.
async function clearSyncDraft(config) {
  if (!config || !api.storage.session) return;
  const { syncDraft } = await api.storage.session.get('syncDraft');
  if (syncDraft && (!config.enabled || syncDraft.id === config.draftId)) {
    await api.storage.session.remove('syncDraft');
  }
}

async function syncSnapshot(config) {
  if (!config) autoQueued = false;
  const { githubSync: saved } = await api.storage.local.get('githubSync');
  const pull = config?.pull;
  if (pull && (!saved || config.repo !== saved.repo)) throw new Error('Save the repository before pulling.');
  if (config && !pull && !config.enabled) {
    await api.storage.local.remove(['githubSync', 'syncStatus']);
    await clearSyncDraft(config);
    await api.alarms?.clear('retry-sync');
    return {};
  }
  if (!config && !saved) return {};
  const { repo, scope, token } = pull ? saved : config || saved;
  const match = /^(?:https:\/\/github\.com\/)?([a-z0-9-]+\/[a-z0-9_.-]+?)(?:\.git)?\/?$/i.exec(repo.trim());
  if (!match || /\/\.{1,2}$/.test(match[1]) || !['all', 'pinned', 'unpinned'].includes(scope)) {
    throw new Error('Enter a GitHub repository (owner/name).');
  }
  const name = match[1].toLowerCase();
  const previous = saved?.repo === name ? saved : null;
  const key = token.trim() || previous?.token;
  if (!key) throw new Error('Enter a token for this repository.');
  const settings = { repo: name, scope, token: key };
  const base = 'https://api.github.com/repos/' + name;
  const file = base + '/contents/easy-prompts-data/prompts.json';
  const request = async (url, options) => {
    try {
      return await fetch(url, {
        ...options, headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        redirect: 'error', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15000)
      });
    } catch {
      throw new Error('Cannot reach GitHub. Check access and retry.');
    }
  };
  const check = response => {
    if (!response.ok) throw new Error('GitHub ' + response.status + ' · Check repository, token and Contents permissions.');
  };
  try {
    if (!config) {
      await api.alarms?.create('retry-sync', { delayInMinutes: 5 });
      await api.storage.local.set({ syncStatus: 'Syncing…' });
    }
    const info = await request(base);
    check(info);
    if ((await info.json()).private !== true) throw new Error('Only private repositories are allowed.');
    const items = pull ? [] : (await run({ type: 'list' })).map(normalize)
      .filter(item => scope === 'all' || item.pinned === (scope === 'pinned'));
    let added;
    for (let attempt = 0; attempt < 3; attempt++) {
      const response = await request(file);
      let remote;
      let records = [];
      if (response.status !== 404 || pull) {
        check(response);
        remote = await response.json();
        records = decodeSnapshot(remote);
      }
      if (pull) {
        const result = records.length ? await run({ type: 'append', fromRemote: true, items: records }) : { added: 0 };
        return { added: result.added, updated: result.updated || 0 };
      }
      added = appendUnique(records, items);
      const starred = mergeFavorites(records, items);
      if (remote && !added && !starred) break;
      const bytes = new TextEncoder().encode(JSON.stringify(records.map(normalize), null, 2) + '\n');
      if (bytes.length > 1000000) throw new Error('Merged file exceeds 1 MB. No changes uploaded.');
      const content = btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
      const result = await request(file, {
        method: 'PUT',
        body: JSON.stringify({ message: 'Append Easy Prompt records', content, sha: remote?.sha })
      });
      if ([409, 422].includes(result.status) && attempt < 2) continue;
      check(result);
      break;
    }
    const syncStatus = added + ' synced · ' + new Date().toLocaleString();
    await api.storage.local.set({ githubSync: settings, syncStatus });
    await clearSyncDraft(config);
    await api.alarms?.clear('retry-sync');
    return { syncStatus };
  } catch (error) {
    if (!config) {
      const retryable = /Cannot reach|GitHub (5|429|409)/.test(error.message);
      if (!retryable) await api.alarms?.clear('retry-sync');
      await api.storage.local.set({ syncStatus: error.message + (retryable ? ' Retrying in 5 min.' : '') });
    }
    throw error;
  }
}

let syncTimer;
let autoQueued = false;
function scheduleSync() {
  if (syncTimer || autoQueued) return;
  syncTimer = setTimeout(() => {
    syncTimer = null;
    autoQueued = true;
    queueSync().catch(() => {});
  }, 900);
}
chrome.alarms?.onAlarm.addListener(alarm => {
  if (alarm.name === 'retry-sync') scheduleSync();
});
