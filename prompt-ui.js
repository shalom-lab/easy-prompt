const api = globalThis.browser ?? chrome;
const $ = selector => document.querySelector(selector);

async function send(action) {
  const response = await api.runtime.sendMessage(action);
  if (response.error) throw new Error(response.error);
  return response;
}

async function save(button, action, onSuccess) {
  if (button.disabled) return;
  const dialog = button.closest('dialog');
  const controls = dialog ? dialog.querySelectorAll('button, input, textarea, select') : [button];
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

// Map the full label to one of 12 hues, independent of list order and pin state.
function tagHue(label) {
  let hash = 0;
  for (const char of label.normalize()) {
    hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  }
  return (hash % 12) * 30 + 10;
}

function showFavorite(button, active) {
  button.setAttribute('aria-pressed', String(!!active));
  button.title = active ? 'Remove from favorites' : 'Add to favorites';
}

function tagEditor(input) {
  const field = input.parentElement;
  const limit = 3;
  const counter = field.parentElement.querySelector('#tag-count');
  let tags = [];

  function draw() {
    field.querySelectorAll('button').forEach(button => button.remove());
    for (const tag of tags) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = tag + ' ×';
      chip.title = 'Remove ' + tag;
      chip.style.setProperty('--tag-hue', tagHue(tag));
      chip.onclick = () => {
        tags = tags.filter(value => value !== tag);
        draw();
        input.focus();
      };
      field.insertBefore(chip, input);
    }
    if (counter) counter.textContent = tags.length + ' / ' + limit;
    input.placeholder = tags.length >= limit ? '' : tags.length ? 'Add tag' :
      counter ? 'Press Space to add a tag' : 'Tags · Space to add · max 3';
  }

  function commit(final) {
    const parts = input.value.split(/\s+/u);
    const pending = final ? '' : parts.pop();
    const extra = [];
    for (const part of parts) {
      if (!part || tags.includes(part)) continue;
      if (tags.length < limit) tags.push(part);
      else extra.push(part);
    }
    input.value = [...extra, pending].filter(Boolean).join(' ');
    draw();
    if (extra.length) {
      showToast('Up to 3 tags. Remove an extra tag to continue.', true);
      input.focus();
      return null;
    }
    return [...tags];
  }
  input.oninput = event => {
    if (!event.isComposing && /\s/u.test(input.value)) commit(false);
  };
  input.onkeydown = event => {
    if (event.isComposing) return;
    if (event.key === 'Backspace' && !input.value && tags.length && !event.repeat) {
      event.preventDefault();
      tags.pop();
      draw();
    }
  };
  return {
    read: () => commit(true),
    matches: values => !input.value && JSON.stringify(tags) === JSON.stringify(values),
    reset(values = []) {
      tags = [...values];
      input.value = '';
      draw();
    }
  };
}

function setupDialogs(selector = 'dialog') {
  for (const dialog of document.querySelectorAll(selector)) {
    dialog.onclose = () => dialog.querySelector('.toast')?.remove();
    dialog.querySelector('.cancel').onclick = () => dialog.close();
    dialog.oncancel = event => {
      if (dialog.querySelector(':disabled')) event.preventDefault();
    };
    dialog.onclick = event => {
      if (event.target === dialog && !dialog.querySelector(':disabled')) dialog.close();
    };
  }
}

function askToDelete(items, onDeleted) {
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
    onDeleted();
    showToast(items.length === 1 ? 'Prompt deleted' : items.length + ' prompts deleted');
  });
  dialog.showModal();
}

function setupBackups(hasLoadError) {
  $('#import-btn').onclick = () => $('#import-file').click();
  $('#import-file').onchange = async event => {
    const [file] = event.target.files;
    if (!file) return;
    event.target.value = '';
    try {
      const items = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
      if (!Array.isArray(items) || !items.length) throw new Error();
      const dialog = $('#import');
      const confirm = dialog.querySelector('.confirm-import');
      confirm.onclick = () => save(confirm, { type: 'append', items }, ({ added }) => {
        dialog.close();
        showToast(added ? 'Added ' + added + ' of ' + items.length : 'All prompts already saved');
      });
      dialog.addEventListener('close', () => { confirm.onclick = null; }, { once: true });
      dialog.showModal();
    } catch {
      showToast('Choose a readable JSON file with a non-empty array of prompts.', true);
    }
  };

  $('#export-btn').onclick = async () => {
    try {
      const items = hasLoadError()
        ? (await api.storage.local.get('prompts')).prompts
        : (await send({ type: 'list' })).map(({ id, ...record }) => record);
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
}
