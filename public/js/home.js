// ── Clock ─────────────────────────────────────────────────────────────────
const clockEl = document.getElementById('clock');
const dateEl  = document.getElementById('date');

function tickClock() {
  const now = new Date();
  clockEl.textContent = now.toLocaleTimeString('en-US', { hour12: false });
  dateEl.textContent  = '\u00a0\u00a0' + now.toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric'
  });
}
tickClock();
setInterval(tickClock, 1000);

// ── Tile rendering ────────────────────────────────────────────────────────
const grid  = document.getElementById('grid');
const empty = document.getElementById('empty');

let lastProjects = null;

function statusLabel(status) {
  if (status === 'running') return 'Running';
  if (status === 'error')   return 'Error';
  return 'Stopped';
}

function renderTiles(projects) {
  // Skip re-render if nothing changed
  const sig = JSON.stringify(projects.map(p => ({ id: p.id, status: p.status })));
  if (sig === lastProjects) return;
  lastProjects = sig;

  if (projects.length === 0) {
    grid.innerHTML = '';
    empty.classList.add('visible');
    return;
  }

  empty.classList.remove('visible');

  grid.innerHTML = projects.map(p => `
    <div class="tile" style="--tile-color:${p.color || 'var(--accent)'}"
         onclick="openApp('${p.id}')">
      <div class="tile-header">
        <span class="tile-icon">${p.icon || '📦'}</span>
        <span class="tile-name">${escHtml(p.name)}</span>
      </div>
      <div class="tile-desc">${escHtml(p.description || '')}</div>
      <div class="tile-status">
        <span class="dot ${p.status}"></span>
        <span>${statusLabel(p.status)}</span>
      </div>
    </div>
  `).join('');
}

function openApp(id) {
  window.location.href = `/app/${id}`;
}

function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── Status polling ────────────────────────────────────────────────────────
async function poll() {
  try {
    const res = await fetch('/api/projects');
    if (!res.ok) return;
    const projects = await res.json();
    renderTiles(projects);
  } catch (_) {}
}

poll();
setInterval(poll, 5000);
