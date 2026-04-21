const list           = document.getElementById('projects-list');
const emptyEl        = document.getElementById('empty-admin');
const logEl          = document.getElementById('log-output');
const displayBtnsEl  = document.getElementById('display-buttons');

let localLog = [];

// ── Log panel ─────────────────────────────────────────────────────────────
function appendLog(line) {
  localLog.push(line);
  if (localLog.length > 50) localLog.splice(0, localLog.length - 50);
  renderLog();
}

function renderLog() {
  logEl.textContent = localLog.join('\n');
  logEl.scrollTop = logEl.scrollHeight;
}

function clearLog() {
  localLog = [];
  renderLog();
}

// ── API helpers ───────────────────────────────────────────────────────────
async function api(method, url) {
  try {
    const res = await fetch(url, { method });
    const data = await res.json();
    return data;
  } catch (err) {
    return { ok: false, message: err.message };
  }
}

async function action(id, endpoint, label, btn) {
  btn.disabled = true;
  appendLog(`[${id}] → ${label}...`);
  const data = await api('POST', `/api/projects/${id}/${endpoint}`);
  appendLog(`[${id}] ${data.message || JSON.stringify(data)}`);
  btn.disabled = false;
  poll();
}

// ── Display switcher ─────────────────────────────────────────────────────

let currentDisplayId = null;

function renderDisplayButtons(projects, activeId) {
  currentDisplayId = activeId;
  if (projects.length === 0) {
    displayBtnsEl.innerHTML = '';
    return;
  }
  displayBtnsEl.innerHTML = projects.map(p => `
    <button class="btn ${activeId === p.id ? 'display-active' : ''}"
            id="display-btn-${p.id}"
            onclick="doSwitch('${p.id}', this)">
      ${escHtml(p.icon || '📦')} ${escHtml(p.name)}
    </button>
  `).join('');
}

async function doSwitch(id, btn) {
  const allBtns = displayBtnsEl.querySelectorAll('.btn');
  allBtns.forEach(b => b.disabled = true);
  appendLog(`[display] → Switching ASUS to ${id}...`);
  try {
    const res = await fetch('/api/display/switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId: id }),
    });
    const data = await res.json();
    if (data.ok) {
      appendLog(`[display] Done — active: ${data.activeProjectId}`);
    } else {
      appendLog(`[display] Error: ${data.error || JSON.stringify(data)}`);
    }
  } catch (err) {
    appendLog(`[display] Error: ${err.message}`);
  }
  allBtns.forEach(b => b.disabled = false);
  await fetchServerLogs();
  poll();
}

// ── Render projects ───────────────────────────────────────────────────────
function statusLabel(s) {
  return s === 'running' ? 'Running' : s === 'error' ? 'Error' : 'Stopped';
}

function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function renderProjects(projects) {
  if (projects.length === 0) {
    list.innerHTML = '';
    list.appendChild(emptyEl);
    emptyEl.classList.add('visible');
    return;
  }
  emptyEl.classList.remove('visible');

  list.innerHTML = projects.map(p => `
    <div class="project-card" id="card-${p.id}">
      <div class="project-info">
        <div class="project-name">
          <span class="dot ${p.status}"></span>
          <span>${escHtml(p.icon || '📦')} ${escHtml(p.name)}</span>
          <span style="font-size:0.8rem;font-weight:400;color:var(--muted)">
            ${statusLabel(p.status)}
          </span>
        </div>
        <div class="project-meta">
          port ${p.port} &nbsp;·&nbsp; ${escHtml(p.localPath)}
          ${p.lastPull ? ' &nbsp;·&nbsp; pulled ' + new Date(p.lastPull).toLocaleString() : ''}
        </div>
      </div>
      <div class="project-actions">
        <button class="btn primary" onclick="doAction('${p.id}','start','Start',this)"
          ${p.status === 'running' ? 'disabled' : ''}>▶ Start</button>
        <button class="btn danger" onclick="doAction('${p.id}','stop','Stop',this)"
          ${p.status !== 'running' ? 'disabled' : ''}>■ Stop</button>
        <button class="btn" onclick="doAction('${p.id}','restart','Restart',this)">↺ Restart</button>
        <button class="btn" onclick="doPull('${p.id}',this)">⬇ Pull</button>
      </div>
    </div>
  `).join('');
}

async function doAction(id, endpoint, label, btn) {
  await action(id, endpoint, label, btn);
}

async function doPull(id, btn) {
  btn.disabled = true;
  appendLog(`[${id}] → Pull Updates...`);
  const data = await api('POST', `/api/projects/${id}/pull`);
  appendLog(`[${id}] ${data.message || JSON.stringify(data)}`);
  if (data.restartMessage) appendLog(`[${id}] restart: ${data.restartMessage}`);
  btn.disabled = false;
  poll();
}

// ── Fetch server log ──────────────────────────────────────────────────────
async function fetchServerLogs() {
  try {
    const res = await fetch('/api/logs');
    const lines = await res.json();
    if (lines.length > 0) {
      localLog = lines;
      renderLog();
    }
  } catch (_) {}
}

// ── Polling ───────────────────────────────────────────────────────────────
let lastSig = null;

async function poll() {
  try {
    const [projRes, dispRes] = await Promise.all([
      fetch('/api/projects'),
      fetch('/api/display/state'),
    ]);
    if (!projRes.ok) return;
    const projects = await projRes.json();
    const dispState = dispRes.ok ? await dispRes.json() : { activeProjectId: null };
    const activeId = dispState.activeProjectId;

    const sig = JSON.stringify(projects.map(p => ({ id: p.id, status: p.status })));
    if (sig !== lastSig || activeId !== currentDisplayId) {
      lastSig = sig;
      renderProjects(projects);
      renderDisplayButtons(projects, activeId);
    }
  } catch (_) {}
}

fetchServerLogs();
poll();
setInterval(poll, 5000);
setInterval(fetchServerLogs, 10000);
