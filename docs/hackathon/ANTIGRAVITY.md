# Antigravity: how to work on this repo (read this first, every session)

**Repo:** `~/Desktop/solupi-seeker` (GitHub `naveendhaterwal/solupi-seeker`, private). Never edit `~/Desktop/SolUpi`; it's the old project.
**Goal:** win *Long Tail · Seeker Mobile Apps with Coingecko Data*. Our deadline is **15 Dec 2026, 20:00 IST**.
**Live API (judge mode):** `https://solupi-seeker-api.vercel.app`, deployed from `backend/` with `vercel deploy --prod --yes`.

## The loop (one task at a time)

```
you: do Gxx → write docs/hackathon/reports/Gxx_REPORT.md → commit + push → STOP
owner tells Claude "check Gxx"
Claude: writes docs/hackathon/reviews/Gxx_REVIEW.md → PASS, or a FIX list
FIX → you fix only those items → update the report → commit + push → STOP again
PASS → start the next task
```

**Order:** G19 → G20 → G21 → G22 → G23 → G24. Never start a task before the previous one has a PASS review, unless the review says so.

## The report (`reports/Gxx_REPORT.md`)

Use these headings, keep it short, and only state facts you checked:
1. **Done:** each task step, with ✅ / ❌ and the commit hash.
2. **Proof:** paths to screenshots in `docs/proof/Gxx/` and the output of the task's Verify commands (pasted, trimmed).
3. **Not done / blocked:** what and why. Never mark something done that you didn't run.
4. **Questions for Claude:** decisions you weren't sure about.

## Rules that never change
- Project rules: **`docs/hackathon/RULES.md`** (the SolUPI rules; ignore its "Who does what" and `docs/` paths, which refer to the old project) and `frontend/DESIGN.md` before UI work.
- **No keys in the app or git.** The Coingecko key lives only in `backend/.env` and on Vercel. Nothing secret goes in `EXPO_PUBLIC_*`.
- **Serverless backend:** no `void promise` for work that outlives a response (use `background()` from `backend/src/utils/background.ts`); **no in-memory state that a later request needs** (use Postgres); only write files under `os.tmpdir()`.
- **Runtime deps in `frontend/`:** `npx expo install <pkg>` only.
- **Never rewrite git history.** The tag `pre-hackathon` (`63d47f0`) is our proof of what's new.
- **No fabricated data.** Devnet stand-in tokens must say so in the UI ("devnet test token, priced as BONK").
- **Phone checks:** take a screenshot before every tap. `adb exec-out screencap -p > docs/proof/Gxx/<step>.png`.
- **8 GB Mac:** stop Metro, the backend and any website servers before a Gradle build. Restore the `android/gradle.properties` caps after any prebuild (`workers.max=2`, `-Xmx2048m`, `parallel=false`, `reactNativeArchitectures=arm64-v8a`).
- If a step fails twice: stop, write it in the report under *Not done / blocked*, and push.
