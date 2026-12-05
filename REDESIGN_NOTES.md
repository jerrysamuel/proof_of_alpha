# Arcade Terminal redesign map

## Data sources

- `/`: existing live stats, recent calls, and leaderboard functions in `apps/web/lib/data.ts`; demo fixtures remain selected only by the existing demo-mode branch.
- `/post`: existing enabled-assets endpoint, wallet read/check, transaction submission, and receipt polling in `apps/web/app/post/page.tsx`.
- `/leaderboard`: existing `liveLeaderboard()` source and the existing `?window=week|all` parameter.
- `/caller/[address]` and `/call/[id]`: existing live profile/call functions and route parameters.
- `/about`: static existing copy only.

## Presentation files planned for change

- `apps/web/app/globals.css`
- `apps/web/app/layout.tsx`
- `apps/web/app/page.tsx`
- `apps/web/app/post/page.tsx`
- `apps/web/app/leaderboard/page.tsx`
- `apps/web/app/about/page.tsx`
- `apps/web/app/caller/page.tsx`
- `apps/web/app/caller/[address]/page.tsx`
- `apps/web/app/call/[id]/page.tsx`
- `apps/web/components/chrome.tsx`
- `apps/web/components/ui.tsx`
- `apps/web/lib/gamification.ts`

No API routes, data queries, contract files, database files, worker files, or wallet configuration will be changed for the visual redesign.
