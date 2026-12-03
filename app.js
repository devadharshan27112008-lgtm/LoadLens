/* ==========================================================================
   LoadLens — Application Logic
   Clean, readable, modular vanilla JavaScript (works offline via file://).
   Implements the Website Development Plan & Concept Brief for ECE Semester 1.
   ========================================================================== */

"use strict";

/* --------------------------------------------------------------------------
   1. CONFIGURATION & SAMPLE COHORT DATA
   -------------------------------------------------------------------------- */

const STORAGE_KEY = "loadlens_ece_sem1_v3";
const COHORT_NAME = "ECE Semester 1";
const TODAY_ISO = "2026-12-03";

const SUBJECTS = [
  "Mathematics",
  "Physics",
  "Programming",
  "Electronics",
  "English"
];

const TASK_TYPES = [
  "Assignment",
  "Quiz",
  "Lab Record",
  "Presentation",
  "Project Review",
  "Worksheet"
];

/**
 * Effort Points (1–6) from Section 5 of the Website Development Plan.
 * Always presented as indicative estimates, not stress scores or grades.
 */
const EFFORT_SCALE = {
  1: { label: "Very light", example: "Short worksheet or brief preparation" },
  2: { label: "Light", example: "Small quiz preparation" },
  3: { label: "Moderate", example: "Regular assignment" },
  4: { label: "High", example: "Lab record or practical preparation" },
  5: { label: "Very high", example: "Major assignment or presentation" },
  6: { label: "Intensive", example: "Substantial project review or submission" }
};

const SEED_TASKS = [
  { id: 1, title: "Linear Algebra Assignment 1", subject: "Mathematics", type: "Assignment", date: "2026-12-04", ep: 3, status: "Verified", createdBy: "Dr. Rao" },
  { id: 2, title: "Optics Quiz 1", subject: "Physics", type: "Quiz", date: "2026-12-07", ep: 2, status: "Verified", createdBy: "Prof. Nair" },
  { id: 3, title: "Technical Reading Worksheet", subject: "English", type: "Worksheet", date: "2026-12-08", ep: 1, status: "Verified", createdBy: "Ms. Thomas" },
  { id: 4, title: "Calculus Assignment 2", subject: "Mathematics", type: "Assignment", date: "2026-12-10", ep: 3, status: "Verified", createdBy: "Dr. Rao" },
  { id: 5, title: "Waves Lab Quiz", subject: "Physics", type: "Quiz", date: "2026-12-10", ep: 2, status: "Verified", createdBy: "Prof. Nair" },
  { id: 6, title: "C Programming Lab Record", subject: "Programming", type: "Lab Record", date: "2026-12-10", ep: 4, status: "Verified", createdBy: "Mr. Iyer" },
  { id: 7, title: "Diode Practical Preparation", subject: "Electronics", type: "Lab Record", date: "2026-12-11", ep: 4, status: "Verified", createdBy: "Dr. Menon" },
  { id: 8, title: "Mini Project Review", subject: "Programming", type: "Project Review", date: "2026-12-14", ep: 6, status: "Verified", createdBy: "Mr. Iyer" },
  { id: 9, title: "Team Communication Presentation", subject: "English", type: "Presentation", date: "2026-12-14", ep: 5, status: "Draft", createdBy: "Ms. Thomas" },
  { id: 10, title: "Electromagnetism Assignment 3", subject: "Physics", type: "Assignment", date: "2026-12-17", ep: 3, status: "Verified", createdBy: "Prof. Nair" },
  { id: 11, title: "Circuit Analysis Lab Record", subject: "Electronics", type: "Lab Record", date: "2026-12-18", ep: 4, status: "Verified", createdBy: "Dr. Menon" },
  { id: 12, title: "Probability Quiz 2", subject: "Mathematics", type: "Quiz", date: "2026-12-21", ep: 2, status: "Verified", createdBy: "Dr. Rao" },
  { id: 13, title: "Final Coding Project Submission", subject: "Programming", type: "Project Review", date: "2026-12-22", ep: 6, status: "Verified", createdBy: "Mr. Iyer" }
];

const SEED_CONSTRAINTS = {
  "2026-12-16": { type: "Exam", note: "Electronics Mid-Term Exam" },
  "2026-12-25": { type: "Holiday", note: "Institutional Holiday" }
};

/* --------------------------------------------------------------------------
   2. APPLICATION STATE & LOCAL STORAGE
   -------------------------------------------------------------------------- */

const state = {
  portal: "landing", // "landing" | "student" | "staff"
  studentTab: "overview", // "overview" | "calendar" | "insights"
  staffTab: "dashboard", // "dashboard" | "deadlines" | "collisions" | "reports"

  // Shared filters & calendar navigation (preserved across views)
  subjectFilter: "",
  typeFilter: "",
  searchQuery: "",
  calYear: 2026,
  calMonth: 11, // 0-indexed (11 = December)

  // Slide-over drawer & interactive simulator state
  selectedDate: null,
  editingTaskId: null,
  simTaskId: null,
  simTargetDate: "",

  // Persistent cohort records
  tasks: [],
  constraints: {},
  nextId: 100
};

function loadPersistedData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.tasks) && parsed.constraints) {
        state.tasks = parsed.tasks;
        state.constraints = parsed.constraints;
        state.nextId = parsed.nextId || 100;
        return;
      }
    }
  } catch (err) {
    // Fall back safely to seed data if storage is unavailable or corrupted
  }
  resetDataToSeed(false);
}

function savePersistedData() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        tasks: state.tasks,
        constraints: state.constraints,
        nextId: state.nextId
      })
    );
  } catch (err) {
    // Ignore storage quota errors in prototype mode
  }
}

function resetDataToSeed(announce = true) {
  state.tasks = SEED_TASKS.map((task) => ({ ...task }));
  state.constraints = JSON.parse(JSON.stringify(SEED_CONSTRAINTS));
  state.nextId = 100;
  state.editingTaskId = null;
  state.simTaskId = null;
  state.simTargetDate = "";
  savePersistedData();
  if (announce) {
    showToast("Sample ECE Semester 1 data restored.");
    render();
  }
}

/* --------------------------------------------------------------------------
   3. WORKLOAD ENGINE (PURE CALCULATION & RECOMMENDATION LOGIC)
   -------------------------------------------------------------------------- */

/**
 * Computes task count, total EP, collision flag, and explanation for a date.
 * Prototype collision rule: 3 or more tasks OR combined effort >= 8 EP.
 */
function getDaySummary(dateIso, tasksList = state.tasks, constraintsMap = state.constraints) {
  const tasks = tasksList.filter((t) => t.date === dateIso);
  const count = tasks.length;
  const totalEP = tasks.reduce((sum, t) => sum + Number(t.ep || 0), 0);
  const isFlagged = count >= 3 || totalEP >= 8;
  const constraint = constraintsMap[dateIso] || null;

  let reasonText = "No tasks scheduled on this date.";
  if (isFlagged) {
    const triggers = [];
    if (count >= 3) triggers.push(`${count} tasks scheduled (3+ rule)`);
    if (totalEP >= 8) triggers.push(`${totalEP} EP combined (8+ EP rule)`);
    reasonText = `High workload — ${triggers.join(" and ")}.`;
  } else if (count > 0) {
    reasonText = `${plural(count, "task")} totalling ${plural(totalEP, "EP")} (below collision threshold).`;
  }

  return { dateIso, tasks, count, totalEP, isFlagged, constraint, reasonText };
}

/**
 * Maps a day summary to an accessible status badge (never relies on colour alone).
 */
function getStatusMeta(summary) {
  if (summary.isFlagged) {
    return { key: "heavy", symbol: "▲", label: "High workload", short: "High" };
  }
  if (summary.totalEP >= 4 || summary.count >= 2) {
    return { key: "busy", symbol: "●", label: "Busy day", short: "Busy" };
  }
  if (summary.count > 0) {
    return { key: "light", symbol: "○", label: "Light day", short: "Light" };
  }
  return { key: "free", symbol: "·", label: "Free", short: "Free" };
}

function getUpcomingDates(tasksList = state.tasks) {
  const dateSet = new Set();
  tasksList.forEach((t) => {
    if (t.date >= TODAY_ISO) dateSet.add(t.date);
  });
  return Array.from(dateSet).sort();
}

function getFlaggedUpcomingDates(tasksList = state.tasks) {
  return getUpcomingDates(tasksList).filter((d) => getDaySummary(d, tasksList).isFlagged);
}

function getSubjectBreakdown(tasksList = state.tasks) {
  const upcoming = tasksList.filter((t) => t.date >= TODAY_ISO);
  const totals = SUBJECTS.map((subject) => {
    const subTasks = upcoming.filter((t) => t.subject === subject);
    const ep = subTasks.reduce((sum, t) => sum + Number(t.ep || 0), 0);
    return { subject, count: subTasks.length, ep };
  });
  const maxEP = Math.max(1, ...totals.map((item) => item.ep));
  return totals
    .map((item) => ({ ...item, pct: Math.round((item.ep / maxEP) * 100) }))
    .sort((a, b) => b.ep - a.ep);
}

/**
 * Simulates moving a task to a proposed date WITHOUT mutating saved tasks.
 */
function simulateDateMove(taskId, proposedDate, tasksList = state.tasks, constraintsMap = state.constraints) {
  const task = tasksList.find((t) => t.id === Number(taskId));
  if (!task || !proposedDate) return null;

  const originalBefore = getDaySummary(task.date, tasksList, constraintsMap);
  const targetBefore = getDaySummary(proposedDate, tasksList, constraintsMap);

  const simulatedTasks = tasksList.map((t) =>
    t.id === task.id ? { ...t, date: proposedDate } : t
  );

  const originalAfter = getDaySummary(task.date, simulatedTasks, constraintsMap);
  const targetAfter = getDaySummary(proposedDate, simulatedTasks, constraintsMap);

  return {
    task,
    proposedDate,
    originalBefore,
    originalAfter,
    targetBefore,
    targetAfter,
    constraintWarning: constraintsMap[proposedDate] || null
  };
}

/**
 * Ranks nearby dates (-10 to +10 days) with lower existing workload.
 * Excludes Sundays and constrained dates, and returns why constrained dates were excluded.
 */
function getSmartRecommendations(taskId, tasksList = state.tasks, constraintsMap = state.constraints) {
  const task = tasksList.find((t) => t.id === Number(taskId));
  if (!task) return { candidates: [], excluded: [] };

  const remainingTasks = tasksList.filter((t) => t.id !== task.id);
  const start = addDays(task.date, -10) < TODAY_ISO ? TODAY_ISO : addDays(task.date, -10);
  const end = addDays(task.date, 10);

  const candidates = [];
  const excluded = [];

  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (d === task.date) continue;

    const constraint = constraintsMap[d];
    if (constraint) {
      excluded.push({ date: d, reason: `${constraint.type}: ${constraint.note}` });
      continue;
    }

    if (parseIsoDate(d).getDay() === 0) {
      continue; // Skip Sundays by default
    }

    const projected = getDaySummary(d, [...remainingTasks, { ...task, date: d }], constraintsMap);
    const existing = getDaySummary(d, remainingTasks, constraintsMap);

    candidates.push({
      date: d,
      existing,
      projected,
      reason:
        existing.count === 0
          ? `Currently free (0 tasks) — would be ${projected.totalEP} EP`
          : `Light existing load (${plural(existing.count, "task")}, ${existing.totalEP} EP) — would become ${projected.totalEP} EP`
    });
  }

  candidates.sort((a, b) => {
    if (a.projected.isFlagged !== b.projected.isFlagged) {
      return a.projected.isFlagged ? 1 : -1;
    }
    if (a.projected.totalEP !== b.projected.totalEP) {
      return a.projected.totalEP - b.projected.totalEP;
    }
    return a.projected.count - b.projected.count;
  });

  return {
    candidates: candidates.slice(0, 3),
    excluded
  };
}

/* --------------------------------------------------------------------------
   4. FORMATTING, ICONS & SHARED UI HELPERS
   -------------------------------------------------------------------------- */

function $(id) {
  return document.getElementById(id);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseIsoDate(iso) {
  return new Date(`${iso}T00:00:00`);
}

function pad2(n) {
  return n < 10 ? `0${n}` : `${n}`;
}

function toIsoDate(dateObj) {
  return `${dateObj.getFullYear()}-${pad2(dateObj.getMonth() + 1)}-${pad2(dateObj.getDate())}`;
}

function addDays(iso, offset) {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + offset);
  return toIsoDate(d);
}

function formatDateShort(iso) {
  return parseIsoDate(iso).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short"
  });
}

function formatDateLong(iso) {
  return parseIsoDate(iso).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function renderStatusTag(summary) {
  const meta = getStatusMeta(summary);
  return `<span class="status-tag status-${meta.key}">${meta.symbol} ${meta.label}</span>`;
}

function showToast(message) {
  const toastEl = $("toast");
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2800);
}

function getIconSvg(name) {
  const icons = {
    overview: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>`,
    calendar: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
    insights: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.7.5 1 1.3 1 2.3h6c0-1 .3-1.8 1-2.3A7 7 0 0 0 12 2z"/></svg>`,
    deadlines: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`,
    collisions: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    reports: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`
  };
  return icons[name] || "";
}

/* --------------------------------------------------------------------------
   5. LANDING VIEW & SHARED NAVIGATION SHELL
   -------------------------------------------------------------------------- */

function renderLanding() {
  return `
    <div class="landing-shell">
      <div class="landing-header">
        <div class="brand-pill">◎ LoadLens · ${COHORT_NAME}</div>
        <h1 class="landing-title">See combined academic workload early</h1>
        <p class="landing-sub">
          LoadLens brings deadlines across all subjects into one shared cohort calendar so students can prepare calmly and staff can coordinate dates before clashes happen.
        </p>
      </div>

      <div class="portal-grid">
        <section class="portal-card">
          <div>
            <div class="portal-icon">${getIconSvg("calendar")}</div>
            <h2>Student Portal</h2>
            <p class="muted small" style="margin-top:6px">
              Simple, read-only view of what is due across your cohort. No cluttered menus or administrative tools.
            </p>
            <ul class="portal-list">
              <li>See your busiest upcoming days at a glance</li>
              <li>Explore the colour &amp; symbol workload heatmap</li>
              <li>Check which subjects contribute to heavy weeks</li>
            </ul>
          </div>
          <button class="btn btn-primary" data-action="enter-portal" data-portal="student">
            Enter Student Portal →
          </button>
        </section>

        <section class="portal-card">
          <div>
            <div class="portal-icon">${getIconSvg("collisions")}</div>
            <h2>Staff &amp; Coordinator Portal</h2>
            <p class="muted small" style="margin-top:6px">
              Organised coordination tools for faculty and class representatives to spot and resolve deadline collisions.
            </p>
            <ul class="portal-list">
              <li>Add or update deadlines with instant workload preview</li>
              <li>Test alternative dates in the What-If Simulator</li>
              <li>Manage exam/holiday constraints and export CSV reports</li>
            </ul>
          </div>
          <button class="btn btn-secondary" data-action="enter-portal" data-portal="staff">
            Enter Staff Portal →
          </button>
        </section>
      </div>

      <div class="landing-note">
        <div class="small muted">
          <strong>Prototype notice:</strong> Uses illustrative ${COHORT_NAME} sample data saved locally in this browser. Effort Points are indicative estimates, not a stress diagnosis.
        </div>
        <button class="btn btn-soft btn-sm" data-action="open-help">
          ? How Effort Points Work
        </button>
      </div>
    </div>
  `;
}

function renderShell(navItems, activeTab, pageHtml) {
  const isStudent = state.portal === "student";
  const flaggedCount = getFlaggedUpcomingDates().length;

  return `
    <header class="topbar">
      <div class="topbar-left">
        <button class="logo-btn" data-action="go-landing" title="Back to portal selection">
          ◎ LoadLens
        </button>
        <span class="cohort-badge">${COHORT_NAME}</span>
      </div>
      <div class="topbar-right">
        <span class="role-pill">${isStudent ? "Student View" : "Staff & Coordinator View"}</span>
        <button class="btn btn-secondary btn-sm" data-action="open-help">? Effort Guide</button>
        <button class="btn btn-soft btn-sm" data-action="switch-portal">
          Switch to ${isStudent ? "Staff" : "Student"}
        </button>
      </div>
    </header>

    <div class="app-layout">
      <aside class="sidebar" aria-label="${isStudent ? "Student" : "Staff"} navigation">
        <div>
          <div class="nav-group-label">${isStudent ? "Student Portal" : "Staff Portal"}</div>
          <nav class="nav-list">
            ${navItems
              .map(
                (item) => `
              <button
                class="nav-item ${activeTab === item.id ? "active" : ""}"
                data-action="nav-tab"
                data-tab="${item.id}"
                aria-current="${activeTab === item.id ? "page" : "false"}"
              >
                ${getIconSvg(item.icon)}
                <span>${item.label}</span>
                ${
                  item.id === "collisions" && flaggedCount > 0
                    ? `<span class="nav-badge">${flaggedCount}</span>`
                    : ""
                }
              </button>
            `
              )
              .join("")}
          </nav>
        </div>

        <div class="sidebar-footer">
          <strong>Transparent prototype rule</strong><br>
          A date is flagged as <em>High workload</em> when 3+ tasks are due or combined effort reaches 8+ EP.
        </div>
      </aside>

      <main class="main-content">
        <div class="demo-banner">
          <span>Sample cohort data (${COHORT_NAME}) · Stored locally in your browser</span>
          <button class="btn btn-secondary btn-sm" data-action="reset-seed">Reset sample data</button>
        </div>
        ${pageHtml}
      </main>
    </div>

    <nav class="mobile-nav" aria-label="Mobile navigation">
      ${navItems
        .map(
          (item) => `
        <button
          class="mobile-nav-btn ${activeTab === item.id ? "active" : ""}"
          data-action="nav-tab"
          data-tab="${item.id}"
        >
          ${getIconSvg(item.icon)}
          <span>${item.shortLabel}</span>
        </button>
      `
        )
        .join("")}
    </nav>
  `;
}

/* --------------------------------------------------------------------------
   6. STUDENT PORTAL VIEWS (STRICTLY READ-ONLY & SIMPLE)
   -------------------------------------------------------------------------- */

function renderStudentPortal() {
  const navItems = [
    { id: "overview", label: "Overview", shortLabel: "Overview", icon: "overview" },
    { id: "calendar", label: "Calendar & Heatmap", shortLabel: "Calendar", icon: "calendar" },
    { id: "insights", label: "Preparation Insights", shortLabel: "Insights", icon: "insights" }
  ];

  let content = "";
  if (state.studentTab === "overview") content = renderStudentOverview();
  else if (state.studentTab === "calendar") content = renderStudentCalendarPage();
  else content = renderStudentInsights();

  return renderShell(navItems, state.studentTab, content);
}

function renderStudentOverview() {
  const upcomingDates = getUpcomingDates();
  const upcomingTasks = state.tasks.filter((t) => t.date >= TODAY_ISO);
  const flaggedDates = getFlaggedUpcomingDates();

  let busiest = null;
  upcomingDates.forEach((d) => {
    const summary = getDaySummary(d);
    if (!busiest || summary.totalEP > busiest.totalEP) busiest = summary;
  });

  const filteredDates = upcomingDates.filter((d) => {
    const summary = getDaySummary(d);
    return summary.tasks.some((t) => !state.subjectFilter || t.subject === state.subjectFilter);
  });

  const subjects = getSubjectBreakdown();

  return `
    <div class="page-header">
      <div>
        <h1>Student Overview</h1>
        <p>Your shared view of upcoming deadlines and busy dates across all ${COHORT_NAME} subjects.</p>
      </div>
      <button class="btn btn-primary" data-action="nav-tab" data-tab="calendar">
        Open Calendar Heatmap
      </button>
    </div>

    <div class="summary-grid">
      <div class="stat-card">
        <div class="stat-label">Upcoming tasks</div>
        <div class="stat-value">${upcomingTasks.length}</div>
        <div class="stat-sub">Across ${SUBJECTS.length} subjects</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Busiest upcoming day</div>
        <div class="stat-value">${busiest ? formatDateShort(busiest.dateIso) : "None"}</div>
        <div class="stat-sub">${busiest ? `${busiest.count} tasks · ${busiest.totalEP} EP` : "Clear schedule"}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">High-workload days</div>
        <div class="stat-value">${flaggedDates.length}</div>
        <div class="stat-sub">3+ tasks or 8+ EP</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Calendar blocks</div>
        <div class="stat-value">${Object.keys(state.constraints).length}</div>
        <div class="stat-sub">Exams &amp; holidays marked</div>
      </div>
    </div>

    ${
      busiest
        ? `
      <section class="card hero-card ${busiest.isFlagged ? "is-heavy" : ""}">
        <div class="card-header" style="margin-bottom:8px">
          <div>
            <span class="small muted">Next workload peak to plan around</span>
            <h2 style="margin-top:4px">${formatDateLong(busiest.dateIso)}</h2>
          </div>
          ${renderStatusTag(busiest)}
        </div>
        <p class="small" style="margin-bottom:14px">${escapeHtml(busiest.reasonText)}</p>
        <button class="btn btn-soft btn-sm" data-action="open-day" data-date="${busiest.dateIso}">
          See tasks due on ${formatDateShort(busiest.dateIso)}
        </button>
      </section>
    `
        : ""
    }

    <div class="two-col">
      <section class="card">
        <div class="card-header">
          <h2>Upcoming Deadlines</h2>
          <span class="small muted">Tap any date for details</span>
        </div>

        <div class="chip-row" role="group" aria-label="Filter upcoming deadlines by subject">
          ${["", ...SUBJECTS]
            .map(
              (subj) => `
            <button
              class="chip ${state.subjectFilter === subj ? "active" : ""}"
              data-action="filter-subject"
              data-value="${escapeHtml(subj)}"
            >
              ${subj || "All subjects"}
            </button>
          `
            )
            .join("")}
        </div>

        ${
          filteredDates.length
            ? filteredDates
                .map((d) => {
                  const summary = getDaySummary(d);
                  const visibleTasks = summary.tasks.filter(
                    (t) => !state.subjectFilter || t.subject === state.subjectFilter
                  );
                  return `
                    <button class="day-row" data-action="open-day" data-date="${d}">
                      <div>
                        <strong>${formatDateShort(d)}</strong>
                        <div class="small muted">
                          ${visibleTasks.map((t) => `${escapeHtml(t.title)} (${escapeHtml(t.subject)})`).join(" · ")}
                        </div>
                      </div>
                      ${renderStatusTag(summary)}
                    </button>
                  `;
                })
                .join("")
            : `<p class="muted small">No upcoming tasks match this subject filter.</p>`
        }
      </section>

      <section class="card">
        <div class="card-header">
          <h2>Subject Contribution</h2>
          <span class="small muted">Total indicative EP</span>
        </div>
        <p class="small muted" style="margin-bottom:16px">
          Shows which subjects contribute the most estimated effort in upcoming weeks.
        </p>
        ${subjects
          .map(
            (item) => `
          <div class="subject-bar-row">
            <div class="subject-bar-head">
              <strong>${escapeHtml(item.subject)}</strong>
              <span class="muted">${plural(item.count, "task")} · ${item.ep} EP</span>
            </div>
            <div class="bar-track" aria-hidden="true">
              <div class="bar-fill" style="width:${item.pct}%"></div>
            </div>
          </div>
        `
          )
          .join("")}
      </section>
    </div>
  `;
}

function renderStudentCalendarPage() {
  return `
    <div class="page-header">
      <div>
        <h1>Calendar &amp; Workload Heatmap</h1>
        <p>Colour and symbol show daily effort levels. Tap any day to inspect tasks and explanations.</p>
      </div>
    </div>

    <section class="card">
      <div class="chip-row" role="group" aria-label="Filter calendar by subject">
        ${["", ...SUBJECTS]
          .map(
            (subj) => `
          <button
            class="chip ${state.subjectFilter === subj ? "active" : ""}"
            data-action="filter-subject"
            data-value="${escapeHtml(subj)}"
          >
            ${subj || "All subjects"}
          </button>
        `
          )
          .join("")}
      </div>

      ${renderCalendarGrid(true)}
    </section>
  `;
}

function renderStudentInsights() {
  const flaggedDates = getFlaggedUpcomingDates();
  const upcomingDates = getUpcomingDates();
  const busyDates = upcomingDates.filter((d) => {
    const s = getDaySummary(d);
    return !s.isFlagged && (s.totalEP >= 4 || s.count >= 2);
  });

  return `
    <div class="page-header">
      <div>
        <h1>Preparation Insights</h1>
        <p>Plain-language tips to help you start earlier before multiple deadlines converge.</p>
      </div>
      <button class="btn btn-secondary" data-action="nav-tab" data-tab="overview">
        Back to Overview
      </button>
    </div>

    <div class="callout info">
      <strong>Note on Effort Points:</strong> Effort Points (1–6) are rough, indicative estimates of task size—not grades or personal stress scores. Use them simply to spot busy clusters early.
    </div>

    <section class="card">
      <div class="card-header">
        <h2>High-Workload Dates to Prepare Early For (${flaggedDates.length})</h2>
      </div>
      ${
        flaggedDates.length
          ? flaggedDates
              .map((d) => {
                const summary = getDaySummary(d);
                const largestTask = summary.tasks.slice().sort((a, b) => b.ep - a.ep)[0];
                const subjectsList = Array.from(new Set(summary.tasks.map((t) => t.subject))).join(", ");
                return `
                  <div class="callout status-heavy">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:8px">
                      <strong>${formatDateLong(d)}</strong>
                      ${renderStatusTag(summary)}
                    </div>
                    <p class="small" style="margin-bottom:8px">${escapeHtml(summary.reasonText)}</p>
                    <p class="small" style="margin-bottom:10px">
                      <strong>Preparation tip:</strong> ${summary.count} subjects overlap (${escapeHtml(subjectsList)}). Starting <strong>${escapeHtml(largestTask.title)}</strong> (${largestTask.ep} EP) 3–4 days ahead helps avoid a last-minute crunch.
                    </p>
                    <button class="btn btn-secondary btn-sm" data-action="open-day" data-date="${d}">
                      View ${summary.count} tasks due
                    </button>
                  </div>
                `;
              })
              .join("")
          : `<p class="muted small">No high-workload collisions detected right now.</p>`
      }
    </section>

    <section class="card">
      <div class="card-header">
        <h2>Moderate / Busy Dates (${busyDates.length})</h2>
      </div>
      ${
        busyDates.length
          ? busyDates
              .map((d) => {
                const summary = getDaySummary(d);
                return `
                  <div class="task-item">
                    <div>
                      <strong>${formatDateShort(d)}</strong>
                      <div class="small muted">
                        ${summary.tasks.map((t) => `${escapeHtml(t.title)} (${t.ep} EP)`).join(" · ")}
                      </div>
                    </div>
                    <button class="btn btn-soft btn-sm" data-action="open-day" data-date="${d}">
                      Inspect
                    </button>
                  </div>
                `;
              })
              .join("")
          : `<p class="muted small">No moderate busy days outside flagged peaks.</p>`
      }
    </section>
  `;
}

/* --------------------------------------------------------------------------
   7. SHARED CALENDAR HEATMAP & SLIDE-OVER DATE DRAWER
   -------------------------------------------------------------------------- */

function renderCalendarGrid(applySubjectFilter = false) {
  const firstDay = new Date(state.calYear, state.calMonth, 1);
  const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(state.calYear, state.calMonth + 1, 0).getDate();
  const monthLabel = firstDay.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  const filteredPool =
    applySubjectFilter && state.subjectFilter
      ? state.tasks.filter((t) => t.subject === state.subjectFilter)
      : state.tasks;

  let cells = "";
  for (let i = 0; i < startOffset; i++) {
    cells += `<div></div>`;
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${state.calYear}-${pad2(state.calMonth + 1)}-${pad2(day)}`;
    const summary = getDaySummary(iso, filteredPool, state.constraints);
    const meta = getStatusMeta(summary);
    const isToday = iso === TODAY_ISO;
    const isSelected = iso === state.selectedDate;
    const blocked = summary.constraint;

    cells += `
      <button
        class="cal-cell status-${meta.key} ${isToday ? "is-today" : ""} ${isSelected ? "is-selected" : ""} ${blocked ? "is-blocked" : ""}"
        data-action="open-day"
        data-date="${iso}"
        aria-label="${formatDateLong(iso)}: ${summary.count ? `${plural(summary.count, "task")}, ${summary.totalEP} EP, ${meta.label}` : "no tasks"}${blocked ? `, ${blocked.type}: ${blocked.note}` : ""}"
      >
        <div class="cal-day-num">
          <span>${day}</span>
          ${summary.count ? `<span>${meta.symbol}</span>` : ""}
        </div>
        <div class="cal-meta">
          ${
            blocked
              ? `<span>${escapeHtml(blocked.type)}</span>`
              : summary.count
              ? `${plural(summary.count, "task")} · ${summary.totalEP} EP`
              : `<span class="muted">Free</span>`
          }
        </div>
      </button>
    `;
  }

  return `
    <div class="cal-toolbar">
      <div style="display:flex;align-items:center;gap:8px">
        <button class="icon-btn" data-action="change-month" data-delta="-1" aria-label="Previous month">‹</button>
        <h2 style="min-width:170px;text-align:center">${monthLabel}</h2>
        <button class="icon-btn" data-action="change-month" data-delta="1" aria-label="Next month">›</button>
      </div>
      <span class="small muted">Today is marked with a blue outline (${formatDateShort(TODAY_ISO)})</span>
    </div>

    <div class="cal-weekdays">
      <div>Mon</div><div>Tue</div><div>Wed</div><div>Thu</div><div>Fri</div><div>Sat</div><div>Sun</div>
    </div>
    <div class="cal-grid">${cells}</div>

    <div class="legend-row">
      <span class="status-tag status-light">○ Light (1–3 EP)</span>
      <span class="status-tag status-busy">● Busy (4–7 EP or 2 tasks)</span>
      <span class="status-tag status-heavy">▲ High workload (3+ tasks or 8+ EP)</span>
      <span class="status-tag status-constraint">Exam / Holiday block</span>
    </div>
  `;
}

function openDateDrawer(dateIso) {
  state.selectedDate = dateIso;
  const summary = getDaySummary(dateIso);
  const meta = getStatusMeta(summary);
  const isStaff = state.portal === "staff";

  const drawerHtml = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:16px">
      <div>
        <span class="small muted">Date workload details</span>
        <h2 id="drawer-title" style="margin-top:2px">${formatDateLong(dateIso)}</h2>
      </div>
      <button class="icon-btn" data-action="close-drawer" aria-label="Close details">✕</button>
    </div>

    ${
      summary.constraint
        ? `<div class="callout status-constraint"><strong>${escapeHtml(summary.constraint.type)}:</strong> ${escapeHtml(summary.constraint.note)}</div>`
        : ""
    }

    <div class="callout status-${meta.key}">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
        <strong>${meta.symbol} ${meta.label}</strong>
        <span>${plural(summary.count, "task")} · ${summary.totalEP} EP</span>
      </div>
      <p class="small">${escapeHtml(summary.reasonText)}</p>
    </div>

    <h3 style="margin:20px 0 8px">Tasks due on this date</h3>
    ${
      summary.tasks.length
        ? summary.tasks
            .map(
              (t) => `
          <div class="task-item">
            <div>
              <strong>${escapeHtml(t.title)}</strong>
              <div class="small muted">
                ${escapeHtml(t.subject)} · ${escapeHtml(t.type)} · ${t.ep} EP (${EFFORT_SCALE[t.ep].label})
              </div>
              <div class="xs muted">Status: ${escapeHtml(t.status)} · Added by ${escapeHtml(t.createdBy)}</div>
            </div>
            ${
              isStaff
                ? `<button class="btn btn-soft btn-sm" data-action="start-sim" data-id="${t.id}">Test new date</button>`
                : ""
            }
          </div>
        `
            )
            .join("")
        : `<p class="small muted">No tasks are currently scheduled for this date.</p>`
    }

    <div style="margin-top:24px;display:flex;gap:10px;flex-wrap:wrap">
      ${
        isStaff
          ? `<button class="btn btn-primary" data-action="prefill-date" data-date="${dateIso}">+ Add deadline on this date</button>`
          : ""
      }
      <button class="btn btn-secondary" data-action="close-drawer">Close</button>
    </div>
  `;

  $("drawer-content").innerHTML = drawerHtml;
  $("drawer-backdrop").hidden = false;
}

function closeDateDrawer() {
  state.selectedDate = null;
  $("drawer-backdrop").hidden = true;
}

/* --------------------------------------------------------------------------
   8. STAFF & COORDINATOR PORTAL VIEWS
   -------------------------------------------------------------------------- */

function renderStaffPortal() {
  const navItems = [
    { id: "dashboard", label: "Staff Dashboard", shortLabel: "Dashboard", icon: "overview" },
    { id: "deadlines", label: "Manage Deadlines", shortLabel: "Deadlines", icon: "deadlines" },
    { id: "collisions", label: "Collisions & Simulator", shortLabel: "Simulator", icon: "collisions" },
    { id: "reports", label: "Constraints & CSV", shortLabel: "Reports", icon: "reports" }
  ];

  let content = "";
  if (state.staffTab === "dashboard") content = renderStaffDashboard();
  else if (state.staffTab === "deadlines") content = renderStaffDeadlines();
  else if (state.staffTab === "collisions") content = renderStaffCollisionsAndSim();
  else content = renderStaffReports();

  return renderShell(navItems, state.staffTab, content);
}

function renderStaffDashboard() {
  const upcomingTasks = state.tasks.filter((t) => t.date >= TODAY_ISO);
  const flaggedDates = getFlaggedUpcomingDates();
  const peakEP = Math.max(0, ...getUpcomingDates().map((d) => getDaySummary(d).totalEP));
  const subjects = getSubjectBreakdown();

  return `
    <div class="page-header">
      <div>
        <h1>Staff &amp; Coordinator Dashboard</h1>
        <p>Review cohort workload, inspect deadline collisions, and simulate alternative dates safely.</p>
      </div>
      <button class="btn btn-primary" data-action="nav-tab" data-tab="deadlines">
        + Add or Edit Deadline
      </button>
    </div>

    <div class="summary-grid">
      <div class="stat-card">
        <div class="stat-label">Active upcoming tasks</div>
        <div class="stat-value">${upcomingTasks.length}</div>
        <div class="stat-sub">Across ${COHORT_NAME}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Collision dates flagged</div>
        <div class="stat-value" style="color:${flaggedDates.length ? "var(--heavy-text)" : "var(--light-text)"}">${flaggedDates.length}</div>
        <div class="stat-sub">3+ tasks or 8+ EP</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Peak single-day effort</div>
        <div class="stat-value">${peakEP} EP</div>
        <div class="stat-sub">Indicative cohort estimate</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Blocked dates</div>
        <div class="stat-value">${Object.keys(state.constraints).length}</div>
        <div class="stat-sub">Exams &amp; holidays</div>
      </div>
    </div>

    <div class="two-col">
      <section class="card">
        <div class="card-header">
          <h2>Upcoming Collisions Requiring Review</h2>
          <button class="btn btn-soft btn-sm" data-action="nav-tab" data-tab="collisions">
            Open Simulator
          </button>
        </div>

        ${
          flaggedDates.length
            ? flaggedDates
                .map((d) => {
                  const summary = getDaySummary(d);
                  return `
                    <div class="callout status-heavy">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px">
                        <strong>${formatDateLong(d)}</strong>
                        ${renderStatusTag(summary)}
                      </div>
                      <p class="small" style="margin-bottom:10px">${escapeHtml(summary.reasonText)}</p>
                      <div style="display:flex;flex-direction:column;gap:8px">
                        ${summary.tasks
                          .map(
                            (t) => `
                          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:#fff;padding:8px 10px;border-radius:8px;border:1px solid var(--heavy-border)">
                            <span class="small"><strong>${escapeHtml(t.title)}</strong> (${escapeHtml(t.subject)} · ${t.ep} EP)</span>
                            <button class="btn btn-secondary btn-sm" data-action="start-sim" data-id="${t.id}">
                              Simulate move
                            </button>
                          </div>
                        `
                          )
                          .join("")}
                      </div>
                    </div>
                  `;
                })
                .join("")
            : `<div class="callout status-light">No upcoming deadline collisions. All scheduled dates are below the 3-task / 8-EP threshold.</div>`
        }
      </section>

      <section class="card">
        <div class="card-header">
          <h2>Subject Load Distribution</h2>
        </div>
        ${subjects
          .map(
            (item) => `
          <div class="subject-bar-row">
            <div class="subject-bar-head">
              <strong>${escapeHtml(item.subject)}</strong>
              <span class="muted">${plural(item.count, "task")} · ${item.ep} EP</span>
            </div>
            <div class="bar-track" aria-hidden="true">
              <div class="bar-fill" style="width:${item.pct}%"></div>
            </div>
          </div>
        `
          )
          .join("")}
      </section>
    </div>

    <section class="card">
      <div class="card-header">
        <h2>Cohort Assessment Calendar</h2>
        <span class="small muted">Click any date to inspect or add a deadline</span>
      </div>
      ${renderCalendarGrid(false)}
    </section>
  `;
}

function renderStaffDeadlines() {
  const editingTask = state.editingTaskId
    ? state.tasks.find((t) => t.id === state.editingTaskId)
    : null;

  const filteredTasks = state.tasks
    .filter((t) => {
      const matchesSubject = !state.subjectFilter || t.subject === state.subjectFilter;
      const matchesSearch =
        !state.searchQuery ||
        t.title.toLowerCase().includes(state.searchQuery.toLowerCase()) ||
        t.subject.toLowerCase().includes(state.searchQuery.toLowerCase());
      return matchesSubject && matchesSearch;
    })
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  return `
    <div class="page-header">
      <div>
        <h1>Manage Deadlines</h1>
        <p>Add, edit, verify, or remove cohort deadlines. Live preview warns you before saving a busy day.</p>
      </div>
    </div>

    <section class="card">
      <div class="card-header">
        <h2>${editingTask ? `Edit Deadline: ${escapeHtml(editingTask.title)}` : "Add New Deadline"}</h2>
        ${
          editingTask
            ? `<button class="btn btn-secondary btn-sm" data-action="cancel-edit">Cancel edit</button>`
            : ""
        }
      </div>

      <form id="deadline-form" novalidate>
        <div class="form-grid">
          <div class="field full">
            <label for="task-title">Task title</label>
            <input
              id="task-title"
              name="title"
              class="input"
              placeholder="e.g. Digital Electronics Lab Quiz"
              value="${editingTask ? escapeHtml(editingTask.title) : ""}"
            >
            <span id="err-title" class="field-error"></span>
          </div>

          <div class="field">
            <label for="task-subject">Subject</label>
            <select id="task-subject" name="subject" class="select">
              ${SUBJECTS.map(
                (s) =>
                  `<option value="${s}" ${editingTask && editingTask.subject === s ? "selected" : ""}>${s}</option>`
              ).join("")}
            </select>
          </div>

          <div class="field">
            <label for="task-type">Task type</label>
            <select id="task-type" name="type" class="select">
              ${TASK_TYPES.map(
                (tp) =>
                  `<option value="${tp}" ${editingTask && editingTask.type === tp ? "selected" : ""}>${tp}</option>`
              ).join("")}
            </select>
          </div>

          <div class="field">
            <label for="task-date">Due date</label>
            <input
              id="task-date"
              name="date"
              type="date"
              class="input"
              min="${TODAY_ISO}"
              value="${editingTask ? editingTask.date : ""}"
            >
            <span id="err-date" class="field-error"></span>
          </div>

          <div class="field">
            <label for="task-ep">Indicative Effort Points (1–6)</label>
            <select id="task-ep" name="ep" class="select">
              ${[1, 2, 3, 4, 5, 6]
                .map((n) => {
                  const sel = editingTask ? editingTask.ep === n : n === 3;
                  return `<option value="${n}" ${sel ? "selected" : ""}>${n} – ${EFFORT_SCALE[n].label} (${EFFORT_SCALE[n].example})</option>`;
                })
                .join("")}
            </select>
          </div>
        </div>

        <div id="live-date-preview" class="callout" style="margin-top:16px">
          Select a due date above to preview how busy that day will become before saving.
        </div>

        <div style="display:flex;gap:12px;flex-wrap:wrap">
          <button type="submit" class="btn btn-primary">
            ${editingTask ? "Update Deadline" : "Save Deadline"}
          </button>
        </div>
      </form>
    </section>

    <section class="card">
      <div class="card-header">
        <h2>All Cohort Deadlines (${filteredTasks.length})</h2>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <input
            id="deadline-search"
            type="search"
            class="input"
            style="width:220px;min-height:38px"
            placeholder="Search title or subject..."
            value="${escapeHtml(state.searchQuery)}"
            aria-label="Search deadlines"
          >
          <select
            id="deadline-subject-filter"
            class="select"
            style="width:170px;min-height:38px"
            aria-label="Filter deadlines by subject"
          >
            <option value="">All subjects</option>
            ${SUBJECTS.map(
              (s) => `<option value="${s}" ${state.subjectFilter === s ? "selected" : ""}>${s}</option>`
            ).join("")}
          </select>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Task</th>
              <th>Subject &amp; Type</th>
              <th>Due Date</th>
              <th>Effort</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              filteredTasks.length
                ? filteredTasks
                    .map(
                      (t) => `
                <tr>
                  <td><strong>${escapeHtml(t.title)}</strong></td>
                  <td>${escapeHtml(t.subject)}<br><span class="xs muted">${escapeHtml(t.type)}</span></td>
                  <td>${formatDateShort(t.date)}</td>
                  <td><strong>${t.ep} EP</strong><br><span class="xs muted">${EFFORT_SCALE[t.ep].label}</span></td>
                  <td>
                    <button
                      class="status-tag ${t.status === "Verified" ? "status-light" : "status-busy"}"
                      data-action="toggle-verify"
                      data-id="${t.id}"
                      title="Click to toggle Verified / Draft"
                    >
                      ${escapeHtml(t.status)}
                    </button>
                  </td>
                  <td>
                    <div style="display:flex;gap:6px;flex-wrap:wrap">
                      <button class="btn btn-soft btn-sm" data-action="start-sim" data-id="${t.id}">Simulate</button>
                      <button class="btn btn-secondary btn-sm" data-action="edit-task" data-id="${t.id}">Edit</button>
                      <button class="btn btn-danger-soft btn-sm" data-action="delete-task" data-id="${t.id}">Remove</button>
                    </div>
                  </td>
                </tr>
              `
                    )
                    .join("")
                : `<tr><td colspan="6" class="muted">No deadlines match your search.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderStaffCollisionsAndSim() {
  const flaggedDates = getFlaggedUpcomingDates();
  const upcomingTasks = state.tasks
    .filter((t) => t.date >= TODAY_ISO)
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : 1));

  // Default simulator selection to first task on a flagged date if none selected
  if (!state.simTaskId && upcomingTasks.length) {
    const firstFlaggedTask = flaggedDates.length
      ? getDaySummary(flaggedDates[0]).tasks[0]
      : upcomingTasks[0];
    if (firstFlaggedTask) state.simTaskId = firstFlaggedTask.id;
  }

  const selectedTask = state.tasks.find((t) => t.id === state.simTaskId) || null;
  const recs = selectedTask ? getSmartRecommendations(selectedTask.id) : { candidates: [], excluded: [] };
  const simResult =
    selectedTask && state.simTargetDate
      ? simulateDateMove(selectedTask.id, state.simTargetDate)
      : null;

  return `
    <div class="page-header">
      <div>
        <h1>Collision Report &amp; What-If Simulator</h1>
        <p>Test alternative due dates safely. Saved deadlines do not change unless you explicitly apply a move.</p>
      </div>
    </div>

    <div class="equal-col">
      <section class="card">
        <div class="card-header">
          <h2>Flagged Collision Dates (${flaggedDates.length})</h2>
        </div>
        ${
          flaggedDates.length
            ? flaggedDates
                .map((d) => {
                  const summary = getDaySummary(d);
                  return `
                    <div class="callout status-heavy">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
                        <strong>${formatDateLong(d)}</strong>
                        ${renderStatusTag(summary)}
                      </div>
                      <p class="small" style="margin-bottom:10px">${escapeHtml(summary.reasonText)}</p>
                      ${summary.tasks
                        .map(
                          (t) => `
                        <div class="task-item" style="border-color:var(--heavy-border)">
                          <div>
                            <strong>${escapeHtml(t.title)}</strong>
                            <div class="xs">${escapeHtml(t.subject)} · ${t.ep} EP</div>
                          </div>
                          <button
                            class="btn ${state.simTaskId === t.id ? "btn-primary" : "btn-secondary"} btn-sm"
                            data-action="select-sim-task"
                            data-id="${t.id}"
                          >
                            ${state.simTaskId === t.id ? "Selected" : "Test new date"}
                          </button>
                        </div>
                      `
                        )
                        .join("")}
                    </div>
                  `;
                })
                .join("")
            : `<div class="callout status-light">No upcoming dates currently exceed the 3-task or 8-EP threshold.</div>`
        }
      </section>

      <section class="card">
        <div class="card-header">
          <h2>What-If Date Simulator</h2>
          <span class="status-tag status-light">Advisory only</span>
        </div>

        ${
          selectedTask
            ? `
          <div class="form-grid" style="margin-bottom:16px">
            <div class="field full">
              <label for="sim-task-select">Task to test</label>
              <select id="sim-task-select" class="select">
                ${upcomingTasks
                  .map(
                    (t) =>
                      `<option value="${t.id}" ${t.id === selectedTask.id ? "selected" : ""}>${escapeHtml(t.title)} (${escapeHtml(t.subject)} · ${formatDateShort(t.date)} · ${t.ep} EP)</option>`
                  )
                  .join("")}
              </select>
            </div>

            <div class="field full">
              <label for="sim-date-input">Proposed new due date</label>
              <input
                id="sim-date-input"
                type="date"
                class="input"
                min="${TODAY_ISO}"
                value="${escapeHtml(state.simTargetDate)}"
              >
            </div>
          </div>

          <div style="margin-bottom:18px">
            <h3 style="margin-bottom:8px">Smart Date Recommendations (±10 days)</h3>
            ${
              recs.candidates.length
                ? recs.candidates
                    .map(
                      (c) => `
                  <div class="rec-card">
                    <div>
                      <strong>${formatDateShort(c.date)}</strong>
                      <div class="xs muted">${escapeHtml(c.reason)}</div>
                    </div>
                    <button class="btn btn-primary btn-sm" data-action="pick-sim-date" data-date="${c.date}">
                      Compare this date
                    </button>
                  </div>
                `
                    )
                    .join("")
                : `<p class="small muted">No lighter permitted dates found within ±10 days.</p>`
            }
            ${
              recs.excluded.length
                ? `<p class="xs muted" style="margin-top:8px"><strong>Excluded constrained dates:</strong> ${recs.excluded.map((e) => `${formatDateShort(e.date)} (${escapeHtml(e.reason)})`).join(", ")}.</p>`
                : ""
            }
          </div>

          ${
            simResult
              ? renderSimulationComparison(simResult)
              : `<div class="callout info small">Choose a proposed date above or click <strong>Compare this date</strong> on a recommendation to view Before vs. After totals.</div>`
          }
        `
            : `<p class="small muted">Add an upcoming deadline to run a simulation.</p>`
        }
      </section>
    </div>
  `;
}

function renderSimulationComparison(sim) {
  return `
    <div style="border-top:1px solid var(--border);padding-top:16px">
      <h3>Before vs. After Comparison (Not Yet Saved)</h3>
      ${
        sim.constraintWarning
          ? `<div class="callout status-heavy" style="margin-top:10px"><strong>Constraint warning:</strong> ${formatDateShort(sim.proposedDate)} is marked as <strong>${escapeHtml(sim.constraintWarning.type)}</strong> (${escapeHtml(sim.constraintWarning.note)}). Choose another date before applying.</div>`
          : ""
      }

      <div class="sim-grid">
        <div class="sim-panel">
          <div class="xs muted">ORIGINAL DATE</div>
          <strong style="display:block;margin:4px 0 8px">${formatDateShort(sim.task.date)}</strong>
          <div class="small" style="margin-bottom:6px">
            Before: ${plural(sim.originalBefore.count, "task")} · ${sim.originalBefore.totalEP} EP
            ${renderStatusTag(sim.originalBefore)}
          </div>
          <div class="small">
            After move: ${plural(sim.originalAfter.count, "task")} · ${sim.originalAfter.totalEP} EP
            ${renderStatusTag(sim.originalAfter)}
          </div>
        </div>

        <div class="sim-panel">
          <div class="xs muted">PROPOSED DATE</div>
          <strong style="display:block;margin:4px 0 8px">${formatDateShort(sim.proposedDate)}</strong>
          <div class="small" style="margin-bottom:6px">
            Before: ${plural(sim.targetBefore.count, "task")} · ${sim.targetBefore.totalEP} EP
            ${renderStatusTag(sim.targetBefore)}
          </div>
          <div class="small">
            After move: ${plural(sim.targetAfter.count, "task")} · ${sim.targetAfter.totalEP} EP
            ${renderStatusTag(sim.targetAfter)}
          </div>
          ${
            sim.targetBefore.tasks.length
              ? `<div class="xs muted" style="margin-top:8px">Existing tasks on target: ${sim.targetBefore.tasks.map((t) => escapeHtml(t.title)).join(", ")}</div>`
              : `<div class="xs muted" style="margin-top:8px">No existing tasks on proposed date.</div>`
          }
        </div>
      </div>

      <div style="display:flex;gap:10px;flex-wrap:wrap">
        ${
          !sim.constraintWarning
            ? `<button class="btn btn-primary" data-action="apply-sim" data-id="${sim.task.id}" data-date="${sim.proposedDate}">Apply Proposed Date (Authorised)</button>`
            : ""
        }
        <button class="btn btn-secondary" data-action="clear-sim">Clear Simulation</button>
      </div>
    </div>
  `;
}

function renderStaffReports() {
  const constraintDates = Object.keys(state.constraints).sort();

  return `
    <div class="page-header">
      <div>
        <h1>Calendar Constraints &amp; CSV Export</h1>
        <p>Mark exam dates, holidays, or unavailable dates so recommendations respect institutional boundaries.</p>
      </div>
      <button class="btn btn-primary" data-action="export-csv">
        Download CSV Report
      </button>
    </div>

    <div class="equal-col">
      <section class="card">
        <div class="card-header">
          <h2>Add Calendar Constraint</h2>
        </div>
        <form id="constraint-form" novalidate>
          <div class="form-grid">
            <div class="field">
              <label for="c-date">Date</label>
              <input id="c-date" name="date" type="date" class="input" min="${TODAY_ISO}">
              <span id="err-c-date" class="field-error"></span>
            </div>
            <div class="field">
              <label for="c-type">Constraint type</label>
              <select id="c-type" name="type" class="select">
                <option value="Exam">Exam</option>
                <option value="Holiday">Holiday</option>
                <option value="Unavailable">Unavailable</option>
              </select>
            </div>
            <div class="field full">
              <label for="c-note">Reason / note</label>
              <input id="c-note" name="note" class="input" placeholder="e.g. Physics Mid-Term Exam">
              <span id="err-c-note" class="field-error"></span>
            </div>
          </div>
          <button type="submit" class="btn btn-primary" style="margin-top:12px">Add Constraint</button>
        </form>
      </section>

      <section class="card">
        <div class="card-header">
          <h2>Active Constraints (${constraintDates.length})</h2>
        </div>
        ${
          constraintDates.length
            ? constraintDates
                .map((d) => {
                  const c = state.constraints[d];
                  return `
                    <div class="task-item">
                      <div>
                        <strong>${formatDateShort(d)}</strong> · <span class="status-tag status-constraint">${escapeHtml(c.type)}</span>
                        <div class="small muted" style="margin-top:4px">${escapeHtml(c.note)}</div>
                      </div>
                      <button class="btn btn-danger-soft btn-sm" data-action="delete-constraint" data-date="${d}">
                        Remove
                      </button>
                    </div>
                  `;
                })
                .join("")
            : `<p class="small muted">No calendar constraints added yet.</p>`
        }
      </section>
    </div>

    <section class="card">
      <div class="card-header">
        <h2>Export &amp; Governance Notes</h2>
      </div>
      <p class="small muted" style="margin-bottom:14px">
        LoadLens supports informed academic discussion. It never automatically changes deadlines, ranks students, or infers personal wellbeing. Exported CSV files include all cohort tasks, indicative effort points, verification status, and whether the due date is currently flagged.
      </p>
      <div style="display:flex;gap:12px;flex-wrap:wrap">
        <button class="btn btn-primary" data-action="export-csv">Export Deadlines CSV</button>
        <button class="btn btn-secondary" data-action="reset-seed">Restore Default Sample Data</button>
      </div>
    </section>
  `;
}

/* --------------------------------------------------------------------------
   9. HELP MODAL, LIVE FORM PREVIEW & CSV EXPORT
   -------------------------------------------------------------------------- */

function openHelpModal() {
  $("help-content").innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <h2 id="help-title">How LoadLens Measures Workload</h2>
      <button class="icon-btn" data-action="close-help" aria-label="Close help">✕</button>
    </div>
    <p class="small muted" style="margin-bottom:14px">
      <strong>Effort Points (1–6)</strong> are an indicative estimate of how much work a task takes for a typical student. They are not marks, grades, or a medical measure of stress.
    </p>
    <table class="data-table" style="margin-bottom:16px">
      <thead>
        <tr><th>EP</th><th>Level</th><th>Example</th></tr>
      </thead>
      <tbody>
        ${Object.entries(EFFORT_SCALE)
          .map(
            ([num, info]) =>
              `<tr><td><strong>${num} EP</strong></td><td>${info.label}</td><td class="muted">${info.example}</td></tr>`
          )
          .join("")}
      </tbody>
    </table>
    <div class="callout info small">
      <strong>Prototype Collision Rule:</strong> A date is flagged as <em>High workload</em> if it has <strong>3 or more tasks</strong> OR <strong>8 or more combined Effort Points</strong>.
    </div>
    <button class="btn btn-primary" data-action="close-help">Got it</button>
  `;
  $("help-dialog").showModal();
}

function updateLiveFormPreview() {
  const previewEl = $("live-date-preview");
  const form = $("deadline-form");
  if (!previewEl || !form) return;

  const dateVal = form.date.value;
  const epVal = Number(form.ep.value || 3);

  if (!dateVal) {
    previewEl.className = "callout";
    previewEl.textContent = "Select a due date above to preview how busy that day will become before saving.";
    return;
  }

  const baseTasks = state.editingTaskId
    ? state.tasks.filter((t) => t.id !== state.editingTaskId)
    : state.tasks;

  const projected = getDaySummary(dateVal, [...baseTasks, { date: dateVal, ep: epVal }]);
  const meta = getStatusMeta(projected);

  previewEl.className = `callout status-${meta.key}`;
  previewEl.innerHTML = `
    <strong>Preview for ${formatDateShort(dateVal)}: ${meta.symbol} ${meta.label}</strong>
    <div class="small" style="margin-top:4px">${escapeHtml(projected.reasonText)}</div>
    ${
      projected.constraint
        ? `<div class="small" style="margin-top:4px"><strong>Calendar constraint:</strong> ${escapeHtml(projected.constraint.type)} — ${escapeHtml(projected.constraint.note)}</div>`
        : ""
    }
  `;
}

function exportDeadlinesCsv() {
  const header = ["ID", "Title", "Subject", "Type", "Due Date", "Effort Points", "Status", "Day Flagged", "Created By"];
  const rows = state.tasks
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((t) => {
      const flagged = getDaySummary(t.date).isFlagged ? "Yes" : "No";
      return [t.id, t.title, t.subject, t.type, t.date, t.ep, t.status, flagged, t.createdBy]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(",");
    });

  const csvContent = [header.join(","), ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "loadlens-ece-sem1-deadlines.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  showToast("CSV report downloaded.");
}

/* --------------------------------------------------------------------------
   10. MAIN RENDER & EVENT DELEGATION
   -------------------------------------------------------------------------- */

function render() {
  const root = $("app");
  if (state.portal === "landing") {
    root.innerHTML = renderLanding();
  } else if (state.portal === "student") {
    root.innerHTML = renderStudentPortal();
  } else {
    root.innerHTML = renderStaffPortal();
  }
  updateLiveFormPreview();
}

document.addEventListener("click", (ev) => {
  const trigger = ev.target.closest("[data-action]");
  if (!trigger) return;

  const action = trigger.dataset.action;

  if (action === "enter-portal") {
    state.portal = trigger.dataset.portal;
    closeDateDrawer();
    render();
  } else if (action === "go-landing") {
    state.portal = "landing";
    closeDateDrawer();
    render();
  } else if (action === "switch-portal") {
    state.portal = state.portal === "student" ? "staff" : "student";
    closeDateDrawer();
    render();
  } else if (action === "nav-tab") {
    if (state.portal === "student") state.studentTab = trigger.dataset.tab;
    else state.staffTab = trigger.dataset.tab;
    closeDateDrawer();
    render();
  } else if (action === "filter-subject") {
    state.subjectFilter = trigger.dataset.value;
    render();
  } else if (action === "change-month") {
    state.calMonth += Number(trigger.dataset.delta);
    if (state.calMonth > 11) {
      state.calMonth = 0;
      state.calYear += 1;
    } else if (state.calMonth < 0) {
      state.calMonth = 11;
      state.calYear -= 1;
    }
    render();
  } else if (action === "open-day") {
    openDateDrawer(trigger.dataset.date);
  } else if (action === "close-drawer") {
    closeDateDrawer();
  } else if (action === "open-help") {
    openHelpModal();
  } else if (action === "close-help") {
    $("help-dialog").close();
  } else if (action === "reset-seed") {
    resetDataToSeed(true);
  } else if (action === "prefill-date") {
    const targetDate = trigger.dataset.date;
    closeDateDrawer();
    state.staffTab = "deadlines";
    state.editingTaskId = null;
    render();
    const dateInput = $("task-date");
    if (dateInput) {
      dateInput.value = targetDate;
      updateLiveFormPreview();
      $("task-title").focus();
    }
  } else if (action === "edit-task") {
    state.editingTaskId = Number(trigger.dataset.id);
    state.staffTab = "deadlines";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (action === "cancel-edit") {
    state.editingTaskId = null;
    render();
  } else if (action === "delete-task") {
    const id = Number(trigger.dataset.id);
    state.tasks = state.tasks.filter((t) => t.id !== id);
    if (state.simTaskId === id) {
      state.simTaskId = null;
      state.simTargetDate = "";
    }
    savePersistedData();
    render();
    showToast("Deadline removed.");
  } else if (action === "toggle-verify") {
    const id = Number(trigger.dataset.id);
    const task = state.tasks.find((t) => t.id === id);
    if (task) {
      task.status = task.status === "Verified" ? "Draft" : "Verified";
      savePersistedData();
      render();
      showToast(`Marked as ${task.status}.`);
    }
  } else if (action === "start-sim") {
    state.simTaskId = Number(trigger.dataset.id);
    state.simTargetDate = "";
    state.staffTab = "collisions";
    closeDateDrawer();
    render();
  } else if (action === "select-sim-task") {
    state.simTaskId = Number(trigger.dataset.id);
    state.simTargetDate = "";
    render();
  } else if (action === "pick-sim-date") {
    state.simTargetDate = trigger.dataset.date;
    render();
  } else if (action === "clear-sim") {
    state.simTargetDate = "";
    render();
  } else if (action === "apply-sim") {
    const id = Number(trigger.dataset.id);
    const newDate = trigger.dataset.date;
    const task = state.tasks.find((t) => t.id === id);
    if (task && newDate && !state.constraints[newDate]) {
      task.date = newDate;
      state.simTargetDate = "";
      savePersistedData();
      render();
      showToast(`Deadline moved to ${formatDateShort(newDate)}.`);
    }
  } else if (action === "delete-constraint") {
    delete state.constraints[trigger.dataset.date];
    savePersistedData();
    render();
    showToast("Constraint removed.");
  } else if (action === "export-csv") {
    exportDeadlinesCsv();
  }
});

document.addEventListener("input", (ev) => {
  if (ev.target.id === "deadline-search") {
    state.searchQuery = ev.target.value;
    render();
    const el = $("deadline-search");
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  } else if (ev.target.closest("#deadline-form")) {
    updateLiveFormPreview();
  }
});

document.addEventListener("change", (ev) => {
  if (ev.target.id === "deadline-subject-filter") {
    state.subjectFilter = ev.target.value;
    render();
  } else if (ev.target.id === "sim-task-select") {
    state.simTaskId = Number(ev.target.value);
    state.simTargetDate = "";
    render();
  } else if (ev.target.id === "sim-date-input") {
    state.simTargetDate = ev.target.value;
    render();
  } else if (ev.target.closest("#deadline-form")) {
    updateLiveFormPreview();
  }
});

document.addEventListener("submit", (ev) => {
  if (ev.target.id === "deadline-form") {
    ev.preventDefault();
    const form = ev.target;
    const title = form.title.value.trim();
    const date = form.date.value;
    const subject = form.subject.value;
    const type = form.type.value;
    const ep = Number(form.ep.value);

    $("err-title").textContent = title ? "" : "Please enter a clear task title.";
    $("err-date").textContent = date ? "" : "Please choose a due date.";
    if (!title || !date) return;

    if (state.editingTaskId) {
      const existing = state.tasks.find((t) => t.id === state.editingTaskId);
      if (existing) {
        existing.title = title;
        existing.subject = subject;
        existing.type = type;
        existing.date = date;
        existing.ep = ep;
      }
      state.editingTaskId = null;
      showToast("Deadline updated.");
    } else {
      state.tasks.push({
        id: state.nextId++,
        title,
        subject,
        type,
        date,
        ep,
        status: "Verified",
        createdBy: "Faculty Coordinator"
      });
      showToast("Deadline saved to cohort view.");
    }

    savePersistedData();
    render();
  } else if (ev.target.id === "constraint-form") {
    ev.preventDefault();
    const form = ev.target;
    const date = form.date.value;
    const type = form.type.value;
    const note = form.note.value.trim();

    $("err-c-date").textContent = date ? "" : "Choose a date.";
    $("err-c-note").textContent = note ? "" : "Enter a short reason or exam name.";
    if (!date || !note) return;

    state.constraints[date] = { type, note };
    savePersistedData();
    render();
    showToast(`Added ${type.toLowerCase()} constraint for ${formatDateShort(date)}.`);
  }
});

$("drawer-backdrop").addEventListener("click", (ev) => {
  if (ev.target === $("drawer-backdrop")) closeDateDrawer();
});

$("help-dialog").addEventListener("click", (ev) => {
  if (ev.target === $("help-dialog")) $("help-dialog").close();
});

document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && !$("drawer-backdrop").hidden) {
    closeDateDrawer();
  }
});

// Initialise app
loadPersistedData();
render();

