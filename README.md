# Personal page

Arthur Balboa's site, in English (`/`) and Portuguese (`/pt`): https://balbboa.vercel.app

Next.js 16, React 19, TypeScript and Tailwind 4. Every page is prerendered; there is no database and no environment variable.

```bash
npm install
npm run dev        # http://localhost:3000
npm run typecheck && npm run lint && npm test
npm run test:e2e   # builds, serves on port 3310 and runs Playwright
E2E_BASE_URL=https://… npm run test:e2e   # against a deployment
```

- Text lives in `src/content/en.ts` and `src/content/pt.ts`. Both implement `src/content/types.ts`, so a missing translation fails the typecheck.
- The interactive piece is `src/components/BuggyDrive.tsx`. It loads the 3D scene in `src/drive/` (three.js) only when the visitor gets near it, and shows `public/beach.webp` until then. The rules and the terrain are plain functions, tested without a browser.
- The font is Schibsted Grotesk (OFL, `src/app/fonts/OFL.txt`).
