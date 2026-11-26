(() => {
  'use strict';

  const STORAGE_KEY = 'task-list.tasks.v1';
  const MAX_TASK_LENGTH = 200;

  const FILTER_ALL = 'all';
  const FILTER_ACTIVE = 'active';
  const FILTER_COMPLETED = 'completed';

  const EMPTY_STATE_MESSAGES = {
    [FILTER_ALL]: {
      title: 'No tasks yet',
      message: 'Type a task above and press Enter or choose Add task.'
    },
    [FILTER_ACTIVE]: {
      title: 'No active tasks',
      message: 'Everything is done. Choose All to see your completed tasks.'
    },
    [FILTER_COMPLETED]: {
      title: 'No completed tasks',
      message: 'Tick a task to mark it as completed and it will show up here.'
    }
  };

  const elements = {
    form: document.getElementById('task-form'),
    input: document.getElementById('task-input'),
    error: document.getElementById('task-error'),
    list: document.getElementById('task-list'),
    emptyState: document.getElementById('empty-state'),
    emptyTitle: document.getElementById('empty-title'),
    emptyMessage: document.getElementById('empty-message'),
    countTotal: document.getElementById('count-total'),
    countActive: document.getElementById('count-active'),
    countCompleted: document.getElementById('count-completed'),
    filterButtons: Array.from(document.querySelectorAll('[data-filter]')),
    clearCompletedButton: document.getElementById('clear-completed'),
    storageNotice: document.getElementById('storage-notice'),
    announcer: document.getElementById('announcer')
  };

  // Cache of rendered rows keyed by task id, so unchanged rows are reused.
  const renderedRows = new Map();

  let tasks = loadTasks();
  let currentFilter = FILTER_ALL;

  /* ------------------------------------------------------------------------
     Storage
     ------------------------------------------------------------------------ */

  function createTaskId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function normalizeTaskText(value) {
    return String(value).replace(/\s+/g, ' ').trim().slice(0, MAX_TASK_LENGTH);
  }

  function loadTasks() {
    try {
      const storedValue = window.localStorage.getItem(STORAGE_KEY);
      if (!storedValue) {
        return [];
      }

      const parsedValue = JSON.parse(storedValue);
      if (!Array.isArray(parsedValue)) {
        return [];
      }

      const usedIds = new Set();
      const validTasks = [];

      parsedValue.forEach((item) => {
        if (!item || typeof item !== 'object' || typeof item.text !== 'string') {
          return;
        }

        const text = normalizeTaskText(item.text);
        if (!text) {
          return;
        }

        let id = typeof item.id === 'string' && item.id ? item.id : createTaskId();
        if (usedIds.has(id)) {
          id = createTaskId();
        }
        usedIds.add(id);

        validTasks.push({ id, text, completed: item.completed === true });
      });

      return validTasks;
    } catch (error) {
      return [];
    }
  }

  function saveTasks() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
      elements.storageNotice.hidden = true;
    } catch (error) {
      elements.storageNotice.hidden = false;
    }
  }

  /* ------------------------------------------------------------------------
     State helpers
     ------------------------------------------------------------------------ */

  function getCounts() {
    const completed = tasks.filter((task) => task.completed).length;
    return { total: tasks.length, active: tasks.length - completed, completed };
  }

  function getVisibleTasks() {
    if (currentFilter === FILTER_ACTIVE) {
      return tasks.filter((task) => !task.completed);
    }
    if (currentFilter === FILTER_COMPLETED) {
      return tasks.filter((task) => task.completed);
    }
    return tasks;
  }

  function announce(message) {
    elements.announcer.textContent = message;
  }

  /* ------------------------------------------------------------------------
     Rendering
     ------------------------------------------------------------------------ */

  function setTextIfChanged(node, text) {
    if (node.textContent !== text) {
      node.textContent = text;
    }
  }

  function createTaskRow(task) {
    const item = document.createElement('li');
    item.className = 'task';
    item.dataset.id = task.id;

    const toggleLabel = document.createElement('label');
    toggleLabel.className = 'task-toggle';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'task-checkbox';

    const text = document.createElement('span');
    text.className = 'task-text';

    toggleLabel.append(checkbox, text);

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'button button-delete';
    deleteButton.dataset.action = 'delete';
    deleteButton.textContent = 'Delete';

    item.append(toggleLabel, deleteButton);

    return { item, checkbox, text, deleteButton };
  }

  function updateTaskRow(row, task) {
    if (row.text.textContent !== task.text) {
      row.text.textContent = task.text; // textContent keeps user input from being parsed as HTML
      row.deleteButton.setAttribute('aria-label', `Delete task: ${task.text}`);
    }
    if (row.checkbox.checked !== task.completed) {
      row.checkbox.checked = task.completed;
    }
    row.item.classList.toggle('is-completed', task.completed);
  }

  function renderTaskList() {
    const visibleTasks = getVisibleTasks();
    const visibleIds = new Set(visibleTasks.map((task) => task.id));

    renderedRows.forEach((row, id) => {
      if (!visibleIds.has(id)) {
        row.item.remove();
        renderedRows.delete(id);
      }
    });

    visibleTasks.forEach((task, index) => {
      let row = renderedRows.get(task.id);
      if (!row) {
        row = createTaskRow(task);
        renderedRows.set(task.id, row);
      }
      updateTaskRow(row, task);

      if (elements.list.children[index] !== row.item) {
        elements.list.insertBefore(row.item, elements.list.children[index] || null);
      }
    });

    renderEmptyState(visibleTasks.length);
  }

  function renderEmptyState(visibleCount) {
    const isEmpty = visibleCount === 0;
    elements.emptyState.hidden = !isEmpty;
    if (isEmpty) {
      const content = tasks.length === 0
        ? EMPTY_STATE_MESSAGES[FILTER_ALL]
        : EMPTY_STATE_MESSAGES[currentFilter];
      setTextIfChanged(elements.emptyTitle, content.title);
      setTextIfChanged(elements.emptyMessage, content.message);
    }
  }

  function renderCounts() {
    const counts = getCounts();
    setTextIfChanged(elements.countTotal, String(counts.total));
    setTextIfChanged(elements.countActive, String(counts.active));
    setTextIfChanged(elements.countCompleted, String(counts.completed));
    elements.clearCompletedButton.disabled = counts.completed === 0;
  }

  function renderFilters() {
    elements.filterButtons.forEach((button) => {
      const isSelected = button.dataset.filter === currentFilter;
      button.setAttribute('aria-pressed', String(isSelected));
    });
  }

  function render() {
    renderCounts();
    renderFilters();
    renderTaskList();
  }

  // Re-renders and, if the focused row disappeared (deleted or filtered out),
  // moves focus to the neighbouring task or back to the input.
  function renderKeepingFocus() {
    const focusedRow = elements.list.contains(document.activeElement)
      ? document.activeElement.closest('.task')
      : null;
    const focusedIndex = focusedRow
      ? Array.prototype.indexOf.call(elements.list.children, focusedRow)
      : -1;

    render();

    if (focusedRow && !elements.list.contains(document.activeElement)) {
      const rows = elements.list.children;
      const nextRow = rows[Math.min(focusedIndex, rows.length - 1)];
      const target = nextRow ? nextRow.querySelector('.task-checkbox') : elements.input;
      target.focus();
    }
  }

  /* ------------------------------------------------------------------------
     Actions
     ------------------------------------------------------------------------ */

  function showError(message) {
    elements.error.textContent = message;
    elements.error.hidden = false;
    elements.input.setAttribute('aria-invalid', 'true');
  }

  function clearError() {
    elements.error.hidden = true;
    elements.error.textContent = '';
    elements.input.removeAttribute('aria-invalid');
  }

  function setFilter(filter) {
    if (filter === currentFilter) {
      return;
    }
    currentFilter = filter;
    render();
  }

  function addTask(rawText) {
    const text = normalizeTaskText(rawText);
    if (!text) {
      showError('Enter a task name before adding it.');
      elements.input.focus();
      return;
    }

    clearError();
    tasks.push({ id: createTaskId(), text, completed: false });
    saveTasks();

    elements.input.value = '';
    elements.input.focus();

    // A new task is active, so show it even if the Completed filter was selected.
    if (currentFilter === FILTER_COMPLETED) {
      currentFilter = FILTER_ALL;
    }
    render();
    announce(`Task added: ${text}`);
  }

  function setTaskCompleted(taskId, completed) {
    const task = tasks.find((entry) => entry.id === taskId);
    if (!task) {
      return;
    }
    task.completed = completed;
    saveTasks();
    renderKeepingFocus();
    announce(`${completed ? 'Completed' : 'Marked active'}: ${task.text}`);
  }

  function deleteTask(taskId) {
    const task = tasks.find((entry) => entry.id === taskId);
    if (!task) {
      return;
    }
    tasks = tasks.filter((entry) => entry.id !== taskId);
    saveTasks();
    renderKeepingFocus();
    announce(`Deleted: ${task.text}`);
  }

  function clearCompletedTasks() {
    const completedCount = getCounts().completed;
    if (completedCount === 0) {
      return;
    }

    const noun = completedCount === 1 ? 'task' : 'tasks';
    const confirmed = window.confirm(
      `Delete ${completedCount} completed ${noun}? This can’t be undone.`
    );
    if (!confirmed) {
      return;
    }

    tasks = tasks.filter((task) => !task.completed);
    saveTasks();
    render();
    elements.input.focus();
    announce(`Cleared ${completedCount} completed ${noun}.`);
  }

  /* ------------------------------------------------------------------------
     Event listeners
     ------------------------------------------------------------------------ */

  elements.form.addEventListener('submit', (event) => {
    event.preventDefault();
    addTask(elements.input.value);
  });

  elements.input.addEventListener('input', () => {
    if (!elements.error.hidden) {
      clearError();
    }
  });

  elements.list.addEventListener('change', (event) => {
    const checkbox = event.target.closest('.task-checkbox');
    if (!checkbox) {
      return;
    }
    setTaskCompleted(checkbox.closest('.task').dataset.id, checkbox.checked);
  });

  elements.list.addEventListener('click', (event) => {
    const deleteButton = event.target.closest('[data-action="delete"]');
    if (!deleteButton) {
      return;
    }
    deleteTask(deleteButton.closest('.task').dataset.id);
  });

  elements.filterButtons.forEach((button) => {
    button.addEventListener('click', () => setFilter(button.dataset.filter));
  });

  elements.clearCompletedButton.addEventListener('click', clearCompletedTasks);

  render();
})();
