# AGENTS.md

Operating instructions for coding agents and PR reviewers working in `Krosebrook/krosebrook.github.io`.

## Repository Overview

- Static HTML/CSS GitHub Pages site (`https://krosebrook.github.io/`) served from `main` with `.nojekyll`.
- Root entrypoints: `index.html`, `duet.html`, `404.html`, `.nojekyll`, `llms.txt`, `robots.txt`, `sitemap.xml`.
- Other paths: `downloads/`, `workflows-ready/pages.yml` (optional SHA-pinned Pages deploy workflow), `.devcontainer/`, `.github/`.

## Build and Validation Commands

Preview locally (no build step required):

```bash
python3 -m http.server 8080
```

Read-only validation check:

```bash
test -f index.html && test -f duet.html && test -f 404.html && test -f .nojekyll && test -f llms.txt && test -f robots.txt && test -f sitemap.xml
```

## Separation of Duties

- **Coding agents**: Work on a feature/chore branch and open **draft PRs only**. Never push directly to `main` and never merge your own PR.
- **PR reviewers**: Read-only / comment-only. Verify static entrypoints, internal links, and semantic HTML without pushing commits.

## Do-Not-Touch Boundaries

- Keep pages static with zero ad trackers and accessible light/dark contrast.
- Keep `workflows-ready/pages.yml` intact as the optional Pages Actions reference.
- Do not add third-party tracking scripts or external build steps unless explicitly requested.

## Security and Cost Baseline

- Zero hardcoded secrets, tokens, or paid API keys.
- Maintain a $0/month baseline on GitHub Pages with read-only CI (`permissions: { contents: read }`).
