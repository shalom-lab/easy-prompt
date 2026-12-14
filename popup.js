const newPromptInput = document.getElementById('new-prompt');
const newRemarkInput = document.getElementById('new-remark');
const addButton = document.getElementById('add-btn');
const promptList = document.getElementById('prompt-list');

// 兼容旧数据：字符串 / 无 pinned 字段 -> { text, remark, pinned }
// 缺省 pinned=true，避免旧条目突然无法插入；新建默认 false（记事本）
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

function showToast(message, isError = false) {
  const toast = document.createElement('div');
  toast.className = isError ? 'toast error' : 'toast';
  toast.textContent = message;
  document.body.appendChild(toast);
  toast.addEventListener('animationend', () => {
    if (toast.parentNode) document.body.removeChild(toast);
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

let searchQuery = '';

// Add keyboard shortcuts
newPromptInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.ctrlKey) {
    addButton.click();  // 只在 Ctrl+Enter 时保存
  }
});

newRemarkInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.ctrlKey) {
    e.preventDefault();
    addButton.click();
  }
});

// Load prompts from storage
function loadPrompts() {
  chrome.storage.local.get(['prompts'], (result) => {
    const raw = result.prompts || [];
    const prompts = raw.map(normalizePrompt).filter((p) => p.text);
    const finish = () => {
      promptList.innerHTML = '';
      const q = searchQuery.trim().toLowerCase();
      const filtering = q.length > 0;
      prompts.forEach((prompt, index) => {
        if (filtering) {
          const hay = `${prompt.text} ${prompt.remark}`.toLowerCase();
          if (!hay.includes(q)) return;
        }
        addPromptToUI(prompt, index, { draggable: !filtering });
      });
    };

    if (promptsNeedNormalize(raw) || prompts.length !== raw.length) {
      chrome.storage.local.set({ prompts }, finish);
    } else {
      finish();
    }
  });
}

// Add prompt to UI
function addPromptToUI(prompt, index, options = {}) {
  const item = normalizePrompt(prompt);
  const canDrag = options.draggable !== false;
  const li = document.createElement('li');
  li.className = 'prompt-item' + (item.pinned ? ' is-pinned' : '');
  li.draggable = canDrag;
  li.setAttribute('data-index', index);
  
  if (canDrag) {
    li.addEventListener('dragstart', handleDragStart);
    li.addEventListener('dragover', handleDragOver);
    li.addEventListener('dragend', handleDragEnd);
  } else {
    li.classList.add('no-drag');
  }

  // Add drag handle
  const dragHandle = document.createElement('div');
  dragHandle.className = 'drag-handle';
  dragHandle.innerHTML = '⋮⋮';  // 使用2组三点，形成6个点

  const content = document.createElement('div');
  content.className = 'prompt-content';

  const textSpan = document.createElement('span');
  textSpan.textContent = item.text;
  textSpan.className = 'prompt-text';
  textSpan.title = item.text;
  content.appendChild(textSpan);

  if (item.remark) {
    const remarkSpan = document.createElement('span');
    remarkSpan.className = 'prompt-remark';
    remarkSpan.textContent = item.remark;
    remarkSpan.title = item.remark;
    content.appendChild(remarkSpan);
  }

  // Add double click to edit
  content.addEventListener('dblclick', () => {
    startEditing(item, index);
  });

  const actions = document.createElement('div');
  actions.className = 'prompt-actions';

  const pinButton = document.createElement('button');
  pinButton.type = 'button';
  pinButton.className = 'pin-btn icon-btn' + (item.pinned ? ' pinned' : '');
  pinButton.textContent = '📌';
  pinButton.title = item.pinned
    ? 'Pinned: can insert into websites (click to unpin)'
    : 'Notepad only — pin to enable insert';
  pinButton.setAttribute('aria-pressed', item.pinned ? 'true' : 'false');
  pinButton.onclick = (e) => {
    e.stopPropagation();
    togglePin(index);
  };

  const copyButton = document.createElement('button');
  copyButton.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
    <path d="M8 4v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7.242a2 2 0 0 0-.602-1.43L16.083 2.57A2 2 0 0 0 14.685 2H10a2 2 0 0 0-2 2z"/>
    <path d="M16 18v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2"/>
  </svg>`;
  copyButton.className = 'copy-btn icon-btn';
  copyButton.title = 'Copy';
  copyButton.onclick = () => {
    navigator.clipboard.writeText(item.text);
    showToast('Copied to clipboard!');
  };

  const editButton = document.createElement('button');
  editButton.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>`;
  editButton.className = 'edit-btn icon-btn';
  editButton.title = 'Edit';
  editButton.onclick = () => {
    startEditing(item, index);
  };

  const deleteButton = document.createElement('button');
  deleteButton.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
    <path d="M18 6L6 18"/>
    <path d="M6 6l12 12"/>
  </svg>`;
  deleteButton.className = 'delete-btn icon-btn';
  deleteButton.title = 'Delete';
  deleteButton.onclick = () => {
    showDeleteConfirm(index);
  };

  actions.appendChild(pinButton);
  actions.appendChild(copyButton);
  actions.appendChild(editButton);
  actions.appendChild(deleteButton);

  li.appendChild(dragHandle);
  li.appendChild(content);
  li.appendChild(actions);

  promptList.appendChild(li);
}

// Function to handle edit mode
function startEditing(prompt, index) {
  const item = normalizePrompt(prompt);

  // 创建模态框
  const modal = document.createElement('div');
  modal.className = 'modal';
  
  const modalContent = document.createElement('div');
  modalContent.className = 'modal-content';
  
  const modalHeader = document.createElement('div');
  modalHeader.className = 'modal-header';
  modalHeader.textContent = 'Edit Prompt';
  
  const modalBody = document.createElement('div');
  modalBody.className = 'modal-body';
  modalBody.style.padding = '20px';  // 直接在元素上设置内边距
  
  // 创建新的文本框
  const modalTextarea = document.createElement('textarea');
  modalTextarea.className = 'modal-textarea';
  modalTextarea.value = item.text;

  const modalRemark = document.createElement('input');
  modalRemark.type = 'text';
  modalRemark.className = 'modal-remark';
  modalRemark.placeholder = 'Remark (optional)';
  modalRemark.maxLength = 100;
  modalRemark.value = item.remark;
  
  modalBody.appendChild(modalTextarea);
  modalBody.appendChild(modalRemark);
  
  const modalFooter = document.createElement('div');
  modalFooter.className = 'modal-footer';
  
  const saveButton = document.createElement('button');
  saveButton.textContent = 'Save';
  saveButton.className = 'modal-btn save';
  
  const cancelButton = document.createElement('button');
  cancelButton.textContent = 'Cancel';
  cancelButton.className = 'modal-btn cancel';
  
  modalFooter.appendChild(cancelButton);
  modalFooter.appendChild(saveButton);
  
  modalContent.appendChild(modalHeader);
  modalContent.appendChild(modalBody);
  modalContent.appendChild(modalFooter);
  modal.appendChild(modalContent);
  
  document.body.appendChild(modal);
  modalTextarea.focus();

  // 保存编辑
  function saveEdit() {
    const newText = modalTextarea.value.trim();
    const newRemark = modalRemark.value.trim();
    if (!newText) {
      return;
    }
    if (newText !== item.text || newRemark !== item.remark) {
      updatePrompt(index, { text: newText, remark: newRemark, pinned: item.pinned });
    }
    document.body.removeChild(modal);
  }

  // 取消编辑
  function cancelEdit() {
    document.body.removeChild(modal);
  }

  // 添加事件监听器
  saveButton.onclick = saveEdit;
  cancelButton.onclick = cancelEdit;
  
  // ESC 键关闭模态框
  function handleKeydown(e) {
    if (e.key === 'Escape') {
      cancelEdit();
    } else if (e.key === 'Enter' && e.ctrlKey) {
      saveEdit();
    }
  }
  modalTextarea.onkeydown = handleKeydown;
  modalRemark.onkeydown = handleKeydown;

  // 点击模态框外部关闭
  modal.onclick = (e) => {
    if (e.target === modal) {
      cancelEdit();
    }
  };
}

// Add new prompt — 默认记事本（未钉），钉住后才可网页插入
addButton.onclick = () => {
  const newText = newPromptInput.value.trim();
  const newRemark = newRemarkInput.value.trim();
  if (newText) {
    chrome.storage.local.get(['prompts'], (result) => {
      const prompts = result.prompts || [];
      prompts.push({ text: newText, remark: newRemark, pinned: false });
      chrome.storage.local.set({ prompts }, loadPrompts);
    });
    newPromptInput.value = '';
    newRemarkInput.value = '';
  }
};

// Update prompt
function updatePrompt(index, newPrompt) {
  chrome.storage.local.get(['prompts'], (result) => {
    const prompts = result.prompts || [];
    prompts[index] = normalizePrompt(newPrompt);
    chrome.storage.local.set({ prompts }, loadPrompts);
  });
}

function togglePin(index) {
  chrome.storage.local.get(['prompts'], (result) => {
    const prompts = result.prompts || [];
    if (!prompts[index]) return;
    const item = normalizePrompt(prompts[index]);
    item.pinned = !item.pinned;
    prompts[index] = item;
    chrome.storage.local.set({ prompts }, () => {
      loadPrompts();
      showToast(item.pinned ? 'Pinned — can insert into websites' : 'Unpinned — notepad only');
    });
  });
}

// Delete prompt
function deletePrompt(index) {
  chrome.storage.local.get(['prompts'], (result) => {
    const prompts = result.prompts || [];
    prompts.splice(index, 1);
    chrome.storage.local.set({ prompts }, loadPrompts);
  });
}

// Add event listeners after DOM content is loaded
document.addEventListener('DOMContentLoaded', () => {
  const importBtn = document.getElementById('import-btn');
  const exportBtn = document.getElementById('export-btn');
  const importFile = document.getElementById('import-file');
  const settingsBtn = document.getElementById('settings-btn');
  const searchInput = document.getElementById('search-input');

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value || '';
      loadPrompts();
    });
  }

  settingsBtn.addEventListener('click', () => {
    const homeContainer = document.querySelector('.home-container');
    const permissionsContainer = document.querySelector('.permissions-container');
    
    if (homeContainer.classList.contains('active')) {
      homeContainer.classList.remove('active');
      permissionsContainer.classList.add('active');
    } else {
      permissionsContainer.classList.remove('active');
      homeContainer.classList.add('active');
    }
  });

  importBtn.addEventListener('click', () => {
    importFile.click();
  });

  exportBtn.addEventListener('click', exportPrompts);

  importFile.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      importPrompts(file);
      e.target.value = '';
    }
  });

  const PERMISSION_ORIGINS = ['<all_urls>'];

  function updatePermissionStatus() {
    chrome.permissions.contains({ origins: PERMISSION_ORIGINS }, (result) => {
      const stateText = document.getElementById('permission-state-text');
      if (stateText) {
        stateText.textContent = result ? 'Permission Status: Granted' : 'Permission Status: Not Granted';
      }
    });
  }

  document.getElementById('request-permissions').addEventListener('click', () => {
    chrome.permissions.request({ origins: ['<all_urls>'] }, (granted) => {
      showToast(granted ? 'Permissions granted successfully!' : 'Permissions request was denied', !granted);
      updatePermissionStatus();
    });
  });

  document.getElementById('check-permissions').addEventListener('click', () => {
    chrome.permissions.contains({ origins: PERMISSION_ORIGINS }, (result) => {
      showToast(result ? 'Permissions are already granted' : 'Permissions are not granted yet');
      updatePermissionStatus();
    });
  });

  document.getElementById('remove-permissions').addEventListener('click', () => {
    chrome.permissions.remove({ origins: PERMISSION_ORIGINS }, (removed) => {
      showToast(removed ? 'Permissions removed successfully' : 'Failed to remove permissions', !removed);
      updatePermissionStatus();
    });
  });

  updatePermissionStatus();
});

function dedupeByText(list) {
  const seen = new Set();
  return list.filter((item) => {
    if (!item.text || seen.has(item.text)) return false;
    seen.add(item.text);
    return true;
  });
}

// Export prompts function
function exportPrompts() {
  chrome.storage.local.get(['prompts'], (result) => {
    const prompts = (result.prompts || []).map(normalizePrompt);
    const blob = new Blob([JSON.stringify(prompts, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const date = new Date();
    const dateStr = date.toISOString().split('T')[0];
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `easy-prompts-${dateStr}.json`;
    a.click();
    
    URL.revokeObjectURL(url);
  });
}

function showImportModeDialog(onChoose) {
  const modal = document.createElement('div');
  modal.className = 'modal confirm-modal';

  const modalContent = document.createElement('div');
  modalContent.className = 'modal-content';

  const modalBody = document.createElement('div');
  modalBody.className = 'modal-body';
  modalBody.innerHTML = 'Import mode?<br><span style="font-size:13px;color:#888;">Append keeps existing items; Replace overwrites all.</span>';

  const modalFooter = document.createElement('div');
  modalFooter.className = 'modal-footer import-mode-footer';

  const cancelButton = document.createElement('button');
  cancelButton.textContent = 'Cancel';
  cancelButton.onclick = () => document.body.removeChild(modal);

  const appendButton = document.createElement('button');
  appendButton.textContent = 'Append';
  appendButton.className = 'import-append-btn';
  appendButton.onclick = () => {
    document.body.removeChild(modal);
    onChoose('append');
  };

  const replaceButton = document.createElement('button');
  replaceButton.textContent = 'Replace';
  replaceButton.className = 'import-replace-btn';
  replaceButton.onclick = () => {
    document.body.removeChild(modal);
    onChoose('replace');
  };

  modalFooter.appendChild(cancelButton);
  modalFooter.appendChild(appendButton);
  modalFooter.appendChild(replaceButton);
  modalContent.appendChild(modalBody);
  modalContent.appendChild(modalFooter);
  modal.appendChild(modalContent);
  document.body.appendChild(modal);

  modal.onclick = (e) => {
    if (e.target === modal) document.body.removeChild(modal);
  };
}

// Import prompts function
function importPrompts(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!Array.isArray(parsed)) {
        showToast('Invalid file format: expected a JSON array', true);
        return;
      }
      const importedPrompts = parsed.map(normalizePrompt).filter((p) => p.text);
      if (importedPrompts.length === 0) {
        showToast('No valid prompts found in file', true);
        return;
      }

      showImportModeDialog((mode) => {
        chrome.storage.local.get(['prompts'], (result) => {
          let next;
          if (mode === 'replace') {
            next = dedupeByText(importedPrompts);
          } else {
            const existingPrompts = (result.prompts || []).map(normalizePrompt);
            next = dedupeByText([...existingPrompts, ...importedPrompts]);
          }
          chrome.storage.local.set({ prompts: next }, () => {
            loadPrompts();
            showToast(mode === 'replace' ? 'Prompts replaced successfully!' : 'Prompts appended successfully!');
          });
        });
      });
    } catch (error) {
      showToast('Invalid file format', true);
    }
  };
  reader.readAsText(file);
}

// Show custom delete confirmation dialog
function showDeleteConfirm(index) {
  const modal = document.createElement('div');
  modal.className = 'modal confirm-modal';
  
  const modalContent = document.createElement('div');
  modalContent.className = 'modal-content';
  
  const modalBody = document.createElement('div');
  modalBody.className = 'modal-body';
  modalBody.textContent = 'Are you sure you want to delete this prompt?';
  
  const modalFooter = document.createElement('div');
  modalFooter.className = 'modal-footer';
  
  const cancelButton = document.createElement('button');
  cancelButton.textContent = 'Cancel';
  cancelButton.onclick = () => {
    document.body.removeChild(modal);
  };
  
  const deleteButton = document.createElement('button');
  deleteButton.textContent = 'Delete';
  deleteButton.onclick = () => {
    deletePrompt(index);
    document.body.removeChild(modal);
  };
  
  modalFooter.appendChild(cancelButton);
  modalFooter.appendChild(deleteButton);
  
  modalContent.appendChild(modalBody);
  modalContent.appendChild(modalFooter);
  modal.appendChild(modalContent);
  
  document.body.appendChild(modal);

  // 点击模态框外部关闭
  modal.onclick = (e) => {
    if (e.target === modal) {
      document.body.removeChild(modal);
    }
  };
}

// 拖拽相关变量
let dragStartIndex;
let dragOverItem;

// 添加拖拽事件处理函数
function handleDragStart(e) {
  dragStartIndex = parseInt(this.getAttribute('data-index'));
  this.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
}

function handleDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  const item = e.target.closest('.prompt-item');
  if (item && !item.classList.contains('dragging')) {
    dragOverItem = item;
    const items = [...promptList.querySelectorAll('.prompt-item:not(.dragging)')];
    const draggedItem = promptList.querySelector('.dragging');
    const draggedRect = draggedItem.getBoundingClientRect();
    const mouseY = e.clientY;
    
    // 计算拖动项目应该放置的位置
    const shouldGoAfter = items.reduce((closest, child) => {
      const box = child.getBoundingClientRect();
      const offset = mouseY - (box.top + box.height / 2);
      if (offset < 0 && offset > closest.offset) {
        return { offset, element: child };
      } else {
        return closest;
      }
    }, { offset: Number.NEGATIVE_INFINITY }).element;

    if (shouldGoAfter) {
      shouldGoAfter.parentNode.insertBefore(draggedItem, shouldGoAfter);
    } else {
      promptList.appendChild(draggedItem);
    }
  }
}

function handleDragEnd(e) {
  e.preventDefault();
  this.classList.remove('dragging');
  
  // 获取新的顺序并更新存储
  const items = [...promptList.querySelectorAll('.prompt-item')];
  chrome.storage.local.get(['prompts'], (result) => {
    const prompts = (result.prompts || []).map(normalizePrompt);
    const newPrompts = items.map((item) => {
      const index = parseInt(item.getAttribute('data-index'), 10);
      return prompts[index];
    }).filter(Boolean);
    chrome.storage.local.set({ prompts: newPrompts }, () => {
      loadPrompts();
    });
  });
}

// Initialize
loadPrompts();
