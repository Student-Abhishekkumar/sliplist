<h1 align="center">
  <img src="assets/icon.png" width="72" height="72" alt="SlipList logo" /><br />
  SlipList
</h1>

<p align="center">
  <b>Shared shopping, sorted.</b><br />
  An offline-first purchase-slip app that turns group requests into one merged shopping list,
  an exact per-person split, and a shareable store-style receipt.
</p>

<p align="center">
  <a href="#quick-start"><b>Quick start →</b></a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#limitations">Limitations</a>
</p>

<p align="center">
  <img alt="184 Jest tests passing" src="https://img.shields.io/badge/jest-184_passing-2EA043?style=flat-square" />
  <img alt="TypeScript strict mode" src="https://img.shields.io/badge/typescript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Expo SDK 58" src="https://img.shields.io/badge/expo-SDK_58-000020?style=flat-square&logo=expo&logoColor=white" />
  <img alt="Local SQLite storage" src="https://img.shields.io/badge/storage-local_SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white" />
  <img alt="Status: v2 in progress" src="https://img.shields.io/badge/status-v2_in_progress-F59E0B?style=flat-square" />
  <img alt="License not specified" src="https://img.shields.io/badge/license-not_specified-lightgrey?style=flat-square" />
</p>

<p align="center">
  <a href="#overview">Overview</a> ·
  <a href="#features">Features</a> ·
  <a href="#supported-inputs">Supported inputs</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#verified-checks">Verified checks</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#data-model">Data model</a> ·
  <a href="#limitations">Limitations</a> ·
  <a href="#roadmap">Roadmap</a>
</p>

---

## Overview

SlipList replaces the group-chat scramble of “who bought what and who owes how much” with one
local workflow: collect requests person by person, merge them into a single shopping list,
price each line once, split extras to the paisa, and share a clean receipt.

There is no account, no backend, and no telemetry. Trips, people, items, splits, and slip
details live in on-device SQLite; reusable slip settings live in local key-value storage.

| Collect without friction | Arithmetic that adds up | Receipts worth sending |
|:---|:---|:---|
| Type items manually, paste a WhatsApp message, note, or Hinglish list, or scan a handwritten or printed page — SlipList parses people, items, quantities, and units into an editable draft. | Money is stored in integer paise and quantities in integer `qty_milli` (`qty × 1000`). Splits use largest-remainder distribution so per-person totals always equal the trip total. | Every trip gets a dark monospace receipt — editable header, UPI “Scan to pay” QR, and PDF, PNG, or WhatsApp sharing from one shared document model. |

The promise is deliberately simple: **nothing is written to SQLite until you confirm the draft**,
and every exported receipt comes from the same calculation shown on screen.

## Features

### Trips, people, and items

- **Trips** for any shared run — family groceries, hostel orders, office collections — with a
  title, ISO date, and open/completed status. Completed trips move to History with search.
- **People per trip** with optional phone numbers; duplicate names are merged case-insensitively
  when a list is saved.
- **Items per person** with quantity (up to three decimal places), unit (`kg`, `g`, `L`, `ml`,
  `dozen`, `packet`, `piece`), and an optional note.
- **Custom numeric keypad** for quantities and prices — no fighting the OS keyboard.
- **History search** across person names, item names, and dates.

### Paste-to-List

- **Paste from clipboard or type** a list in a large input with a **live preview** as you edit.
- **People, inline items, and quantities** are parsed into a structured preview; ambiguous
  lines are never dropped — they appear under **Needs review** with a reason.
- **Catalog suggestions** (“Did you mean …?”) come from item names already used before; the
  parser suggests but never silently renames.
- **Low-confidence items** (no quantity or unit found) default to `1 piece` and are flagged so
  they can be adjusted during review.
- **In-memory draft review:** create an editable draft, fix people/items, add or remove rows,
  edit the draft trip title and date, then save everything atomically. Leaving a draft asks
  before discarding it.

### Scan-to-List

- **Camera or gallery capture:** photograph one page at a time or pick multiple page images from
  the gallery, up to 10 pages per scan. Pages can be removed before reading, and a new page can
  be added after a failed read.
- **On-device OCR:** each page is read locally with `expo-mlkit-ocr` (Google ML Kit on Android,
  Apple Vision on iOS). No image or text leaves the device.
- **Same parser, same draft:** OCR text from all pages is combined in page order and passed
  through the paste parser, then built into the same in-memory draft used by Paste-to-List.
- **Mandatory review:** before any draft is created, the review screen shows the original page
  image beside the parsed people, items, and **Needs review** lines — side by side on wide
  screens, original page first on phones. Page thumbnails switch between captured pages.
- **Scan pages stay in memory:** the draft editor shows thumbnails of the original scanned pages;
  only the confirmed trip, people, and items are written to SQLite.

### Shopping and splitting

- **Merged shopping list:** items with the same normalised name and unit combine into one
  purchase line, while keeping each person’s requested quantity visible.
- **Total price or per-unit rate:** enter either way; the other is derived from the total
  quantity.
- **Tick items off** while shopping, with a running total and picked count.
- **Shared participants:** choose exactly who shares each line; people who are not sharing get
  their own separate line, with per-person quantities preserved.
- **Extra charges and discounts** — delivery, bag, packaging, GST, or custom labels — are shared
  in proportion to each person’s item subtotal.
- **Exact distribution:** largest-remainder rounding ensures per-person totals add up exactly
  to the grand total. Round-off modes support none, ₹1, and ₹5.

### Slips, previews, and exports

- **Dark monospace receipt preview** for the whole trip or a single person, built from the same
  split result shown in Split preview.
- **Editable slip header per trip:** auto-incrementing slip number (`SL-0001`), date and time
  with optional time display, trip title, shop name/address/phone, buyer name/phone (person
  slips fill the buyer automatically), payment mode (`Cash`, `UPI`, `Card`, `Credit`, `Other`),
  GSTIN, footer note, and an optional shop logo picked from the gallery and copied into app
  storage.
- **Per-field visibility toggles** for time, shop address, shop phone, GSTIN, billed-to, logo,
  payment mode, UPI QR, and note.
- **UPI “Scan to pay” QR** generated from the configured UPI ID and the slip total, rendered
  from a pure matrix generator for both the on-screen tile and the exported PDF.
- **One document model for every output:** the receipt preview, PDF, and PNG all derive from
  the same `SlipDocument`, split result, and visibility flags.
- **Exports and sharing:** print-ready PDF, captured PNG image, and system share sheet for
  WhatsApp, with sanitised descriptive filenames such as
  `SlipList_Rahul_Sharma_Diwali_2026-12-18.pdf`.

### Settings and reusable profile

- **Slip profile defaults for new slips:** shop and buyer details, payment mode, UPI ID, GSTIN,
  note, logo, and visibility switches. Existing trips keep their own slip details.
- **Slip numbering:** editable prefix (up to 12 letters, numbers, `-`, `_`) for future slips,
  plus a confirmed counter reset that never renumbers existing slips.
- **Version and offline note** in the About card.

## Supported inputs

| Input | Handled today |
|:---|:---|
| **Person headers** | `Rahul:`, `Priya -`, `Rahul ke liye`, and similar header forms across lines or inline. |
| **Items** | Comma-, newline-, or dash-separated item names with optional quantities and English/Hinglish units. |
| **Quantities and units** | Integers, decimals, common shorthand, Hinglish words, and Devanagari numerals/units. |
| **Messages** | WhatsApp-style pasted messages with timestamps and list formatting. |
| **Scanned pages** | Camera photos or gallery images (up to 10 pages per scan) read on-device by OCR and parsed by the same parser. The Android recognizer is configured for Latin-script text, including romanised Hinglish; Devanagari OCR is not supported there. |
| **Suggestions** | Fuzzy matches against the item catalog; shown as a hint only, never applied silently. |

<details>
<summary><b>What stays unassigned</b></summary>

- A line with no recognisable item name is kept under **Needs review** with the reason
  “No item name found”.
- A line the parser cannot understand is kept as “Could not understand this line”.
- A person header followed by no items is kept as “Person has no items”.
- An item without a quantity or unit defaults to `1 piece` and is flagged as low confidence.

Nothing is discarded silently. Unassigned lines stay visible in the live preview, the draft
review screen, and the saved draft until you fix or ignore them.

</details>

## How it works

```mermaid
flowchart TD
    INPUT[Type or paste a list] --> PARSER[Pure paste parser]
    SCAN[Photograph or pick up to 10 pages] --> OCR[On-device OCR]
    OCR --> REVIEW[Original page beside parsed list]
    REVIEW --> DRAFT
    PARSER --> PREVIEW[Live preview + Needs review]
    PREVIEW --> DRAFT[In-memory draft]
    DRAFT --> EDIT[Review, edit, add or remove rows]
    EDIT --> SAVE[Atomic SQLite save]
    SAVE --> MERGED[Merged shopping list by name + unit]
    MERGED --> PRICES[Total price or per-unit rate]
    PRICES --> SPLIT[Largest-remainder split + extras + round-off]
    SPLIT --> SLIP[Slip header + dark receipt preview]
    SLIP --> OUT[PDF / PNG / WhatsApp share]
```

The data is kept honest at every step:

- **Review before write.** Parsing produces an editable in-memory draft. Confirming the draft
  saves the trip, people, and items in one transaction, so a failure never leaves half a list.
- **One split result.** Split preview, the receipt preview, and every export read the same
  integer-paise calculation.
- **One source of truth for money.** Prices, extras, discounts, and round-off are integer
  paise; quantities are integer thousandths. Floating point is never used for stored values.
- **Auto-grouping by name + unit.** Renaming an item or changing its unit re-groups it and
  removes groups left empty.

## Quick start

**Requirements:** Node.js LTS and npm, plus a device/emulator with Expo Go or Android Studio /
Xcode for a native development build (needed for Scan-to-List OCR and persistent settings).

```bash
git clone https://github.com/Student-Abhishekkumar/sliplist.git
cd sliplist
npm install
npx expo start
```

Scan the QR code with Expo Go, or press `a` / `i` to launch an emulator.

For a development build — required for Scan-to-List OCR and persistent MMKV settings:

```bash
npx expo run:android
# or
npx expo run:ios
```

> In Expo Go, settings fall back to in-memory storage when the native MMKV module is not
> available.
>
> Scan-to-List also needs a development build. Expo Go opens the capture screen, but reading
> pages shows a notice that on-device text recognition is unavailable.

### Useful commands

| Command | Purpose |
|:---|:---|
| `npm start` | Start the Expo development server. |
| `npm run android` | Start Expo and open on Android. |
| `npm run ios` | Start Expo and open on iOS. |
| `npm run typecheck` | Run the TypeScript compiler in strict mode without emitting. |
| `npm test` | Run the Jest unit and repository suite. |
| `npx expo-doctor` | Check Expo configuration and dependency health. |
| `npx expo export --platform android --output-dir dist-check` | Export a production Android bundle for a build check. |

## Verified checks

Current state of this repository:

| Check | Result |
|:---|:---|
| Jest unit and repository suite | **13 suites, 184 tests passed** |
| TypeScript strict typecheck | **Passed** |
| Expo Doctor | **20/20 checks passed** |
| Android production bundle export | **Passed** |

The Jest suite includes pure utility tests (money, quantity, splits, dates, text, slip builders
and profile, QR matrix, receipt HTML, logo validation, scan-page helpers, and OCR wrapper error
paths), 33 paste-parser tests, draft-store and scan-store tests, and real SQL tests against an
in-memory Node SQLite adapter covering trips, people, items, groups, shopping prices, extras,
batch saves, rollback, history search, slip headers, and slip counters.

### Not covered by headless checks

Headless checks cannot verify native rendering, hardware, or OS integrations. These still need
a device or emulator playtest:

- Gallery permission prompt, logo picking, file copy, and logo rendering in PNG and PDF
- Native date/time picker behavior on Android and iOS, including hiding time
- Auto-save status, flushing edits on back navigation, and error/retry states
- Native share sheet for PDF/PNG, cache file handoff, and PDF fidelity for the dark receipt
  (₹ glyph, inline SVG QR, embedded logo, long slips)
- WhatsApp handoff — opens the system share sheet with the receipt PNG; direct WhatsApp
  targeting is not available without platform-specific APIs
- Scannability of the UPI QR in real UPI apps
- MMKV persistence of the slip profile and prefix in a development build
- Camera and gallery permission prompts, camera capture, and multi-image gallery selection
- On-device ML Kit / Vision OCR availability and accuracy on real handwriting, print, lighting,
  and page angles; Latin-script recognition is the supported path today
- Multi-page scan flow: progress states, per-page retry/remove, OCR-unavailable notice in Expo
  Go, and keeping pages when returning from a discarded draft
- Scan review layout on phones and wide screens, original-page image rendering, page switching,
  and the draft's scanned-page thumbnails
- Keyboard behavior, back gestures, and layouts across screen sizes

## Architecture

The app is an Expo / React Native client with local SQLite and no backend. Layers are separated
by typed contracts:

- **`src/screens/`** — screen components for trips, people, items, scan capture/review, shopping,
  extras, splits, slips, history, and settings.
- **`src/components/`** — shared UI controls, receipt rendering, QR/logo pickers, and the parsed
  list preview shared by Paste-to-List and Scan-to-List.
- **`src/store/`** — Zustand stores: `useTripStore`, `usePasteDraftStore`, `useScanStore`,
  `useShoppingStore`, `useSlipStore`, and `useSettingsStore`.
- **`src/repositories/`** — `TripRepository` interface and `SqliteTripRepository`
  implementation; all SQL and transactional batch writes live here.
- **`src/db/`** — `expo-sqlite` bootstrap, ordered append-only migrations, and row models.
- **`src/utils/`** — pure helpers: paste parser, scan helpers, quantity, money, split, slip
  builders/HTML, slip profile, QR matrix, logo storage, dates, phone, text, and key-value
  storage, plus the lazy on-device OCR wrapper.
- **`src/i18n/`** — typed English dictionary and Hindi layer with `t()` / `tCount()`.
- **`src/theme/`** — dark palette, spacing, typography, and receipt colors.

```text
App.tsx
└── useBootstrap() ── opens + migrates SQLite, hydrates MMKV settings
    ├── BootstrapScreen (loading / error + retry)
    └── AppNavigator (React Navigation, dark theme)
        └── Bottom tabs
            ├── TripsTab → TripsStack
            │   ├── TripListScreen        active trips (home)
            │   ├── HistoryScreen         completed trips + search
            │   ├── TripFormScreen        create / edit / delete trip (+ Paste / Scan entries)
            │   ├── PasteListScreen       paste box, clipboard, live preview, draft creation
            │   ├── ScanListScreen        camera/gallery capture, OCR, page list
            │   ├── ScanReviewScreen      original pages beside parsed list, draft creation
            │   ├── TripDetailScreen      people cards, item rows, draft review/save
            │   ├── PersonFormScreen      add / edit person
            │   ├── ItemFormScreen        add / edit item (custom numeric keypad)
            │   ├── ShoppingListScreen    merged shopping lines, prices, tick-offs
            │   ├── ExtraChargesScreen    shared delivery / discount lines
            │   ├── ExtraFormScreen       add / edit an extra charge
            │   ├── SplitPreviewScreen    per-person split breakdown
            │   └── SlipPreviewScreen     editable slip details + dark preview + PDF/image/WhatsApp share
            └── SettingsTab → SettingsStack
                └── SettingsScreen        slip profile, slip numbering, about
```

```text
Screen → Zustand action → TripRepository (interface) → SqliteTripRepository → expo-sqlite
                                      │
                                      └── in-memory Node SQLite adapter in Jest
```

Screens never access SQLite or MMKV directly.

### Project structure

```text
.
├── App.tsx                     # App entry: bootstrap + navigation
├── index.ts                    # Expo entry point
├── app.json                    # Expo app configuration
├── assets/                     # App icons and splash assets
├── src/
│   ├── components/             # Shared UI and receipt components
│   ├── db/                     # Database bootstrap, migrations, models
│   ├── hooks/                  # useBootstrap, useLanguage, useDebouncedValue
│   ├── i18n/                   # en.ts, hi.ts, t()/tCount()
│   ├── navigation/             # AppNavigator, typed route params
│   ├── repositories/           # TripRepository types + SqliteTripRepository + tests
│   ├── screens/                # Screen components
│   ├── store/                  # Zustand stores + tests
│   ├── theme/                  # Colors, spacing, typography, receipt palette
│   ├── types/                  # Ambient type declarations
│   └── utils/                  # Pure helpers, OCR wrapper + unit tests
├── jest.config.js
├── tsconfig.json
└── package.json
```

## Data model

### SQLite schema (migrations v1–v3)

| Table | Purpose |
|:---|:---|
| `trips` | Title, ISO date, cached `extra_charges_paise`, round-off mode, status |
| `trip_extras` | Signed charge/discount lines in paise |
| `people` | People belonging to a trip, optional phone |
| `purchase_groups` | One merged shopping line; holds total `price_paise` and `bought` |
| `items` | Request rows: person, group, name, `qty_milli`, unit, note |
| `payments` | Reserved for the later khata/payments phase |
| `item_catalog` | Normalised item names, last price, usage count (paste suggestions) |
| `slips` | One editable slip header per trip (`trip_id` unique); logo URI, JSON hide flags, payment mode, GSTIN, note |
| `slip_counters` | Single row (`id = 1`) holding the active slip prefix and next number |
| `item_catalog_aliases` | Reserved for Scan-to-List learned item-name corrections |

### Rules that keep the data correct

- **Money** is stored as integer paise; **quantities** are stored as integer thousandths
  (`qty_milli = qty × 1000`).
- **Auto-grouping:** an item with the same normalised name + unit joins the first matching
  purchase group in that trip. Renaming or changing its unit re-groups it and removes groups
  left empty.
- **Paste batch saves:** `createTripWithPeople` and `addPeopleToTrip` validate input before
  opening an exclusive transaction, merge duplicate people case-insensitively (keeping the
  first spelling and filling a missing phone), and auto-group items across people.
- **Scan pages are in-memory only:** `useScanStore` holds captured page URIs and OCR text
  during capture, review, and draft editing; confirming the draft writes only the trip, people,
  and items to SQLite.
- **Slip profile vs slip header:** reusable defaults live in local key-value storage
  (`slip_profile`, kept in sync with the legacy `upi_id` key); per-trip overrides live in
  `slips`. `ensureSlip` copies profile defaults and allocates the next slip number inside one
  exclusive transaction. Profile edits affect only future slips.
- **Numbering:** changing the prefix affects future slips; resetting the counter restarts the
  next new slip at 1 without changing existing slips.
- **Migrations** are append-only; shipped migrations are never edited.

## Limitations

- **Offline-only by design.** No account system, cloud sync, or server-side database.
- **Scan-to-List needs a development build.** On-device OCR uses `expo-mlkit-ocr` (Google ML Kit
  on Android, Apple Vision on iOS), so reading pages is unavailable in Expo Go. The Android
  recognizer is configured for Latin script, so Devanagari text is not recognised there.
  Captured pages are kept only in memory during scan and draft review and are not stored in
  SQLite. Online scan proxy settings exist as storage placeholders without UI or network calls.
- **Settings persistence needs a development build.** In Expo Go, MMKV is unavailable and
  settings fall back to memory for the session.
- **Dark theme only.** The v3 notebook theme (paper/ink tokens, sticky notes, doodles, motion,
  haptics) is planned.
- **WhatsApp export uses the system share sheet.** It shares the receipt PNG; direct WhatsApp
  targeting requires platform-specific APIs.
- **Slips are single-user and local.** There is no backup/restore, payments/khata ledger,
  reminders UI, or app lock yet.
- **Keyboard and native dialogs are untested headlessly.** See
  [Not covered by headless checks](#not-covered-by-headless-checks).

## Roadmap

### v2 — in progress

- [x] Paste parser
- [x] Paste-to-List UI with live preview and review/confirm flow
- [x] Slip Header: editable slip details, settings profile, v3 migration, matching preview and
  exports
- [x] Scan-to-List: camera/gallery multi-page capture, OCR, mandatory review with the original
  image beside the parsed list

### v3 — planned

- [ ] Dark notebook theme: paper/ink tokens, spiral binding, sticky notes, pen input,
  highlighter, doodle empty states, Reanimated motion with reduce-motion support, haptics
- [ ] Matching slip export styles: “Dark notebook” (default) and “Print-friendly”

### Later

- [ ] Payments and khata ledger
- [ ] Reminders and round-off settings UI
- [ ] Voice input, autocomplete, templates
- [ ] Reports, backup/restore, app lock, full Hindi UI
- [ ] Thermal printer support, optional cloud sync

## Contributing

Contributions are welcome — especially parser cases, split arithmetic tests, and accessibility
fixes.

1. Fork the repository and create a focused branch.
2. Run `npm install` and `npm test` to confirm the baseline.
3. Keep the app **dark-only** until the v3 notebook theme lands; all colors flow through
   `src/theme`.
4. Keep money in integer paise and quantities in `qty_milli`; never use floating point for
   stored values.
5. Keep screens free of direct SQLite/MMKV access — go through stores and repositories.
6. Add UI copy to `src/i18n/en.ts` and render it through `t()` / `tCount()`; do not hardcode
   strings in screens.
7. Add schema changes as new append-only migrations in `src/db/migrations.ts`.
8. Run `npm run typecheck`, `npm test`, and `npx expo-doctor` before opening a pull request.

## License

No license has been specified for this repository yet. All rights reserved unless a license is
added.

Third-party libraries, assets, fonts, and icons remain under their own licenses.

---

<p align="center">
  <sub>Built with Expo, React Native, TypeScript and SQLite. Local-first by design.</sub><br />
  <sub><a href="#overview">Back to top ↑</a></sub>
</p>
