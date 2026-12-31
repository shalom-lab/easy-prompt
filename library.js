const grid = $('#cards');
const search = $('#search');
const editor = $('#editor');
const bodyField = $('#body');
const categoryField = $('#category');
const tags = tagEditor($('#tags'));
const star = $('#editor-star');
const uncategorized = '未分类';
let prompts = [];
let categories = [];
let visible = [];
let scope = 'all';
let category = null;
let favorites = false;
let selected = null;
let draft = null;
let saving = false;
let loadError;
let moving;
let revision = 0;

function showToast(message, error = false) {
  const target = $('dialog[open]:not(#editor)') || (editor.open ? $('#editor-messages') : $('#messages'));
  if (target.lastElementChild?.classList.contains('toast') && target.lastElementChild.textContent === message) return;
  const toast = document.createElement('div');
  toast.className = error ? 'toast error' : 'toast';
  toast.setAttribute('role', error ? 'alert' : 'status');
  toast.textContent = message;
  target.append(toast);
  setTimeout(() => toast.remove(), error ? 4500 : 2200);
}

// Reuse the extension's packaged settings and confirmations, without loading the popup controller.
async function startLibrary() {
  const html = await (await fetch('popup.html')).text();
  const popup = new DOMParser().parseFromString(html, 'text/html');
  $('#github').append(popup.querySelector('#repo-link svg').cloneNode(true));
  for (const selector of ['.btn-market', '#import-btn', '#export-btn', '#settings-btn']) {
    const tool = popup.querySelector(selector);
    tool.classList.add('icon');
    $('#tools').append(tool);
  }
  for (const selector of ['#settings', '#import', '#delete']) document.body.append(popup.querySelector(selector));
  setupDialogs('dialog:not(#editor)');
  setupBackups(() => loadError);
  await import('./settings.js');
  $('#manage').onclick = () => {
    $('#settings-btn').click();
    $('#category-options').focus();
  };
  api.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.prompts) refresh();
    if (changes.categories || changes.githubSync) loadPreferences();
  });
  await Promise.all([loadPreferences(), refresh()]);
}

async function loadPreferences() {
  const data = await api.storage.local.get(['categories', 'githubSync']);
  categories = (data.categories || []).filter(name => name && name !== uncategorized);
  const link = $('#github');
  const repo = data.githubSync?.repo;
  link.hidden = !repo || !/^[a-z0-9-]+\/[a-z0-9_.-]+$/i.test(repo) || /\/\.{1,2}$/.test(repo);
  if (link.hidden) link.removeAttribute('href');
  else link.href = 'https://github.com/' + repo;
  if (draft) categoryOptions(categoryField.value);
  render();
}

async function refresh() {
  const version = ++revision;
  try {
    const items = await send({ type: 'list' });
    if (version !== revision) return;
    prompts = items;
    loadError = null;
  } catch (error) {
    if (version !== revision) return;
    loadError = error.message;
    prompts = [];
  }
  render();
  if (!saving && draft?.item.id) checkDraft();
}

const categoryOf = item => item.category || uncategorized;
function categoryNames() {
  return [...new Set([...categories, ...prompts.map(categoryOf), uncategorized])];
}

function color(element, name) {
  const hue = name === uncategorized ? 214 : tagHue(name);
  element.style.setProperty('--hue', hue);
  element.classList.toggle('neutral', name === uncategorized);
}

function categoryOptions(value) {
  const names = new Set(['', ...categoryNames().filter(name => name !== uncategorized), value]);
  categoryField.replaceChildren(...Array.from(names, name => new Option(name || uncategorized, name)));
  categoryField.value = value;
}

function setCategory(value) {
  category = value === category ? null : value;
  render(true);
}

function renderCategories(items) {
  const counts = new Map();
  for (const item of items) counts.set(categoryOf(item), (counts.get(categoryOf(item)) || 0) + 1);
  const buttons = categoryNames().map(name => {
    const button = document.createElement('button');
    button.setAttribute('aria-pressed', String(name === category));
    const label = document.createElement('span');
    label.textContent = button.title = name;
    const count = document.createElement('small');
    count.textContent = counts.get(name) || 0;
    color(button, name);
    button.append(document.createElement('i'), label, count);
    button.onclick = () => setCategory(name);
    return button;
  });
  $('#categories').replaceChildren(...buttons);
}

function resetFilters() {
  search.value = '';
  scope = 'all';
  favorites = false;
  category = null;
  render(true);
}

for (const button of document.querySelectorAll('[data-scope]')) {
  button.onclick = () => {
    if (button.dataset.scope === 'all') return resetFilters();
    scope = button.dataset.scope === scope ? 'all' : button.dataset.scope;
    render(true);
  };
}
$('#favorites').onclick = () => {
  favorites = !favorites;
  render(true);
};
search.oninput = () => render(true);

function render(resetScroll = false) {
  const query = search.value.trim().toLowerCase();
  const matches = query ? prompts.filter(item =>
    [item.text, categoryOf(item), ...item.tags].join(' ').toLowerCase().includes(query)) : prompts;
  if (category && !categoryNames().includes(category)) category = null;
  const inCategory = item => !category || categoryOf(item) === category;
  const inScope = item => scope === 'all' || item.pinned === (scope === 'pinned');
  const inFavorites = item => !favorites || item.favorite;
  const filtered = matches.filter(item => inScope(item) && inFavorites(item));
  visible = filtered.filter(inCategory);
  const all = !favorites && scope === 'all' && !category && !query;
  for (const button of document.querySelectorAll('[data-scope]')) {
    const type = button.dataset.scope;
    button.setAttribute('aria-pressed', String(type === 'all' ? all : scope === type));
    button.querySelector('small').textContent = type === 'all' ? prompts.length :
      matches.filter(item => inCategory(item) && inFavorites(item) && item.pinned === (type === 'pinned')).length;
  }
  $('#favorites').setAttribute('aria-pressed', String(favorites));
  $('#favorites small').textContent = matches.filter(item => item.favorite && inScope(item) && inCategory(item)).length;
  renderCategories(filtered);
  const title = [category, favorites && 'Favorites', scope === 'pinned' && 'Pinned', scope === 'unpinned' && 'Unpinned']
    .filter(Boolean).join(' · ') || (query ? 'Search results' : 'All prompts');
  $('#heading').title = $('#heading').textContent = title;
  $('#total').textContent = visible.length;
  $('#new').hidden = $('#select').hidden = !!selected;
  $('#select').disabled = !visible.length;
  $('#selection').hidden = !selected;
  grid.classList.toggle('selecting', !!selected);
  if (selected) selected = new Set(visible.filter(item => selected.has(item.id)).map(item => item.id));
  grid.replaceChildren(...visible.map(item => card(item, all && !selected && prompts.length > 1)));
  if (selected) updateSelection();
  if (resetScroll) $('#scroll').scrollTop = 0;
  $('#empty').hidden = !!visible.length;
  if (!visible.length) {
    $('#empty p').textContent = loadError || (prompts.length ? 'No prompts match these filters.' : 'Your library is empty.');
    const action = $('#empty button');
    action.textContent = loadError ? 'Retry' : prompts.length ? 'Clear filters' : 'New prompt';
    action.onclick = loadError ? refresh : prompts.length ? resetFilters : () => { selected = null; openEditor(); };
  }
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast('Copied to clipboard');
  } catch {
    showToast('Could not copy this prompt.', true);
  }
}

function card(item, draggable) {
  const node = $('#card').content.firstElementChild.cloneNode(true);
  const find = selector => node.querySelector(selector);
  node.dataset.id = item.id;
  const name = categoryOf(item);
  color(node, name);
  find('.category span').textContent = name;
  find('.category').title = 'Filter by ' + name;
  find('.category').onclick = () => setCategory(name);
  const preview = find('.preview');
  preview.querySelector('span').textContent = item.text;
  preview.title = 'Open prompt';
  const favorite = find('.star');
  showFavorite(favorite, item.favorite);
  favorite.onclick = () => changeItem(favorite, item, { type: 'edit', item: { favorite: !item.favorite } });
  const pin = find('.pin');
  pin.setAttribute('aria-pressed', String(item.pinned));
  pin.title = item.pinned ? 'Unpin' : 'Pin for insertion';
  pin.onclick = () => changeItem(pin, item, { type: 'pin' });
  for (const tag of item.tags.slice(0, 3)) {
    const button = document.createElement('button');
    button.textContent = tag;
    button.title = 'Search for ' + tag;
    button.onclick = () => { search.value = tag; render(true); };
    find('.tags').append(button);
  }
  if (item.tags.length > 3) find('.tags').append('+' + (item.tags.length - 3));
  find('.grip').hidden = !draggable;
  find('.copy').onclick = () => copy(item.text);
  find('.trash').onclick = () => remove([item]);
  node.onclick = event => {
    if (!selected && (!event.target.closest('button') || event.target.closest('.preview, .edit'))) openEditor(item);
  };
  if (selected) {
    for (const button of node.querySelectorAll('button')) button.disabled = true;
    const checkbox = find('input');
    checkbox.hidden = false;
    checkbox.setAttribute('aria-label', 'Select ' + item.text.slice(0, 100));
    checkbox.checked = selected.has(item.id);
    node.onclick = event => {
      if (event.target !== checkbox) checkbox.click();
    };
    checkbox.onchange = () => {
      if (checkbox.checked) selected.add(item.id);
      else selected.delete(item.id);
      updateSelection();
    };
  }
  return node;
}

function changeItem(button, item, action) {
  save(button, { ...action, id: item.id }, () => {
    if (action.type === 'pin') showToast(item.pinned ? 'Unpinned' : 'Pinned for insertion');
  });
}

function remove(items) {
  if (!items.length || saving) return;
  askToDelete(items, () => {
    if (items.some(item => item.id === draft?.item.id)) closeEditor();
    selected = null;
    render();
  });
}

function updateSelection() {
  $('#selected').textContent = selected.size + ' selected';
  $('#all').checked = selected.size > 0 && selected.size === visible.length;
  $('#all').indeterminate = selected.size > 0 && selected.size < visible.length;
  $('#clear-selection').hidden = !$('#all').indeterminate;
  $('#all').disabled = visible.length === 0;
  $('#remove').disabled = !selected.size;
}

$('#select').onclick = () => { selected = new Set(); render(); };
$('#done').onclick = () => { selected = null; render(); };
$('#clear-selection').onclick = () => {
  $('#all').checked = false;
  $('#all').onchange();
};
$('#all').onchange = () => {
  selected = new Set($('#all').checked ? visible.map(item => item.id) : []);
  for (const checkbox of grid.querySelectorAll('input')) checkbox.checked = $('#all').checked;
  updateSelection();
};
$('#remove').onclick = () => remove(visible.filter(item => selected.has(item.id)));

function hasChanges() {
  if (!draft) return false;
  return bodyField.value !== draft.initialText || !tags.matches(draft.item.tags) ||
    categoryField.value !== draft.initialCategory || draft.favorite !== !!draft.item.favorite;
}

function leaveEditor() {
  if (saving) return;
  if (!hasChanges()) return closeEditor();
  const dialog = $('#discard');
  dialog.querySelector('.danger').onclick = () => { dialog.close(); closeEditor(); };
  dialog.showModal();
}

function closeEditor() {
  draft = null;
  editor.close();
  $('#editor-messages').replaceChildren();
}

function openEditor(item) {
  if (editor.open || saving) return;
  const source = item || { text: '', category: category || '', tags: [] };
  bodyField.value = source.text;
  tags.reset(source.tags);
  categoryOptions(source.category === uncategorized ? '' : source.category);
  draft = { item: source, favorite: !!source.favorite, initialText: bodyField.value, initialCategory: categoryField.value };
  showFavorite(star, draft.favorite);
  $('#editor-title').textContent = item ? 'Edit prompt' : 'New prompt';
  $('#editor-delete').hidden = !item;
  $('#conflict').hidden = true;
  $('#save').textContent = item ? 'Save changes' : 'Add prompt';
  bodyField.oninput();
  bodyField.setSelectionRange(0, 0);
  editor.showModal();
  bodyField.scrollTop = editor.querySelector('fieldset').scrollTop = 0;
}

// Remote metadata can change without an ID change. Keep the draft intact in either case.
function checkDraft() {
  const original = draft.item;
  const latest = prompts.find(item => item.id === original.id);
  if (latest && latest.category === original.category && latest.favorite === original.favorite &&
      JSON.stringify(latest.tags) === JSON.stringify(original.tags)) return;
  draft.conflict = true;
  $('#conflict').hidden = false;
  $('#editor-delete').hidden = true;
  $('#save').textContent = 'Save as new';
}

$('#new').onclick = () => openEditor();
$('#editor-close').onclick = $('#cancel').onclick = leaveEditor;
editor.oncancel = event => {
  event.preventDefault();
  leaveEditor();
};
editor.onclick = event => {
  if (event.target !== editor) return;
  const box = editor.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom) leaveEditor();
};
editor.onkeydown = event => {
  if (!event.isComposing && (event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    if (!event.repeat) $('#save').click();
  }
};
$('#editor-delete').onclick = () => remove([draft.item]);
$('#editor-copy').onclick = () => copy(bodyField.value);
star.onclick = () => { draft.favorite = !draft.favorite; showFavorite(star, draft.favorite); };
bodyField.oninput = () => {
  $('#length').textContent = bodyField.value.length.toLocaleString() + ' characters';
  $('#save').disabled = $('#editor-copy').disabled = !bodyField.value.trim();
};

$('#save').onclick = async () => {
  if (saving || !draft || !bodyField.value.trim()) return;
  const values = tags.read();
  if (!values) return;
  const { item, initialText, initialCategory, favorite, conflict } = draft;
  const edit = !!item.id && !conflict;
  if (edit && !hasChanges()) return closeEditor();
  const patch = { text: bodyField.value === initialText ? item.text : bodyField.value, tags: values };
  if (categoryField.value !== initialCategory || !edit) patch.category = categoryField.value;
  if (edit ? favorite !== !!item.favorite : favorite) patch.favorite = favorite;
  saving = true;
  editor.inert = true;
  try {
    const result = await send(edit ? { type: 'edit', id: item.id, item: patch } : { type: 'add', item: patch });
    closeEditor();
    await refresh();
    const saved = [...grid.children].find(card => card.dataset.id === result.id);
    if (!edit) saved?.scrollIntoView({ block: 'nearest' });
    else saved?.querySelector('.preview').focus({ preventScroll: true });
    saved?.classList.add('saved');
    showToast(edit ? 'Changes saved' : 'Prompt added');
  } catch (error) {
    showToast(error.message, true);
    if (edit) checkDraft();
  } finally {
    saving = false;
    editor.inert = false;
  }
};

grid.ondragstart = event => {
  if (!event.target.matches('.grip')) return event.preventDefault();
  moving = event.target.closest('.card');
  event.dataTransfer.setData('text/plain', '');
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setDragImage(moving, 16, 20);
  moving.classList.add('moving');
};
function resetDrag() {
  moving?.classList.remove('moving');
  grid.querySelector('.drop')?.classList.remove('drop');
  moving = null;
}
grid.ondragover = event => {
  if (!moving?.isConnected) return;
  const target = event.target.closest('.card');
  event.preventDefault();
  grid.querySelector('.drop')?.classList.remove('drop');
  if (target && target !== moving) target.classList.add('drop');
};
grid.ondrop = async event => {
  if (!moving?.isConnected) return;
  event.preventDefault();
  const id = moving.dataset.id;
  const target = event.target.closest('.card')?.dataset.id;
  resetDrag();
  if (!target || id === target) return;
  try { await send({ type: 'move', id, target }); }
  catch (error) { showToast(error.message, true); }
};
grid.ondragend = resetDrag;

document.addEventListener('keydown', event => {
  if (event.isComposing || event.defaultPrevented) return;
  if ($('dialog[open]')) {
    if (event.key === 'Enter' && (event.repeat || event.ctrlKey || event.metaKey || event.altKey)) event.preventDefault();
    return;
  }
  if (!$('#settings')?.hidden) {
    if (event.key === 'Escape') $('#settings-back').click();
    return;
  }
  if (event.key === 'Escape') {
    if (event.target === search && search.value) return;
    if (selected) $('#done').click();
    return;
  }
  if (event.target.matches('textarea, input:not([type=checkbox]), select')) return;
  if (event.key === '/' && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
    search.focus();
  }
  if (selected && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
    event.preventDefault();
    $('#all').checked = true;
    $('#all').onchange();
  }
  if (event.key === 'Delete' && !event.repeat) {
    if (selected?.size) $('#remove').click();
    else if (!selected) {
      const id = event.target.closest('.card')?.dataset.id;
      if (id) remove(visible.filter(item => item.id === id));
    }
  }
});

startLibrary().catch(error => showToast(error.message, true));
