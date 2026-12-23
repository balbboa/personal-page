# CLAUDE.md

Static bilingual personal site. See README.md for commands and structure.

- This repository is public. Never add client names, a phone number or raw client figures, in code, tests or comments. The browser tests check the built pages against `.banned-terms` (git-ignored, one regex per line).
- Facts come from the current CV only. Do not invent experience, inflate seniority or add numbers.
- Change `en.ts` and `pt.ts` together.
- `public/tiktok*.txt` is a domain verification file: keep it.
- The default branch is `master`. Preview: `vercel deploy`. Production only when asked.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
