# Acceptance tests for FlurryFort upgrade

Run the standalone tests with `node --test tests/game-rules.test.ts`. The kit's rules tests pass; these manual/integration cases must be run in your existing app, not assumed passed.

## P0 smoke & combat
- [ ] Start new campaign; round 1 has 4 red and 4 blue, countdown readable, timers start only at play.
- [ ] Mouse drag, tap-to-select/tap-to-move, touch drag, cancel/release outside canvas; no accidental initial movement; red feet never cross center even with separation; blue can cross.
- [ ] Select overlapping units reliably; full grid is gone; bounds and tree footprint respected.
- [ ] Hit red and blue each four times: hat, scarf, gloves, fall; no individual health bars; every action uses matching outfit.
- [ ] Hit mid-windup, mid-projectile, on same update as KO; no double release/score; dead units not targeted.
- [ ] Red respawn returns full outfit, invulnerability ends; selection/tweens from old generation cannot affect new one.
- [ ] 14-blue peak near tree: no one clump, <=3 tree-attacker slots, stable slot release, fair tree cooldown, no instant tree collapse.
- [ ] Pause at spawn countdown/attack, wait 10s/resume; timers don't advance. Background/foreground/resizing doesn't teleport or jump clocks.
- [ ] Timer zero + tree HP zero same update yields defeat; zero with living tree yields clear, final boss gate/overtime works.
- [ ] Next round preloads and fades smoothly; no blank frame. Retry button doesn't reset already earned crystals or duplicate scores.
- [ ] Winner/loser stats visible immediately offline; leaderboard shows clear fallback after timeout; retry is possible; no duplicate requests on rapid Next.

## P1 systems
- [ ] Each special round event occurs once at declared time; warning appears before spawn; cap respected; no spawn inside tree/red side.
- [ ] Rewards choose once, apply next round, expire; Frost Power cadence is +15%, Warm Winter refills once at 1 HP, Shield absorbs one tree hit. Skip works, retry policy consistent.
- [ ] Class art available for all live states before enabling class; boss role has appropriate collision radius; no hidden HP; all accessory stages readable.
- [ ] Final tree earns ten ornaments exactly, finale and retry/continue flow; no extra clear reward on double clicks.
- [ ] Sound starts on gesture, mute works, no audio spam, reduced motion option avoids large flashes/shakes.
- [ ] Desktop 1280×720 and mobile ~320/390/430px width, portrait and landscape/fullscreen; readable text, touch controls, no inline scroll, no clipping.
- [ ] Profile frame pacing under peak cap; no memory growth after 10 retries/round changes; no stale input listeners or scene exceptions; no missing assets.

## Daily ranking, privacy, release
- [ ] Identical UTC day/rules version seed yields identical sequence; UTC midnight transition doesn't alter in-flight run.
- [ ] Server derives identity; rejects forged identity/score, impossible movements or invalid event order, expired run; rate limit.
- [ ] Concurrent duplicate finish results in one result/crystal; best score never decreases; ties deterministic; rank disabled on unverified runs.
- [ ] Leaderboard only returns minimal display data; storage retention/TTL; no keys exposed to browser; retry network errors gracefully.
- [ ] Share result uses true accepted stats and actual playable permalink, explicitly initiated, no auto votes/posts/invites; no incentive for sharing or voting.
- [ ] Run app's build/test/typecheck scripts; developer + non-developer playtest accounts; permission and catalog assets checked.
- [ ] Test community separate from public community; app approved before distribution requiring review; install current approved build; test actual playable post on desktop/mobile.
- [ ] Observe real feedback, fix critical issues before promotion, no fake engagement, review relevant subreddit rules.
