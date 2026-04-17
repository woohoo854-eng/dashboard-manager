# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install     # first-time setup
npm start       # start the server on port 3000
node server.js  # equivalent to npm start
```

There are no tests, linter, or build step. The server runs directly with Node; no compilation needed.

## Architecture

This is a single-process Node/Express server that acts as a **process supervisor** and **reverse proxy** for a set of child apps.

### Data flow

- `projects.json` is the sole source of truth — it is read from disk on **every API request** (no in-memory cache). Editing the file takes effect immediately without a server restart.
- `lib/processManager.js` holds all runtime state (PIDs, statuses, log ring buffers) in **module-level Maps**. This state is lost on server restart — there is no persistence of which projects were running.
- `lib/gitOps.js` is stateless; it just wraps `git -C <localPath> pull`.

### Request routing (in order)

1. `express.static` serves `public/` (CSS, JS, HTML assets)
2. `/api/*` — JSON REST endpoints (projects list, start/stop/restart/pull, logs)
3. `/app/:id` — dynamic reverse proxy: looks up the project's port, creates a `http-proxy-middleware` instance per request, strips the `/app/<id>` prefix, forwards to `http://localhost:<port>`
4. `/` and `/admin` — serve their respective HTML files from `public/`

### Frontend

Plain HTML/CSS/JS, no build tooling. Two pages:

- `public/index.html` + `public/js/home.js` — tile grid, polls `/api/projects` every 5 s, renders status dots, handles the empty state
- `public/admin.html` + `public/js/admin.js` — per-project Start/Stop/Restart/Pull buttons, log panel that polls `/api/logs` every 10 s
- `public/css/style.css` — shared dark-theme variables and `.dot` status indicator styles used by both pages

### Process lifecycle

`processManager.start()` spawns with `shell: true` and injects `PORT=<project.port>` into the child's env. Child stdout/stderr are captured into a 50-line ring buffer per project. Unexpected exits set status to `stopped` or `error` — **no auto-restart**. `stopAll()` is called on SIGINT/SIGTERM so children are cleaned up with the server.

### Adding a project

Add an entry to `projects.json` — the next API poll picks it up. The project must already be cloned to `localPath` before Start or Pull will work.
