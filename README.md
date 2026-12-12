# Slate

**Every shoot starts here.**

Slate is a tiny call sheet creator for film shoots. Enter the shoot date, location and general call, add scenes and cast, and Slate builds a clean, chronological call sheet that anyone can open on their phone from a link — no account, no sign-in.

---

## Project overview

A call sheet tells a crew where the shoot is, when it starts, which scenes are being filmed and when each actor needs to arrive. Most teams still build them in spreadsheets or PDFs that are hard to read on a phone and annoying to update.

Slate focuses on three things:

1. **Simple creation:** one page, three numbered sections, inline add/edit, auto-save.
2. **Clear chronological presentation:** cast calls and scenes merged into one timeline sorted by real time.
3. **Effortless sharing:** a self-contained link that opens a read-only sheet on any device.

## Features

- **Shoot details:** production name (optional), date picker, location, general call time, all validated.
- **Scenes:** add, edit, delete (with inline confirmation). Free-text scene numbers (`01A`, `12B`, `INS 3`). Auto-sorted by time.
- **Cast:** add, edit, delete. Each person has their own call time, labelled separately from general call. Auto-sorted by call time.
- **Unified schedule:** general call, cast calls and scenes in one chronological list. On the shoot day itself, the next upcoming event is highlighted as **Next**, and the marker moves along as the day goes on.
- **Live preview:** on wide screens the finished call sheet updates beside the editor; on any screen, **Preview** shows it full size.
- **Auto-save:** saved to LocalStorage shortly after each change, and immediately when the tab closes or a phone backgrounds the app. The header shows *Autosave on → Saving… → Saved in this browser*, or *Couldn’t save in this browser* if storage fails.
- **Damaged-data recovery:** if saved data is corrupted, Slate restores every readable scene and cast member, keeps a backup copy of the original, and tells the user.
- **Share links:** copy link, native share sheet where supported (mobile), clipboard fallback. Very large sheets show a warning that some messaging apps may cut long links.
- **Read-only shared view:** decoded from the URL only; never touches the viewer's LocalStorage. Broken links show a friendly error.
- **Print / PDF:** A4 print stylesheet that prints only the document, not the app. Long sheets break between rows and sections (never mid-row), table headers repeat, and Chrome/Edge add page numbers.
- **Mobile-first:** checked at 320, 360, 375, 390, 430, 768, 1024, 1366 and 1440 px with no horizontal overflow; 44 px touch targets on touch screens.
- **Accessible:** semantic HTML, real labels, `aria-invalid` + described errors, visible focus, WCAG AA text contrast, keyboard-friendly forms (Enter saves, Esc cancels) and focus that returns to a sensible place after saving, cancelling or deleting.

## Technology

| Choice | Why |
| --- | --- |
| React 19 + TypeScript | Small typed components; the data model is explicit. |
| Vite | Fast dev server and a simple static build that deploys anywhere. |
| Plain CSS with custom properties | One set of design tokens; no CSS framework needed for an app this size. |
| LocalStorage | Persistence with no backend or account. |
| Vitest | Unit tests for the logic that matters (sorting, sharing, validation). |
| IBM Plex Sans + Plex Mono (self-hosted via `@fontsource`) | Plex Sans for UI text, Plex Mono with tabular numbers so times line up in columns. |

Runtime dependencies are only `react`, `react-dom` and the two font packages.

## Getting started

Requires **Node.js 22.12 or newer** (Vite 8 and Vitest 5 need it; declared in `package.json` → `engines`).

```bash
npm install
npm run dev        # http://localhost:5173
```

Other scripts:

```bash
npm test           # unit tests (Vitest)
npm run typecheck  # TypeScript, no emit
npm run build      # typecheck + production build to dist/
npm run preview    # serve the production build locally
```

### Deploying

`dist/` is a static site, so it can go on Vercel, Netlify, Cloudflare Pages or GitHub Pages. Build command `npm run build`, output folder `dist`. Share links use the URL hash, so no server rewrites are needed.

## Architecture

```text
src/
  types/callsheet.ts         Data model (ShootDetails, Scene, CastMember, CallSheet, ScheduleEvent)
  utils/
    time.ts                  Parse/format times and dates (HH:MM → minutes, "07:30 AM")
    schedule.ts              sortScenes, sortCast, buildSchedule, findNextEventKey
    validation.ts            Form validation + parseCallSheet (shape check for untrusted data)
    storage.ts               loadCallSheet / saveCallSheet (versioned LocalStorage key)
    sharing.ts               encode/decode share tokens, buildShareUrl, readShareToken
    id.ts                    Stable ids for scenes and cast
  hooks/
    useCallSheet.ts          State + auto-save; add/edit/delete actions
    useNow.ts                Current time, refreshed every 30 s (moves the "Next" marker)
    useReturnFocus.ts        Puts keyboard focus back after a form closes or a row is deleted
  components/
    EditorScreen.tsx         Editor page: header, three sections, live preview, share dialog
    ShootDetailsForm.tsx     01 — Shoot details
    SceneManager.tsx         02 — Scenes list + inline SceneForm
    CastManager.tsx          03 — Cast list + inline CastForm
    RowActions.tsx           Edit / Delete with inline confirmation
    CallSheetDocument.tsx    The finished, read-only call sheet
    ScheduleTimeline.tsx     The chronological schedule inside the document
    ShareDialog.tsx          Share link, copy, native share
    SharedScreen.tsx         Read-only page for people opening a link
    AppHeader.tsx, Field.tsx, SectionHeading.tsx   Small shared UI pieces
  styles/
    global.css               Design tokens, buttons, inputs, header, dialog
    editor.css               Editor layout, rows, inline forms
    document.css             Call sheet typography and timeline
    print.css                Print-only rules
  App.tsx                    Chooses editor vs shared view from the URL hash
```

**Data flow:** `useCallSheet` owns one `CallSheet` object. Forms call its actions (`updateShoot`, `saveScene`, `deleteCast`…), which return new objects (no mutation). Any change triggers a debounced save. `CallSheetDocument` receives the same object and derives the sorted schedule with `buildSchedule`; sorting always copies arrays, so saved data is never reordered or modified.

## Data persistence

- Key: `slate.callsheet.v1` (the version suffix lets a future data shape migrate safely).
- The whole `CallSheet` is stored as JSON 400 ms after the last change. It is also saved immediately on `pagehide` and when the page becomes hidden (`visibilitychange`), so closing the tab or switching apps on a phone mid-typing doesn't lose anything. Rapid edits can't overwrite newer data with older data: each change cancels the pending save, and the save always writes the latest state.
- The status only says *Saved* after `localStorage.setItem` has actually succeeded. If the browser refuses (quota full, storage blocked), it says *Couldn’t save in this browser*.
- On load, stored data goes through `parseCallSheet`:
  - nothing saved → empty sheet;
  - valid → restored as-is;
  - some scene/cast records damaged → the readable rest is restored, the original text is copied to `slate.callsheet.v1.backup`, and a notice is shown;
  - unreadable (invalid JSON, wrong shape) → blank sheet, original text copied to the backup key, notice shown.
- Known limitation: two tabs editing at once each save their own copy (last write wins).

## Sharing mechanism

1. The current `CallSheet` is wrapped as `{ v: 1, sheet }` and turned into JSON.
2. The JSON is UTF-8 encoded and converted to **base64url** (safe in URLs, handles accents and emoji).
3. It is put in the URL hash: `https://your-app/#sheet=<token>`.
4. When someone opens the link, `App` sees `#sheet=` and renders `SharedScreen`, which decodes the token, validates it with `parseCallSheet`, and shows the read-only document.

The hash is never sent to a server, and the shared view never reads or writes LocalStorage, so it shows exactly what was shared, on any device. Shared data is validated strictly: if any row is damaged, the link shows a friendly "can't be opened" page rather than a sheet with rows silently missing. All text is rendered by React as plain text, so HTML in a shared link can't run.

**Link length:** a typical day (8 scenes, 6 cast) produces a ~2,400-character link. A very large sheet (60 scenes, 40 cast, maximum-length text) produces ~30,000 characters. Browsers open both, but some messaging apps shorten long links, so the share dialog warns above 4,000 characters.

> **Privacy note:** a share link *contains* the call sheet data (names, location, times). It is not access-controlled: anyone who has the link can read it. The data is encoded, not encrypted. Share links only with people who should see the sheet. Edits made after sharing need a new link.

## Testing

**Automated (Vitest, 32 tests):** `npm test`

- `schedule.test.ts`: sorting by real minutes (9:00 before 10:00), natural scene-number tie-breaks, unified order with identical times, 200 randomised schedules (every event exactly once, non-decreasing order, input never mutated), a full-day range (05:00 → 23:30), and the "Next" rules (same day only, current minute counts, nothing after the last event, only one marker at a shared time, never an invalid time).
- `sharing.test.ts`: round trip with Arabic, Malayalam, Hindi, Japanese, emoji and HTML-like text; URL-safe tokens; hash parsing; empty, damaged, truncated, wrong-version and wrong-shape links; links with a damaged or duplicated row are rejected.
- `storage.test.ts`: save/restore, empty and blocked storage, unreadable data backed up, partial damage recovered, unknown properties ignored, quota errors reported.
- `validation.test.ts`: required fields, impossible dates, malformed times, free-form scene numbers, length limits.
- `id.test.ts`: 5,000 unique ids, including the fallback used on plain-HTTP pages where `crypto.randomUUID` is missing.

**Browser checks (headless Chromium via Playwright, production build, fresh isolated profiles):**

- Keyboard only: entered every field, added a scene, saved with Enter, cancelled with Esc, opened and cancelled a delete, confirmed a delete, opened and closed the share dialog — focus always landed somewhere sensible.
- Scenes at 05:00, 06:30, 09:15, 12:00, 17:45, 23:30 and four at 09:00 (`100`, `01`, `02B`, `01A`); two cast members both named "Alex Rivera" — editing one never changed the other.
- Reload immediately after typing, reload after closing and reopening the browser context, and backgrounding the page: no edits lost. Leap day (29 Feb 2028) and year boundary (31 Dec 2026) display correctly.
- Simulated a full-storage error: the status said *Couldn’t save*. Seeded eight kinds of corrupted storage: the app never crashed, readable data was kept, the original was backed up, and the user was told.
- "Next" marker tested with a controlled browser clock: before call, exactly at an event, between events, after the last event, on another day, and advancing while the page stays open.
- Share links opened in fresh profiles with empty storage: correct, read-only, storage untouched. Empty, garbage, truncated, non-JSON, wrong-shape, 500 KB and HTML-injection links all failed safely.
- Editor and shared view at 9 widths (320–1440 px): no horizontal overflow, no touch target under 44 px on touch screens.
- Printed small, normal and large sheets to A4 PDF and inspected every page.
- No console errors, failed requests or external network requests.

Not covered here: real iPhone/Android devices, Safari and Firefox (including their print engines), and real screen readers.

## AI tools used

> _Complete this section yourself, honestly._

- **AI tools used:**
- **What I used them for:**
- **One thing I fixed manually:**

## Scope decisions

Deliberately left out to keep this small and dependable:

- Accounts, a backend and a database. Sharing is URL-based instead.
- Multiple call sheets / projects. One sheet per browser.
- Crew departments, weather, maps, hospital info, notifications.
- Drag-and-drop ordering. Time is the order.
- Overnight shoots that cross midnight: times sort within one calendar day.
- Time zones: times are shown as entered. The "Next" marker uses the viewer's device clock, so it's only meaningful for someone in the shoot's time zone.
- Editing in two tabs at once (last save wins).
- Link shortening or compression. Links for a typical day are ~1–3 KB, well within browser limits.

## Future improvements

- Optional fields real sheets use: nearest hospital, parking, weather, crew list by department.
- Short links via a tiny backend (a key → JSON store) so updated sheets keep the same URL.
- Compress the share payload (`CompressionStream`) for very large sheets.
- Multiple saved shoot days and "duplicate day".
- Handle shoots that run past midnight.
- Add-to-calendar for each cast member's call time.

## Development time

_Approximately ___ hours._ (Fill in your real number.)

## Submission checklist

- [ ] Live application URL
- [ ] Public GitHub repository
- [ ] 1–5 screenshots (editor, shared view on a phone, print/PDF)
- [ ] AI tools used and how
- [ ] One issue fixed manually
- [ ] Features cut and future improvements (see above)
- [ ] Approximate development hours

---

## Technical Call Walkthrough

### 1. How the app is structured
`main.tsx` mounts `App`. `App` reads the URL hash: if it starts with `#sheet=` it shows `SharedScreen` (read-only), otherwise `EditorScreen`. The editor holds the forms and a live preview; both render from one state object.

### 2. How the data is represented
Everything lives in one `CallSheet` (`src/types/callsheet.ts`): `shoot` (production, date, location, generalCallTime), `scenes[]` and `cast[]`. Times are stored as 24-hour `"HH:MM"` strings (what `<input type="time">` gives), dates as `"YYYY-MM-DD"`. Scenes and cast have stable `id`s so editing and deleting never rely on array positions.

### 3. How adding and editing works
`useCallSheet` (`src/hooks/useCallSheet.ts`) exposes actions. `saveScene(scene)` uses `upsert`: if a scene with that id exists it is replaced, otherwise appended. `SceneManager` keeps one piece of UI state, `editing`: `null`, `'new'`, or the id of the row being edited. That decides where the inline `SceneForm` appears; only one form is open at a time, so unsaved edits are never silently discarded. The form validates with `validateScene`, then calls `onSubmit` with trimmed values and a new id (`createId()`) or the existing one. Ids, never names or positions, identify rows, so two actors with the same name are handled correctly. After saving, `useReturnFocus` puts keyboard focus back on the Add button (new item) or that row (edited item).

### 4. How chronological sorting works
`src/utils/schedule.ts`:
- `toMinutes("09:00")` → `540`, so we compare numbers, not strings (`"10:00"` vs `"9:00"` would sort wrong as text).
- `buildSchedule` pushes general call, then the sorted cast, then the sorted scenes into a new array, and sorts by minutes. On a tie it uses `KIND_ORDER` (general → cast → scene): people arrive before the scene that needs them. JavaScript's sort is stable, so equal items keep their pre-sorted order.
- Every function copies (`[...scenes]`) before sorting, so saved data is untouched.

### 5. How LocalStorage saves
In `useCallSheet`, an effect runs whenever `sheet` changes: it shows *Saving…*, waits 400 ms (debounce), then calls `saveCallSheet` and shows *Saved* only if that returned `true`. If you keep typing, the effect's cleanup cancels the pending timer, so only the latest state is written. `pagehide` and `visibilitychange` listeners save immediately if the tab closes or the phone backgrounds the app. `loadCallSheet` (`src/utils/storage.ts`) runs once on start, returns the sheet plus a status (`empty`, `loaded`, `recovered`, `unreadable`), and backs up anything it couldn't fully read.

### 6. How share URLs work
`src/utils/sharing.ts`: `encodeCallSheet` → JSON → UTF-8 bytes → base64 → base64url. `buildShareUrl` appends `#sheet=<token>`. `decodeCallSheet` reverses that inside a `try/catch` (`TextDecoder` with `fatal: true` rejects broken UTF-8), checks the payload version, and validates the shape with `parseCallSheet`; anything wrong, including a single damaged row, returns `null`. The UTF-8 step matters: plain `btoa` throws on characters like "é" or "دبي".

### 7. How the read-only page renders
`SharedScreen` decodes the token once (`useMemo`). If it's `null`, it shows the "can't be opened" message. Otherwise it renders the same `CallSheetDocument` component the editor uses, with a header that has only a Print button. It never calls the storage functions.

### 8. How print styles work
`src/styles/print.css` is wrapped in `@media print`. It hides the header, the editor column and the dialog, shows the preview pane (which is hidden on small screens), removes the document's border and padding, sets an A4 `@page` with margins, and uses `break-inside: avoid` on schedule rows and table rows so entries don't split across pages. The Print button just calls `window.print()`.

### 9. Where to make a small change
- Colours and type: tokens at the top of `src/styles/global.css`.
- Time display: `formatTime` in `src/utils/time.ts`.
- Call sheet layout: `src/components/CallSheetDocument.tsx` + `src/styles/document.css`.
- A new field: type in `src/types/callsheet.ts` → validation in `src/utils/validation.ts` → input in the matching form → display in `CallSheetDocument.tsx`.

### Suggested live change (about 3 minutes): switch to 24-hour time
Production teams often use 24-hour time. In `src/utils/time.ts`, change `formatTime`:

```ts
export function formatTime(value: string): string {
  const match = TIME_PATTERN.exec(value);
  if (!match) return '--:--';
  return `${match[1]}:${match[2]}`; // 24-hour: "18:45"
}
```

Every place that shows a time (editor rows, schedule, tables, print) updates, because they all use this one function. Then update the `formatTime` test at the bottom of `src/utils/schedule.test.ts`: it currently expects 12-hour values (`'06:05 AM'`, `'12:15 AM'`, `'12:00 PM'`, `'06:45 PM'`), so change them to `'06:05'`, `'00:15'`, `'12:00'`, `'18:45'`. Run `npm test` (one test fails before you update it, which is a nice thing to show), then `npm run dev`.

Note: the time *inputs* are the browser's native `<input type="time">`, so they keep following the device's own 12/24-hour setting; only Slate's displayed times change. (This exact change was tried in a scratch copy: 32/32 tests and the production build pass.)

Other quick options: change `--accent` in `global.css`, or rename the timeline's "Crew" label in `KIND_LABEL` (`ScheduleTimeline.tsx`).
