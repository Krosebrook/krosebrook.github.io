# CLAUDE.md

See [AGENTS.md](AGENTS.md) for full repository rules and separation of duties.

## Quick Verification

```bash
python3 -m http.server 8080
test -f index.html && test -f duet.html && test -f 404.html && test -f .nojekyll && test -f llms.txt && test -f robots.txt && test -f sitemap.xml
```

## Working Rules

- Work on a branch and open **draft PRs only**; never push directly to `main`.
- PR reviewers are read/comment-only.
- Keep workflows SHA-pinned with minimal `permissions: { contents: read }`.
- No hardcoded secrets, no unrequested paid API keys, $0/month baseline.
