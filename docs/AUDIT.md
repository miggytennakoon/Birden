# Birden — pre-launch audit (ethos + correctness)

> **History, written around v77.** Kept for the record. For what is true now, see `CONTEXT.md` section 0.

Read-only pass over `birden_v77.html` on the `phase-3` branch, done while prepping
for Phase 4. Line numbers are against `phase-3` HEAD at audit time and will drift
once PRs #1–#3 merge. Nothing here was edited — this is a to-do list, prioritised.

**Important:** most ethos fixes below touch `birden_v77.html`, which PRs #2 and #3
already modify. To avoid merge churn, batch these into the **first `v78` commit**
(cut after #1–#3 merge), not into new branches now.

---

## 1. Ethos: XP is still surfaced in several places

The ethos ("Notice more. Worry less.", XP made *secondary*) is mostly honoured, and
the intended reframe pattern already exists — e.g. the first-bird line reads
"+N **moments noticed**" (`first-xp`, ~6031), and the challenge toast says "+N
**moments**" (~6233). But raw XP still leaks into these user-facing spots:

| # | Where | Current | Line(s) | Suggested reframe | Severity |
|---|-------|---------|---------|-------------------|----------|
| E1 | Every Discover bird card (the `.xppip`) | `+20xp` / `+8xp` pill on each card | 3453 | Drop the XP pill entirely, or replace with nothing (the rarity pip already carries meaning). Keep the `✓` for seen birds. | **medium** — it's on *every* card, the most repeated XP surface |
| E2 | Search-result / other card render | `+${b.xp}xp` pill | 5011 | Same as E1 | medium |
| E3 | Daily challenge completion | `+N xp earned!` (`daily-xp`) | 6232 | "noticed ✓" or "+N moments" to match the toast just below it | low |
| E4 | Bird of the Day badge / button / banner | "2× XP today" etc. | 3547, 3844, 3895 | **Already fixed in PR #3** (→ "Look out for it" / "a gentle one to look for today") | — |
| E5 | `_el("s-xp")` write with no matching element | sets `s-xp` textContent | 4954 | Dead reference? No `#s-xp` in the HTML — remove the line or restore the element. Harmless (guarded) but confusing. | nit |

## 2. Ethos: level ladder is prominent

Level names ("Fledgling" → "Master Birder") show in the header (`xp-lbl`, 1015/4942),
the profile badge (`lv-badge`, 999/4946/6840), and a level-up modal (7468). Phase 2
deliberately *kept* levels as a gentle progression, so this may be intended — but
"Master Birder" as a status rank sits awkwardly next to "Worry less." Worth a
product decision: keep, soften (e.g. descriptive "Getting to know your locals"
instead of ranked titles), or demote to the profile only. **No code change
recommended without your call.** (severity: low / product judgement)

## 3. Correctness

- **TDZ on boot (FIXED, `776deb8` on `phase-3`):** the Phase 3b restore-location
  step called `fetchEB()` before `let _ebRaw` initialised → uncaught
  `ReferenceError` on every load with a saved location. Now deferred a tick.
- **Discover "0 matches" dead-end (FIXED in PR #2):** describe chips were hard ANDs;
  now rank via `scoreBird()`.
- **No other hard-filter dead-ends found:** `filterLL` (My Birds search, 7361) and the
  fullscreen search (2843) both degrade gracefully (fuzzy fallback, "search any bird"),
  so they don't produce the same "0 results" cul-de-sac.
- **External-service resilience (Phase 3a):** all data fetches route through
  `fetchJSON` with timeouts + graceful null/[]; spot-check confirms photo/radar/geo
  paths null-out rather than throw. Good.

## 4. Things to verify on a real device (can't be checked here)

- Two-device Supabase sync convergence, incl. repeat-sighting propagation (still
  open from Phase 0/2).
- GPS permission + reverse-geocode on iOS Safari / the Capacitor webview.
- Service worker update behaviour on a real origin (network-first nav should keep
  the HTML fresh; confirm no stale-shell lock-in after a deploy).
- `b.note` (My Birds notes) is device-local (no Supabase column) — confirm that's
  acceptable, or it's a Phase 4+ schema add.

## 5. Suggested order for the next code pass (v78, after #1–#3 merge)

1. E1–E3 (remove/soften XP pills + challenge wording) — small, high ethos payoff.
2. Decide #2 (level ladder) — product call, then act.
3. E5 cleanup (dead `s-xp`).
4. Then begin Phase 4 proper (see `PHASE4_PLAN.md`).
