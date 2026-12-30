# krosebrook.github.io

[![License: MIT](https://img.shields.io/badge/license-MIT-026BD2)](LICENSE)

Source repository for [krosebrook.github.io](https://krosebrook.github.io/), the public home for Kyle's plain-English AI starter guides, single-file Claude Duet downloads, and open-source developer tools.

## What lives on this site

| Page | Plain-English purpose |
| :--- | :--- |
| [`/`](https://krosebrook.github.io/) | Main front door: pick your lane (business, everyday AI, or developer tools) without wading through code. |
| [`/duet.html`](https://krosebrook.github.io/duet.html) | 7-Day Claude Duet Quick-Start guide with 31 ready-to-upload starter `.zip` files (no coding needed). |
| [`/ship-workbench/`](https://krosebrook.github.io/ship-workbench/) | Cloud-synced 12-module launch checklist and release workbench backed by Supabase and GitHub. |
| [`/llms.txt`](https://krosebrook.github.io/llms.txt) | Clean text index so AI assistants can read the site structure accurately. |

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
