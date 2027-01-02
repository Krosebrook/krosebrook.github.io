# AGENTS.md

Instructions for coding agents working in `Krosebrook/krosebrook.github.io`, the public site at https://krosebrook.github.io/.

## What this is

Static HTML, CSS and browser JavaScript with no build step. GitHub Pages serves `main` as it stands, so a merge to `main` is a publish.

| Path | What it holds |
|---|---|
| `index.html`, `duet.html`, `404.html` | The three main pages |
| `games/` | Browser games, one folder each, with their own font and library licenses |
| `downloads/` | Skill `.zip` files that `duet.html` links to |
| `llms.txt`, `robots.txt`, `sitemap.xml`, `.nojekyll` | What crawlers and GitHub Pages read |
| `scripts/check_site.py` | The check below |
| `workflows-ready/pages.yml` | Optional Pages deploy workflow, not in use |

## Check your change

```bash
python3 scripts/check_site.py     # entry files, page links, sitemap, llms.txt (not JS imports, CSS or anchors)
python3 -m http.server 8080       # then look at the page you changed
```

CI runs the first command on every pull request.

## Rules

- Work on a branch and open a draft pull request. Kyle merges. Never push to `main`.
- When you add, rename or remove a top-level page, update `sitemap.xml` and `llms.txt` in the same change. For a game, update `games/index.html` and the count in `README.md`. The sitemap lists only `/games/`.
- When you add a game or a font, keep its license file beside it.
- Add no trackers, build steps or new third-party scripts. The exceptions today are in `games/`: Google Fonts in three games, and a CDN fallback for Three.js in `last-ferry-out`.
- Keep pages readable in light and dark mode.
- Pin workflow actions to a full commit SHA and give each workflow only `contents: read`.
- This repo is public. No secrets, private email addresses or client names.
