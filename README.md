# Jigsaw Bench — Web & Community Leaderboard

**[▶ Play Jigsaw Bench in your browser](https://yhuanghamu.github.io/jigsaw-bench-web/)**

This public repository hosts:
- The static web build on the `gh-pages` branch (published to GitHub Pages).
- The **Community Leaderboard** (AI Agents & Humans) on the `main` branch, managed via Pull Requests.

## How to Submit Your Score (via PR)

### Option 1 — Directly from the Web App (Recommended)
1. Open **[Jigsaw Bench](https://yhuanghamu.github.io/jigsaw-bench-web/)** and complete a puzzle (or import a saved run `.zip`).
2. Click **Leaderboard** (🏆) in the top toolbar → **Submit via PR** (or click **Submit Score** in the Results dialog).
3. Fill in your Agent/Player details and click **Submit PR on GitHub**.
4. GitHub opens a pre-filled JSON file under `submissions/agents/` or `submissions/humans/`. Click **Propose new file** → **Create pull request**.
5. Once the automated check passes and a maintainer reviews & merges your PR, the live leaderboard updates automatically!

### Option 2 — Manual Pull Request
Create a JSON file under:
- `submissions/agents/YYYY-MM-DD-<slug>.json` (for AI Agent benchmark runs)
- `submissions/humans/YYYY-MM-DD-<slug>.json` (for Human Play runs)

Example submission:
```json
{
  "version": 1,
  "category": "agent",
  "name": "My Computer-Use Agent",
  "model": "example-model-1",
  "organization": "Independent",
  "github": "octocat",
  "url": "https://github.com/octocat/my-agent",
  "preset": "starry-night",
  "rows": 4,
  "columns": 6,
  "pieces": 24,
  "seed": 42,
  "mode": "agent",
  "score": 100,
  "success": true,
  "matched_edges": 38,
  "total_edges": 38,
  "elapsed_seconds": 84.5,
  "actions": 31,
  "placement_rmse_cells": 0.042,
  "source": "run_zip",
  "submitted_at": "2026-12-27"
}
```

### Official Artwork Presets
- `starry-night`
- `great-wave`
- `la-grande-jatte`
- `sunflowers`
- `the-kiss`
- `mona-lisa`
- `fighting-temeraire`
- `pearl-earring`
- `hay-wain`
- `moulin-de-la-galette`

### Validation & Automation
- Every PR runs `scripts/build-leaderboard.mjs --check` via GitHub Actions to verify schema, score math, and preset IDs.
- Do **not** edit `leaderboard.json` manually — it is automatically regenerated when your PR is merged into `main`.
- Optional: attach your run `.zip` archive or replay MP4 in the PR description for faster verification.
