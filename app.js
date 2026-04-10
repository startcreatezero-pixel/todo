'use strict';

/* ===========================
   State
   =========================== */
const state = {
  todos: [],
  categories: [],
  currentFilter: 'all',
  searchQuery: '',
  sortBy: 'created-desc',
  editingId: null,
  theme: 'light',
};

/* ===========================
   Utilities
   =========================== */
const generateId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2);

const escapeHtml = (str) => {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
};

const formatDueDate = (dateStr) => {
  if (!dateStr) return null;
  const date = new Date(dateStr + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((date - today) / 86400000);

  if (diffDays < 0)  return { text: `${Math.abs(diffDays)}日超過`, status: 'overdue' };
  if (diffDays === 0) return { text: '今日',  status: 'today' };
  if (diffDays === 1) return { text: '明日',  status: 'soon' };
  if (diffDays <= 7)  return { text: `${diffDays}日後`, status: 'soon' };
  return {
    text: date.toLocaleDateString('ja-JP', { month: 'long', day: 'numeric' }),
    status: 'normal',
  };
};

const PRIORITY_LABEL = { high: '高', medium: '中', low: '低' };
const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

/* ===========================
   LocalStorage
   =========================== */
const saveState = () => {
  localStorage.setItem('todoapp_v1', JSON.stringify({
    todos:      state.todos,
    categories: state.categories,
    theme:      state.theme,
  }));
};

const loadState = () => {
  try {
    const data = JSON.parse(localStorage.getItem('todoapp_v1') || '{}');
    state.todos      = Array.isArray(data.todos)      ? data.todos      : [];
    state.categories = Array.isArray(data.categories) ? data.categories : defaultCategories();
    state.theme      = data.theme === 'dark'          ? 'dark'          : 'light';
  } catch {
    state.todos      = [];
    state.categories = defaultCategories();
    state.theme      = 'light';
  }
};

const defaultCategories = () => [
  { id: generateId(), name: '仕事',   color: '#6366f1' },
  { id: generateId(), name: '個人',   color: '#10b981' },
  { id: generateId(), name: '買い物', color: '#f59e0b' },
];

/* ===========================
   Todo CRUD
   =========================== */
const addTodo = ({ title, description = '', priority = 'medium', category = '', dueDate = '' }) => {
  const todo = {
    id: generateId(),
    title:       title.trim(),
    description: description.trim(),
    priority,
    category,
    dueDate,
    completed:   false,
    createdAt:   Date.now(),
  };
  state.todos.unshift(todo);
  saveState();
  return todo;
};

const updateTodo = (id, changes) => {
  const idx = state.todos.findIndex(t => t.id === id);
  if (idx < 0) return;
  state.todos[idx] = { ...state.todos[idx], ...changes };
  saveState();
};

const deleteTodo = (id) => {
  state.todos = state.todos.filter(t => t.id !== id);
  saveState();
};

const toggleTodo = (id) => {
  const todo = state.todos.find(t => t.id === id);
  if (!todo) return;
  todo.completed = !todo.completed;
  saveState();
};

const clearCompleted = () => {
  const count = state.todos.filter(t => t.completed).length;
  state.todos = state.todos.filter(t => !t.completed);
  saveState();
  return count;
};

/* ===========================
   Category CRUD
   =========================== */
const addCategory = (name, color) => {
  const cat = { id: generateId(), name: name.trim(), color };
  state.categories.push(cat);
  saveState();
  return cat;
};

const deleteCategory = (id) => {
  state.categories = state.categories.filter(c => c.id !== id);
  state.todos.forEach(t => { if (t.category === id) t.category = ''; });
  if (state.currentFilter === `cat-${id}`) state.currentFilter = 'all';
  saveState();
};

const getCategoryById = (id) => state.categories.find(c => c.id === id) || null;

/* ===========================
   Filter & Sort
   =========================== */
const getFilteredTodos = () => {
  let todos = [...state.todos];

  // Text search
  if (state.searchQuery) {
    const q = state.searchQuery.toLowerCase();
    todos = todos.filter(t =>
      t.title.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q)
    );
  }

  // Status / priority / category
  switch (state.currentFilter) {
    case 'active':          todos = todos.filter(t => !t.completed); break;
    case 'completed':       todos = todos.filter(t =>  t.completed); break;
    case 'priority-high':   todos = todos.filter(t => t.priority === 'high');   break;
    case 'priority-medium': todos = todos.filter(t => t.priority === 'medium'); break;
    case 'priority-low':    todos = todos.filter(t => t.priority === 'low');    break;
    default:
      if (state.currentFilter.startsWith('cat-')) {
        const catId = state.currentFilter.slice(4);
        todos = todos.filter(t => t.category === catId);
      }
  }

  // Sort
  switch (state.sortBy) {
    case 'created-asc':  todos.sort((a, b) => a.createdAt - b.createdAt); break;
    case 'created-desc': todos.sort((a, b) => b.createdAt - a.createdAt); break;
    case 'due-asc':
      todos.sort((a, b) => {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      });
      break;
    case 'priority':
      todos.sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
      break;
    case 'alphabetical':
      todos.sort((a, b) => a.title.localeCompare(b.title, 'ja'));
      break;
  }

  return todos;
};

/* ===========================
   Render: Single Todo Item
   =========================== */
const renderTodoItem = (todo) => {
  const el = document.createElement('div');
  el.className = `todo-item${todo.completed ? ' completed' : ''}`;
  el.dataset.id       = todo.id;
  el.dataset.priority = todo.priority;

  const cat = todo.category ? getCategoryById(todo.category) : null;
  const due = todo.dueDate  ? formatDueDate(todo.dueDate) : null;

  const catBadge = cat
    ? `<span class="tag tag-category" style="background:${cat.color}">${escapeHtml(cat.name)}</span>`
    : '';

  const dueBadge = due
    ? `<span class="tag tag-due ${due.status === 'overdue' ? 'overdue' : due.status === 'today' ? 'today' : ''}">
        ${due.status === 'overdue' ? '⚠ ' : due.status === 'today' ? '📅 ' : '🗓 '}${escapeHtml(due.text)}
       </span>`
    : '';

  const priBadge = `<span class="tag tag-priority ${todo.priority}">${PRIORITY_LABEL[todo.priority]}</span>`;
  const descHtml = todo.description
    ? `<p class="todo-desc">${escapeHtml(todo.description)}</p>`
    : '';

  el.innerHTML = `
    <div class="todo-checkbox">
      <input type="checkbox" ${todo.completed ? 'checked' : ''} aria-label="完了にする">
      <span class="checkmark"></span>
    </div>
    <div class="todo-content">
      <h3 class="todo-title">${escapeHtml(todo.title)}</h3>
      ${descHtml}
      <div class="todo-meta">
        ${priBadge}
        ${catBadge}
        ${dueBadge}
      </div>
    </div>
    <div class="todo-actions">
      <button class="todo-action-btn edit"   title="編集">✏️</button>
      <button class="todo-action-btn delete" title="削除">🗑️</button>
    </div>
  `;

  el.querySelector('input[type="checkbox"]').addEventListener('change', (e) => {
    const nowCompleted = e.target.checked;
    toggleTodo(todo.id);
    renderAll();
    showToast(nowCompleted ? '✓ タスクを完了しました！' : 'タスクを未完了に戻しました', 'success');
  });

  el.querySelector('.todo-action-btn.edit').addEventListener('click', () => {
    openEditModal(todo.id);
  });

  el.querySelector('.todo-action-btn.delete').addEventListener('click', () => {
    deleteTodo(todo.id);
    renderAll();
    showToast('タスクを削除しました', 'info');
  });

  return el;
};

/* ===========================
   Render: Todo List
   =========================== */
const renderTodos = () => {
  const list       = document.getElementById('todoList');
  const emptyState = document.getElementById('emptyState');
  const todos      = getFilteredTodos();

  list.innerHTML = '';

  if (todos.length === 0) {
    emptyState.style.display = 'flex';
  } else {
    emptyState.style.display = 'none';
    todos.forEach(t => list.appendChild(renderTodoItem(t)));
  }
};

/* ===========================
   Render: Categories (sidebar + form select)
   =========================== */
const renderCategories = () => {
  const catList   = document.getElementById('categoryList');
  const catSelect = document.getElementById('todoCategory');

  catList.innerHTML = '';
  catSelect.innerHTML = '<option value="">カテゴリーなし</option>';

  state.categories.forEach(cat => {
    // Sidebar list item
    const li = document.createElement('li');
    li.className = `filter-item${state.currentFilter === `cat-${cat.id}` ? ' active' : ''}`;
    li.dataset.filter = `cat-${cat.id}`;
    li.innerHTML = `
      <span class="category-color-dot" style="background:${cat.color}"></span>
      <span>${escapeHtml(cat.name)}</span>
      <span class="filter-count">${state.todos.filter(t => t.category === cat.id).length}</span>
      <button class="category-delete-btn" title="削除" data-id="${cat.id}">✕</button>
    `;

    li.addEventListener('click', (e) => {
      if (e.target.closest('.category-delete-btn')) return;
      setFilter(`cat-${cat.id}`);
    });

    li.querySelector('.category-delete-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      if (confirm(`カテゴリー「${cat.name}」を削除しますか？\n（このカテゴリーのタスクは未分類になります）`)) {
        deleteCategory(cat.id);
        renderAll();
        showToast(`カテゴリー「${cat.name}」を削除しました`, 'info');
      }
    });

    catList.appendChild(li);

    // Form option
    const opt = document.createElement('option');
    opt.value       = cat.id;
    opt.textContent = cat.name;
    catSelect.appendChild(opt);
  });
};

/* ===========================
   Render: Counts & Progress
   =========================== */
const renderStats = () => {
  const total     = state.todos.length;
  const completed = state.todos.filter(t => t.completed).length;
  const active    = total - completed;

  document.getElementById('countAll').textContent       = total;
  document.getElementById('countActive').textContent    = active;
  document.getElementById('countCompleted').textContent = completed;
  document.getElementById('countHigh').textContent   = state.todos.filter(t => t.priority === 'high').length;
  document.getElementById('countMedium').textContent = state.todos.filter(t => t.priority === 'medium').length;
  document.getElementById('countLow').textContent    = state.todos.filter(t => t.priority === 'low').length;

  document.getElementById('statTotal').textContent     = total;
  document.getElementById('statActive').textContent    = active;
  document.getElementById('statCompleted').textContent = completed;

  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
  document.getElementById('progressBar').style.width = pct + '%';
  document.getElementById('progressText').textContent = pct + '%';
};

/* ===========================
   Render: Active Filter Highlight
   =========================== */
const renderFilterActive = () => {
  document.querySelectorAll('.filter-item[data-filter]').forEach(item => {
    item.classList.toggle('active', item.dataset.filter === state.currentFilter);
  });
};

/* ===========================
   Render: List Title
   =========================== */
const renderListTitle = () => {
  const titles = {
    all:             'すべてのタスク',
    active:          '未完了のタスク',
    completed:       '完了済みのタスク',
    'priority-high':   '優先度：高',
    'priority-medium': '優先度：中',
    'priority-low':    '優先度：低',
  };

  let title = titles[state.currentFilter];
  if (!title && state.currentFilter.startsWith('cat-')) {
    const cat = getCategoryById(state.currentFilter.slice(4));
    title = cat ? cat.name : 'カテゴリー';
  }
  document.getElementById('listTitle').textContent = title || 'タスク';
};

/* ===========================
   renderAll
   =========================== */
const renderAll = () => {
  renderCategories();
  renderTodos();
  renderStats();
  renderFilterActive();
  renderListTitle();
};

/* ===========================
   Filter helper
   =========================== */
const setFilter = (filter) => {
  state.currentFilter = filter;
  renderAll();
};

/* ===========================
   Modal: Todo Add / Edit
   =========================== */
const openAddModal = () => {
  state.editingId = null;
  document.getElementById('modalTitle').textContent   = 'タスクを追加';
  document.getElementById('submitBtn').textContent    = '追加する';
  document.getElementById('todoForm').reset();
  document.getElementById('todoPriority').value = 'medium';
  // Refresh category select
  renderCategories();
  document.getElementById('modalOverlay').classList.add('active');
  setTimeout(() => document.getElementById('todoTitle').focus(), 120);
};

const openEditModal = (id) => {
  const todo = state.todos.find(t => t.id === id);
  if (!todo) return;

  state.editingId = id;
  document.getElementById('modalTitle').textContent = 'タスクを編集';
  document.getElementById('submitBtn').textContent  = '保存する';
  renderCategories(); // refresh options first
  document.getElementById('todoTitle').value       = todo.title;
  document.getElementById('todoDescription').value = todo.description;
  document.getElementById('todoPriority').value    = todo.priority;
  document.getElementById('todoCategory').value    = todo.category || '';
  document.getElementById('todoDueDate').value     = todo.dueDate  || '';
  document.getElementById('modalOverlay').classList.add('active');
  setTimeout(() => document.getElementById('todoTitle').focus(), 120);
};

const closeModal = () => {
  document.getElementById('modalOverlay').classList.remove('active');
  state.editingId = null;
};

/* ===========================
   Modal: Category
   =========================== */
let selectedColor = '#6366f1';

const openCategoryModal = () => {
  selectedColor = '#6366f1';
  document.getElementById('categoryName').value = '';
  document.querySelectorAll('.color-option').forEach(el => {
    el.classList.toggle('selected', el.dataset.color === selectedColor);
  });
  document.getElementById('categoryModalOverlay').classList.add('active');
  setTimeout(() => document.getElementById('categoryName').focus(), 120);
};

const closeCategoryModal = () => {
  document.getElementById('categoryModalOverlay').classList.remove('active');
};

/* ===========================
   Toast
   =========================== */
const showToast = (message, type = 'info') => {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = 'toastOut 0.3s ease forwards';
    setTimeout(() => toast.remove(), 300);
  }, 2600);
};

/* ===========================
   Theme
   =========================== */
const applyTheme = (theme) => {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  document.getElementById('themeToggle').textContent = theme === 'dark' ? '☀️' : '🌙';
  saveState();
};

/* ===========================
   Event Listeners
   =========================== */
const setupEventListeners = () => {
  // FAB → open add modal
  document.getElementById('addTodoBtn').addEventListener('click', openAddModal);

  // Modal close
  document.getElementById('modalClose').addEventListener('click', closeModal);
  document.getElementById('cancelBtn').addEventListener('click', closeModal);
  document.getElementById('modalOverlay').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeModal();
  });

  // Form submit (add / edit)
  document.getElementById('todoForm').addEventListener('submit', e => {
    e.preventDefault();
    const title = document.getElementById('todoTitle').value.trim();
    if (!title) return;

    const data = {
      title,
      description: document.getElementById('todoDescription').value,
      priority:    document.getElementById('todoPriority').value,
      category:    document.getElementById('todoCategory').value,
      dueDate:     document.getElementById('todoDueDate').value,
    };

    if (state.editingId) {
      updateTodo(state.editingId, data);
      showToast('タスクを更新しました ✓', 'success');
    } else {
      addTodo(data);
      showToast('タスクを追加しました ✓', 'success');
    }
    closeModal();
    renderAll();
  });

  // Static filter items
  document.querySelectorAll('.filter-item[data-filter]').forEach(item => {
    item.addEventListener('click', () => setFilter(item.dataset.filter));
  });

  // Sort
  document.getElementById('sortSelect').addEventListener('change', e => {
    state.sortBy = e.target.value;
    renderTodos();
  });

  // Search
  document.getElementById('searchInput').addEventListener('input', e => {
    state.searchQuery = e.target.value.trim();
    renderTodos();
  });

  // Clear completed
  document.getElementById('clearCompleted').addEventListener('click', () => {
    const count = clearCompleted();
    renderAll();
    showToast(
      count > 0 ? `${count}件の完了済みタスクを削除しました` : '完了済みのタスクはありません',
      count > 0 ? 'info' : 'error'
    );
  });

  // Theme toggle
  document.getElementById('themeToggle').addEventListener('click', () => {
    applyTheme(state.theme === 'light' ? 'dark' : 'light');
  });

  // Menu toggle (sidebar)
  document.getElementById('menuToggle').addEventListener('click', () => {
    const sidebar = document.getElementById('sidebar');
    if (window.innerWidth <= 768) {
      sidebar.classList.toggle('open');
    } else {
      sidebar.classList.toggle('collapsed');
    }
  });

  // Category modal
  document.getElementById('addCategoryBtn').addEventListener('click', openCategoryModal);
  document.getElementById('categoryModalClose').addEventListener('click', closeCategoryModal);
  document.getElementById('cancelCategoryBtn').addEventListener('click', closeCategoryModal);
  document.getElementById('categoryModalOverlay').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeCategoryModal();
  });

  // Color picker
  document.getElementById('colorPicker').addEventListener('click', e => {
    const opt = e.target.closest('.color-option');
    if (!opt) return;
    selectedColor = opt.dataset.color;
    document.querySelectorAll('.color-option').forEach(el => {
      el.classList.toggle('selected', el === opt);
    });
  });

  // Save category
  document.getElementById('saveCategoryBtn').addEventListener('click', () => {
    const name = document.getElementById('categoryName').value.trim();
    if (!name) {
      showToast('カテゴリー名を入力してください', 'error');
      return;
    }
    addCategory(name, selectedColor);
    closeCategoryModal();
    renderAll();
    showToast(`カテゴリー「${name}」を追加しました`, 'success');
  });
  document.getElementById('categoryName').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('saveCategoryBtn').click();
  });

  // Escape key closes modals
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeModal();
      closeCategoryModal();
    }
  });
};

/* ===========================
   Sample Data (first run)
   =========================== */
const addSampleData = () => {
  const toDateStr = (offsetDays) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().split('T')[0];
  };

  const work   = state.categories[0]?.id || '';
  const self   = state.categories[1]?.id || '';
  const shop   = state.categories[2]?.id || '';

  [
    { title: 'プロジェクト計画書を作成する',   description: 'Q2ロードマップとマイルストーンを整理する', priority: 'high',   category: work, dueDate: toDateStr(1) },
    { title: '週次ミーティングの準備',         description: '進捗レポートとアジェンダを用意する',       priority: 'medium', category: work, dueDate: toDateStr(0) },
    { title: 'メールの返信をまとめて行う',     description: '未読メール30件を処理する',                 priority: 'high',   category: work, dueDate: toDateStr(0) },
    { title: 'ジムに行く',                     description: '有酸素30分 + ウェイトトレーニング',         priority: 'low',    category: self, dueDate: '' },
    { title: '本を読む',                       description: '「Clean Code」第5章まで読み進める',         priority: 'low',    category: self, dueDate: toDateStr(7) },
    { title: '食料品の買い出し',               description: '牛乳・パン・野菜・果物・卵',               priority: 'medium', category: shop, dueDate: toDateStr(2) },
  ].forEach(t => addTodo(t));
};

/* ===========================
   Init
   =========================== */
const init = () => {
  loadState();
  applyTheme(state.theme);
  setupEventListeners();

  if (state.todos.length === 0) {
    addSampleData();
  }

  renderAll();
};

document.addEventListener('DOMContentLoaded', init);
