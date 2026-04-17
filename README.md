# Dashboard Manager

Home screen dashboard for the Xubuntu kiosk (192.168.1.19) served from the Windows machine (192.168.1.3).

## Install & Run

```bash
cd C:\Users\tod\dashboard-manager
npm install
npm start
```

Then open http://localhost:3000 in your browser.

---

## Adding a Project

Edit `projects.json` and add an entry to the array:

```json
[
  {
    "id": "flightboard",
    "name": "Flight Board",
    "description": "Live departure/arrival tracker",
    "icon": "✈️",
    "color": "#6366f1",
    "port": 3001,
    "repoUrl": "https://github.com/yourusername/flightboard",
    "localPath": "C:\\Users\\tod\\flightboard",
    "startCommand": "node server.js"
  }
]
```

Restart the dashboard server after editing. The tile will appear immediately on the home screen.

### Field reference

| Field | Description |
|---|---|
| `id` | URL-safe slug — used in `/app/<id>` proxy path |
| `name` | Display name on the tile |
| `description` | Short tagline shown below the name |
| `icon` | Emoji or short string |
| `color` | CSS color for the tile accent bar |
| `port` | Port the project's own server listens on |
| `repoUrl` | GitHub URL (for reference — git pull uses `localPath`) |
| `localPath` | Absolute Windows path to the cloned repo |
| `startCommand` | Shell command to start the project (run from `localPath`) |

---

## Auto-Start on Windows Boot (Task Scheduler)

1. Open **Task Scheduler** → *Create Basic Task*
2. Name: `Dashboard Manager`
3. Trigger: **When the computer starts**
4. Action: **Start a program**
   - Program: `C:\Program Files\nodejs\node.exe`
   - Arguments: `server.js`
   - Start in: `C:\Users\tod\dashboard-manager`
5. Finish → open the task → *Properties* → *General* tab:
   - Check **Run whether user is logged on or not**
   - Check **Run with highest privileges**
6. *Settings* tab: uncheck *Stop the task if it runs longer than*
7. Click OK, enter your Windows password.

To verify it starts: restart the machine, then check http://localhost:3000 from another device.

---

## How the Proxy Works

Requests to `/app/<id>` are forwarded to `http://localhost:<port>` with the path prefix stripped. The kiosk URL stays on port 3000 so there are no CORS issues and the browser back button works.

---

## Process Management

- The dashboard server spawns each project as a child process via `child_process.spawn`
- PIDs are tracked in memory; killing the dashboard server (Ctrl+C or SIGTERM) kills all children
- If a child dies unexpectedly it is marked **stopped** — it will not auto-restart
- Use the Admin panel to restart it

---

## Adding a New Project (workflow)

```bash
# 1. Clone the repo
git clone https://github.com/yourusername/myapp C:\Users\tod\myapp

# 2. Install its dependencies
cd C:\Users\tod\myapp && npm install

# 3. Add entry to C:\Users\tod\dashboard-manager\projects.json

# 4. In Admin panel, press Start
```
