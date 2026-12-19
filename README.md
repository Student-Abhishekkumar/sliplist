<p align="center">
  <img src="docs/banner.png" alt="SlipList — Shared shopping, sorted. Offline-first purchase slips for group runs." width="100%" />
</p>

<p align="center">
  <b>Shared shopping, sorted.</b><br />
  Turn group-chat requests into one shopping list, an exact per-person split,
  and a shareable receipt — right on your phone.
</p>

<p align="center">
  <a href="#quick-start"><b>Quick start →</b></a> ·
  <a href="#features">Features</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#roadmap">Roadmap</a>
</p>

<p align="center">
  <img alt="184 Jest tests passing" src="https://img.shields.io/badge/jest-184_passing-2EA043?style=flat-square" />
  <img alt="TypeScript strict mode" src="https://img.shields.io/badge/typescript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Expo SDK 58" src="https://img.shields.io/badge/expo-SDK_58-000020?style=flat-square&logo=expo&logoColor=white" />
  <img alt="On-device OCR" src="https://img.shields.io/badge/OCR-on--device-2DD4BF?style=flat-square" />
  <img alt="Local SQLite storage" src="https://img.shields.io/badge/storage-local_SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white" />
  <img alt="Status: v2 complete" src="https://img.shields.io/badge/status-v2_complete-2EA043?style=flat-square" />
  <img alt="License not specified" src="https://img.shields.io/badge/license-not_specified-lightgrey?style=flat-square" />
</p>

---

## ✨ Overview

SlipList replaces the “who bought what and who owes how much” group-chat scramble with one local
flow: collect requests person by person, merge them into a shopping list, price each line once,
split to the paisa, and share a clean receipt.

No account. No backend. No telemetry. Every trip and receipt lives in on-device SQLite.

| 🧾 Collect | 🧮 Split | 📤 Share |
|:---|:---|:---|
| Type items, paste a WhatsApp/Hinglish list, or scan up to 10 pages with on-device OCR. | Integer paise, integer `qty_milli`, and largest-remainder rounding keep every total exact. | Dark monospace receipt, editable header, UPI QR, and PDF / PNG / WhatsApp export. |

<p align="center">
  <i>Nothing is written to SQLite until you confirm the draft.</i>
</p>

## 🛠️ How it works

<p align="center">
  <img src="docs/workflow.png" alt="SlipList workflow: Collect, Review, Buy, Split, Share" width="100%" />
</p>

- **Review before write** — paste and scan both build an editable in-memory draft first.
- **One split result** — the split screen, receipt preview, and exports read the same calculation.
- **Scan pages stay private** — OCR runs on-device; original page images are kept only in memory.

<details>
<summary><b>Data flow diagram</b></summary>

```mermaid
flowchart LR
    A[Type / Paste / Scan] --> B[Parser + on-device OCR]
    B --> C[Editable draft]
    C --> D[Atomic SQLite save]
    D --> E[Shopping list & prices]
    E --> F[Exact split + extras]
    F --> G[Receipt + PDF / PNG / share]
```

</details>

## 🎯 Features

- **Three ways to collect** — type, paste a WhatsApp/Hinglish list, or scan up to 10 pages with
  on-device OCR, all landing in the same editable draft.
- **Nothing silently dropped** — unclear lines stay in **Needs review**; catalog hints suggest,
  never rename.
- **Merged shopping list** — same name + unit combines into one line with tick-offs and
  total-or-per-unit pricing.
- **Exact split** — choose who shares each line; extras split by subtotal with `none` / `₹1` /
  `₹5` round-off.
- **Receipt studio** — auto-numbered slip header, shop/buyer details, GSTIN, payment mode, note,
  logo, UPI “Scan to pay” QR, and visibility toggles.
- **One document model** — preview, PDF, and PNG all come from the same `SlipDocument`, ready for
  the share sheet.
- **Reusable profile** — slip defaults, editable prefix, safe counter reset, English + Hindi UI.

## 📥 Supported inputs

| Input | Handled today |
|:---|:---|
| **Person headers** | `Rahul:`, `Priya -`, `Rahul ke liye`, across lines or inline |
| **Items & quantities** | Comma/newline/dash lists, decimals, English + Hinglish units, Devanagari numerals |
| **Messages** | WhatsApp-style pasted messages with timestamps and list formatting |
| **Scanned pages** | Camera or gallery images, up to 10 pages per scan (Latin-script OCR on Android) |
| **Suggestions** | Catalog-based fuzzy hints, shown only as suggestions |

Unrecognised lines, headers with no items, and items without quantities are kept under
**Needs review** — missing quantities default to `1 piece` and are flagged as low confidence.

## 🚀 Quick start

**Requirements:** Node.js LTS + npm. Scan-to-List OCR and persistent settings need a development
build; everything else works in Expo Go.

```bash
git clone https://github.com/Student-Abhishekkumar/sliplist.git
cd sliplist
npm install
npx expo start
```

For Scan-to-List and MMKV persistence, run a development build:

```bash
npx expo run:android
# or
npx expo run:ios
```

> **Expo Go note:** settings fall back to memory, and scanning shows an “OCR unavailable in this
> build” notice instead of reading pages.

| Command | Purpose |
|:---|:---|
| `npm start` | Start the Expo dev server |
| `npm run typecheck` | Strict TypeScript check |
| `npm test` | Jest unit, store, and SQL repository suite |
| `npx expo-doctor` | Expo config + dependency health |
| `npx expo export --platform android --output-dir dist-check` | Production bundle check |

## ✅ Verified checks

| Check | Result |
|:---|:---|
| Jest suite | **13 suites, 184 tests passed** |
| TypeScript strict typecheck | **Passed** |
| Expo Doctor | **20/20 checks passed** |
| Android production bundle export | **Passed** |

<details>
<summary><b>What still needs a device playtest</b></summary>

Headless checks can't verify native rendering, permissions, OCR accuracy, or OS integrations:

- Camera/gallery permission prompts, multi-page capture, and page previews
- On-device OCR quality on handwriting, print, lighting, and page angles
- Scan review layout on phones, tablets, and wide screens
- Logo picking/copying and PDF/PNG fidelity (₹ glyph, QR, embedded logo, long slips)
- Share sheet handoff, date/time picker behavior, and UPI QR scannability
- Keyboard, back gestures, and layouts across screen sizes

</details>

## 🏗️ Architecture

Expo + React Native + TypeScript, with local SQLite and no backend.

- **`src/screens/`** — trips, people, items, paste, scan capture/review, shopping, splits, slips,
  history, settings.
- **`src/store/`** — Zustand stores: `useTripStore`, `usePasteDraftStore`, `useScanStore`,
  `useShoppingStore`, `useSlipStore`, `useSettingsStore`.
- **`src/repositories/` + `src/db/`** — typed `TripRepository`, `SqliteTripRepository`, append-only
  migrations, row models.
- **`src/utils/`** — pure helpers (parser, scan, money, quantity, split, slips, QR) plus the lazy
  `expo-mlkit-ocr` wrapper.
- **`src/i18n/` + `src/theme/`** — typed English/Hindi copy (`t()` / `tCount()`) and the dark theme.

```text
Screen → Zustand action → TripRepository → SqliteTripRepository → expo-sqlite
```

<details>
<summary><b>Project structure</b></summary>

```text
.
├── App.tsx                     # Bootstrap + navigation
├── app.json                    # Expo config, permissions, OCR plugin
├── assets/                     # Icons and splash assets
├── docs/                       # README banner + workflow art
└── src/
    ├── components/             # Shared UI, receipt, QR/logo pickers, paste preview
    ├── db/                     # SQLite bootstrap, migrations, models
    ├── hooks/                  # useBootstrap, useLanguage, useDebouncedValue
    ├── i18n/                   # en.ts, hi.ts, t()/tCount()
    ├── navigation/             # AppNavigator, typed route params
    ├── repositories/           # Repository contract + SQLite implementation + tests
    ├── screens/                # Screen components
    ├── store/                  # Zustand stores + tests
    ├── theme/                  # Colors, spacing, typography, receipt palette
    └── utils/                  # Pure helpers, OCR wrapper + tests
```

</details>

<details>
<summary><b>Data model at a glance</b></summary>

| Table | Purpose |
|:---|:---|
| `trips` | Title, date, cached extras, round-off mode, open/completed status |
| `trip_extras` | Signed charge/discount lines in paise |
| `people` | People in a trip, optional phone |
| `purchase_groups` | One merged shopping line with `price_paise` and `bought` |
| `items` | Request rows: person, group, name, `qty_milli`, unit, note |
| `item_catalog` | Normalised names, last price, usage count |
| `slips` | One editable slip header per trip |
| `slip_counters` | Slip prefix + next number |
| `payments`, `item_catalog_aliases` | Reserved for later phases |

- **Money** = integer paise; **quantities** = integer thousandths (`qty_milli`).
- **Batch saves** validate first, then write trip + people + items in one transaction, merging
  duplicate people case-insensitively and auto-grouping by normalised name + unit.
- **Slip profile vs slip header:** reusable defaults live locally; `ensureSlip` copies defaults and
  allocates the next slip number in one exclusive transaction.
- **Scan pages are in-memory only:** confirming a draft writes the trip, people, and items — not
  the page images.

</details>

## ⚠️ Limitations

- **Offline-only by design** — no accounts, cloud sync, or server database.
- **Scan-to-List needs a development build** — OCR uses `expo-mlkit-ocr` (Google ML Kit on Android,
  Apple Vision on iOS). Android OCR is configured for Latin script; Devanagari is not recognised
  there.
- **Dark theme only** until the v3 notebook theme lands.
- **WhatsApp uses the system share sheet** — direct WhatsApp targeting needs platform APIs.
- **Slips are local and single-user** — no backup/restore, khata/payments UI, reminders, or app lock
  yet.

## 🗺️ Roadmap

### v2 — done

- [x] Paste parser + Paste-to-List live preview and draft review
- [x] Slip Header, slip profile settings, UPI QR, PDF/PNG/WhatsApp exports
- [x] Scan-to-List: multi-page capture, on-device OCR, mandatory image-beside-list review

### v3 — next

- [ ] Dark notebook theme: paper/ink tokens, spiral binding, sticky notes, doodles, motion, haptics
- [ ] Matching receipt styles: “Dark notebook” and “Print-friendly”

### Later

- [ ] Khata/payments ledger · reminders · reports · backup/restore · app lock
- [ ] Voice input · templates · full Hindi UI
- [ ] Thermal printer support · optional cloud sync

## 🤝 Contributing

Run `npm install && npm test` first, then keep these rules green:

- **Dark-only** until v3 — all colors flow through `src/theme`.
- **No floats for stored values** — integer paise and `qty_milli` only.
- **No direct SQLite/MMKV in screens** — go through stores and repositories.
- **All UI copy through `t()` / `tCount()`** — add keys to `src/i18n/en.ts`.
- **Append-only migrations** — never edit shipped migrations in `src/db/migrations.ts`.
- Before a PR: `npm run typecheck`, `npm test`, `npx expo-doctor`.

## 📄 License

No license has been specified yet — all rights reserved unless a license is added.
Third-party libraries, fonts, and icons remain under their own licenses.

---

<p align="center">
  <sub>Built with Expo, React Native, TypeScript and SQLite. Local-first by design.</sub><br />
  <sub><a href="#overview">Back to top ↑</a></sub>
</p>
