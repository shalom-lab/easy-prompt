const newPrompt = $('#new-prompt');
const newTags = tagEditor($('#new-tags'));
const editTags = tagEditor($('.modal-tags'));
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
let insertTarget;
let activeResult;
let inserting = false;

function showToast(message, isError = false) {
  $('.toast')?.remove();
  const toast = document.createElement('div');
  toast.className = isError ? 'toast error' : 'toast';
  toast.setAttribute('role', isError ? 'alert' : 'status');
  toast.textContent = message;
  ($('dialog[open]') || document.body).append(toast);
  setTimeout(() => toast.remove(), 1900);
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
  const canDrag = !insertTarget && !selection && !query && !favoritesOnly && filter.value === 'all';
  const rows = [];
  const counts = { all: 0, favorites: 0, pinned: 0, unpinned: 0 };
  visibleItems = [];
  for (const item of prompts) {
    if (insertTarget && !item.pinned) continue;
    if (query && ![item.text, item.category || '未分类', ...item.tags].join(' ').toLowerCase().includes(query)) continue;
    const type = item.pinned ? 'pinned' : 'unpinned';
    const matchesPin = filter.value === 'all' || filter.value === type;
    if (item.favorite && matchesPin) counts.favorites++;
    if (favoritesOnly && !item.favorite) continue;
    counts.all++;
    counts[type]++;
    if (matchesPin) visibleItems.push(item);
    else continue;
    let row = rowCache.get(item);
    if (!row) {
      row = makeRow(item);
      rowCache.set(item, row);
    }
    if (row.getAttribute('draggable') !== String(canDrag)) row.draggable = canDrag;
    if (selection) row.querySelector('.row-check').checked = selection.has(item.id);
    rows.push(row);
  }
  favoriteFilter.querySelector('small').textContent = counts.favorites;
  for (const option of options) option.querySelector('small').textContent = counts[option.value];
  if (selection) {
    // A hidden prompt must never be deleted from a filtered list.
    selection = new Set(visibleItems.filter(item => selection.has(item.id)).map(item => item.id));
    updateSelection();
  }

  if (!rows.length) {
    const empty = document.createElement('li');
    empty.className = 'prompt-list-empty';
    empty.textContent = loadError || (insertTarget && !prompts.some(item => item.pinned)
      ? 'Pin a prompt in Easy Prompt to insert it here.'
      : prompts.length ? 'No matches' : 'No prompts yet');
    rows.push(empty);
  }
  if (list.childElementCount !== rows.length || rows.some((row, i) => list.children[i] !== row)) {
    list.replaceChildren(...rows);
  }
  if (insertTarget) highlightResult(0);
  revealAdded();
}

function makeRow(item) {
  const row = template.content.firstElementChild.cloneNode(true);
  row.dataset.id = item.id;
  if (noHover.matches) row.classList.add('touch');
  row.querySelector('.row-check').setAttribute('aria-label', 'Select ' + item.text.slice(0, 100));
  row.classList.toggle('is-pinned', item.pinned);
  const text = row.querySelector('.prompt-text');
  text.textContent = item.text;
  const chips = row.querySelector('.prompt-tags');
  const labels = insertTarget ? [item.category || '未分类', ...item.tags]
    : item.tags.length ? item.tags : [item.category].filter(Boolean);
  chips.hidden = !labels.length;
  for (const tag of labels.slice(0, 3)) {
    const chip = document.createElement('span');
    chip.textContent = tag;
    chip.style.setProperty('--tag-hue', tagHue(tag));
    chips.appendChild(chip);
  }
  if (labels.length > 3) chips.append('+' + (labels.length - 3));
  text.title = [item.category, item.tags.join(' · '), item.text]
    .filter((s, i, a) => s && a.indexOf(s) === i).join('\n');

  if (insertTarget) {
    row.replaceChildren(row.querySelector('.prompt-content'));
    row.id = 'result-' + item.id;
    row.setAttribute('role', 'option');
    row.onmousedown = event => event.preventDefault();
    row.onclick = () => choosePrompt(item);
    return row;
  }

  const star = row.querySelector('.favorite-btn');
  showFavorite(star, item.favorite);
  star.onclick = () => save(star, { type: 'edit', id: item.id, item: { favorite: !item.favorite } });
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
  if (!text.trim()) return newPrompt.focus();
  const tags = newTags.read();
  if (!tags) return;
  save($('#add-btn'), { type: 'add', item: { text, tags } }, ({ id }) => {
    if (newPrompt.value === text && newTags.matches(tags)) {
      newPrompt.value = '';
      newTags.reset();
    }
    addedId = id;
    revealAdded();
  });
};

async function edit(item) {
  const dialog = $('#edit');
  const text = dialog.querySelector('textarea');
  const button = dialog.querySelector('.save');
  const category = $('#edit-category');
  await populateCategories(category, item.category);
  if (dialog.open) return;
  const initialCategory = category.value;
  const star = $('#edit-favorite');
  let favorite = !!item.favorite;
  showFavorite(star, favorite);
  star.onclick = () => { favorite = !favorite; showFavorite(star, favorite); };
  text.value = item.text;
  editTags.reset(item.tags);
  // Form controls normalize line endings. Preserve the original value of untouched fields.
  const initialText = text.value;
  button.onclick = () => {
    if (!text.value.trim()) return text.focus();
    const tags = editTags.read();
    if (!tags) return;
    const edited = { text: text.value === initialText ? item.text : text.value, tags };
    if (category.value !== initialCategory) edited.category = category.value;
    if (favorite !== !!item.favorite) edited.favorite = favorite;
    if (edited.favorite === undefined && edited.text === item.text && editTags.matches(item.tags) && edited.category === undefined) return dialog.close();
    save(button, { type: 'edit', id: item.id, item: edited }, () => dialog.close());
  };
  dialog.showModal();
}

setupDialogs();

$('#composer-toggle').onclick = event => {
  const button = event.currentTarget;
  const collapsed = $('#composer-panel').toggleAttribute('hidden');
  button.setAttribute('aria-expanded', String(!collapsed));
  button.title = collapsed ? 'Show input' : 'Hide input';
  button.setAttribute('aria-label', button.title);
};
search.oninput = render;

const filterMenu = $('#filter-menu');
const menuItems = [...filterMenu.querySelectorAll('button')];
const options = menuItems.filter(button => button.matches('[role=menuitemradio]'));
const favoriteFilter = $('#only-favorites');
let favoritesOnly = false;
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
function applyFilter() {
  const labels = [];
  if (favoritesOnly) labels.push('Favorites');
  if (filter.value !== 'all') labels.push(options.find(o => o.value === filter.value).querySelector('span').textContent);
  filter.title = ['Filter & select', ...labels].join(' · ');
  filter.setAttribute('aria-label', filter.title);
  filter.toggleAttribute('data-filtered', labels.length > 0);
  search.placeholder = labels.length ? ['Search', ...labels].join(' · ') : 'Search text, category or tags...';
  favoriteFilter.setAttribute('aria-checked', String(favoritesOnly));
  for (const option of options) option.setAttribute('aria-checked', String(option.value === filter.value));
  render();
}
favoriteFilter.onclick = () => {
  favoritesOnly = !favoritesOnly;
  applyFilter();
};
for (const option of options) {
  option.onclick = () => {
    filter.value = option.value;
    applyFilter();
    closeFilter(true);
  };
}
filterMenu.onkeydown = event => {
  const index = menuItems.indexOf(document.activeElement);
  const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: -1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  menuItems.at(next % menuItems.length).focus();
};
function dismissFilter(event) {
  if (!filterMenu.hidden && !event.target.closest('.filter')) closeFilter();
}
document.addEventListener('pointerdown', dismissFilter);
document.addEventListener('focusin', dismissFilter);

function setSelectionMode(active) {
  selection = active ? new Set() : null;
  selectMode.textContent = active ? 'Cancel selection' : 'Select prompts';
  $('#selection-bar').hidden = !active;
  list.classList.toggle('selecting', active);
  render();
  closeFilter(true);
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
$('#open-library').onclick = async () => {
  closeFilter(true);
  try {
    await api.tabs.create({ url: api.runtime.getURL('library.html') });
  } catch {
    showToast('Could not open the prompt library.', true);
  }
};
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
  askToDelete(items, () => { if (selection) setSelectionMode(false); });
}

deleteSelected.onclick = () => confirmDelete(visibleItems.filter(item => selection.has(item.id)));
document.addEventListener('keydown', event => {
  if (event.isComposing || event.defaultPrevented) return;
  if (!$('#settings').hidden) {
    if (event.key === 'Escape') {
      event.preventDefault();
      $('#settings-back').click();
    }
    return;
  }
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

setupBackups(() => loadError);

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

function highlightResult(index) {
  list.querySelector('[aria-selected=true]')?.setAttribute('aria-selected', 'false');
  if (!visibleItems.length) {
    activeResult = undefined;
    search.removeAttribute('aria-activedescendant');
    return;
  }
  activeResult = (index + visibleItems.length) % visibleItems.length;
  const row = list.children[activeResult];
  row.setAttribute('aria-selected', 'true');
  search.setAttribute('aria-activedescendant', row.id);
  row.scrollIntoView({ block: 'nearest' });
}

async function choosePrompt(item) {
  if (!item || inserting) return;
  inserting = true;
  try {
    await send({ type: 'insert', id: item.id, target: insertTarget });
    window.close();
  } catch {
    showToast('Could not insert. Reopen the menu in the original field.', true);
    inserting = false;
  }
}

async function startPopup() {
  try {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    if (tab) insertTarget = (await send({ type: 'takeInsertTarget', tabId: tab.id })).target;
  } catch { /* The regular library can still open without an active tab. */ }
  if (insertTarget) {
    document.body.classList.add('insert-mode');
    $('h1').textContent = 'Insert Prompt';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Pinned prompts');
    search.setAttribute('role', 'combobox');
    search.setAttribute('aria-controls', list.id);
    search.setAttribute('aria-expanded', 'true');
    search.setAttribute('aria-autocomplete', 'list');
    search.onkeydown = event => {
      if (event.isComposing) return;
      if (event.key === 'Escape') window.close();
      else if (event.key === 'Enter') choosePrompt(visibleItems[activeResult]);
      else if (event.key === 'ArrowDown') highlightResult(activeResult + 1);
      else if (event.key === 'ArrowUp') highlightResult(activeResult - 1);
      else return;
      event.preventDefault();
    };
    search.focus();
  }
  await refresh();
}

startPopup();
