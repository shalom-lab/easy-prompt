const settings = $('#settings');
const access = $('#site-access');
const retry = $('#permission-retry');
const permissionStatus = $('#permission-state-text');
const allSites = { origins: ['<all_urls>'] };
let updatingAccess = false;

retry.onclick = () => updateAccess();
access.onclick = () => updateAccess(access.getAttribute('aria-checked') !== 'true');

async function updateAccess(enable) {
  if (updatingAccess) return;
  updatingAccess = true;
  access.setAttribute('aria-disabled', 'true');
  retry.setAttribute('aria-disabled', 'true');
  permissionStatus.className = '';
  permissionStatus.textContent = enable === undefined ? 'Checking access…' : 'Updating access…';
  let changeError = enable ? 'Could not turn on access. It is still off.' : 'Could not turn off access. It is still on.';
  try {
    if (enable === true && !await api.permissions.request(allSites)) {
      changeError = 'Request declined. Access is off.';
    }
    if (enable === false) await api.permissions.remove(allSites);
  } catch {
    // Read back the actual permission before reporting a failed change.
  }

  try {
    const granted = await api.permissions.contains(allSites);
    access.setAttribute('aria-checked', String(granted));
    access.setAttribute('aria-disabled', 'false');
    access.hidden = false;
    if (document.activeElement === retry) access.focus();
    retry.hidden = true;
    if (enable !== undefined && granted !== enable) {
      permissionStatus.className = 'error';
      permissionStatus.textContent = changeError;
    } else {
      permissionStatus.className = granted ? 'granted' : '';
      permissionStatus.textContent = granted ? 'Access is on' : 'Access is off';
    }
  } catch {
    retry.hidden = false;
    if (document.activeElement === access) retry.focus();
    access.hidden = true;
    permissionStatus.className = 'error';
    permissionStatus.textContent = 'Could not check access. Try again.';
  } finally {
    retry.removeAttribute('aria-disabled');
    updatingAccess = false;
  }
}

function syncAccess() {
  if (!settings.hidden) updateAccess();
}

api.permissions.onAdded.addListener(syncAccess);
api.permissions.onRemoved.addListener(syncAccess);

const form = $('#sync-form');
const toggle = $('#sync-enabled');
const fields = $('#sync-fields');
const statusText = $('#sync-status');
const repo = $('#sync-repo');
const token = $('#sync-token');
const scope = $('#sync-scope');
const pullButton = $('#sync-pull');
let configured = false;
let savedRepo;
const repoLink = $('#repo-link');
let draftId;

function updateRepository() {
  const match = /^(?:https:\/\/github\.com\/)?([a-z0-9-]+\/[a-z0-9_.-]+?)(?:\.git)?\/?$/i.exec(repo.value.trim());
  const name = match && !/\/\.{1,2}$/.test(match[1]) ? match[1] : '';
  repoLink.hidden = !name;
  if (name) repoLink.href = 'https://github.com/' + name;
  else repoLink.removeAttribute('href');
  const reuse = configured && name.toLowerCase() === savedRepo;
  pullButton.disabled = !reuse;
  token.required = !reuse;
  token.placeholder = reuse ? 'Leave blank to keep saved token' : 'Fine-grained personal access token';
}

// Popup teardown can happen before blur or a debounce timer fires.
function storeDraft() {
  updateRepository();
  draftId = crypto.randomUUID();
  statusText.textContent = 'Unsaved · Draft kept for this session';
  statusText.className = '';
  const syncDraft = { id: draftId, repo: repo.value, token: token.value, scope: scope.value };
  if (!api.storage.session) {
    statusText.textContent = 'Unsaved · Save before leaving.';
    return;
  }
  api.storage.session.set({ syncDraft }).catch(() => {
    if (draftId === syncDraft.id) statusText.textContent = 'Could not keep draft. Save before leaving.';
  });
}
repo.oninput = token.oninput = scope.onchange = storeDraft;
pullButton.onclick = () => saveSettings(true, true);

function renderSync(on, message) {
  toggle.setAttribute('aria-checked', String(on));
  fields.hidden = fields.disabled = !on;
  statusText.textContent = message;
  statusText.className = '';
}

async function loadSyncSettings() {
  toggle.disabled = fields.disabled = true;
  const [{ githubSync, syncStatus }, { syncDraft }] = await Promise.all([
    api.storage.local.get(['githubSync', 'syncStatus']),
    api.storage.session?.get('syncDraft').catch(() => ({})) ?? {}
  ]);
  configured = !!githubSync;
  savedRepo = githubSync?.repo || '';
  draftId = syncDraft?.id;
  repo.value = syncDraft?.repo ?? savedRepo;
  token.value = syncDraft?.token || '';
  scope.value = syncDraft?.scope || githubSync?.scope || 'pinned';
  pullButton.hidden = !configured;
  updateRepository();
  renderSync(configured || !!syncDraft, syncDraft ? 'Unsaved · Draft kept for this session' : syncStatus || 'Off · Local only');
  toggle.disabled = false;
}

toggle.onclick = () => {
  if (configured) return saveSettings(false);
  token.value = '';
  if (fields.hidden) {
    renderSync(true, 'Save to start syncing.');
    repo.focus();
  } else {
    draftId = undefined;
    repo.value = '';
    scope.value = 'pinned';
    updateRepository();
    api.storage.session?.remove('syncDraft');
    renderSync(false, 'Off · Local only');
  }
};

async function saveSettings(enabled, pull = false) {
  const config = { type: 'sync', enabled, pull, draftId, repo: pull ? savedRepo : repo.value, scope: scope.value, token: pull ? '' : token.value };
  toggle.disabled = fields.disabled = true;
  statusText.className = '';
  statusText.textContent = pull ? 'Pulling…' : enabled ? 'Syncing…' : 'Turning off…';
  try {
    if (enabled && !await api.permissions.request({ origins: ['https://api.github.com/*'] })) {
      throw new Error('GitHub access required.');
    }
    const response = await api.runtime.sendMessage(config);
    if (response.error) throw new Error(response.error);
    if (pull) statusText.textContent = response.added + ' added locally · ' + response.updated + ' updated';
    else await loadSyncSettings();
  } catch (error) {
    statusText.className = 'error';
    statusText.textContent = 'Settings unchanged. ' + error.message;
  } finally {
    toggle.disabled = false;
    fields.disabled = fields.hidden;
  }
}

form.onsubmit = event => {
  event.preventDefault();
  saveSettings(true);
};
api.storage.onChanged.addListener(({ syncStatus }, area) => {
  if (area === 'local' && syncStatus && !toggle.disabled && configured && !draftId) {
    statusText.className = '';
    statusText.textContent = syncStatus.newValue || 'Off · Local only';
  }
});

$('#settings-btn').onclick = () => {
  $('#app').hidden = true;
  settings.hidden = false;
  $('#settings-back').focus();
  updateAccess();
  showInsertShortcut();
  if (!fields.disabled || fields.hidden) loadSyncSettings();
};
$('#settings-back').onclick = () => {
  settings.hidden = true;
  $('#app').hidden = false;
  token.value = '';
  $('#settings-btn').focus();
};

const marketLink = $('.btn-market');
const defaultMarket = marketLink.href;
const marketUrl = $('#market-url');
const marketStatus = $('#market-status');

function validMarketUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* Incomplete URL. */ }
  return '';
}

function showMarketError(message = '') {
  marketStatus.textContent = message;
  marketStatus.className = 'error';
  marketStatus.hidden = !message;
  marketUrl.setAttribute('aria-invalid', String(!!message));
}

// Keep this navigation preference local to the popup, separate from sync credentials.
try {
  marketLink.href = validMarketUrl(localStorage.getItem('marketUrl')) || defaultMarket;
} catch { /* Keep the built-in link if storage is unavailable. */ }
marketUrl.value = marketLink.href;

function saveMarketUrl() {
  const url = validMarketUrl(marketUrl.value.trim());
  if (!url) return showMarketError('Enter an HTTPS URL without a username or password.');
  try {
    if (url === defaultMarket) localStorage.removeItem('marketUrl');
    else localStorage.setItem('marketUrl', url);
    marketLink.href = marketUrl.value = url;
    showMarketError();
  } catch {
    showMarketError('Could not save the URL.');
  }
}
marketUrl.oninput = () => showMarketError();
marketUrl.onchange = saveMarketUrl;
marketUrl.onkeydown = event => {
  if (event.key === 'Enter' && !event.isComposing) marketUrl.blur();
};
window.addEventListener('pagehide', () => {
  if (marketUrl.value !== marketLink.href) saveMarketUrl();
});
$('#market-reset').onclick = () => {
  marketUrl.value = defaultMarket;
  saveMarketUrl();
};

const categoryField = $('#category-options');
const uncategorized = '未分类';
function categoryNames(lines) {
  return [...new Set([uncategorized, ...lines.map(line => line.trim()).filter(Boolean)])];
}

const categoriesReady = api.storage.local.get('categories').then(({ categories = [] }) => {
  categoryField.value = categoryNames(categories).join('\n');
  categoryField.disabled = false;
}).catch(() => showToast('Could not load categories.', true));

const editShortcut = $('#edit-shortcut');
async function showInsertShortcut() {
  const label = $('#insert-shortcut');
  try {
    const commands = await api.commands.getAll();
    const command = commands.find(item => item.name === 'search-prompts');
    label.textContent = command?.shortcut || 'Not assigned';
    editShortcut.classList.toggle('unassigned', !command?.shortcut);
  } catch {
    label.textContent = 'Set shortcut';
    editShortcut.classList.remove('unassigned');
  }
  editShortcut.setAttribute('aria-label', 'Change search and insert shortcut, ' + label.textContent);
  editShortcut.closest('.setting-row').hidden = false;
}

editShortcut.onclick = async () => {
  // Open the browser's own editor so users can see other extensions' assignments.
  try {
    if (api.commands.openShortcutSettings) {
      await api.commands.openShortcutSettings();
    } else {
      const scheme = navigator.userAgent.includes('Edg/') ? 'edge' : 'chrome';
      await api.tabs.create({ url: scheme + '://extensions/shortcuts' });
    }
  } catch {
    showToast('Open your browser’s extension shortcuts to change this key.', true);
  }
};

window.addEventListener('focus', () => {
  if (!settings.hidden) showInsertShortcut();
});

function menuSwitch(button, key, initial) {
  button.setAttribute('aria-checked', String(initial));
  button.disabled = false;
  button.onclick = async () => {
    const enabled = button.getAttribute('aria-checked') !== 'true';
    button.disabled = true;
    try {
      await api.storage.local.set({ [key]: enabled });
      button.setAttribute('aria-checked', String(enabled));
    } catch {
      showToast('Could not save the menu setting.', true);
    } finally {
      button.disabled = false;
    }
  };
}

api.storage.local.get(['groupInsertByCategory', 'showRecentPrompts']).then(settings => {
  menuSwitch($('#group-insert'), 'groupInsertByCategory', settings.groupInsertByCategory === true);
  menuSwitch($('#recent-insert'), 'showRecentPrompts', settings.showRecentPrompts !== false);
}).catch(() => showToast('Could not load menu settings.', true));

// A library tab may stay open while the popup changes the same settings.
api.storage.onChanged.addListener(({ categories, groupInsertByCategory, showRecentPrompts }, area) => {
  if (area !== 'local') return;
  if (categories && document.activeElement !== categoryField) {
    categoryField.value = categoryNames(categories.newValue || []).join('\n');
  }
  if (groupInsertByCategory) $('#group-insert').setAttribute('aria-checked', String(groupInsertByCategory.newValue === true));
  if (showRecentPrompts) $('#recent-insert').setAttribute('aria-checked', String(showRecentPrompts.newValue !== false));
});

window.addEventListener('storage', event => {
  if (event.key !== 'marketUrl') return;
  marketLink.href = validMarketUrl(event.newValue) || defaultMarket;
  if (document.activeElement !== marketUrl) marketUrl.value = marketLink.href;
});

categoryField.oninput = () => {
  const categories = categoryNames(categoryField.value.split('\n'));
  api.storage.local.set({ categories }).catch(() => showToast('Could not save categories.', true));
};
categoryField.onblur = () => {
  categoryField.value = categoryNames(categoryField.value.split('\n')).join('\n');
};

async function populateCategories(select, current) {
  await categoriesReady;
  const names = categoryNames([...categoryField.value.split('\n'), current]);
  select.replaceChildren(...names.map(name => new Option(name, name === uncategorized ? '' : name)));
  select.value = current === uncategorized ? '' : current;
}
