# LoadLens — Academic Workload Intelligence & Coordination Platform

A clean, responsive web prototype for the **ECE Semester 1** cohort that makes combined academic workload visible early enough for students to prepare and staff to coordinate.

## Files

- `index.html` — Main entry point (works directly in any modern browser or via GitHub Pages)
- `styles.css` — Calm academic UI design system (`#F5F7FB` background, `#315CE8` accent, responsive sidebar + mobile bottom navigation)
- `app.js` — Workload calculation engine, collision detection, What-If simulator, smart date recommendations, and Student/Staff portals
- `LoadLens (Simple).html` — Redirect page pointing to `index.html`

## Features

- **Student Portal (Read-Only):** Overview dashboard, subject contribution breakdown, colour + symbol workload calendar heatmap, slide-over date details drawer, and preparation insights.
- **Staff & Coordinator Portal:** Add/edit/verify deadlines with live date workload preview, collision alerts, non-destructive **Before vs. After What-If Simulator**, smart date recommendations respecting exam/holiday constraints, and CSV export.
- **Prototype Collision Rule:** Flags dates with **3+ tasks** or **8+ combined Effort Points (EP)** as indicative planning signals.

## Running Locally

Open `index.html` directly in your browser—no build step or server required.

> **Prototype notice:** Uses illustrative ECE Semester 1 sample data stored locally in browser `localStorage`. Effort Points are indicative estimates, not grades or personal stress scores.
