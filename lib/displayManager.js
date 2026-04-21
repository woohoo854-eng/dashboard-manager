const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');

const ASUS_HOST = 'tod@192.168.1.19';
const BASE_URL = 'http://192.168.1.3:3000';
const STATE_FILE = path.join(__dirname, '..', 'display-state.json');
const KIOSK_DESKTOP = '~/.config/autostart/kiosk.desktop';
const KIOSK_SERVICE = '~/.config/systemd/user/kiosk.service';

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return { activeProjectId: null };
  }
}

function saveState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

function runSsh(cmd, log) {
  return new Promise((resolve, reject) => {
    log(`SSH → ${cmd}`);
    const child = spawn('ssh', [
      '-o', 'BatchMode=yes',
      '-o', 'ConnectTimeout=10',
      ASUS_HOST,
      cmd,
    ]);
    const out = [];
    const errLines = [];
    child.stdout.on('data', d => {
      const s = d.toString().trimEnd();
      if (s) { out.push(s); log(`  ${s}`); }
    });
    child.stderr.on('data', d => {
      const s = d.toString().trimEnd();
      if (s) { errLines.push(s); log(`  stderr: ${s}`); }
    });
    child.on('close', code => {
      if (code === 0) resolve(out.join('\n'));
      else reject(new Error(`SSH exit ${code}${errLines.length ? ': ' + errLines.join(' ') : ''}`));
    });
    child.on('error', e => reject(new Error(`SSH spawn error: ${e.message}`)));
  });
}

function waitForPort(port, log, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs;
    log(`Waiting for port ${port}...`);
    function attempt() {
      http.get(`http://localhost:${port}/`, res => {
        res.resume();
        log(`Port ${port} is responding`);
        resolve();
      }).on('error', () => {
        if (Date.now() > deadline) {
          reject(new Error(`Timed out waiting for port ${port} after ${timeoutMs / 1000}s`));
        } else {
          setTimeout(attempt, 1000);
        }
      });
    }
    attempt();
  });
}

async function switchDisplay(project, pm, log) {
  log('Checking SSH access to ASUS (192.168.1.19)...');
  try {
    await runSsh('echo ok', log);
  } catch (err) {
    throw new Error(
      `SSH to tod@192.168.1.19 failed — passwordless key auth not set up. ` +
      `Run: ssh-copy-id tod@192.168.1.19  Detail: ${err.message}`
    );
  }

  if (pm.getStatus(project.id) !== 'running') {
    log(`Starting ${project.name}...`);
    const r = pm.start(project);
    if (!r.ok) throw new Error(`Failed to start ${project.name}: ${r.message}`);
    await waitForPort(project.port, log);
  } else {
    log(`${project.name} already running on port ${project.port}`);
  }

  const url = `${BASE_URL}/app/${project.id}/`;
  log(`Target URL: ${url}`);

  // Update kiosk.desktop (persists URL across reboots) and the systemd service file,
  // then reload and restart. Doing this in one SSH call avoids the fd-inheritance
  // problem that caused SSH to exit 255 when pkill killed chromium.
  await runSsh(
    `sed -i 's|http://[^ ]*|${url}|g' ${KIOSK_DESKTOP} ${KIOSK_SERVICE}` +
    ` && export XDG_RUNTIME_DIR=/run/user/$(id -u)` +
    ` && systemctl --user daemon-reload` +
    ` && systemctl --user restart kiosk.service`,
    log
  );
  log('Chromium relaunched via kiosk.service');

  saveState({ activeProjectId: project.id });
  log(`Done — ASUS now showing ${project.name}`);

  return { ok: true, activeProjectId: project.id };
}

module.exports = { switchDisplay, loadState };
