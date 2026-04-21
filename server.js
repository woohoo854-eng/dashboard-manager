const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const path = require('path');
const fs = require('fs');

const pm = require('./lib/processManager');
const git = require('./lib/gitOps');
const display = require('./lib/displayManager');

const app = express();
const PORT = 3000;
const PROJECTS_FILE = path.join(__dirname, 'projects.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── Project registry helpers ─────────────────────────────────────────────────

function loadProjects() {
  try {
    return JSON.parse(fs.readFileSync(PROJECTS_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function findProject(id) {
  return loadProjects().find(p => p.id === id);
}

// ── API ──────────────────────────────────────────────────────────────────────

app.get('/api/projects', (req, res) => {
  const projects = loadProjects().map(p => ({
    ...p,
    status: pm.getStatus(p.id),
  }));
  res.json(projects);
});

app.post('/api/projects/:id/start', (req, res) => {
  const project = findProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const result = pm.start(project);
  res.json(result);
});

app.post('/api/projects/:id/stop', (req, res) => {
  const project = findProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const result = pm.stop(project.id);
  res.json(result);
});

app.post('/api/projects/:id/restart', (req, res) => {
  const project = findProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const result = pm.restart(project);
  res.json(result);
});

app.post('/api/projects/:id/pull', async (req, res) => {
  const project = findProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const result = await git.pull(project, pm.appendLog);
  if (result.ok) {
    const restart = pm.restart(project);
    result.restartMessage = restart.message;
  }
  res.json(result);
});

app.get('/api/logs', (req, res) => {
  const { id } = req.query;
  const lines = id ? pm.getLog(id) : pm.getAllLogs();
  res.json(lines);
});

// ── Display switcher ─────────────────────────────────────────────────────────

app.get('/api/display/state', (req, res) => {
  res.json(display.loadState());
});

app.post('/api/display/switch', async (req, res) => {
  const { projectId } = req.body;
  const project = findProject(projectId);
  if (!project) return res.status(404).json({ ok: false, error: 'Project not found' });

  const log = (line) => pm.appendLog('display', line);
  try {
    const result = await display.switchDisplay(project, pm, log);
    res.json(result);
  } catch (err) {
    log(`ERROR: ${err.message}`);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── Dynamic proxy for /app/:id ────────────────────────────────────────────────

app.get('/app/:id', (req, res, next) => {
  if (req.originalUrl === `/app/${req.params.id}`) {
    return res.redirect(301, `/app/${req.params.id}/`);
  }
  next();
});

app.use('/app/:id', (req, res, next) => {
  const project = findProject(req.params.id);
  if (!project) {
    return res.status(404).send(`
      <html><body style="background:#111;color:#fff;font-family:sans-serif;padding:2rem">
        <h2>Project not found</h2>
        <a href="/" style="color:#60a5fa">← Back to dashboard</a>
      </body></html>
    `);
  }

  // Strip /app/:id prefix before forwarding
  const proxy = createProxyMiddleware({
    target: `http://localhost:${project.port}`,
    changeOrigin: true,
    pathRewrite: { [`^/app/${project.id}`]: '' },
    on: {
      error: (err, req, res) => {
        res.status(502).send(`
          <html><body style="background:#111;color:#fff;font-family:sans-serif;padding:2rem">
            <h2>Cannot reach ${project.name}</h2>
            <p style="color:#9ca3af">${err.message}</p>
            <a href="/" style="color:#60a5fa">← Back to dashboard</a>
          </body></html>
        `);
      },
    },
  });
  proxy(req, res, next);
});

// ── Page routes ───────────────────────────────────────────────────────────────

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

// ── Startup & shutdown ────────────────────────────────────────────────────────

const server = app.listen(PORT, () => {
  console.log(`Dashboard Manager running at http://localhost:${PORT}`);
  console.log(`Admin panel at http://localhost:${PORT}/admin`);
});

function shutdown() {
  console.log('\nShutting down — killing child processes...');
  pm.stopAll();
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
