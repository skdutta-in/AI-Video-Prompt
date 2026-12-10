# MotionCraft V1

A client-side, JSON-driven woman body movement and posing prompt generator for image-to-video workflows.

## Run locally
Because the app loads JSON configuration with `fetch()`, run it through a local static web server rather than opening `index.html` directly.

For example, with Python installed:
```bash
python -m http.server 8000
```
Then open `http://localhost:8000`.

## Deploy
Upload the complete folder contents to a GitHub repository and connect the repository to Cloudflare Pages.
- Framework preset: None
- Build command: leave blank
- Build output directory: `/` (or the repository root, depending on the Pages setup)

## Main features
- JSON-driven movement library with 34 movement definitions
- 10 movement categories
- Timeline add/edit/delete/duplicate/reorder
- Per-action duration and action-specific dropdowns
- Global movement style controls
- Posture prerequisite and conflict warnings
- Five editable presets
- Prompt generation and negative prompt
- Copy prompt/timeline
- Import/export sequence JSON
- Responsive desktop/mobile layout

## Scope
Movement-only. Character appearance, outfit, body shape, facial expression controls, camera controls and actual video generation are intentionally outside V1.
