const API = '/api';

function getToken() {
  return localStorage.getItem('token');
}

function setToken(token) {
  if (token) localStorage.setItem('token', token);
  else localStorage.removeItem('token');
}

const views = ['auth-view', 'dashboard-view', 'profile-view', 'settings-view', 'option2-view', 'thread-conversation-view', 'option3-view', 'option4-view', 'option5-view', 'option6-view', 'option7-view'];
const sidebarViews = ['dashboard-view', 'option2-view', 'option3-view', 'option4-view', 'option5-view', 'option6-view', 'option7-view'];

let openRequestIds = [];
let activeRequestId = null;

function showView(id) {
  views.forEach((v) => document.getElementById(v).classList.toggle('hidden', v !== id));
  document.body.classList.toggle('auth-view', id === 'auth-view');
  document.body.dataset.view = id;
  document.querySelectorAll('.sidebar-link').forEach((el) => {
    el.classList.remove('active');
    if (el.dataset.view === id && sidebarViews.includes(id)) el.classList.add('active');
  });
  const navRight = document.getElementById('nav-right');
  if (navRight) navRight.style.display = id === 'auth-view' ? 'none' : 'flex';
  const navRequestTabs = document.getElementById('nav-request-tabs');
  if (navRequestTabs) navRequestTabs.classList.toggle('hidden', openRequestIds.length === 0);
  renderRequestTabs();
  if (id === 'option2-view') loadRequestsView();
  if (id === 'settings-view') loadSettingsView();
}

function renderRequestTabs() {
  const container = document.getElementById('nav-request-tabs');
  if (!container) return;
  container.innerHTML = openRequestIds.map((threadId) => {
    const isActive = activeRequestId === threadId && document.body.dataset.view === 'thread-conversation-view';
    return `
      <div class="nav-request-tab ${isActive ? 'active' : ''}" data-thread-id="${threadId}" role="button" tabindex="0" draggable="true">
        <span class="nav-request-tab-label">Request #${escapeHtml(String(threadId))}</span>
        <button type="button" class="nav-request-tab-close" data-thread-id="${threadId}" aria-label="Close request" draggable="false">×</button>
      </div>
    `;
  }).join('');
  container.querySelectorAll('.nav-request-tab').forEach((tab) => {
    const threadId = Number(tab.dataset.threadId);
    tab.addEventListener('click', (e) => {
      if (e.target.classList.contains('nav-request-tab-close')) {
        e.preventDefault();
        e.stopPropagation();
        closeRequestTab(threadId);
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      switchToRequestTab(threadId);
    });
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (e.target.classList.contains('nav-request-tab-close')) closeRequestTab(threadId);
        else switchToRequestTab(threadId);
      }
    });
    // Drag-and-drop reorder (Chrome/Edge-style)
    tab.addEventListener('dragstart', (e) => {
      if (e.target.classList.contains('nav-request-tab-close')) {
        e.preventDefault();
        return;
      }
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(threadId));
      e.dataTransfer.setData('application/x-thread-id', String(threadId));
      tab.classList.add('nav-request-tab-dragging');
    });
    tab.addEventListener('dragend', () => {
      tab.classList.remove('nav-request-tab-dragging');
      container.querySelectorAll('.nav-request-tab').forEach((t) => t.classList.remove('nav-request-tab-drag-over'));
    });
    tab.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const draggedId = e.dataTransfer.getData('application/x-thread-id');
      if (draggedId && Number(draggedId) !== threadId) {
        tab.classList.add('nav-request-tab-drag-over');
      }
    });
    tab.addEventListener('dragleave', () => {
      tab.classList.remove('nav-request-tab-drag-over');
    });
    tab.addEventListener('drop', (e) => {
      e.preventDefault();
      tab.classList.remove('nav-request-tab-drag-over');
      const draggedId = e.dataTransfer.getData('application/x-thread-id');
      if (!draggedId) return;
      const draggedThreadId = Number(draggedId);
      const targetThreadId = threadId;
      if (draggedThreadId === targetThreadId) return;
      const fromIndex = openRequestIds.indexOf(draggedThreadId);
      const toIndex = openRequestIds.indexOf(targetThreadId);
      if (fromIndex === -1 || toIndex === -1) return;
      const newIds = openRequestIds.filter((id) => id !== draggedThreadId);
      let insertIndex = newIds.indexOf(targetThreadId);
      if (insertIndex === -1) return;
      if (fromIndex < toIndex) insertIndex += 1;
      newIds.splice(insertIndex, 0, draggedThreadId);
      openRequestIds = newIds;
      renderRequestTabs();
    });
  });
}

function showAuthError(msg) {
  const el = document.getElementById('auth-error');
  el.textContent = msg || '';
}

function showRegisterError(msg) {
  const el = document.getElementById('register-error');
  el.textContent = msg || '';
}

async function fetchWithAuth(url, options = {}) {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) {
    setToken(null);
    showView('auth-view');
    return null;
  }
  return res;
}

let currentUser = null;

async function loadDashboard() {
  const res = await fetchWithAuth(`${API}/me`);
  if (!res || !res.ok) return;
  const data = await res.json();
  if (data.user) {
    currentUser = data.user;
    document.getElementById('user-name').textContent = data.user.name || data.user.email;
    document.getElementById('user-email').textContent = data.user.email;
    showView('dashboard-view');
  } else {
    currentUser = null;
    showView('auth-view');
  }
}

function showProfileView() {
  if (currentUser) {
    document.getElementById('profile-name').textContent = currentUser.name || currentUser.email;
    document.getElementById('profile-email').textContent = currentUser.email;
    const linkedEl = document.getElementById('profile-linked-email');
    if (linkedEl) linkedEl.textContent = currentUser.linkedEmail || 'Not linked';
  }
  showView('profile-view');
}

function showSettingsMessage(msg, isError) {
  const el = document.getElementById('settings-message');
  if (!el) return;
  el.textContent = msg || '';
  el.classList.toggle('hidden', !msg);
  el.classList.toggle('error', !!isError);
}

async function loadSettingsView() {
  const input = document.getElementById('linked-email');
  const unlinkBtn = document.getElementById('settings-unlink');
  showSettingsMessage('');
  const res = await fetchWithAuth(`${API}/me`);
  if (!res || !res.ok) return;
  const data = await res.json();
  if (data.user) {
    currentUser = data.user;
    const linked = data.user.linkedEmail || '';
    if (input) input.value = linked;
    if (unlinkBtn) {
      unlinkBtn.classList.toggle('hidden', !linked);
    }
  }
}

async function saveLinkedEmail() {
  const input = document.getElementById('linked-email');
  const unlinkBtn = document.getElementById('settings-unlink');
  const email = (input && input.value && input.value.trim()) || null;
  const res = await fetchWithAuth(`${API}/me`, {
    method: 'PATCH',
    body: JSON.stringify({ linkedEmail: email || null }),
  });
  if (!res) return;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    showSettingsMessage(data.error || 'Failed to save.', true);
    return;
  }
  if (data.user) currentUser = data.user;
  showSettingsMessage(email ? 'Linked email saved.' : 'Linked email removed.');
  if (input) input.value = data.user?.linkedEmail || '';
  if (unlinkBtn) unlinkBtn.classList.toggle('hidden', !(data.user?.linkedEmail));
}

async function unlinkEmail() {
  const res = await fetchWithAuth(`${API}/me`, {
    method: 'PATCH',
    body: JSON.stringify({ linkedEmail: null }),
  });
  if (!res) return;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    showSettingsMessage(data.error || 'Failed to unlink.', true);
    return;
  }
  if (data.user) currentUser = data.user;
  const input = document.getElementById('linked-email');
  const unlinkBtn = document.getElementById('settings-unlink');
  if (input) input.value = '';
  if (unlinkBtn) unlinkBtn.classList.add('hidden');
  showSettingsMessage('Linked email removed.');
}

async function loadRequestsView() {
  const loading = document.getElementById('requests-loading');
  const listEl = document.getElementById('requests-list');
  const emptyEl = document.getElementById('requests-empty');
  const errorEl = document.getElementById('requests-error');
  loading.classList.remove('hidden');
  listEl.classList.add('hidden');
  emptyEl.classList.add('hidden');
  errorEl.classList.add('hidden');
  errorEl.textContent = '';
  const res = await fetchWithAuth(`${API}/emails`);
  loading.classList.add('hidden');
  if (!res) return;
  if (!res.ok) {
    errorEl.textContent = 'Failed to load requests.';
    errorEl.classList.remove('hidden');
    return;
  }
  const data = await res.json();
  const emails = data.emails || [];
  if (emails.length === 0) {
    emptyEl.classList.remove('hidden');
    return;
  }
  listEl.innerHTML = `
    <table class="requests-table">
      <thead>
        <tr>
          <th>From</th>
          <th>Subject</th>
          <th>Request</th>
          <th>Date received</th>
        </tr>
      </thead>
      <tbody>
        ${emails.map((e) => `
          <tr class="request-row" data-thread-id="${escapeHtml(String(e.id))}" role="button" tabindex="0">
            <td>${escapeHtml(e.sender || '')}</td>
            <td>${escapeHtml(e.subject || '')}</td>
            <td class="request-body">${escapeHtml((e.body_plain || '').slice(0, 200))}${(e.body_plain || '').length > 200 ? '…' : ''}</td>
            <td>${formatDate(e.received_at)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
  listEl.classList.remove('hidden');
  listEl.querySelectorAll('.request-row').forEach((row) => {
    row.addEventListener('click', () => openRequest(Number(row.dataset.threadId)));
    row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRequest(Number(row.dataset.threadId)); } });
  });
}

function openRequest(threadId) {
  if (!openRequestIds.includes(threadId)) openRequestIds.push(threadId);
  activeRequestId = threadId;
  const navRequestTabs = document.getElementById('nav-request-tabs');
  if (navRequestTabs) navRequestTabs.classList.remove('hidden');
  renderRequestTabs();
  loadThreadView(threadId);
  showView('thread-conversation-view');
}

function switchToRequestTab(threadId) {
  activeRequestId = threadId;
  loadThreadView(threadId);
  showView('thread-conversation-view');
  renderRequestTabs();
}

function closeRequestTab(threadId) {
  openRequestIds = openRequestIds.filter((id) => id !== threadId);
  const navRequestTabs = document.getElementById('nav-request-tabs');
  if (navRequestTabs) navRequestTabs.classList.toggle('hidden', openRequestIds.length === 0);
  renderRequestTabs();
  if (activeRequestId === threadId) {
    if (openRequestIds.length > 0) {
      activeRequestId = openRequestIds[openRequestIds.length - 1];
      loadThreadView(activeRequestId);
      showView('thread-conversation-view');
    } else {
      activeRequestId = null;
      showView('option2-view');
    }
  }
}

async function loadThreadView(threadId) {
  const subjectEl = document.getElementById('thread-conversation-subject');
  const senderEl = document.getElementById('thread-conversation-sender');
  const loadingEl = document.getElementById('thread-loading');
  const listEl = document.getElementById('thread-messages-list');
  const errorEl = document.getElementById('thread-error');
  loadingEl.classList.remove('hidden');
  listEl.classList.add('hidden');
  errorEl.classList.add('hidden');
  errorEl.textContent = '';
  subjectEl.textContent = 'Request';
  if (senderEl) senderEl.textContent = '';
  const detailIds = ['thread-detail-from', 'thread-detail-thread-id', 'thread-detail-first-received', 'thread-detail-created', 'thread-detail-updated'];
  detailIds.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const res = await fetchWithAuth(`${API}/emails/threads/${threadId}`);
  loadingEl.classList.add('hidden');
  if (!res) return;
  if (!res.ok) {
    errorEl.textContent = 'Failed to load conversation.';
    errorEl.classList.remove('hidden');
    return;
  }
  const data = await res.json();
  const thread = data.thread || {};
  const messages = data.messages || [];
  subjectEl.textContent = thread.subject || `Request #${threadId}`;
  if (senderEl) senderEl.textContent = thread.first_sender || '';
  const detailFrom = document.getElementById('thread-detail-from');
  const detailThreadId = document.getElementById('thread-detail-thread-id');
  const detailFirstReceived = document.getElementById('thread-detail-first-received');
  const detailCreated = document.getElementById('thread-detail-created');
  const detailUpdated = document.getElementById('thread-detail-updated');
  if (detailFrom) detailFrom.value = thread.first_sender || '';
  if (detailThreadId) detailThreadId.value = thread.thread_id || '';
  if (detailFirstReceived) detailFirstReceived.value = formatDate(thread.first_received_at) || '';
  if (detailCreated) detailCreated.value = formatDate(thread.created_at) || '';
  if (detailUpdated) detailUpdated.value = formatDate(thread.updated_at) || '';
  listEl.innerHTML = messages.map((m) => {
    const isSupport = (m.sender || '').toLowerCase().includes('support@');
    const side = isSupport ? 'left' : 'right';
    return `
      <div class="thread-message thread-message-${side}">
        <div class="thread-message-bubble">
          <span class="thread-message-sender">${escapeHtml(m.sender || '')}</span>
          <p class="thread-message-body">${escapeHtml(m.body_plain || '')}</p>
          <span class="thread-message-time">${formatDate(m.received_at)}</span>
        </div>
      </div>
    `;
  }).join('');
  listEl.classList.remove('hidden');
}

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

function formatDate(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleString();
  } catch {
    return iso;
  }
}

// Tabs
document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('login-form').classList.toggle('hidden', btn.dataset.tab !== 'login');
    document.getElementById('register-form').classList.toggle('hidden', btn.dataset.tab !== 'register');
    showAuthError('');
    showRegisterError('');
  });
});

// Login
document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  showAuthError('');
  const form = e.target;
  const email = form.email.value.trim();
  const password = form.password.value;
  const res = await fetch(`${API}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    showAuthError(data.error || 'Login failed');
    return;
  }
  setToken(data.token);
  loadDashboard();
});

// Register
document.getElementById('register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  showRegisterError('');
  const form = e.target;
  const name = form.name.value.trim();
  const email = form.email.value.trim().toLowerCase();
  const password = form.password.value;
  const res = await fetch(`${API}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    showRegisterError(data.error || 'Registration failed');
    return;
  }
  setToken(data.token);
  loadDashboard();
});

// Sidebar: Dashboard + Option 2–7
document.querySelectorAll('.sidebar-link[data-view]').forEach((el) => {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    showView(el.dataset.view);
  });
});

// Nav: Profile, Settings, Logout
document.getElementById('nav-profile').addEventListener('click', (e) => {
  e.preventDefault();
  showProfileView();
});
document.getElementById('nav-settings').addEventListener('click', (e) => {
  e.preventDefault();
  showView('settings-view');
});
document.getElementById('settings-save-linked').addEventListener('click', saveLinkedEmail);
document.getElementById('settings-unlink').addEventListener('click', unlinkEmail);
document.getElementById('nav-logout').addEventListener('click', () => {
  setToken(null);
  currentUser = null;
  showView('auth-view');
});


// Logo: go to dashboard when logged in
document.getElementById('nav-logo').addEventListener('click', (e) => {
  e.preventDefault();
  if (getToken()) showView('dashboard-view');
});

// Sidebar: resizable horizontally; narrow = icon-only
const SIDEBAR_WIDTH_KEY = 'sidebarWidth';
const SIDEBAR_MIN = 56;
const SIDEBAR_MAX = 420;
const SIDEBAR_DEFAULT = 220;
const SIDEBAR_NARROW_BREAKPOINT = 100;

function getSidebarWidth() {
  const saved = localStorage.getItem(SIDEBAR_WIDTH_KEY);
  const n = saved ? parseInt(saved, 10) : NaN;
  return Number.isFinite(n) ? Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, n)) : SIDEBAR_DEFAULT;
}
function setSidebarWidth(px) {
  const w = Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, px));
  document.documentElement.style.setProperty('--sidebar-width', `${w}px`);
  localStorage.setItem(SIDEBAR_WIDTH_KEY, String(w));
  updateSidebarNarrow();
}
function updateSidebarNarrow() {
  const sidebarEl = document.getElementById('sidebar');
  if (!sidebarEl) return;
  const w = sidebarEl.getBoundingClientRect().width;
  sidebarEl.classList.toggle('narrow', w < SIDEBAR_NARROW_BREAKPOINT);
}

const sidebar = document.getElementById('sidebar');
const sidebarResizeHandle = document.getElementById('sidebar-resize-handle');
if (sidebar && sidebarResizeHandle) {
  setSidebarWidth(getSidebarWidth());
  const ro = new ResizeObserver(() => updateSidebarNarrow());
  ro.observe(sidebar);
  sidebarResizeHandle.addEventListener('mousedown', (e) => {
    e.preventDefault();
    sidebar.classList.add('sidebar-resizing');
    document.body.classList.add('sidebar-resizing');
    const startX = e.clientX;
    const startWidth = sidebar.getBoundingClientRect().width;
    function onMove(e) {
      const dx = e.clientX - startX;
      setSidebarWidth(startWidth + dx);
    }
    function onUp() {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      sidebar.classList.remove('sidebar-resizing');
      document.body.classList.remove('sidebar-resizing');
    }
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  });
}

// Init
if (getToken()) {
  loadDashboard();
} else {
  showView('auth-view');
}
