# krosebrook.github.io

[![License: MIT](https://img.shields.io/badge/license-MIT-026BD2)](LICENSE)

Source repository for [krosebrook.github.io](https://krosebrook.github.io/), the public home for Kyle's plain-English AI starter guides, single-file Claude Duet downloads, and open-source developer tools.

## What lives on this site

| Page | Plain-English purpose |
| :--- | :--- |
| [`/`](https://krosebrook.github.io/) | Main front door: pick your lane (business, everyday AI, or developer tools) without wading through code. |
| [`/duet.html`](https://krosebrook.github.io/duet.html) | 7-Day Claude Duet Quick-Start guide with 31 one-click starter `.zip` downloads (11 pre-packaged core archives in `/downloads/` plus 20 on-demand browser-built skill ZIPs). |
| [`/ship-workbench/`](https://krosebrook.github.io/ship-workbench/) | Cloud-synced 12-module launch checklist and release workbench backed by Dual-RLS Supabase Postgres and live GitHub REST API checks. |
| [`/llms.txt`](https://krosebrook.github.io/llms.txt) | Clean text index so AI assistants can read the site structure and skill counts accurately. |
| [`/renta-guy/privacy/`](https://krosebrook.github.io/renta-guy/privacy/) | Android Play Store privacy policy and account-deletion documentation (`/renta-guy/delete-account/`). |

## Is this safe and up to date?

- Clean static pages: content pages use semantic HTML and CSS with light/dark theme support and accessible contrast, with zero ad trackers.
- Maintained in December 2026: deployed automatically from `main` via GitHub Pages.

## Under the hood (for developers)

- `.nojekyll` and `index.html` at the repository root serve automatically on `https://krosebrook.github.io/`.
- `workflows-ready/pages.yml` provides an optional 40-character SHA-pinned GitHub Actions Pages workflow if switching Pages source to Actions.
- Open in GitHub Codespaces (`.devcontainer/devcontainer.json` forwards port `8080`) or preview locally:

```bash
python3 -m http.server 8080
```
