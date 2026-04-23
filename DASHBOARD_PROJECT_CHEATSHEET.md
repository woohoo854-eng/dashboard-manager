# Dashboard-Manager Project Cheat Sheet

Quick-reference rules for any new project hooked into this dashboard-manager. Learned the hard way during the FlightBoard build.

---

## Before starting a new project

1. **Measure the kiosk screen:** `ssh tod@192.168.1.19` then `DISPLAY=:0 xrandr | head -5`. Design for that resolution.
2. **Create project folder on local disk, not OneDrive:** `C:\Users\tod\<project-name>`
3. **Pick an unused port** (3001, 3002, 3003... — flightboard has 3001)
4. **Add a stub entry to `projects.json` on day 1** — even before writing code, so you catch proxy/URL issues early

## Adding a project to `projects.json`

**CRITICAL — use this PowerShell pattern to avoid UTF-8 BOM corruption:**

```powershell
$json = @'
[
  {
    "id": "<project-slug>",
    "name": "<Display Name>",
    "description": "<tagline>",
    "icon": "<text or emoji>",
    "color": "#hexcolor",
    "port": 3002,
    "repoUrl": "https://github.com/<org>/<repo>",
    "localPath": "C:\\Users\\tod\\<project-folder>",
    "startCommand": "node server.js"
  }
]
'@
[System.IO.File]::WriteAllText("C:\Users\tod\dashboard-manager\projects.json", $json, (New-Object System.Text.UTF8Encoding $false))
```

**Do NOT use** `Set-Content -Encoding UTF8` — it adds a BOM that silently breaks `JSON.parse` in Node. The dashboard-manager will show "no projects" with no error.

Verify no BOM:

```powershell
$bytes = [System.IO.File]::ReadAllBytes("C:\Users\tod\dashboard-manager\projects.json")
"First 3 bytes: $($bytes[0]),$($bytes[1]),$($bytes[2])"
```

Should start with `91` (that's `[`). If it starts with `239` — BOM, rewrite.

## Project code requirements

The dashboard-manager proxies `/app/<id>/*` to `http://localhost:<port>/*`. For this to work:

1. **All frontend URLs must be relative.** Use `<base href="./">` in `index.html`, then all `fetch()`, `src`, `href` references use bare paths (`api/data`, not `/api/data`).

2. **Trailing slash redirect** is already in the dashboard-manager — projects accessed at `/app/<id>` auto-redirect to `/app/<id>/`. No action needed.

3. **Server listens on its declared port**, binds to `0.0.0.0` not `127.0.0.1`.

4. **Frontend should use `vw`/`vh`** for layout dimensions, plus `overflow: hidden` on html/body/root — so the app fits whatever kiosk screen it's loaded on.

## Starting/stopping projects

- **Open dashboard:** `http://192.168.1.3:3000`
- **Admin panel:** `http://192.168.1.3:3000/admin` — Start, Stop, Restart, Pull buttons
- **Start a project:** Admin panel → Start (projects don't auto-start on dashboard-manager boot)
- **If a project crashes:** it's marked Stopped; click Start to revive

## Debugging

### Dashboard-manager shows "No projects"
BOM in `projects.json` (the `try/catch` silently returns `[]`). Rewrite with the PowerShell pattern above.

### "Cannot GET" errors
Usually the server is running old code. Node zombie process:

```powershell
Get-Process node -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 2
```

Then restart the server.

### Project loads but no CSS/JS
URL is missing trailing slash. The redirect should handle it — if not, check that `<base href="./">` is in `index.html` and all resource URLs are relative.

### Proxy error to `:3000`
Project isn't running. Go to admin panel, click Start.

## Kiosk (ASUS at 192.168.1.19)

- **Auto-launches Chromium** to `http://192.168.1.3:3000` on boot via `~/.config/autostart/kiosk.desktop`
- **Screen: 1600×900** — design to this resolution
- **Refresh remotely:** `ssh tod@192.168.1.19 "DISPLAY=:0 xdotool key ctrl+shift+r"`
- **Restart Chromium remotely:** `ssh tod@192.168.1.19 "pkill chromium"` (autostart will relaunch)

## Useful one-liners

```powershell
# See what's listening on the dashboard ports
netstat -ano | findstr ":3000 :3001 :3002"

# Nuclear option: kill all Node, restart dashboard-manager
Get-Process node -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 2; cd C:\Users\tod\dashboard-manager; npm start

# Tail the dashboard-manager logs while it runs
# (just watch the terminal where npm start is running)
```

---

*See also: `C:\Users\tod\flightboard\LESSONS_LEARNED.md` for the longer writeup of why these rules exist.*
