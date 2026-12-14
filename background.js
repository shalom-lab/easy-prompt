function normalizePrompt(item) {
  if (typeof item === 'string') {
    return { text: item, remark: '', pinned: true };
  }
  if (item && typeof item === 'object') {
    return {
      text: typeof item.text === 'string' ? item.text : String(item.text || ''),
      remark: typeof item.remark === 'string' ? item.remark : '',
      pinned: typeof item.pinned === 'boolean' ? item.pinned : true
    };
  }
  return { text: '', remark: '', pinned: false };
}

function getPromptText(item) {
  return normalizePrompt(item).text;
}

function isPinnedPrompt(item) {
  return normalizePrompt(item).pinned === true;
}

function getPromptMenuTitle(item) {
  const prompt = normalizePrompt(item);
  const label = prompt.remark || prompt.text;
  return label.length > 30 ? label.substring(0, 27) + '...' : label;
}

function notify(message) {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icons/icon48.png',
    title: 'Easy Prompt',
    message
  });
}

function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

const debouncedCreateContextMenus = debounce(createContextMenus, 100);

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

function migrateLegacyHostPermissions() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['migratedHostsV1'], (result) => {
      if (result.migratedHostsV1) {
        resolve();
        return;
      }
      chrome.permissions.remove({ origins: LEGACY_HOST_ORIGINS }, () => {
        chrome.storage.local.set({ migratedHostsV1: true }, resolve);
      });
    });
  });
}

function promptsNeedNormalize(raw) {
  return raw.some((item) => {
    if (typeof item === 'string') return true;
    if (!item || typeof item !== 'object') return true;
    if (typeof item.text !== 'string') return true;
    if (typeof item.remark !== 'string') return true;
    if (typeof item.pinned !== 'boolean') return true;
    return false;
  });
}

function ensureNormalizedPrompts() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['prompts'], (result) => {
      const raw = result.prompts || [];
      const normalized = raw.map(normalizePrompt).filter((p) => p.text);
      if (promptsNeedNormalize(raw) || normalized.length !== raw.length) {
        chrome.storage.local.set({ prompts: normalized }, () => resolve(normalized));
      } else {
        resolve(normalized);
      }
    });
  });
}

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

async function bootstrap() {
  await migrateLegacyHostPermissions();

  const result = await new Promise((resolve) => {
    chrome.storage.local.get(['prompts'], resolve);
  });

  if (!result.prompts) {
    await new Promise((resolve) => {
      chrome.storage.local.set({ prompts: DEFAULT_PROMPTS }, resolve);
    });
  } else {
    await ensureNormalizedPrompts();
  }

  await createContextMenus();
}

chrome.runtime.onInstalled.addListener(() => {
  bootstrap();
});

chrome.runtime.onStartup.addListener(() => {
  bootstrap();
});

function isInjectableTab(tab) {
  if (!tab || !tab.id || !tab.url) return false;
  return !tab.url.startsWith('chrome://') &&
    !tab.url.startsWith('chrome-extension://') &&
    !tab.url.startsWith('edge://') &&
    !tab.url.startsWith('about:');
}

function insertTextIntoActiveElement(text) {
  const activeElement = document.activeElement;
  if (!activeElement) return false;

  const isEditable = activeElement.isContentEditable ||
    activeElement.tagName === 'INPUT' ||
    activeElement.tagName === 'TEXTAREA';
  if (!isEditable) return false;

  activeElement.focus();

  if (activeElement.isContentEditable) {
    const inserted = document.execCommand('insertText', false, text);
    if (!inserted) {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        range.deleteContents();
        const node = document.createTextNode(text);
        range.insertNode(node);
        range.setStartAfter(node);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
      } else {
        activeElement.textContent = (activeElement.textContent || '') + text;
      }
    }
    activeElement.dispatchEvent(new InputEvent('input', {
      bubbles: true,
      cancelable: true,
      inputType: 'insertText',
      data: text
    }));
    activeElement.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  const start = activeElement.selectionStart ?? activeElement.value.length;
  const end = activeElement.selectionEnd ?? activeElement.value.length;
  const value = activeElement.value || '';
  activeElement.value = value.slice(0, start) + text + value.slice(end);
  const caret = start + text.length;
  try {
    activeElement.selectionStart = activeElement.selectionEnd = caret;
  } catch (_) {
    // some inputs disallow selection
  }
  activeElement.dispatchEvent(new Event('input', { bubbles: true }));
  activeElement.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  try {
    if (info.menuItemId === 'savePrompt') {
      const selectedText = info.selectionText;
      if (!selectedText) return;
      chrome.storage.local.get(['prompts'], (result) => {
        const prompts = (result.prompts || []).map(normalizePrompt);
        prompts.push({ text: selectedText, remark: '', pinned: false });
        chrome.storage.local.set({ prompts }, () => {
          notify('Saved as notepad (pin to enable insert)');
        });
      });
      return;
    }

    if (!info.menuItemId.startsWith('insert_prompt_')) return;

    const index = parseInt(info.menuItemId.replace('insert_prompt_', ''), 10);
    chrome.storage.local.get(['prompts'], (result) => {
      const prompts = result.prompts || [];
      const item = normalizePrompt(prompts[index]);
      if (!item.pinned) {
        notify('Pin this item first to insert into websites');
        return;
      }
      if (!item.text) return;
      if (!isInjectableTab(tab)) {
        notify('Cannot insert text in this page');
        return;
      }

      chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: insertTextIntoActiveElement,
        args: [item.text]
      }).then((results) => {
        if (!results || !results[0] || results[0].result !== true) {
          notify('Focus an input box, then try Insert Prompt again');
        }
      }).catch((error) => {
        console.error('Failed to execute script:', error);
        notify('Cannot insert text in this page');
      });
    });
  } catch (error) {
    console.error('Error in context menu click handler:', error);
  }
});

chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local' && changes.prompts) {
    debouncedCreateContextMenus();
  }
});

async function createContextMenus() {
  try {
    await new Promise((resolve) => {
      chrome.contextMenus.removeAll(() => resolve());
    });

    const result = await new Promise((resolve) => {
      chrome.storage.local.get(['prompts'], resolve);
    });
    const prompts = result.prompts || [];

    const createMenu = (options) => new Promise((resolve) => {
      chrome.contextMenus.create(options, resolve);
    });

    await createMenu({
      id: 'savePrompt',
      title: 'Save to Easy Prompt',
      contexts: ['selection']
    });

    const pinnedIndexes = [];
    for (let i = 0; i < prompts.length; i++) {
      if (isPinnedPrompt(prompts[i]) && getPromptText(prompts[i])) {
        pinnedIndexes.push(i);
      }
    }

    if (pinnedIndexes.length > 0) {
      await createMenu({
        id: 'insertPromptParent',
        title: 'Insert Prompt',
        contexts: ['editable']
      });

      for (const i of pinnedIndexes) {
        await createMenu({
          id: `insert_prompt_${i}`,
          parentId: 'insertPromptParent',
          title: getPromptMenuTitle(prompts[i]),
          contexts: ['editable']
        });
      }
    }
  } catch (error) {
    console.error('Error creating context menus:', error);
  }
}

chrome.permissions.onAdded.addListener((permissions) => {
  console.log('Permissions added:', permissions);
});

chrome.permissions.onRemoved.addListener((permissions) => {
  console.log('Permissions removed:', permissions);
});

// Service worker wake: keep menus in sync without rebuilding on every tab switch
bootstrap();
