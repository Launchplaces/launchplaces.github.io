/* ==========================================================================
   LaunchPlaces — Client-Side Application Logic
   Zero dependencies · Works on GitHub Pages & local file://
   ========================================================================== */

(function () {
  "use strict";

  const STORAGE_KEY = "launchplaces_state_v1";
  const THEME_KEY = "launchplaces_theme";
  const DEFAULT_REPO = "Launchplaces/launchplaces.github.io";

  const STATUS_META = {
    featured: { label: "★ Featured", className: "status-featured", rank: 4 },
    live: { label: "● Live", className: "status-live", rank: 3 },
    submitted: { label: "◔ Submitted", className: "status-submitted", rank: 2 },
    planned: { label: "○ Planned", className: "status-planned", rank: 1 },
  };

  let repoBaseline = null;
  let state = {
    meta: { siteName: "LaunchPlaces", githubRepo: DEFAULT_REPO, lastUpdated: todayISO(), version: "1.0.0" },
    projects: [],
    launches: [],
    platforms: [],
  };

  const ui = {
    activeTab: "tracker",
    trackerMode: "cards",
    trackerSearch: "",
    trackerProject: "all",
    trackerStatus: "all",
    trackerSort: "newest",
    dirSearch: "",
    dirCategory: "all",
    dirPricing: "all",
    dirImpact: "all",
    dirSort: "impact",
    matrixCategory: "all",
    matrixOnlyActive: false,
    hasLocalEdits: false,
    returnToLaunchModal: false,
  };

  /* ------------------------------------------------------------------------
     Utilities
     ------------------------------------------------------------------------ */
  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(url) {
    if (!url) return "";
    const trimmed = String(url).trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
  }

  function formatNumber(n) {
    const num = Number(n) || 0;
    return num.toLocaleString();
  }

  function formatDate(iso) {
    if (!iso) return "—";
    const parts = iso.split("-");
    if (parts.length !== 3) return iso;
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const mIdx = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    return `${months[mIdx] || parts[1]} ${day}, ${parts[0]}`;
  }

  function cloneData(data) {
    return JSON.parse(JSON.stringify(data));
  }

  function getRepoSlug() {
    return (state.meta && state.meta.githubRepo) || DEFAULT_REPO;
  }

  function showToast(message) {
    const stack = document.getElementById("toast-stack");
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(6px)";
      el.style.transition = "opacity 0.2s ease, transform 0.2s ease";
      setTimeout(() => el.remove(), 220);
    }, 2800);
  }

  /* ------------------------------------------------------------------------
     Theme Handling
     ------------------------------------------------------------------------ */
  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "dark" || saved === "light") {
      document.documentElement.setAttribute("data-theme", saved);
    } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      document.documentElement.setAttribute("data-theme", "dark");
    }
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(THEME_KEY, next);
  }

  /* ------------------------------------------------------------------------
     Data Loading & Local Persistence
     ------------------------------------------------------------------------ */
  async function loadInitialData() {
    let fetched = null;
    try {
      const res = await fetch("data/launches.json", { cache: "no-store" });
      if (res.ok) {
        fetched = await res.json();
      }
    } catch (_err) {
      // Fallback for file:// protocol where fetch() may be blocked by CORS
    }

    repoBaseline = cloneData(fetched || window.LAUNCHPLACES_SEED || state);

    const savedRaw = localStorage.getItem(STORAGE_KEY);
    if (savedRaw) {
      try {
        const parsed = JSON.parse(savedRaw);
        if (Array.isArray(parsed.projects) && Array.isArray(parsed.launches) && Array.isArray(parsed.platforms)) {
          state = parsed;
          ui.hasLocalEdits = true;
          return;
        }
      } catch (_err) {
        localStorage.removeItem(STORAGE_KEY);
      }
    }

    state = cloneData(repoBaseline);
    ui.hasLocalEdits = false;
  }

  function persistState() {
    state.meta = {
      ...(state.meta || {}),
      siteName: "LaunchPlaces",
      githubRepo: getRepoSlug(),
      lastUpdated: todayISO(),
      version: "1.0.0",
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    ui.hasLocalEdits = true;
    renderAll();
  }

  function resetToRepoData() {
    localStorage.removeItem(STORAGE_KEY);
    state = cloneData(repoBaseline);
    ui.hasLocalEdits = false;
    renderAll();
    showToast("Reloaded canonical repository dataset.");
  }

  /* ------------------------------------------------------------------------
     Lookups
     ------------------------------------------------------------------------ */
  function getProject(id) {
    return state.projects.find((p) => p.id === id);
  }

  function getPlatform(id) {
    return state.platforms.find((p) => p.id === id);
  }

  function getPlatformCategories() {
    const set = new Set(state.platforms.map((p) => p.category || "Other"));
    return Array.from(set);
  }

  function getLaunchesForProject(projectId) {
    return state.launches.filter((l) => l.projectId === projectId);
  }

  function getLaunchCountForPlatform(platformId) {
    return state.launches.filter((l) => l.platformId === platformId).length;
  }

  /* ------------------------------------------------------------------------
     Rendering: Stats, Select Options & Unsaved Indicator
     ------------------------------------------------------------------------ */
  function renderStats() {
    const totalProjects = state.projects.length;
    const totalLaunches = state.launches.length;
    const totalPlatforms = state.platforms.length;

    const liveCount = state.launches.filter((l) => l.status === "live" || l.status === "featured").length;
    const plannedCount = state.launches.filter((l) => l.status === "planned" || l.status === "submitted").length;
    const totalUpvotes = state.launches.reduce((sum, l) => sum + (Number(l.upvotes) || 0), 0);
    const totalTraffic = state.launches.reduce((sum, l) => sum + (Number(l.traffic) || 0), 0);
    const freeCount = state.platforms.filter((p) => p.pricing === "Free").length;

    document.getElementById("count-launches").textContent = totalLaunches;
    document.getElementById("count-platforms").textContent = totalPlatforms;

    document.getElementById("stat-projects").textContent = formatNumber(totalProjects);
    document.getElementById("stat-projects-sub").textContent =
      totalProjects === 1 ? "1 active launch portfolio" : `${totalProjects} active launch portfolios`;

    document.getElementById("stat-launches").textContent = formatNumber(totalLaunches);
    document.getElementById("stat-launches-sub").textContent = `${liveCount} live/featured · ${plannedCount} upcoming`;

    document.getElementById("stat-platforms").textContent = formatNumber(totalPlatforms);
    document.getElementById("stat-platforms-sub").textContent = `${freeCount} free · ${totalPlatforms - freeCount} freemium/paid`;

    document.getElementById("stat-engagement").textContent = formatNumber(totalUpvotes);
    document.getElementById("stat-engagement-sub").textContent = `Upvotes · ${formatNumber(totalTraffic)} visits tracked`;

    const indicator = document.getElementById("btn-unsaved-indicator");
    indicator.classList.toggle("hidden", !ui.hasLocalEdits);
  }

  function renderFilterOptions() {
    // Tracker project filter
    const projFilter = document.getElementById("tracker-filter-project");
    const prevProj = projFilter.value;
    projFilter.innerHTML = `<option value="all">All Projects (${state.projects.length})</option>` +
      state.projects.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join("");
    projFilter.value = state.projects.some((p) => p.id === prevProj) ? prevProj : "all";
    ui.trackerProject = projFilter.value;

    // Matrix category filter
    const matFilter = document.getElementById("matrix-filter-category");
    const prevCat = matFilter.value;
    const cats = getPlatformCategories();
    matFilter.innerHTML = `<option value="all">All Platform Categories</option>` +
      cats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
    matFilter.value = cats.includes(prevCat) ? prevCat : "all";
    ui.matrixCategory = matFilter.value;
  }

  /* ------------------------------------------------------------------------
     Rendering: View 1 — Launch Log (Projects & Timeline)
     ------------------------------------------------------------------------ */
  function getFilteredLaunches() {
    const q = ui.trackerSearch.trim().toLowerCase();
    return state.launches.filter((launch) => {
      if (ui.trackerProject !== "all" && launch.projectId !== ui.trackerProject) return false;
      if (ui.trackerStatus !== "all" && launch.status !== ui.trackerStatus) return false;
      if (!q) return true;
      const proj = getProject(launch.projectId);
      const plat = getPlatform(launch.platformId);
      const haystack = [
        proj ? proj.name : "",
        proj ? proj.tagline : "",
        proj ? proj.category : "",
        plat ? plat.name : "",
        plat ? plat.category : "",
        launch.launchUrl || "",
        launch.notes || "",
        launch.status || "",
      ].join(" ").toLowerCase();
      return haystack.includes(q);
    });
  }

  function sortLaunches(list) {
    const copy = [...list];
    if (ui.trackerSort === "upvotes") {
      copy.sort((a, b) => (b.upvotes || 0) - (a.upvotes || 0));
    } else if (ui.trackerSort === "traffic") {
      copy.sort((a, b) => (b.traffic || 0) - (a.traffic || 0));
    } else if (ui.trackerSort === "name") {
      copy.sort((a, b) => {
        const pa = (getProject(a.projectId)?.name || "").toLowerCase();
        const pb = (getProject(b.projectId)?.name || "").toLowerCase();
        return pa.localeCompare(pb);
      });
    } else {
      copy.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
    }
    return copy;
  }

  function renderTracker() {
    const container = document.getElementById("tracker-content");
    const filteredLaunches = sortLaunches(getFilteredLaunches());

    if (ui.trackerMode === "table") {
      renderTimelineTable(container, filteredLaunches);
      return;
    }

    // Grouped by project cards
    const q = ui.trackerSearch.trim().toLowerCase();
    let projectsToShow = state.projects.filter((proj) => {
      if (ui.trackerProject !== "all" && proj.id !== ui.trackerProject) return false;
      const matchingLaunches = filteredLaunches.filter((l) => l.projectId === proj.id);
      if (matchingLaunches.length > 0) return true;
      // Show project with 0 launches if no status filter is active and it matches search
      if (ui.trackerStatus !== "all") return false;
      if (!q) return true;
      return `${proj.name} ${proj.tagline} ${proj.category || ""}`.toLowerCase().includes(q);
    });

    // Sort projects based on selected sort
    projectsToShow = [...projectsToShow].sort((a, b) => {
      if (ui.trackerSort === "name") return a.name.localeCompare(b.name);
      const la = filteredLaunches.filter((l) => l.projectId === a.id);
      const lb = filteredLaunches.filter((l) => l.projectId === b.id);
      if (ui.trackerSort === "upvotes") {
        const ua = la.reduce((s, x) => s + (x.upvotes || 0), 0);
        const ub = lb.reduce((s, x) => s + (x.upvotes || 0), 0);
        return ub - ua;
      }
      if (ui.trackerSort === "traffic") {
        const ta = la.reduce((s, x) => s + (x.traffic || 0), 0);
        const tb = lb.reduce((s, x) => s + (x.traffic || 0), 0);
        return tb - ta;
      }
      const latestA = la[0]?.date || "";
      const latestB = lb[0]?.date || "";
      return latestB.localeCompare(latestA);
    });

    if (projectsToShow.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>No matching launches found</h3>
          <p>Try clearing your search or status filter, or log a new project launch.</p>
          <button class="btn btn-primary" data-action="open-new-launch">+ Log a Launch</button>
        </div>
      `;
      return;
    }

    const totalPlatforms = Math.max(state.platforms.length, 1);

    container.innerHTML = `<div class="project-stack">` + projectsToShow.map((proj) => {
      const projLaunches = filteredLaunches.filter((l) => l.projectId === proj.id);
      const allProjLaunches = getLaunchesForProject(proj.id);
      const uniquePlatforms = new Set(allProjLaunches.map((l) => l.platformId)).size;
      const pct = Math.min(100, Math.round((uniquePlatforms / totalPlatforms) * 100));
      const upvotes = allProjLaunches.reduce((s, x) => s + (Number(x.upvotes) || 0), 0);
      const initial = (proj.name || "P").trim().charAt(0).toUpperCase();
      const accentColor = proj.color || "#FF5A1F";

      const launchesHtml = projLaunches.length > 0
        ? `<div class="launch-list">${projLaunches.map((l) => renderLaunchCardHtml(l)).join("")}</div>`
        : `<div style="padding: 18px 22px; color: var(--ink-muted); font-size: 0.88rem;">No launch placements logged yet for this project. Click <strong>+ Log Place</strong> above to add the first one.</div>`;

      return `
        <article class="project-card">
          <div class="project-card-header">
            <div class="project-identity">
              <div class="project-avatar" style="background:${escapeHtml(accentColor)}">${escapeHtml(initial)}</div>
              <div>
                <div class="project-title-row">
                  <h3>${escapeHtml(proj.name)}</h3>
                  ${proj.category ? `<span class="meta-tag">${escapeHtml(proj.category)}</span>` : ""}
                  ${proj.launchQuarter ? `<span class="meta-tag">${escapeHtml(proj.launchQuarter)}</span>` : ""}
                </div>
                <p class="project-tagline">${escapeHtml(proj.tagline)}</p>
                <div class="project-links">
                  ${proj.website ? `<a href="${escapeHtml(safeUrl(proj.website))}" target="_blank" rel="noopener noreferrer">Website ↗</a>` : ""}
                  ${proj.repo ? `<a href="${escapeHtml(safeUrl(proj.repo))}" target="_blank" rel="noopener noreferrer">Repository ↗</a>` : ""}
                  <span>${allProjLaunches.length} place${allProjLaunches.length === 1 ? "" : "s"} logged · ${formatNumber(upvotes)} upvotes</span>
                </div>
              </div>
            </div>

            <div class="project-header-right">
              <div class="project-actions">
                <button class="btn btn-primary btn-xs" data-action="add-launch-for-project" data-project-id="${escapeHtml(proj.id)}">+ Log Place</button>
                <button class="btn btn-secondary btn-xs" data-action="copy-project-md" data-project-id="${escapeHtml(proj.id)}" title="Copy Markdown launch list for this project">Copy MD</button>
                <button class="btn btn-ghost btn-xs" data-action="edit-project" data-project-id="${escapeHtml(proj.id)}">Edit</button>
              </div>
              <div class="coverage-bar-wrap" title="Platforms launched on out of ${totalPlatforms} curated platforms">
                <span>${uniquePlatforms}/${totalPlatforms} platforms</span>
                <div class="coverage-track">
                  <div class="coverage-fill" style="width:${pct}%; background:${escapeHtml(accentColor)}"></div>
                </div>
              </div>
            </div>
          </div>
          ${launchesHtml}
        </article>
      `;
    }).join("") + `</div>`;
  }

  function renderLaunchCardHtml(launch) {
    const plat = getPlatform(launch.platformId);
    const meta = STATUS_META[launch.status] || STATUS_META.live;
    const platName = plat ? plat.name : launch.platformId;
    return `
      <div class="launch-item">
        <div class="launch-item-top">
          <div>
            <span class="launch-platform-name">${escapeHtml(platName)}</span>
            <span class="launch-date">${escapeHtml(formatDate(launch.date))}</span>
          </div>
          <span class="status-pill ${meta.className}">${meta.label}</span>
        </div>
        ${launch.notes ? `<p class="launch-notes">${escapeHtml(launch.notes)}</p>` : ""}
        <div class="launch-metrics">
          <span>▲ ${formatNumber(launch.upvotes)}</span>
          <span>💬 ${formatNumber(launch.comments)}</span>
          <span>👁 ${formatNumber(launch.traffic)} visits</span>
        </div>
        <div class="launch-item-footer">
          <a class="launch-link" href="${escapeHtml(safeUrl(launch.launchUrl))}" target="_blank" rel="noopener noreferrer">
            Open Launch Post ↗
          </a>
          <button class="btn btn-ghost btn-xs" data-action="edit-launch" data-launch-id="${escapeHtml(launch.id)}">Edit</button>
        </div>
      </div>
    `;
  }

  function renderTimelineTable(container, launches) {
    if (launches.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>No launches match these filters</h3>
          <p>Adjust your search or log a new project launch.</p>
          <button class="btn btn-primary" data-action="open-new-launch">+ Log a Launch</button>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="table-card">
        <table class="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Project</th>
              <th>Launch Place</th>
              <th>Status</th>
              <th>Upvotes</th>
              <th>Visits</th>
              <th>Notes</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${launches.map((l) => {
              const proj = getProject(l.projectId);
              const plat = getPlatform(l.platformId);
              const meta = STATUS_META[l.status] || STATUS_META.live;
              return `
                <tr>
                  <td class="mono-cell">${escapeHtml(formatDate(l.date))}</td>
                  <td><strong>${escapeHtml(proj ? proj.name : l.projectId)}</strong></td>
                  <td>
                    <a class="launch-link" href="${escapeHtml(safeUrl(l.launchUrl))}" target="_blank" rel="noopener noreferrer">
                      ${escapeHtml(plat ? plat.name : l.platformId)} ↗
                    </a>
                  </td>
                  <td><span class="status-pill ${meta.className}">${meta.label}</span></td>
                  <td class="mono-cell">▲ ${formatNumber(l.upvotes)}</td>
                  <td class="mono-cell">${formatNumber(l.traffic)}</td>
                  <td style="max-width: 280px; color: var(--ink-secondary); font-size: 0.83rem;">${escapeHtml(l.notes || "—")}</td>
                  <td>
                    <button class="btn btn-ghost btn-xs" data-action="edit-launch" data-launch-id="${escapeHtml(l.id)}">Edit</button>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     Rendering: View 2 — Curated Launch Directory
     ------------------------------------------------------------------------ */
  function renderDirectory() {
    const chipsWrap = document.getElementById("dir-category-chips");
    const categories = ["all", ...getPlatformCategories()];
    chipsWrap.innerHTML = categories.map((cat) => {
      const count = cat === "all"
        ? state.platforms.length
        : state.platforms.filter((p) => p.category === cat).length;
      const label = cat === "all" ? `All (${count})` : `${cat} (${count})`;
      const active = ui.dirCategory === cat ? "is-active" : "";
      return `<button class="chip ${active}" data-dir-category="${escapeHtml(cat)}">${escapeHtml(label)}</button>`;
    }).join("");

    const q = ui.dirSearch.trim().toLowerCase();
    let list = state.platforms.filter((p) => {
      if (ui.dirCategory !== "all" && p.category !== ui.dirCategory) return false;
      if (ui.dirPricing !== "all" && p.pricing !== ui.dirPricing) return false;
      if (ui.dirImpact !== "all" && p.impact !== ui.dirImpact) return false;
      if (!q) return true;
      return `${p.name} ${p.category} ${p.audience || ""} ${p.tips || ""} ${p.pricing}`.toLowerCase().includes(q);
    });

    if (ui.dirSort === "name") {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else if (ui.dirSort === "logged") {
      list.sort((a, b) => getLaunchCountForPlatform(b.id) - getLaunchCountForPlatform(a.id) || a.name.localeCompare(b.name));
    } else {
      const rank = { High: 2, Medium: 1 };
      list.sort((a, b) => (rank[b.impact] || 0) - (rank[a.impact] || 0) || getLaunchCountForPlatform(b.id) - getLaunchCountForPlatform(a.id));
    }

    const grid = document.getElementById("directory-grid");
    if (list.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <h3>No platforms match your filters</h3>
          <p>Try broadening your search or add a custom launch platform to the directory.</p>
          <button class="btn btn-secondary" data-action="open-add-platform">+ Add Platform</button>
        </div>
      `;
      return;
    }

    grid.innerHTML = list.map((p) => {
      const usedCount = getLaunchCountForPlatform(p.id);
      const pricingClass = p.pricing === "Free" ? "badge-free" : "";
      const impactClass = p.impact === "High" ? "badge-high" : "";
      const submitHref = safeUrl(p.submitUrl || p.url);
      return `
        <article class="platform-card">
          <div class="platform-card-top">
            <div>
              <h3><a href="${escapeHtml(safeUrl(p.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.name)} ↗</a></h3>
            </div>
            <div class="platform-badges">
              <span class="badge ${pricingClass}">${escapeHtml(p.pricing || "Free")}</span>
              ${p.impact ? `<span class="badge ${impactClass}">${escapeHtml(p.impact)} Impact</span>` : ""}
            </div>
          </div>

          <div class="platform-badges">
            <span class="badge">${escapeHtml(p.category || "Directory")}</span>
            ${p.turnaround ? `<span class="badge">⏱ ${escapeHtml(p.turnaround)}</span>` : ""}
          </div>

          <div class="platform-meta">
            ${p.audience ? `<div><strong>Audience:</strong> ${escapeHtml(p.audience)}</div>` : ""}
          </div>

          ${p.tips ? `<p class="platform-tips"><strong>Tip:</strong> ${escapeHtml(p.tips)}</p>` : ""}

          <div class="platform-card-footer">
            <span class="used-counter">${usedCount} logged launch${usedCount === 1 ? "" : "es"}</span>
            <div style="display:flex; gap:6px;">
              <a class="btn btn-ghost btn-xs" href="${escapeHtml(submitHref)}" target="_blank" rel="noopener noreferrer">Submit Site ↗</a>
              <button class="btn btn-primary btn-xs" data-action="log-on-platform" data-platform-id="${escapeHtml(p.id)}">+ Log Here</button>
            </div>
          </div>
        </article>
      `;
    }).join("");
  }

  /* ------------------------------------------------------------------------
     Rendering: View 3 — Coverage Matrix
     ------------------------------------------------------------------------ */
  function renderMatrix() {
    const wrap = document.getElementById("matrix-container");
    if (state.projects.length === 0) {
      wrap.innerHTML = `<div class="empty-state"><h3>No projects yet</h3><p>Add a project to view its launch coverage across platforms.</p></div>`;
      return;
    }

    let platforms = state.platforms.filter((p) => {
      if (ui.matrixCategory !== "all" && p.category !== ui.matrixCategory) return false;
      if (ui.matrixOnlyActive && getLaunchCountForPlatform(p.id) === 0) return false;
      return true;
    });

    if (platforms.length === 0) {
      wrap.innerHTML = `<div class="empty-state"><h3>No platforms match this matrix filter</h3><p>Uncheck "Show only platforms with at least 1 launch" or choose another category.</p></div>`;
      return;
    }

    const headCols = state.projects.map((proj) => `
      <th>
        <div style="display:inline-flex; align-items:center; gap:7px;">
          <span style="width:10px; height:10px; border-radius:50%; background:${escapeHtml(proj.color || "#FF5A1F")}; display:inline-block;"></span>
          <span>${escapeHtml(proj.name)}</span>
        </div>
      </th>
    `).join("");

    const bodyRows = platforms.map((plat) => {
      const cells = state.projects.map((proj) => {
        const match = state.launches.find((l) => l.projectId === proj.id && l.platformId === plat.id);
        if (match) {
          const meta = STATUS_META[match.status] || STATUS_META.live;
          return `
            <td class="matrix-cell">
              <button class="matrix-cell-btn is-filled" data-action="edit-launch" data-launch-id="${escapeHtml(match.id)}" title="Click to view or edit launch details">
                <span class="status-pill ${meta.className}">${meta.label}</span>
              </button>
            </td>
          `;
        }
        return `
          <td class="matrix-cell">
            <button class="matrix-cell-btn is-empty" data-action="matrix-add" data-project-id="${escapeHtml(proj.id)}" data-platform-id="${escapeHtml(plat.id)}" title="Log ${escapeHtml(proj.name)} on ${escapeHtml(plat.name)}">
              + Log
            </button>
          </td>
        `;
      }).join("");

      return `
        <tr>
          <td>
            <div>${escapeHtml(plat.name)}</div>
            <div style="font-size:0.74rem; font-weight:400; color:var(--ink-muted);">${escapeHtml(plat.category)} · ${escapeHtml(plat.pricing)}</div>
          </td>
          ${cells}
        </tr>
      `;
    }).join("");

    wrap.innerHTML = `
      <table class="matrix-table">
        <thead>
          <tr>
            <th>Launch Platform</th>
            ${headCols}
          </tr>
        </thead>
        <tbody>${bodyRows}</tbody>
      </table>
    `;
  }

  function renderAll() {
    renderStats();
    renderFilterOptions();
    renderTracker();
    renderDirectory();
    renderMatrix();
  }

  /* ------------------------------------------------------------------------
     Tabs & Modals
     ------------------------------------------------------------------------ */
  function setActiveTab(tab) {
    ui.activeTab = tab;
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      const isMatch = btn.dataset.tab === tab;
      btn.classList.toggle("is-active", isMatch);
      btn.setAttribute("aria-selected", String(isMatch));
    });
    document.querySelectorAll(".view-panel").forEach((panel) => {
      const isMatch = panel.id === `view-${tab}`;
      panel.classList.toggle("is-active", isMatch);
      panel.hidden = !isMatch;
    });
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add("is-open");
    el.setAttribute("aria-hidden", "false");
    const firstInput = el.querySelector("input:not([type=hidden]), select, textarea");
    if (firstInput) setTimeout(() => firstInput.focus(), 40);
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("is-open");
    el.setAttribute("aria-hidden", "true");
  }

  function populateLaunchSelects(selectedProjectId, selectedPlatformId) {
    const projSel = document.getElementById("launch-project");
    projSel.innerHTML = state.projects.map((p) =>
      `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`
    ).join("");
    if (selectedProjectId && state.projects.some((p) => p.id === selectedProjectId)) {
      projSel.value = selectedProjectId;
    }

    const platSel = document.getElementById("launch-platform");
    const byCat = {};
    state.platforms.forEach((p) => {
      const c = p.category || "Other";
      if (!byCat[c]) byCat[c] = [];
      byCat[c].push(p);
    });
    platSel.innerHTML = Object.keys(byCat).map((cat) =>
      `<optgroup label="${escapeHtml(cat)}">` +
      byCat[cat].map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join("") +
      `</optgroup>`
    ).join("");
    if (selectedPlatformId && state.platforms.some((p) => p.id === selectedPlatformId)) {
      platSel.value = selectedPlatformId;
    }
  }

  function openLaunchModal({ launchId = null, projectId = null, platformId = null } = {}) {
    if (state.projects.length === 0) {
      ui.returnToLaunchModal = true;
      openProjectModal();
      showToast("Create a project first, then log its launch.");
      return;
    }

    const existing = launchId ? state.launches.find((l) => l.id === launchId) : null;
    document.getElementById("modal-launch-title").textContent = existing ? "Edit Launch Record" : "Log a Project Launch";
    document.getElementById("launch-id").value = existing ? existing.id : "";

    populateLaunchSelects(
      existing ? existing.projectId : projectId,
      existing ? existing.platformId : platformId
    );

    const chosenPlatform = getPlatform(document.getElementById("launch-platform").value);
    document.getElementById("launch-url").value = existing ? existing.launchUrl : (chosenPlatform ? chosenPlatform.url : "");
    document.getElementById("launch-status").value = existing ? existing.status : "live";
    document.getElementById("launch-date").value = existing ? existing.date : todayISO();
    document.getElementById("launch-upvotes").value = existing ? (existing.upvotes || 0) : 0;
    document.getElementById("launch-comments").value = existing ? (existing.comments || 0) : 0;
    document.getElementById("launch-traffic").value = existing ? (existing.traffic || 0) : 0;
    document.getElementById("launch-notes").value = existing ? (existing.notes || "") : "";

    document.getElementById("btn-delete-launch").classList.toggle("hidden", !existing);
    openModal("modal-launch");
  }

  function openProjectModal(projectId = null) {
    const existing = projectId ? getProject(projectId) : null;
    document.getElementById("modal-project-title").textContent = existing ? "Edit Project" : "Add New Project";
    document.getElementById("project-id").value = existing ? existing.id : "";
    document.getElementById("project-name").value = existing ? existing.name : "";
    document.getElementById("project-category").value = existing ? (existing.category || "") : "";
    document.getElementById("project-tagline").value = existing ? (existing.tagline || "") : "";
    document.getElementById("project-website").value = existing ? (existing.website || "") : "";
    document.getElementById("project-repo").value = existing ? (existing.repo || "") : "";
    document.getElementById("project-quarter").value = existing ? (existing.launchQuarter || "") : "";

    const color = existing ? (existing.color || "#FF5A1F") : "#FF5A1F";
    setProjectColorSwatch(color);
    document.getElementById("btn-delete-project").classList.toggle("hidden", !existing);
    openModal("modal-project");
  }

  function setProjectColorSwatch(color) {
    document.getElementById("project-color").value = color;
    document.querySelectorAll("#project-color-swatches .swatch").forEach((sw) => {
      sw.classList.toggle("is-selected", sw.dataset.color.toLowerCase() === color.toLowerCase());
    });
  }

  function openPlatformModal() {
    document.getElementById("form-platform").reset();
    openModal("modal-platform");
  }

  /* ------------------------------------------------------------------------
     Exports, Markdown Generator & GitHub Issue Helpers
     ------------------------------------------------------------------------ */
  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportJson() {
    const payload = {
      ...state,
      meta: {
        ...(state.meta || {}),
        siteName: "LaunchPlaces",
        githubRepo: getRepoSlug(),
        lastUpdated: todayISO(),
      },
    };
    downloadFile("launches.json", JSON.stringify(payload, null, 2) + "\n", "application/json");
    showToast("Downloaded launches.json — ready to commit to data/launches.json.");
  }

  function exportCsv() {
    const headers = ["Project", "Platform", "Status", "Date", "Launch URL", "Upvotes", "Comments", "Visits", "Notes"];
    const escapeCsv = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const rows = state.launches.map((l) => {
      const proj = getProject(l.projectId);
      const plat = getPlatform(l.platformId);
      return [
        proj ? proj.name : l.projectId,
        plat ? plat.name : l.platformId,
        l.status,
        l.date,
        l.launchUrl,
        l.upvotes || 0,
        l.comments || 0,
        l.traffic || 0,
        l.notes || "",
      ].map(escapeCsv).join(",");
    });
    downloadFile("launchplaces-launches.csv", [headers.join(","), ...rows].join("\n"), "text/csv;charset=utf-8");
    showToast("Exported launchplaces-launches.csv.");
  }

  function buildMarkdownReport(onlyProjectId = null) {
    const projects = onlyProjectId
      ? state.projects.filter((p) => p.id === onlyProjectId)
      : state.projects;

    const lines = [];
    if (!onlyProjectId) {
      lines.push(`# LaunchPlaces — Project Launch Archive`, ``);
    }

    projects.forEach((proj) => {
      lines.push(`## ${proj.name}`);
      if (proj.tagline) lines.push(`> ${proj.tagline}`);
      if (proj.website) lines.push(`- Website: ${proj.website}`);
      if (proj.repo) lines.push(`- Repo: ${proj.repo}`);
      lines.push(``);
      const list = getLaunchesForProject(proj.id);
      if (list.length === 0) {
        lines.push(`_No launches logged yet._`, ``);
      } else {
        lines.push(`| Platform | Status | Date | Upvotes | Link |`);
        lines.push(`| --- | --- | --- | ---: | --- |`);
        list.forEach((l) => {
          const plat = getPlatform(l.platformId);
          lines.push(`| ${plat ? plat.name : l.platformId} | ${l.status} | ${l.date} | ${l.upvotes || 0} | [View](${l.launchUrl}) |`);
        });
        lines.push(``);
      }
    });

    return lines.join("\n");
  }

  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
    } catch (_err) {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      showToast(successMsg);
    }
  }

  function openGitHubLaunchIssueFromForm() {
    const proj = getProject(document.getElementById("launch-project").value);
    const plat = getPlatform(document.getElementById("launch-platform").value);
    const launchObj = {
      id: document.getElementById("launch-id").value || uid("lnch"),
      projectId: proj ? proj.id : "",
      platformId: plat ? plat.id : "",
      status: document.getElementById("launch-status").value,
      date: document.getElementById("launch-date").value || todayISO(),
      launchUrl: document.getElementById("launch-url").value.trim(),
      upvotes: Number(document.getElementById("launch-upvotes").value) || 0,
      comments: Number(document.getElementById("launch-comments").value) || 0,
      traffic: Number(document.getElementById("launch-traffic").value) || 0,
      notes: document.getElementById("launch-notes").value.trim(),
    };

    const title = `[Launch] ${proj ? proj.name : "Project"} on ${plat ? plat.name : "Platform"}`;
    const body = [
      `### Launch Submission`,
      `- **Project:** ${proj ? proj.name : "N/A"} (${proj?.website || "N/A"})`,
      `- **Platform:** ${plat ? plat.name : "N/A"}`,
      `- **Launch URL:** ${launchObj.launchUrl || "N/A"}`,
      `- **Status:** ${launchObj.status}`,
      `- **Date:** ${launchObj.date}`,
      `- **Metrics:** ${launchObj.upvotes} upvotes · ${launchObj.comments} comments · ${launchObj.traffic} visits`,
      `- **Notes:** ${launchObj.notes || "—"}`,
      ``,
      `#### JSON snippet for \`data/launches.json\``,
      "```json",
      JSON.stringify(launchObj, null, 2),
      "```",
    ].join("\n");

    const url = `https://github.com/${getRepoSlug()}/issues/new?labels=launch-submission&title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function openGitHubPlatformIssueFromForm() {
    const name = document.getElementById("platform-name").value.trim() || "New Platform";
    const platObj = {
      id: "plat-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
      name,
      url: document.getElementById("platform-url").value.trim(),
      submitUrl: document.getElementById("platform-submit-url").value.trim() || document.getElementById("platform-url").value.trim(),
      category: document.getElementById("platform-category").value,
      pricing: document.getElementById("platform-pricing").value,
      impact: document.getElementById("platform-impact").value,
      turnaround: document.getElementById("platform-turnaround").value.trim() || "Varies",
      audience: document.getElementById("platform-audience").value.trim(),
      tips: document.getElementById("platform-tips").value.trim(),
    };

    const title = `[Platform] ${name}`;
    const body = [
      `### New Launch Platform Suggestion`,
      `- **Name:** ${platObj.name}`,
      `- **URL:** ${platObj.url || "N/A"}`,
      `- **Submit URL:** ${platObj.submitUrl || "N/A"}`,
      `- **Category:** ${platObj.category} (${platObj.pricing})`,
      ``,
      `#### JSON snippet for \`data/launches.json\``,
      "```json",
      JSON.stringify(platObj, null, 2),
      "```",
    ].join("\n");

    const url = `https://github.com/${getRepoSlug()}/issues/new?labels=platform-submission&title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  /* ------------------------------------------------------------------------
     Event Bindings
     ------------------------------------------------------------------------ */
  function bindEvents() {
    // Tabs
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
    });

    // Theme toggle
    document.getElementById("btn-theme-toggle").addEventListener("click", toggleTheme);

    // Header / Hero / Footer actions
    document.getElementById("btn-new-launch").addEventListener("click", () => openLaunchModal());
    document.getElementById("btn-hero-log-launch").addEventListener("click", () => openLaunchModal());
    document.getElementById("btn-hero-new-project").addEventListener("click", () => openProjectModal());
    document.getElementById("btn-open-data").addEventListener("click", () => openModal("modal-data"));
    document.getElementById("btn-unsaved-indicator").addEventListener("click", () => openModal("modal-data"));
    document.getElementById("footer-open-data").addEventListener("click", () => openModal("modal-data"));
    document.getElementById("btn-add-platform").addEventListener("click", openPlatformModal);

    // Tracker filters
    document.getElementById("tracker-search").addEventListener("input", (e) => {
      ui.trackerSearch = e.target.value;
      renderTracker();
    });
    document.getElementById("tracker-filter-project").addEventListener("change", (e) => {
      ui.trackerProject = e.target.value;
      renderTracker();
    });
    document.getElementById("tracker-filter-status").addEventListener("change", (e) => {
      ui.trackerStatus = e.target.value;
      renderTracker();
    });
    document.getElementById("tracker-sort").addEventListener("change", (e) => {
      ui.trackerSort = e.target.value;
      renderTracker();
    });
    document.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.trackerMode = btn.dataset.viewMode;
        document.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderTracker();
      });
    });

    // Directory filters
    document.getElementById("dir-search").addEventListener("input", (e) => {
      ui.dirSearch = e.target.value;
      renderDirectory();
    });
    document.getElementById("dir-filter-pricing").addEventListener("change", (e) => {
      ui.dirPricing = e.target.value;
      renderDirectory();
    });
    document.getElementById("dir-filter-impact").addEventListener("change", (e) => {
      ui.dirImpact = e.target.value;
      renderDirectory();
    });
    document.getElementById("dir-sort").addEventListener("change", (e) => {
      ui.dirSort = e.target.value;
      renderDirectory();
    });
    document.getElementById("dir-category-chips").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-dir-category]");
      if (!chip) return;
      ui.dirCategory = chip.dataset.dirCategory;
      renderDirectory();
    });

    // Matrix filters
    document.getElementById("matrix-filter-category").addEventListener("change", (e) => {
      ui.matrixCategory = e.target.value;
      renderMatrix();
    });
    document.getElementById("matrix-only-active").addEventListener("change", (e) => {
      ui.matrixOnlyActive = e.target.checked;
      renderMatrix();
    });

    // Delegated clicks across main views
    document.querySelector(".main-content").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;

      if (action === "open-new-launch") {
        openLaunchModal();
      } else if (action === "add-launch-for-project") {
        openLaunchModal({ projectId: btn.dataset.projectId });
      } else if (action === "edit-launch") {
        openLaunchModal({ launchId: btn.dataset.launchId });
      } else if (action === "edit-project") {
        openProjectModal(btn.dataset.projectId);
      } else if (action === "copy-project-md") {
        copyText(buildMarkdownReport(btn.dataset.projectId), "Copied project launch report as Markdown.");
      } else if (action === "log-on-platform") {
        openLaunchModal({ platformId: btn.dataset.platformId });
      } else if (action === "open-add-platform") {
        openPlatformModal();
      } else if (action === "matrix-add") {
        openLaunchModal({ projectId: btn.dataset.projectId, platformId: btn.dataset.platformId });
      }
    });

    // Modal close buttons & backdrop clicks
    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closeModal(backdrop.id);
      });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        document.querySelectorAll(".modal-backdrop.is-open").forEach((m) => closeModal(m.id));
      }
    });

    // Auto-fill launch URL hint when changing platform on a new launch
    document.getElementById("launch-platform").addEventListener("change", (e) => {
      const isNew = !document.getElementById("launch-id").value;
      const urlInput = document.getElementById("launch-url");
      if (!isNew) return;
      const plat = getPlatform(e.target.value);
      const currentVal = urlInput.value.trim();
      const isPlatformDefault = !currentVal || state.platforms.some((p) => p.url === currentVal);
      if (plat && isPlatformDefault) {
        urlInput.value = plat.url;
      }
    });

    // Quick-add project inside Launch Modal
    document.getElementById("btn-quick-add-project").addEventListener("click", () => {
      ui.returnToLaunchModal = true;
      closeModal("modal-launch");
      openProjectModal();
    });

    // Project color swatches
    document.getElementById("project-color-swatches").addEventListener("click", (e) => {
      const sw = e.target.closest(".swatch");
      if (sw) setProjectColorSwatch(sw.dataset.color);
    });

    // Launch Form Submit
    document.getElementById("form-launch").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = document.getElementById("launch-id").value;
      const record = {
        id: id || uid("lnch"),
        projectId: document.getElementById("launch-project").value,
        platformId: document.getElementById("launch-platform").value,
        launchUrl: safeUrl(document.getElementById("launch-url").value),
        status: document.getElementById("launch-status").value,
        date: document.getElementById("launch-date").value || todayISO(),
        upvotes: Math.max(0, Number(document.getElementById("launch-upvotes").value) || 0),
        comments: Math.max(0, Number(document.getElementById("launch-comments").value) || 0),
        traffic: Math.max(0, Number(document.getElementById("launch-traffic").value) || 0),
        notes: document.getElementById("launch-notes").value.trim(),
      };

      const idx = state.launches.findIndex((l) => l.id === record.id);
      if (idx >= 0) {
        state.launches[idx] = record;
        showToast("Updated launch record.");
      } else {
        state.launches.unshift(record);
        showToast("Logged new project launch!");
      }
      persistState();
      closeModal("modal-launch");
    });

    // Delete Launch
    document.getElementById("btn-delete-launch").addEventListener("click", () => {
      const id = document.getElementById("launch-id").value;
      if (!id) return;
      state.launches = state.launches.filter((l) => l.id !== id);
      persistState();
      closeModal("modal-launch");
      showToast("Deleted launch record.");
    });

    document.getElementById("btn-launch-github-issue").addEventListener("click", openGitHubLaunchIssueFromForm);

    // Project Form Submit
    document.getElementById("form-project").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = document.getElementById("project-id").value;
      const record = {
        id: id || uid("proj"),
        name: document.getElementById("project-name").value.trim(),
        category: document.getElementById("project-category").value.trim(),
        tagline: document.getElementById("project-tagline").value.trim(),
        website: document.getElementById("project-website").value.trim() ? safeUrl(document.getElementById("project-website").value) : "",
        repo: document.getElementById("project-repo").value.trim() ? safeUrl(document.getElementById("project-repo").value) : "",
        launchQuarter: document.getElementById("project-quarter").value.trim(),
        color: document.getElementById("project-color").value || "#FF5A1F",
      };

      const idx = state.projects.findIndex((p) => p.id === record.id);
      if (idx >= 0) {
        state.projects[idx] = record;
        showToast(`Updated project "${record.name}".`);
      } else {
        state.projects.unshift(record);
        showToast(`Added project "${record.name}".`);
      }
      persistState();
      closeModal("modal-project");

      if (ui.returnToLaunchModal) {
        ui.returnToLaunchModal = false;
        openLaunchModal({ projectId: record.id });
      }
    });

    // Delete Project
    document.getElementById("btn-delete-project").addEventListener("click", () => {
      const id = document.getElementById("project-id").value;
      if (!id) return;
      const proj = getProject(id);
      state.projects = state.projects.filter((p) => p.id !== id);
      state.launches = state.launches.filter((l) => l.projectId !== id);
      persistState();
      closeModal("modal-project");
      showToast(`Deleted "${proj ? proj.name : "project"}" and its launch entries.`);
    });

    // Platform Form Submit
    document.getElementById("form-platform").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("platform-name").value.trim();
      const url = safeUrl(document.getElementById("platform-url").value);
      const submitRaw = document.getElementById("platform-submit-url").value.trim();
      const record = {
        id: uid("plat"),
        name,
        url,
        submitUrl: submitRaw ? safeUrl(submitRaw) : url,
        category: document.getElementById("platform-category").value,
        pricing: document.getElementById("platform-pricing").value,
        impact: document.getElementById("platform-impact").value,
        turnaround: document.getElementById("platform-turnaround").value.trim() || "Varies",
        audience: document.getElementById("platform-audience").value.trim(),
        tips: document.getElementById("platform-tips").value.trim(),
      };
      state.platforms.unshift(record);
      persistState();
      closeModal("modal-platform");
      showToast(`Added "${record.name}" to Launch Directory.`);
    });

    document.getElementById("btn-platform-github-issue").addEventListener("click", openGitHubPlatformIssueFromForm);

    // Data Modal Actions
    document.getElementById("btn-export-json").addEventListener("click", exportJson);
    document.getElementById("btn-export-csv").addEventListener("click", exportCsv);
    document.getElementById("btn-copy-markdown").addEventListener("click", () => {
      copyText(buildMarkdownReport(), "Copied full Markdown launch archive to clipboard.");
    });

    document.getElementById("input-import-json").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!Array.isArray(parsed.projects) || !Array.isArray(parsed.launches) || !Array.isArray(parsed.platforms)) {
            throw new Error("Missing projects, launches, or platforms arrays.");
          }
          state = parsed;
          persistState();
          closeModal("modal-data");
          showToast(`Imported ${parsed.projects.length} projects & ${parsed.launches.length} launches.`);
        } catch (err) {
          showToast(`Import failed: ${err.message}`);
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    document.getElementById("btn-reset-data").addEventListener("click", () => {
      resetToRepoData();
      closeModal("modal-data");
    });
  }

  /* ------------------------------------------------------------------------
     Bootstrap
     ------------------------------------------------------------------------ */
  async function init() {
    initTheme();
    bindEvents();
    await loadInitialData();
    renderAll();
  }

  init();
})();
