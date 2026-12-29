# LaunchPlaces

A fast, zero-dependency web app that tracks **every place a project was launched** alongside a curated directory of launch boards, communities, and directories—built to run directly on **GitHub Pages** (`https://launchplaces.github.io`).

## Features

- **Project Launch Log**: Organize projects and record every platform where each project was launched (direct launch URL, date, status, upvotes, comments, visits, and notes). Switch between grouped Project Cards and a full Timeline Table.
- **Curated Launch Directory**: Browse 26+ real launch platforms (Product Hunt, Hacker News Show HN, DevHunt, BetaList, Uneed, Peerlist, Reddit communities, evergreen SEO directories, AI directories, and newsletters) with submission links, pricing, audience notes, and launch tips.
- **Coverage Matrix**: Visual Projects × Platforms grid showing launch statuses and gaps at a glance. Click any cell to log or update a launch.
- **GitHub Pages Data Workflow**:
  - Canonical data lives in [`data/launches.json`](data/launches.json).
  - Edits made in the browser are saved automatically to `localStorage`.
  - Export updated `launches.json`, spreadsheet-ready CSV, or a formatted Markdown Launch Report with one click.
  - Built-in **Submit via GitHub** links + `.github/ISSUE_TEMPLATE/` forms for community launch and platform submissions.

## Updating Live Data on GitHub Pages

1. Add or edit projects, launches, and platforms directly in the LaunchPlaces UI.
2. Click **Data** in the top bar → **Download `launches.json`**.
3. Commit the downloaded file to `data/launches.json` in `Launchplaces/launchplaces.github.io`.
4. GitHub Pages automatically serves the updated dataset at `https://launchplaces.github.io`.

## Files

- `index.html` — Application shell and modals
- `styles.css` — Responsive light/dark theme styling
- `app.js` — Client-side state, filtering, matrix, export/import, and GitHub issue links
- `data/launches.json` — Canonical JSON dataset
- `data/seed-data.js` — Offline fallback mirror for opening `index.html` directly via `file://`
- `.github/ISSUE_TEMPLATE/` — Structured GitHub Issue forms for launch & platform submissions
