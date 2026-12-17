# Tools — Calendar, Link Dock, Gallery, Week, Periodic (+ the Websites and Videos deck faces)

Tool tiles (T1–T5) sit in a drawer under the deck cards. The drawer is closed on
every load; the **TOOLS** arrow at the end of the card row opens and closes it, and
the arrow lights amber while a tool is open. Tiles are not deck faces: clicking one docks the deck into rail slot L4, exactly like opening a
face, and mounts the tool's app in the main area. Close / Esc unmounts it.

| tile | id | code | data |
|---|---|---|---|
| T1 Calendar | `calendar` | `js/apps/calendar.js` | none here — frames the `_calendar_` repo's Pages site |
| T2 Link Dock | `linkdock` | `js/apps/linkdock.js` | `data/links.json` |
| T3 Gallery | `gallery` | `js/apps/gallery.js` | `data/gallery.json` + `assets/gallery/` |
| T4 Week | `planner` | `js/apps/planner.js` | `data/planner.json` (+ course catalog in `data/gallery.json`) |
| T5 Periodic | `periodic` | `periodic/` (its own page) | `periodic/data/elements.json` |

Shared pieces: `js/apps/ui.js` (element builder, status/progress bar, JSON
loader, file picker, localStorage wrapper), `js/apps/index.js` (id → module
registry), `css/apps.css` (tiles + both apps, on the site tokens). The tile
list itself is `CFG.tools` in `js/config.js`.

**Deep links.** The tool id is mirrored in the URL hash. `nathanherling.com/#calendar`
skips the splash and lands on the calendar; closing the tool clears the hash.

**Data loading.** Over http(s) — GitHub Pages, or `python3 -m http.server` —
each app fetches its JSON fresh (`cache: no-store`), so the update path is
*edit the file → commit → push*. Opened straight from disk (`file://`) the browser
refuses that read; the app says so and shows a **LOAD** button to pick the file
by hand. This is the only part of the site that reads a file at runtime.

**New-tab tiles.** A `CFG.tools` entry with `newTab: true` and a `url` is a plain
launcher: clicking it opens `url` in a browser tab of its own. The desk does not
dock, nothing mounts in `#view`, and the hash is untouched, so it needs no entry in
`js/apps/index.js`. The tile shows a small ↗ mark next to its slot number.

Adding a tool: write `js/apps/<id>.js` exporting `mount(root) → destroy()`,
register it in `js/apps/index.js`, add an entry to `CFG.tools`, rebuild
`js/site.js`.

---

## Calendar — framed from the `_calendar_` repo

The deadline calendar is its own repo
([N-Herling-Mk1/_calendar_](https://github.com/N-Herling-Mk1/_calendar_)) with its
own `data.json`, served by GitHub Pages at
`https://n-herling-mk1.github.io/_calendar_/`. T1 frames that page in the main
area; both URLs are on the `calendar` entry in `CFG.tools`. (This replaced the
earlier month grid over `data/schedule.json`, removed Nov 2026.)

- Bar: **RELOAD** (cache-busted), **REPO ↗**, **OPEN IN NEW TAB ↗** (full page).
- Status line probes the calendar's `data.json` (Pages serves it with
  `Access-Control-Allow-Origin: *`): item / open / 7-day counts and the next due
  item, or a clear 404 if Pages is not enabled on that repo.
- Updating it is a push to `_calendar_` — nothing to rebuild here.
- Check-offs made inside the frame are a browser draft on the github.io origin
  (partitioned from the new-tab copy). The real record is that repo's
  `data.json`, edited via its `serve.py` and committed.
- Deep link unchanged: `nathanherling.com/#calendar`.

## Link Dock — `data/links.json`

Drop a link, a tab's address-bar icon, or a bookmark onto the page (or paste /
type URLs). For each URL the browser probes, in parallel:

1. `https://<site>/apple-touch-icon.png`
2. `https://<site>/favicon.ico`
3. DuckDuckGo's icon service
4. Google's s2 favicon service (its generic 16px globe for unknown sites ranks last)

The largest image that actually loads wins; the rest show as clickable
alternates. Services 3 and 4 learn which domains you drop.

Why no backend: a static page cannot read another site's HTML (CORS), but it
can display a cross-origin image. What it cannot do is save the image bytes —
that is `tools/fetch_icons.py`, run locally.

Workflow:

1. Open the tool, drop URLs, fix titles inline, pick alternates if needed.
2. **EXPORT** → save as `data/links.json` in the repo.
3. `python3 tools/fetch_icons.py` — fetches each site's HTML, parses
   `<link rel=icon|apple-touch-icon>` and the manifest, downloads the largest
   real image (magic-byte checked) to `assets/linkicons/<host>.<ext>`, and
   rewrites each `icon` to that path. Progress per link; never touches git.
4. Review the diff, commit.

Unexported changes survive reloads in the same browser only (localStorage
draft). Nobody else sees them until committed.

```json
{
  "updated": "2026-10-27",
  "links": [
    { "title": "github.com", "url": "https://github.com/", "icon": "assets/linkicons/github.com.png", "iconSource": "scraped: <link icon 32x32> https://..." }
  ]
}
```

Needs server code only for: live HTML scraping at drop time (a small Cloudflare
Worker proxy), or visitor-added links that persist for everyone (a real backend
— that belongs on the private `nathan_herling_dev` side).

## Gallery — `data/gallery.json` + `assets/gallery/`

Each sub-folder of `assets/gallery/` is an album. Drop images in, then:

    python tools/build_gallery.py            # merge new files into the manifest, make thumbnails
    python tools/build_gallery.py --dry-run  # report only

The manifest is merged, not regenerated: titles, captions, album titles/notes and
image order edited in `data/gallery.json` survive a rescan. New files are
appended by file name (prefix them `001_`, `002_` … to control order), with a
title taken from the name. Entries whose file is gone are dropped and listed.
Thumbnails are 480 px WebP in `<album>/_thumbs/` and need Pillow
(`pip install pillow`); without it the grid uses the full images.

```json
{
  "updated": "2026-10-28",
  "albums": [
    { "id": "spring-2027", "title": "Spring 2027 — classes", "notes": "…",
      "images": [
        { "file": "assets/gallery/spring-2027/001_example.png",
          "thumb": "assets/gallery/spring-2027/_thumbs/001_example.webp",
          "title": "example", "caption": "", "w": 1920, "h": 1080 } ] }
  ]
}
```

**Course groups (optional, hand-written).** An album can carry `groups`, and an
image can name one with `"group"`. The viewer then shows one card per group —
code, name, units/career/mode/grading, description, enrollment requirements,
and a table with one row per section — with that group's screenshots under it.
Sections of different courses that overlap in day and time are flagged in the
Clash column. A rescan keeps all of this; only `file`/`thumb`/`w`/`h` are rebuilt.

```json
"groups": [
  { "id": "math-424", "code": "MATH 424", "name": "Theory of Complex Variables",
    "units": "3", "career": "Undergraduate", "mode": "In Person", "grading": "Regular Grades A, B, C, D, E",
    "description": "…", "requirements": "MATH 250B, 254 or 355.",
    "sections": [ { "section": "001", "type": "Lecture", "classNo": "42340", "status": "Open w/ Req",
                    "days": "TuTh", "time": "2:00PM - 3:15PM", "room": "Psychology, Rm 207",
                    "instructor": "To be Announced", "dates": "1/13/27 – 5/5/27" } ],
    "notes": "" }
]
```

Viewer: album tabs (when there is more than one), a filter box over titles and
captions, and a lightbox. In the lightbox: `←` / `→` page, wheel zooms toward the
cursor, drag pans, double-click toggles fit / zoom, `0` fit, `1` actual pixels,
`+` / `-` zoom, swipe pages on touch, Esc closes the lightbox (a second Esc
closes the tool). **ORIGINAL ↗** opens the full file in a new tab.

## Week planner — `data/planner.json`

The course catalog — codes, sections, times, rooms, requirements — is written
once, as `groups` on a gallery album (`js/apps/courses.js` reads it for both
tools). The planner file only says **which** courses, **which** of their
sections, and **what category**:

```json
{
  "version": 1,
  "categories": {
    "take":      { "label": "Take",      "color": "#4fd6ff" },
    "sit-in":    { "label": "Sit in",    "color": "#ffb24a" },
    "undecided": { "label": "Undecided", "color": "#7d93a3", "dashed": true }
  },
  "defaultCategory": "undecided",
  "terms": [{
    "id": "spring-2027", "title": "Spring 2027", "dates": "…",
    "catalog": { "source": "data/gallery.json", "album": "spring-2027" },
    "week": { "days": ["Mo","Tu","We","Th","Fr"], "start": "08:00", "end": "20:00" },
    "picks": [
      { "course": "chem-182", "sections": ["001", "001A"], "category": "take", "note": "" }
    ]
  }]
}
```

Built to grow: add a category (any key, label, colour, optional `dashed`);
add a term (its own catalog album and picks — a term selector appears); add a
course by adding a group to the album and a pick here. Unknown courses,
sections or categories are reported in the console and skipped, never fatal.

- **Week grid.** One column per day; the hour range widens to fit whatever is
  placed. Sections that overlap are drawn **side by side** in lanes. A busy day
  gets proportionally more width; past that the week scrolls sideways with the
  hour labels pinned.
- **Overlap marks.** Amber dot: overlaps another course. Red edge + dot: two
  courses both marked *Take* overlap. Dual-numbered pairs (`"same"` on the
  group, e.g. ECE 455/555) never count as overlapping each other.
- **Side panel.** Click a block or a course chip: the course's screenshots
  (‹ › or arrow keys; click the image or **WIDE** to widen the panel), a
  category switch, one row per section with a tick box to put it on or take it
  off the week, a note, and the full course card. The week stays on screen.
  Esc closes the panel; a second Esc closes the tool.
- **IMAGES mode.** **IMAGES** (or `i`) swaps the week out of the main area for a
  full-size viewer over every screenshot in the term, in course order: ‹ › or
  `←` `→` to step (wraps around), click the image for actual size / fit, and a
  filmstrip of all of them underneath. The header names the course and its
  category; **COURSE DETAILS** returns to the week with that course's panel
  open. **WEEK**, `i` or Esc swaps the calendar back.
- **Legend.** Category chips hide/show a category. Totals per category: course
  count, units, contact hours per week (`*` = alternative sections still ticked).
- **Saving.** Panel edits are kept as a draft in this browser ("unexported
  changes"). **EXPORT** downloads `planner.json` → replace `data/planner.json`,
  commit. **RESET** drops the draft. Once the repo file matches the draft, the
  draft clears itself.

---

## Periodic — `periodic/`, opens in a new tab

A self-contained mini-site living in the repo at `periodic/`
(`nathanherling.com/periodic/`). T5 opens `periodic/index.html` in a new tab.

- 118 elements in `periodic/data/elements.json` (one per line); shells, period/group
  and phase are derived in `periodic/js/data.js` and validated at boot.
- Click an element → three.js scan (nucleus assembles from the real p/n counts,
  then the electron shells), plus readout: Z / A notation with key, molar mass,
  p / n / e, configuration, shell occupancy.
- No external requests: three.js r128 is vendored in `periodic/vendor/three/`, and
  the fonts come from this site's `css/fonts.css`.
- Unlike the desk, it does not run off `file://` (ES modules + a JSON fetch). From
  disk its boot screen says to serve the folder; over HTTP / Pages it just works.
- Deep links: `nathanherling.com/periodic/#Fe`. Details in `periodic/README.md`.

## Websites — deck face 05

Websites is a face on the rotating deck (not a tool tile). Its panel entry in
`CFG.panels` has `kind: 'app', app: 'websites'`: opening it docks the deck and
mounts `js/apps/websites.js` in the main area, the same mount path a tool tile
uses. Any future deck face can do the same with its own `app` id.

One card per site: the site's **social card** (og:image) across the top, then
name, tag, address, a line on what it is, and **OPEN ↗** / **COPY LINK** (and
**REPO ↗** if `repo` is set). Clicking anywhere on a card opens the site in a new tab.

- The list is `sites` on the Websites entry in `CFG.panels` (`js/config.js`),
  compiled into `js/site.js`, so it works off disk. Each entry:
  `{ id, name, url, og?, tag?, blurb?, repo?, icon? }`.
- **Social card:** `og` points at a 1200x630 JPEG committed in `assets/sites/`
  (`forge.jpg`, `helix.jpg`, `crossfade.jpg`). Nothing is fetched from the live
  sites; a missing file shows a monogram placeholder.
- **Status line:** each site is probed with a CORS fetch first (real HTTP status;
  skipped for sites marked `cors: false`), then a no-cors fetch (host answered,
  nothing more). Green = up, red = down, hover the dot for the reason; **RECHECK** reruns it.
- Adding a site: drop its card in `assets/sites/<id>.jpg` (1200x630), add an
  object to `sites`, rebuild `js/site.js`, bump the `?v=` stamp in `index.html`.
- Deep link: `nathanherling.com/#websites`.

## Videos — deck face 06, `data/videos.json`

A screen with the list beside it. Pick a row to put it on the screen, press play to
watch in place; **YOUTUBE ↗** opens it there and **COPY LINK** copies the address.

```json
{
  "updated": "2026-12-16",
  "videos": [
    { "url": "https://www.youtube.com/watch?v=QqcLRZdVBIg",
      "title": "…", "channel": "…", "channelUrl": "https://www.youtube.com/@…", "note": "" }
  ]
}
```

- **Adding one:** add an object to `videos`, commit, push. No rebuild. Order in the
  file is order on the page. Only `url` and `title` are needed; `note` shows under the
  title, `thumb` overrides YouTube's thumbnail with an image path in the repo.
- Any YouTube address works (`watch?v=`, `youtu.be/`, `/shorts/`, `/live/`, `/embed/`).
  An entry that is not one is skipped and named in the status line.
- `tools/build.sh` also compiles the file into `js/site.js`. That copy shows only when
  the page is opened from disk or the fetch fails, so it can lag until the next rebuild.
- YouTube is contacted only once the panel is opened (thumbnails); the player
  (`youtube-nocookie.com`) loads only on play. From `file://` YouTube refuses embeds, so
  play opens a new tab.
- Deep link: `nathanherling.com/#videos`.
