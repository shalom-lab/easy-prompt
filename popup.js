const api = globalThis.browser ?? chrome;
const $ = selector => document.querySelector(selector);
const newPrompt = $('#new-prompt');
const newRemark = $('#new-remark');
const list = $('#prompt-list');
const search = $('#search-input');
const filter = $('#pin-filter');
const template = $('#prompt-template');
const noHover = matchMedia('(hover: none)');
const rowCache = new WeakMap();
let prompts = [];
let loadError;
let dragging;
let addedId;

function showToast(message, isError = false) {
  $('.toast')?.remove();
  const toast = document.createElement('div');
  toast.className = isError ? 'toast error' : 'toast';
  toast.setAttribute('role', isError ? 'alert' : 'status');
  toast.textContent = message;
  ($('dialog[open]') || document.body).append(toast);
  setTimeout(() => toast.remove(), 1900);
}

async function send(action) {
  const response = await api.runtime.sendMessage(action);
  if (response.error) throw new Error(response.error);
  return response;
}

async function save(button, action, onSuccess) {
  if (button.disabled) return;
  const dialog = button.closest('dialog');
  const controls = dialog ? dialog.querySelectorAll('button, input, textarea') : [button];
  for (const control of controls) control.disabled = true;
  try {
    const result = await send(action);
    onSuccess?.(result);
  } catch (error) {
    showToast(error.message, true);
  } finally {
    for (const control of controls) control.disabled = false;
  }
}

async function refresh() {
  try {
    prompts = await send({ type: 'list' });
    loadError = null;
  } catch (error) {
    prompts = [];
    loadError = error.message;
  }
  render();
}

api.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.prompts) refresh();
});

// Storage notifications and the save reply may arrive in either order.
function revealAdded() {
  if (!addedId) return;
  const item = prompts.find(p => p.id === addedId);
  if (!item) return;
  const row = rowCache.get(item);
  if (row === list.lastElementChild) list.scrollTop = list.scrollHeight;
  else if (row?.isConnected) row.scrollIntoView({ block: 'nearest' });
  else showToast('Saved to unpinned items');
  addedId = null;
}

function render() {
  dragging?.classList.remove('dragging');
  dragging = null;
  const query = search.value.trim().toLowerCase();
  const canDrag = !selection && !query && filter.value === 'all';
  const rows = [];
  const counts = { all: 0, pinned: 0, unpinned: 0 };
  visibleItems = [];
  for (const item of prompts) {
    if (query && !(item.text + ' ' + item.remark).toLowerCase().includes(query)) continue;
    const type = item.pinned ? 'pinned' : 'unpinned';
    counts.all++;
    counts[type]++;
    if (filter.value !== 'all' && filter.value !== type) continue;
    visibleItems.push(item);
    let row = rowCache.get(item);
    if (!row) {
      row = makeRow(item);
      rowCache.set(item, row);
    }
    if (row.getAttribute('draggable') !== String(canDrag)) row.draggable = canDrag;
    if (selection) row.querySelector('.row-check').checked = selection.has(item.id);
    rows.push(row);
  }
  for (const option of options) option.querySelector('small').textContent = counts[option.value];
  if (selection) {
    // A hidden prompt must never be deleted from a filtered list.
    selection = new Set(visibleItems.filter(item => selection.has(item.id)).map(item => item.id));
    updateSelection();
  }

  if (!rows.length) {
    const empty = document.createElement('li');
    empty.className = 'prompt-list-empty';
    empty.textContent = loadError || (prompts.length ? 'No matches' : 'No prompts yet');
    rows.push(empty);
  }
  if (list.childElementCount !== rows.length || rows.some((row, i) => list.children[i] !== row)) {
    list.replaceChildren(...rows);
  }
  revealAdded();
}

// Map the full label to one of 12 hues, independent of list order and pin state.
function remarkHue(label) {
  let hash = 0;
  for (const char of label.normalize()) {
    hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  }
  return (hash % 12) * 30 + 10;
}

function makeRow(item) {
  const row = template.content.firstElementChild.cloneNode(true);
  row.dataset.id = item.id;
  if (noHover.matches) row.classList.add('touch');
  row.querySelector('.row-check').setAttribute('aria-label', 'Select ' + item.text.slice(0, 100));
  row.classList.toggle('is-pinned', item.pinned);
  const text = row.querySelector('.prompt-text');
  text.textContent = item.text;
  const remark = row.querySelector('.prompt-remark');
  remark.textContent = item.remark.trim();
  remark.hidden = !remark.textContent;
  if (!remark.hidden) remark.style.setProperty('--remark-hue', remarkHue(remark.textContent));
  text.title = remark.hidden ? item.text : remark.textContent + '\n' + item.text;

  const pin = row.querySelector('.pin-btn');
  pin.title = item.pinned ? 'Pinned: click to unpin' : 'Notepad only — pin to enable insert';
  pin.setAttribute('aria-pressed', String(item.pinned));
  pin.onclick = () => save(pin, { type: 'pin', id: item.id }, () =>
    showToast(item.pinned ? 'Unpinned — notepad only' : 'Pinned — can insert into websites'));

  row.querySelector('.copy-btn').onclick = async () => {
    try {
      await navigator.clipboard.writeText(item.text);
      showToast('Copied to clipboard!');
    } catch {
      showToast('Could not copy to clipboard.', true);
    }
  };
  row.querySelector('.prompt-content').ondblclick = row.querySelector('.edit-btn').onclick = () => {
    if (!selection) edit(item);
  };
  row.querySelector('.delete-btn').onclick = () => confirmDelete([item]);
  return row;
}

function saveShortcut(event) {
  if (!event.isComposing && event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    if (!event.repeat) event.currentTarget.querySelector('.save, #add-btn').click();
  }
}

$('#composer-panel').onkeydown = $('#edit').onkeydown = saveShortcut;
$('#add-btn').onclick = () => {
  const text = newPrompt.value;
  const remark = newRemark.value;
  if (!text.trim()) return newPrompt.focus();
  save($('#add-btn'), { type: 'add', item: { text, remark: remark.trim() } }, ({ id }) => {
    if (newPrompt.value === text && newRemark.value === remark) {
      newPrompt.value = newRemark.value = '';
    }
    addedId = id;
    revealAdded();
  });
};

function edit(item) {
  const dialog = $('#edit');
  const text = dialog.querySelector('textarea');
  const remark = dialog.querySelector('input');
  const button = dialog.querySelector('.save');
  text.value = item.text;
  remark.value = item.remark;
  // Form controls normalize line endings. Preserve the original value of untouched fields.
  const initialText = text.value;
  const initialRemark = remark.value;
  button.onclick = () => {
    if (!text.value.trim()) return text.focus();
    const edited = {
      text: text.value === initialText ? item.text : text.value,
      remark: remark.value === initialRemark ? item.remark : remark.value.trim()
    };
    if (edited.text === item.text && edited.remark === item.remark) return dialog.close();
    save(button, { type: 'edit', id: item.id, item: edited }, () => dialog.close());
  };
  dialog.showModal();
}

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.onclose = () => dialog.querySelector('.toast')?.remove();
  dialog.querySelector('.cancel').onclick = () => dialog.close();
  dialog.oncancel = event => {
    if (dialog.querySelector(':disabled')) event.preventDefault();
  };
  dialog.onclick = event => {
    if (event.target === dialog && !dialog.querySelector(':disabled')) dialog.close();
  };
}

$('#composer-toggle').onclick = event => {
  const button = event.currentTarget;
  const collapsed = $('#composer-panel').toggleAttribute('hidden');
  button.setAttribute('aria-expanded', String(!collapsed));
  button.title = collapsed ? 'Show input' : 'Hide input';
  button.setAttribute('aria-label', button.title);
};
search.oninput = render;

const filterMenu = $('#filter-menu');
const options = [...filterMenu.querySelectorAll('button')];
const selectMode = $('#select-mode');
const selectAll = $('#select-all');
const clearSelection = $('#clear-selection');
const deleteSelected = $('#delete-selected');
let visibleItems = [];
let selection = null;

function closeFilter(restoreFocus = false) {
  filterMenu.hidden = true;
  filter.setAttribute('aria-expanded', 'false');
  if (restoreFocus) filter.focus();
}

function openFilter() {
  filterMenu.hidden = false;
  filter.setAttribute('aria-expanded', 'true');
  options.find(option => option.value === filter.value).focus();
}

filter.onclick = () => filterMenu.hidden ? openFilter() : closeFilter(true);
filter.onkeydown = event => {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    openFilter();
  }
};
for (const option of options) {
  option.onclick = () => {
    filter.value = option.value;
    filter.querySelector('span').textContent = option.querySelector('span').textContent;
    for (const item of options) item.setAttribute('aria-checked', String(item === option));
    closeFilter(true);
    render();
  };
}
filterMenu.onkeydown = event => {
  const index = options.indexOf(document.activeElement);
  const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: -1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  options.at(next % options.length).focus();
};
function dismissFilter(event) {
  if (!filterMenu.hidden && !event.target.closest('.filter')) closeFilter();
}
document.addEventListener('pointerdown', dismissFilter);
document.addEventListener('focusin', dismissFilter);

function setSelectionMode(active) {
  selection = active ? new Set() : null;
  selectMode.setAttribute('aria-pressed', String(active));
  selectMode.title = active ? 'Cancel selection (Esc)' : 'Select prompts';
  $('#selection-bar').hidden = !active;
  list.classList.toggle('selecting', active);
  render();
  selectMode.focus();
}

function updateSelection() {
  selectAll.disabled = visibleItems.length === 0;
  selectAll.checked = selection.size > 0 && selection.size === visibleItems.length;
  selectAll.indeterminate = selection.size > 0 && !selectAll.checked;
  const label = selectAll.checked ? 'Unselect all' : 'Select all';
  $('#select-label').textContent = label;
  selectAll.parentElement.title = label + ' visible prompts';
  clearSelection.hidden = !selectAll.indeterminate;
  $('#selection-count').textContent = selection.size + ' selected';
  deleteSelected.disabled = !selection.size;
}

selectMode.onclick = () => setSelectionMode(!selection);
$('#cancel-selection').onclick = () => setSelectionMode(false);
function selectVisible(checked) {
  selection = new Set(checked ? visibleItems.map(item => item.id) : []);
  for (const item of visibleItems) rowCache.get(item).querySelector('.row-check').checked = checked;
  updateSelection();
}

selectAll.onchange = () => selectVisible(selectAll.checked);
clearSelection.onclick = () => {
  selectAll.focus();
  selectVisible(false);
};
list.onchange = event => {
  if (!selection || !event.target.matches('.row-check')) return;
  const id = event.target.closest('li').dataset.id;
  if (event.target.checked) selection.add(id);
  else selection.delete(id);
  updateSelection();
};
list.onclick = event => {
  if (!selection || event.target.matches('.row-check')) return;
  const checkbox = event.target.closest('.prompt-item')?.querySelector('.row-check');
  if (checkbox) {
    checkbox.focus({ preventScroll: true });
    checkbox.click();
  }
};

function confirmDelete(items) {
  if (!items.length) return;
  const ids = items.map(item => item.id);
  const dialog = $('#delete');
  const button = dialog.querySelector('.confirm-delete');
  $('#delete-title').textContent = items.length === 1 ? 'Delete this prompt?' : 'Delete ' + items.length + ' prompts?';
  const preview = items.slice(0, 3).map(item => {
    const line = document.createElement('div');
    line.textContent = item.text;
    return line;
  });
  $('#delete-preview').replaceChildren(...preview);
  if (items.length > 3) $('#delete-preview').append('+' + (items.length - 3) + ' more');
  button.onclick = () => save(button, { type: 'delete', ids }, () => {
    dialog.close();
    if (selection) setSelectionMode(false);
    showToast(items.length === 1 ? 'Prompt deleted' : items.length + ' prompts deleted');
  });
  dialog.showModal();
}

deleteSelected.onclick = () => confirmDelete(visibleItems.filter(item => selection.has(item.id)));
document.addEventListener('keydown', event => {
  if (event.isComposing || event.defaultPrevented) return;
  if ($('dialog[open]')) {
    if ($('#delete').open && event.key === 'Enter' && (event.repeat || event.ctrlKey || event.metaKey || event.altKey)) event.preventDefault();
    return;
  }
  if (!filterMenu.hidden) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeFilter(true);
    }
    return;
  }
  if (event.target.matches('textarea, input:not([type="checkbox"]), [contenteditable]')) return;
  if (event.key === 'Escape' && selection) {
    event.preventDefault();
    setSelectionMode(false);
  }
  if (selection && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
    event.preventDefault();
    selectVisible(true);
  }
  if (event.key !== 'Delete' || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  const row = event.target.closest('.prompt-item');
  if (selection?.size) {
    event.preventDefault();
    deleteSelected.click();
  } else if (!selection && row) {
    event.preventDefault();
    confirmDelete(visibleItems.filter(item => item.id === row.dataset.id));
  }
});

$('#import-btn').onclick = () => $('#import-file').click();
$('#import-file').onchange = async event => {
  const [file] = event.target.files;
  if (!file) return;
  event.target.value = '';
  try {
    const items = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
    if (!Array.isArray(items) || !items.length) throw new Error();
    const dialog = $('#import');
    const ids = loadError ? null : prompts.map(item => item.id);
    for (const type of ['append', 'replace']) {
      const button = dialog.querySelector('.import-' + type + '-btn');
      button.onclick = () => save(button, { type, items, ids }, ({ added }) => {
        dialog.close();
        if (type === 'replace') showToast('Prompts replaced');
        else showToast(added ? 'Added ' + added + ' of ' + items.length : 'All prompts already saved');
      });
    }
    dialog.showModal();
  } catch {
    showToast('Choose a readable JSON file with a non-empty array of prompts.', true);
  }
};

$('#export-btn').onclick = async () => {
  try {
    const items = loadError
      ? (await api.storage.local.get('prompts')).prompts
      : (await send({ type: 'list' })).map(({ text, remark, pinned }) => ({ text, remark, pinned }));
    if (items === undefined) throw new Error('No saved data to export.');
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'easy-prompts-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } catch (error) {
    showToast(error.message, true);
  }
};

// Preview the move locally. Escape or dropping outside the list cancels it.
list.ondragstart = event => {
  const row = event.target.closest('.prompt-item[draggable="true"]');
  if (!row) return;
  dragging = row;
  row.classList.add('dragging');
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', '');
};
list.ondragover = event => {
  if (!dragging) return;
  event.preventDefault();
  const row = event.target.closest('.prompt-item');
  if (row === dragging) return;
  if (!row) {
    const next = Array.from(list.children).find(child => child.getBoundingClientRect().top > event.clientY);
    list.insertBefore(dragging, next ?? null);
    return;
  }
  const rect = row.getBoundingClientRect();
  list.insertBefore(dragging, event.clientY < rect.top + rect.height / 2 ? row : row.nextSibling);
};
list.ondrop = async event => {
  if (!dragging) return;
  event.preventDefault();
  const id = dragging.dataset.id;
  const target = prompts[Array.from(list.children).indexOf(dragging)].id;
  dragging.classList.remove('dragging');
  dragging = null;
  if (id === target) return;
  try {
    await send({ type: 'move', id, target });
  } catch (error) {
    render();
    showToast(error.message, true);
  }
};
list.ondragend = () => {
  if (dragging) render();
};

const settings = $('#settings');
const access = $('#site-access');
const retry = $('#permission-retry');
const permissionStatus = $('#permission-state-text');
const allSites = { origins: ['<all_urls>'] };
let updatingAccess = false;

$('#settings-btn').onclick = () => {
  settings.showModal();
  updateAccess();
};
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
  if (settings.open) updateAccess();
}

api.permissions.onAdded.addListener(syncAccess);
api.permissions.onRemoved.addListener(syncAccess);

refresh();
