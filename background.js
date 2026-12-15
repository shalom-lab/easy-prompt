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
    remark: '',
    pinned: true
  },
  {
    text: 'Begin with a bowl and end with a rope. Unleash your imagination to craft an epic historical tale.',
    remark: '',
    pinned: true
  }
];

function normalize(item) {
  if (typeof item === 'string') item = { text: item };
  const { text, remark = '', pinned = true } = item ?? {};
  if (typeof text !== 'string' || !text.trim() ||
      typeof remark !== 'string' || typeof pinned !== 'boolean') {
    throw new Error('Invalid prompt. Check the text, remark and pinned fields.');
  }
  return { text, remark, pinned };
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
      if (action.type === 'edit') prompts[index] = newItem({ ...action.item, pinned: item.pinned });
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
      const key = p => JSON.stringify([p.text, p.remark, p.pinned]);
      const keys = new Set(prompts.map(key));
      for (const item of imported) {
        const value = key(item);
        if (keys.has(value)) continue;
        prompts.push(item);
        keys.add(value);
      }
      result.added = prompts.length - raw.length;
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
  run(action).then(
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
chrome.runtime.onStartup.addListener(bootstrap);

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
  const titles = pinned.map(item => menuTitle(item.remark.trim() || item.text));
  const seen = new Set();
  const duplicates = new Set();
  for (const title of titles) {
    if (seen.has(title)) duplicates.add(title);
    seen.add(title);
  }
  for (const [i, item] of pinned.entries()) {
    const label = titles[i];
    const prefix = item.remark.trim() ? label + ' · ' : '';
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
  const pinnedIds = items => Array.isArray(items) && items.filter(item => item?.pinned).map(item => item.id);
  if (JSON.stringify(pinnedIds(prompts.oldValue)) !== JSON.stringify(pinnedIds(prompts.newValue))) {
    scheduleMenus();
  }
});
