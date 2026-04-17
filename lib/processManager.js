const { spawn } = require('child_process');
const path = require('path');

const MAX_LOG_LINES = 50;

// projectId -> { process, pid, status: 'running'|'stopped'|'error', startedAt }
const processes = new Map();
// projectId -> string[]
const logs = new Map();

function appendLog(projectId, line) {
  if (!logs.has(projectId)) logs.set(projectId, []);
  const buf = logs.get(projectId);
  buf.push(`[${new Date().toLocaleTimeString()}] ${line}`);
  if (buf.length > MAX_LOG_LINES) buf.splice(0, buf.length - MAX_LOG_LINES);
}

function getLog(projectId) {
  return logs.get(projectId) || [];
}

function getAllLogs() {
  const combined = [];
  for (const [id, lines] of logs.entries()) {
    for (const line of lines) combined.push(`[${id}] ${line}`);
  }
  return combined.slice(-MAX_LOG_LINES);
}

function getStatus(projectId) {
  const entry = processes.get(projectId);
  if (!entry) return 'stopped';
  return entry.status;
}

function start(project) {
  if (processes.has(project.id)) {
    const entry = processes.get(project.id);
    if (entry.status === 'running') {
      appendLog(project.id, `Already running (pid ${entry.pid})`);
      return { ok: false, message: 'Already running' };
    }
  }

  const parts = project.startCommand.split(/\s+/);
  const cmd = parts[0];
  const args = parts.slice(1);

  const cwd = project.localPath;
  appendLog(project.id, `Starting: ${project.startCommand} in ${cwd}`);

  let child;
  try {
    child = spawn(cmd, args, {
      cwd,
      shell: true,
      env: { ...process.env, PORT: String(project.port) },
      windowsHide: true,
    });
  } catch (err) {
    appendLog(project.id, `Spawn error: ${err.message}`);
    processes.set(project.id, { process: null, pid: null, status: 'error', startedAt: null });
    return { ok: false, message: err.message };
  }

  processes.set(project.id, {
    process: child,
    pid: child.pid,
    status: 'running',
    startedAt: new Date().toISOString(),
  });

  child.stdout.on('data', d => appendLog(project.id, d.toString().trimEnd()));
  child.stderr.on('data', d => appendLog(project.id, `ERR: ${d.toString().trimEnd()}`));

  child.on('exit', (code, signal) => {
    const msg = signal ? `killed (${signal})` : `exited (code ${code})`;
    appendLog(project.id, `Process ${msg}`);
    const entry = processes.get(project.id);
    if (entry && entry.pid === child.pid) {
      processes.set(project.id, { process: null, pid: null, status: code === 0 ? 'stopped' : 'error', startedAt: null });
    }
  });

  appendLog(project.id, `Started with pid ${child.pid}`);
  return { ok: true, message: `Started pid ${child.pid}` };
}

function stop(projectId) {
  const entry = processes.get(projectId);
  if (!entry || entry.status !== 'running' || !entry.process) {
    appendLog(projectId, 'Stop requested but not running');
    return { ok: false, message: 'Not running' };
  }
  appendLog(projectId, `Stopping pid ${entry.pid}`);
  try {
    entry.process.kill('SIGTERM');
  } catch (e) {
    appendLog(projectId, `Kill error: ${e.message}`);
  }
  processes.set(projectId, { process: null, pid: null, status: 'stopped', startedAt: null });
  return { ok: true, message: 'Stopped' };
}

function restart(project) {
  stop(project.id);
  return start(project);
}

function stopAll() {
  for (const [id, entry] of processes.entries()) {
    if (entry.status === 'running' && entry.process) {
      try { entry.process.kill('SIGTERM'); } catch (_) {}
    }
  }
}

module.exports = { start, stop, restart, stopAll, getStatus, getLog, getAllLogs, appendLog };
