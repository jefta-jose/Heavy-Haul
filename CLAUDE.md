# Heavy Haul: working notes for Claude

Codex generates the images (see [AGENTS.md](AGENTS.md)). Claude reviews them, wires them into the
game and tunes until they play well. The user hands over a path such as "hook up
`assets/cars/titan-1`".

Read first: the skill [.claude/swamp-scout/SKILL.md](.claude/swamp-scout/SKILL.md) with its references, and
[deployment-step-by-step.md](deployment-step-by-step.md) for local testing and Google Play. **Markdown (user decision,
2026-11-24):** the only markdown kept is this file, AGENTS.md, the agent skills (`.claude/`, `assets/seasons/SKILL.md`) and
`deployment-step-by-step.md`. Do not add READMEs, reports or design docs; explain code in comments and data in its JSON.
[feel-audio-and-performance.md](.claude/swamp-scout/references/feel-audio-and-performance.md)
records the user's feedback on wheels, driving feel, sound and smoothness: keep those rules.

## Ground rules

- **Release basics (user, 2026-11-24):** RESET lives in the Settings panel (garage gear, pause menu) behind a spelled-out
  confirmation, never on the top bar. Settings also holds the reminders switch and the privacy link (`PRIVACY_URL`,
  `site/privacy-policy.html`, published by `.github/workflows/pages.yml`). The shop has three tabs, Featured, Coins and
  Ranks (user, 2026-11-24): no single trucks for money (bundles only; single trucks are bought with coins). Every product
  is consumable (21 in Play Console, `node tools/play-products.mjs`); rank packs are $1.99-10.00 and $10.00 is the most
  anything in the shop costs. Refunds are taken back through `src/game/refunds.js` and the `voided` function. Every run and prop gets a level run-up (`OBSTACLE_APPROACH_M`).
- **Saves (2026-11-24):** progress lives in localStorage on the device and, once signed in to Google Play Games, in one
  Saved Games snapshot (`src/game/cloud-save.js`, `PlayGamesPlugin.java`): the save with more XP wins, RESET empties both.
  Android backup is off in `AndroidManifest.xml` (it restored an old rank-35 / 40M test save after every reinstall); never
  turn it back on. A new saved key that is progress must be added to `KEYS` in cloud-save.js.

- **Starting economy (user decision, 2026-11-06):** no test-mode flag. The user edits
  `STARTING_RANK` and `STARTING_COINS` directly to test different player experiences and knows
  they must manually reset them to **1** and **20000** before production. Do not add a switch,
  auto-reset or restrict normal local/debug builds. The dispatch-only Google Play workflow
  enforces those two production values. Clear saved game data to test a genuinely fresh player.

- **Tuning lives in one file:** `src/game-config.js`, one setting per line. Add new gameplay numbers there.

- Content is data. A car is `assets/cars/<id>/car.json` plus art; a map is `season.json`. Add
  engine features only when the data cannot express something, and keep them generic.
- **Roster rebuilt on 2026-11-12 (user decision):** every kind of vehicle, inspired by SnowRunner and Forza Horizon
  (4×4s, SUVs, pickups, buggies, rally cars, supercars on off-road tyres, vans, semis, work trucks, army
  trucks, amphibians, mining giants), as original designs with no real makes or badges. **Loads are optional:** many
  vehicles carry nothing (`load` absent; a run then pays the trail bonus only). A vehicle that has a load carries it
  as part of its own art and mass: no separate trailers or loads, loads never fall off and are not animated (dropped on
  2026-10-29); a tractor and its semi-trailer are one image and one rigid body with all their axles.
- **No snow chains and no length cap (2026-11-12):** Codex could not draw chains or keep within a cap. Each vehicle
  gets one fixed zoom from its own size (`zoomFor`, `CAMERA_*` in `src/game-config.js`); the zoom button was removed on 2026-11-19
  (user: close like Forza Horizon, but long rigs must fit on screen). **The one art rule the user insists on: every tyre a perfect circle that fits the vehicle.**
- **No service trucks (user decision, 2026-11-22):** the breakdown trucks, winching, towing and vehicle switching were removed
  with their code and art; players only drive. Refuelling and repairs happen at fuel stations (`trail.stations`). A rollover,
  an empty tank or 100% damage ends the run. Do not add them back. The five old breakdown trucks are in git before their removal.
  **A fully upgraded car can never get stuck (user decision, 2026-11-22):** with all four tuning knobs at 100, `applyTuning`
  sets `physics.neverStuck`. **Only while AWD and DIFF are both on (user decision, 2026-11-23)**: otherwise it can get stuck like any truck, or the two buttons would mean nothing. Then mud keeps at least `NEVER_STUCK_MU` grip and swaps its bog drag for a drag that grows with speed
  (`NEVER_STUCK_MUD_DRAG`, stronger in deep bogs), so mud stays slower than firm ground (user, 2026-11-22: about two thirds of
  dirt speed, bogs a little over half) but can never pin the truck; the chassis
  passes over obstacles (only tyres touch them, `ghost` in the simulation), whose tyres keep at least `NEVER_STUCK_CLIMB_MU` grip on
  them so they climb any log, pipe or rock. It can still flip: the righting push (`keepUpright`)
  was removed on 2026-11-23 (user: let players balance with the gas and brake). A stock or partly tuned car can still get stuck.
  `npm run test:route` drives the fully upgraded default car; `node tools/stuck-sweep.mjs <season> trail|bogs` checks every car.
- Cars have fixed tires and art. The garage **tuning** panel (`src/game/tuning.js`) scales any car's
  specs: 4 knobs (engine, suspension, speed, grip), each 0 to 100 in steps of 25 and each
  moving several car.json fields; every car can max all four. Weight and load are never tuned: each car
  keeps its own (the load-weight knob was removed on 2026-11-03). Saved per car in the browser. New cars
  need nothing; extend a knob's `apply` to tune something new.
- Ruts are drawn only (`src/render/layers/mud.js`): they last the run and clear on a new run or the
  garage. Persistent physics ruts were tried and dropped on 2026-10-29 (they made the trail
  impassable after a few passes). Mud sinking is `surfaces.mud.sink` in `season.json`; bog drag shrinks for
  tires carrying under `bogRefT` tonnes, so light scouts are not held as hard as a laden rig.
  Keep mud fun: a light truck must wiggle through, help is for when it is properly stuck.
- Never overwrite Codex's PNG masters. Runtime files are `art/*.webp` from `npm run art:encode`. When the user asks to delete
  unused assets, that includes the encoded set's whole `source/` folder (user decision, 2026-11-12): measure first, then delete.
- Physics changes need `npm test` and `npm run test:route`; anything visible needs
  `npm run test:browser` and a look at `output/captures/`. Run `npm run check` before reporting done.
- The physics is deterministic. A pure refactor must leave trajectories unchanged, so compare
  before and after.

## Hook up a car

### Hard rule: integrate efficiently

- Work only on the requested cars. Reuse accepted art, existing car templates, measured hubs
  and saved registrations. Do not regenerate art during integration unless the user requests
  it or a specific visible defect prevents a usable result. Native 1254 px wheel sprites are
  already accepted; do not spend tokens revisiting that exception.
- Review each changed asset once and save measurements. Correct small placement drift with
  the existing export registration; do not repeatedly reread full documents or remeasure
  unchanged assets. Check cab/fender/mirror construction against AGENTS.md before integration.
- Encode only the requested/changed cars with `--cars ... --method 2`; never run a full-library
  export for a car-only change. Do not re-encode unchanged assets during tuning.
- Use a short loaded-driving check to catch setup problems, then run the required checks once
  on the finished batch. Re-run only checks affected by a new fix or an unresolved failure.
  Inspect failures before repeating commands; distinguish pre-existing failures from regressions
  and do not expand into unrelated repairs. Save logs and report concise results instead of
  streaming large files, base64 images or repeated test output into the conversation.
- Playable cars appear on existing maps through the garage automatically. Do not edit map,
  renderer or engine code merely to add a car if data and the existing pipeline suffice.

### Integration steps

1. **Review the drop** in `source/`: master, body and wheel exist; body and master have identical
   dimensions; the wheel is square and centred; transparency is real, with no halo, checkerboard or
   ground; and every vehicle image passes the **flat side profile** hard rule in AGENTS.md (equal round
   tires on one level line, rims centred, no far-side tires, no visible cab front, nothing touching the
   canvas edge). It must also pass the **wheels that make sense** hard rule there: perfectly circular tyres that fit the arches, wheels under the load, close tandems, never one lone axle at the end of a long trailer, and the **original designs** rule (no real makes, badges or logos). Look at every image. If one is wrong, write the exact re-generation request for Codex,
   naming the rule it broke, and stop.
   **Hard gate:** require the measured validation record from AGENTS.md's "validate one set before
   spending on a batch" rule. Masters and bodies need a long side of at least 1500 px. Square road
   wheels need at least 1500 px per side, **except native 1254 × 1254 px built-in generator wheels,
   accepted by the user on 2026-11-04**. Do not regenerate or upscale wheels solely for this size.
   All other art checks still apply. There is no length cap.
   Verify body registration as well as dimensions. Prompt claims and a pile of generated files do
   not count as passed review. Never encode, register or mark a failed set playable. Resolve a
   recurring generator limitation on one set before requesting another batch.
   For small source placement drift or transparent-margin differences, a measured
   `art.body.registration` (`canvas` plus output-to-source affine `matrix`) may align the runtime
   body to the master during encoding. Preserve the PNG originals; preview-car.py uses that same
   transform. Validate the registered body and wheel fit before marking it playable. This fixes
   registration, and does not excuse perspective, missing equipment or incorrect axle counts.
2. **Measure** the body: hub centres, the fender flare's inner edge (fit `archCircles` `[x, y, r]` in
   body pixels), the ground line and the body length. Choose `pixelsPerMetre` from `lengthM` in
   `cars.json`. Measure the wheel's pivot and artwork radius (tire edge, not canvas margin).
3. **Fit the tires to the arches**: pick the radius and hub height so the tread fills each arch with no
   gap. Composite wheel + body offline and look at it before touching the game.

   **Hard rule: every axle sits on its painted hub, to within 3 px.** Each `rig.axles[i]` must equal
   `(hubX - bodyOrigin[0]) / pixelsPerMetre`, where `hubX` is the hub centre measured in the
   **master**, never guessed from the arch or the fender. Measure it two ways and make them agree:
   the midpoint of the tire's left and right edges on two or three rows just above the ground line
   (below the body, where only tires are opaque), and the centre of the rim and hub cap on a zoomed,
   gridded crop. When they disagree (uneven tread, a mud flap or step in the row), trust the rim.
   Set that arch circle's `x` to the same `hubX`. Then render `tools/art/preview-car.py` and check
   every tire is centred in its well. Axles measured off by 10-20 px made the wheels sit visibly
   forward or back on the Prime Mover, Interstate, Turnpike, Crossroads, Cedar Hauler and Pioneer
   (fixed on 2026-10-31).
4. **Write `car.json`** with the first playable car of its class (or, until there is one, `git show b484ae2^:assets/cars/swamp-scout-4/car.json`) as the template:
   - `art`, `rig` (axles front-first in metres, `wheelY`, `radius`, pivots, `archCircles`, exhaust,
     winch and nose points), and the card fields. **Hard rule: `rig.farWheelOffset` is `[0.2, 0.13]` on every
     car**, whatever its size; never tune it per car;
   - camera: nothing to set. `zoomFor` frames every vehicle from `physics.size`: its height fills `CAMERA_HEIGHT_SHARE` of the
     screen, a long rig fits whole (`CAMERA_LENGTH_SHARE`), never closer than `CAMERA_MIN_ZOOM` (all in `src/game-config.js`; pulled
     back on 2026-11-19 because the Prime Mover framing felt too close and long rigs did not fit). There is no zoom button and
     `camera.zoom` in car.json is ignored;
   - `physics`: empty mass and centre of mass from `massT`, plus, for a vehicle with a load, `physics.load` (`massT` from the
     roster, `centreOfMass` at the middle of the load in the art), collision boxes traced from the
     body outline including the load, suspension sized to the loaded weight;
   - `drivetrain`: torque from `powerKw` / `torqueNm` sized for the loaded weight, gears for a
     sensible top speed. Every axle is powered, trailer axles included.
   - sound comes from the car's class: each class has one recorded engine in the sound bank
     (`assets/audio/sounds.json` → `tools/prepare-audio.py` → `assets/audio/bank/`). A car needs no audio
     block; `"audio": { "engine": "<class>" }` picks another class's engine, and `crankS`, `airBrakes`,
     `backupAlarm` override the class's. Never replace recordings with synthesis.
5. `npm run art:encode`, then build with `HAUL_CAR=<id>` and drive it. Use `npm run feel` against
   the approved feel: brisk take-off, smooth drive, and AWD / DIFF clearly felt in mud. Heavier
   classes are slower but must still clear the trail with L, AWD and DIFF alone, heavy-mud pits included
   (`npm run test:route` with `HAUL_CAR=<id>` drives it that way).
   **For a car-only drop, scope the export:** `npm run art:encode -- --cars <id> <id> --method 2`.
   This retains quality 94 and source dimensions while reducing compression effort; it skips
   unrelated cars, seasons and HUD art. Reuse measured registrations and run checks once after
   the batch. Regenerate only an actual visible defect, never an accepted resolution exception
   or placement drift that can be corrected and verified at export.
6. Check that every wheel sits in its arch at rest and under compression, nothing floats or clips, and
   `zoomFor` frames it well on desktop and phone. Then set `"status": "playable"` in `car.json` and in
   `cars.json`.

Playable cars appear in the garage automatically.

`tools/art/measure-vehicle.py <folder> --preview out.png` finds the wheel circles (pixels in the
master missing from the body), the wheel sprite's pivot and radius, and the body outline, and
writes a preview composite. It is a starting point: check every measurement on a gridded crop,
because wheels that overlap fenders or each other confuse it. It cannot find wheels in bodies whose
wheel wells are painted in (the current rule), so measure hubs in the master as in step 3.
When wheels touch each other (multi-axle rigs), find each hub from the tire tops instead.
`tools/art/preview-car.py <folder> out.png --marks` composites a car exactly as the game draws it
from its `car.json` registration: check it before playing. Long rigs need a high cab collision box
(at frame height) so the overhang clears grade changes and boulders.
`tools/art/draft-rig.py <folder> --tire-m <roster tire>` drafts the `rig` (hubs, arches, origin, nose) and
collision boxes from those circles (`--hubs x,... --hub-y Y --tire-px R` when tires merge). Its chassis
box sits at the body's lowest edge: raise it to about one tire radius above the hubs for anything long,
or the rig bellies out on crests and the pipe runs. Tires under about 1.3 m cannot climb the swamp trail's pipes: pick `pixelsPerMetre`
so the drawn tires reach that size.

## Garage and loading screens

**Garage layout (user decision, 2026-11-19):** after trying a Basecamp left-rail layout, a "showroom" and a Forza Horizon card
menu, the user went back to the warehouse-bay garage of commit 1c8adbb and said to keep it: the bay with its lamps as the room, the
page's title centred over a row of tilted cards (the middle one large, yellow-rimmed), the numbers under it, and one centred bar of
big buttons along the bottom (SHOP in gold first, then SEASONS, TRUCKS, MISSIONS, UPGRADE, PLAY in green; SHOP added at the
user's request on 2026-11-22 and moved to the front the same day). It is the older `.hc` block in `game.css`; the
logo, sound, rank and coins sit together **in the centre of the top bar** (the small "garage top bar, centred" block at the end).
Do not restyle it again without references from the user. The garage keeps the Hill Climb Racing flow and markup (one stage, few
taps; Codex's fleet, comparison, coach, route-preview and control extras stay out: they were bad on phones). **The garage always
opens on TRUCKS** (the page id stays `vehicle`) and every other page closes back to it. UPGRADE and MISSIONS open as cards over the
garage (`sheet()` in garage.js). The driving HUD (hud.js) keeps the Basecamp look (dark glass slanted plates, hot orange `--bc-acc`),
and the pedals keep their tread (amber lugs for gas, red blocks for brake). Swiping (or tapping a side card, or the arrow keys)
moves through the cards and the middle one is picked at once; on the Trucks page PLAY becomes BUY for an open truck not owned. **Maps cost coins (user, 2026-11-22):** `FREE_SEASONS` (Blackwater Swamp and Meltwater Pass) are free; every other map is bought
once for `SEASON_PRICE` (100K) coins on the Seasons page, where PLAY becomes BUY (`src/game/season-pass.js`, saved in `hh_seasons`).
Owned maps are listed first. **Shop (user, 2026-11-22):** SHOP (or a tap on the coins) opens a sheet of bundles, coin packs and rank packs (single trucks dropped 2026-11-24)
(`src/game/shop.js`, numbers in `SHOP_*` in `src/game-config.js`). It is built for real payments later: purchases go through
`src/game/store.js`, which grants at once while `SHOP_TEST_PURCHASES` is on; prices are placeholder dollars. A truck bought there is
owned whatever its rank, and owned trucks are listed first in their class. **No selling trucks (user, 2026-11-22):** a bought truck is kept;
only upgrades give coins back (selling a step or Reset to stock in UPGRADE).
There is no map-title banner at the start of a run (removed on request, 2026-11-19). Picking a map is instant: the world is swapped behind the drive loading
screen when PLAY is pressed (`pendingSeason` in `src/main.js`). Season cards use `art.card` when a map has one, else a crop of its
panorama. Test layouts at 1440×810, 844×390, 667×320 and 390×844. See
`src/game/garage.js`.

## Rosters

`assets/cars/cars.json` (5 classes ordered weakest to strongest, tiers within, each car's `load`;
`wheel-types.json`) and `assets/hud/hud.json`. After editing a
roster run `npm run scaffold` (`-- --refresh` rewrites README-only folders, `-- --prune` drops
folders of removed entries). A playable car's spec numbers (`massT`, `powerKw`, `torqueNm`,
`topSpeedKmh`, `fuelL`, `tireDiameterM`, load mass) are worked out from its `car.json` whenever content loads
(`tools/lib/specs.js`); the roster's own numbers only count for planned cars. When something becomes playable, set `status` both in its own JSON and
in the roster. Each roster car also has an `unlockRank` (1 to 40, user 2026-11-22: the first `FREE_STARTER_SHARE` of a class, rounded up, are rank 1 free starters and the rest spread evenly over ranks 2 to 40 by `order`; `RANK_XP` reaches 75,000 at rank 40; several cars can share a rank; `npm run rebalance -- --ranks-only` rewrites only the ranks) and a `price`. **Class ladders (user decision, 2026-11-17):** specs and prices are not measured but set by formula: `CLASS_LADDER` in `src/game-config.js` gives each class a base and a step per car for power per loaded tonne (`torqueScale`), `tireGrip` and `mudPull`, plus the first paid car's price and a price step. `npm run rebalance` writes them into every car.json and cars.json (`-- --dry` prints only). After adding or reordering cars, run it; to change balance, edit the ladder numbers. The user tests the result themselves: do not run bog or route simulations to tune it. `status: "needs-art"` marks a car whose delivered art has to be regenerated.

Trailers, separate loads and rigging sprites were dropped on 2026-10-26; Codex's drop for them is
archived in `~/heavy-haul-archive/2026-10-26-trailers-loads-rigging/`.

**Roster reset (2026-11-12):** the user deleted every car and its art (commit b484ae2) and the roster was rebuilt as 100
planned vehicles (20 per class, ranked by power, rank 1 the free starter) plus 5 planned breakdown trucks, each folder holding a
Codex brief. Old car.json files, measured hubs and art are in git before b484ae2 if a template is needed. There is no length
cap (`maxLengthM` is gone); do not add per-truck world scaling. The first ten (two per class, every rank-1 starter included) were hooked up on 2026-11-12, and the five breakdown
trucks were restored from `b484ae2^`. Lessons from that batch: Codex's `source/validation.json` records the hubs (check them on
the preview); size tyres to at least 1.3 m; vehicles under about 2 t bog in ordinary mud and run out of route-test rescues, so
light scouts got about 2.5 t and mud-terrain tyres; the drive label is every axle (`4×4`, `6×6`, `12×12`), since all are powered. The second batch (15, on 2026-11-13) added: keep the low chassis box
between the outer tyres and raise overhang boxes beyond the wheels to about 1.2 tyre radii, or a nose or tail snags on branch piles
and concrete slabs and even the breakdown truck cannot drag it free. The third batch (15, on 2026-11-13): a rig longer than the start wall's distance
(`START_BARRIER_BEHIND_M`) is placed forward until its tail clears it (`clearOfWall` in the simulation).

**Old cars restored (2026-11-13, user decision):** the 100 cars deleted in b484ae2 are back and playable alongside the new roster,
with their own classes, ranks and prices (so a rank can open several cars and each class has two free rank-1 starters). Fifteen
whose names clashed with new ones were renamed (Iron Duke was Prime Mover, Freeway Baron was Interstate, and so on). The
`chained` tyre type is kept for them only; new art never draws chains. A few got bigger tyres (`pixelsPerMetre` scaled), a lower
centre of mass or flotation tyres so they still clear the trail now that a towed truck's pedals are released.

## Hook up a season

**Blackwater Swamp is the reference for every map.** Study `assets/seasons/swamp-summer/season.json` and follow the recipe
below. [`assets/seasons/SKILL.md`](assets/seasons/SKILL.md) has the art prompts and the checks.

The recipe: a simple, life-giving panorama (`render.backdropHorizon`, no tree layer, no haze), a thick road (`render.road`:
drawing only, tires still roll on `visH`), rolling bumps on every open stretch (`trail.rollers`), lots of breakables on rock and dirt
(`trail.crushables`), huge logs, rocks and pipes (`trail.obstacleScale`, `trail.obstacleRuns`), and deep bogs with one mud hole
each and none elsewhere (`trail.heavyMud`, `trail.holes`). The swamp has no bridges, water, painted bank or fallen trees. Run
`npm run test:route` with `HAUL_SEASON=<id>` and adjust the trail until a scout and the longest truck clear it.

**Obstacles (user direction, 2026-11-16):** the no-obstacle test commit (bd54239) was reverted: obstacles, speed limit signs
and flat highways are back. Log, pipe and drum runs are 4–6 identical obstacles, evenly spaced (one `gap` per run), sitting
half sunk in the road (`OBSTACLE_SIT`). Rocks and props stay drawn on both wheel tracks. Nothing hard stands taller than
the smallest tyre's radius (0.65 m): boulders are capped and kept off the steep faces of rollers and clear of log runs, and
a chassis resting on a crushable breaks it. Each map has its own obstacle set: swamp rotten and sawn logs, autumn big sawn
logs, spring spaced pipes and oil drums. The mud-hole art was deleted on request (the bog's dark colour stays). The current
log and pipe sprites taper in perspective. Fallen trees were removed from every map with their art on 2026-11-17 (user

**Layout style (user direction, 2026-11-18):** every map follows Blackwater Swamp's placement. `node tools/content/tidy-layout.js`
(`--dry` to preview) sets every run to the swamp's spacing and size (gap 0.9, radius 0.25), draws roadside pieces at the swamp's
heights, moves any roadside piece off crossings, low obstacles, stations and highway signs, and slides wide upright pieces (shacks,
towers) to the levellest clear spot nearby. The terrain keeps rollers off a run's whole length and off the ground under upright
pieces (`SCENERY_FLAT_M`). Run it after laying out a new map; the swamp itself is left as authored.
decision); each one became a buried-tyres obstacle (`buriedTyres`) at the same spot. Do not add them back.
Steel beams and steel plates were removed from every map with their art on 2026-11-19 (user: they did not look nice); do not
add them back. Boulder steps and buried tyres were enlarged the same day to match the rock gardens' boulders (`propKinds` width
×1.6 / ×1.5, `above` 0.45 / 0.4), so they are fun to climb.
