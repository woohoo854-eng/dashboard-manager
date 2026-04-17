const { execFile } = require('child_process');
const fs = require('fs');

function pull(project, logFn) {
  return new Promise((resolve) => {
    const { localPath, id } = project;

    if (!fs.existsSync(localPath)) {
      const msg = `localPath does not exist: ${localPath} — clone the repo first`;
      logFn(id, msg);
      return resolve({ ok: false, message: msg });
    }

    logFn(id, `git pull in ${localPath}`);

    execFile('git', ['-C', localPath, 'pull'], { shell: true }, (err, stdout, stderr) => {
      if (stdout) logFn(id, stdout.trimEnd());
      if (stderr) logFn(id, stderr.trimEnd());
      if (err) {
        logFn(id, `git pull failed: ${err.message}`);
        return resolve({ ok: false, message: err.message });
      }
      logFn(id, 'git pull complete');
      resolve({ ok: true, message: stdout.trim() || 'Already up to date.' });
    });
  });
}

module.exports = { pull };
