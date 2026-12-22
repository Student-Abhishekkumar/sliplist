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
  <img alt="229 Jest tests passing" src="https://img.shields.io/badge/jest-229_passing-2EA043?style=flat-square" />
  <img alt="TypeScript strict mode" src="https://img.shields.io/badge/typescript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Expo SDK 58" src="https://img.shields.io/badge/expo-SDK_58-000020?style=flat-square&logo=expo&logoColor=white" />
  <img alt="Anime-pop UI" src="https://img.shields.io/badge/UI-anime_pop-FF3D7F?style=flat-square" />
  <img alt="On-device OCR" src="https://img.shields.io/badge/OCR-on--device-1F5FA9?style=flat-square" />
  <img alt="Local SQLite storage" src="https://img.shields.io/badge/storage-local_SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white" />
  <img alt="Status: v3 UI remodel" src="https://img.shields.io/badge/status-v3_UI_remodel-2EA043?style=flat-square" />
  <img alt="License not specified" src="https://img.shields.io/badge/license-not_specified-lightgrey?style=flat-square" />
</p>

---

## ✨ Overview

SlipList is a market slip for your phone: write down what you need, shop it, tick each item off
with its price, and print the finished slip.

No account. No backend. No telemetry. Every slip and receipt lives in on-device SQLite, and
settings are stored locally in a small SQLite key-value table.

| 🧾 Collect | 🧮 Split | 📤 Share |
|:---|:---|:---|
| Type items, paste or speak a WhatsApp/Hinglish list, or scan up to 10 pages with on-device OCR. | Integer paise, integer `qty_milli`, and largest-remainder rounding keep every total exact. | Anime-pop receipt, editable header, UPI QR, and PDF / PNG / WhatsApp export. |

<p align="center">
  <i>Paste and scan drafts open for review when anything is unclear; clean clipboard pastes and previewed voice lists add straight to the open slip.</i>
</p>

## 🛠️ How it works

<p align="center">
  <img src="docs/workflow.png" alt="SlipList workflow: Collect, Review, Buy, Split, Share" width="100%" />
</p>

- **Review before write** — paste and scan build an editable in-memory draft first; on an open slip, a clean clipboard paste adds straight away and anything ambiguous opens the Paste screen prefilled for review.
- **Voice list with preview** — speak items in the open slip (native recognizer in a development build, or the phone’s own speech input dialog on Android Expo Go), edit the transcript, check the parsed preview, then add them in one tap.
- **Live inline prices** — typing a price beside an item shows it immediately, saves after a short pause (and on blur), and updates the running total without needing Done.
- **One split result** — the split screen, receipt preview, and exports read the same calculation.
- **Scan pages stay private** — OCR runs on-device; original page images are kept only in memory.
- **Atomic market slips** — creating a market slip and its default “Me” person happens in one SQLite transaction, so a failure never leaves an empty slip behind.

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

- **One-screen market slip** — tap **New slip** to open today’s slip, type items straight into the
  list, tick each one as you shop, and type the price right beside it. Typed prices stay visible,
  save live after a short pause (or on blur), and update the total as you go.
- **Paste anywhere on the slip** - item lines like `Rice - 2 kg`, `Rice-2kg`, bare product lists
  without quantities, and longer product names stay items instead of becoming person/category
  headers, and every recognized item is kept in the preview before saving.
- **Paste / Scan / Voice on the workspace** — labelled buttons sit right above the item list. Paste
  reads the clipboard and adds a clean list directly (unclear lines open Paste for review); Scan
  opens multi-page OCR capture; Voice opens speech-to-list with an editable transcript and parsed
  preview. On Android Expo Go, Voice opens the phone’s own speech input dialog; where in-app speech
  is unavailable (e.g. iOS Expo Go), it offers a **Use keyboard microphone** shortcut to the item box.
- **Nothing silently dropped** – unclear lines stay in **Needs review**; catalog hints suggest,
  never rename. Bracketed notes stay with their item (`Kapada [Formal, Informal]` is one line), and
  built-in everyday items add spelling hints (e.g. `Sope` → Soap) without changing what you typed.
- **Update check in Settings** – shows the installed version, checks GitHub Releases when Settings
  opens (and on tap), and offers the new APK download when a newer build is published. The check is
  the only network call the app makes; nothing about your slips is sent.
- **Merged shopping list** — same name + unit combines into one line, with tick-offs, inline
  prices, per-unit pricing via the keypad button, and a **Delete** button on every line (with
  confirmation) so ingredients can be removed straight from the workspace.
- **Exact split** — choose who shares each line; extras split by subtotal with `none` / `₹1` /
  `₹5` round-off.
- **Receipt studio** — auto-numbered slip header, shop/buyer details, GSTIN, payment mode, note,
  logo, UPI “Scan to pay” QR, and visibility toggles.
- **Anime-pop interface** — sakura cream backdrop with sky/blush glows and sparkles, violet ruled
  lines and margin rules, deep indigo cel outlines, hard offset panel shadows, lemon highlighter
  headings, bold italic display titles, an AA-contrast deep-pink action accent, and a matching
  anime-pop receipt palette for preview, PDF, and PNG.
- **Polished shared primitives** — reusable bottom sheet (`BottomSheetModal`), 48dp touch targets,
  shared pressed/disabled/focus state tokens across buttons, chips, toggles, and fields,
  accessible labels/roles, shared split-input builder, compact cards with text kept inside its
  containers, and consistent section tabs/highlighter labels across screens.
- **Reworked home screen** — compact active/items/slips summary strip, tighter slip cards with
  two-line titles and status pills, and a responsive two-column grid on wide screens.
- **One document model** — preview, PDF, and PNG all come from the same `SlipDocument`, ready for
  the share sheet.
- **Reusable profile** — slip defaults, editable prefix, safe counter reset, English + Hindi UI.

## 📥 Supported inputs

| Input | Handled today |
|:---|:---|
| **Person headers** | `Rahul:`, `Priya -`, `Rahul ke liye`, across lines or inline |
| **Items & quantities** | Comma/newline/dash lists, decimals, English + Hinglish units, Devanagari numerals |
| **Messages** | WhatsApp-style pasted messages with timestamps and list formatting |
| **Spoken lists** | Speech recognition in a development build (`expo-speech-recognition`) or the Android system speech dialog in Expo Go (`expo-intent-launcher`), editable transcript, and spoken separators such as “comma”, “full stop”, “next item”, and “new line” |
| **Scanned pages** | Camera or gallery images, up to 10 pages per scan (Latin-script OCR on Android) |
| **Suggestions** | Catalog-based fuzzy hints, shown only as suggestions |

Unrecognised lines, headers with no items, and items without quantities are kept under
**Needs review** — missing quantities default to `1 piece` and are flagged as low confidence.

## 🚀 Quick start

**Requirements:** Node.js LTS + npm. Typing, pasting, live prices, split, and printing work in
Expo Go; on Android Expo Go, Voice uses the phone’s speech input dialog. Scan OCR and in-app
native voice recognition need a development build.

```bash
git clone https://github.com/Student-Abhishekkumar/sliplist.git
cd sliplist
npm install
npx expo start
```

For Scan-to-List OCR and voice recognition, run a development build:

```bash
npx expo run:android
# or
npx expo run:ios
```

> **Expo Go note:** settings and slips both persist in Expo Go, and **Paste** works there. **Scan**
> shows an “OCR unavailable in this build” notice. On **Android**, **Voice** opens the phone’s own
> speech input dialog through `expo-intent-launcher` (bundled in Expo Go) and puts the returned
> text into the editable transcript; if the phone has no speech input service, a notice explains
> and the keyboard microphone still works. On **iOS Expo Go**, **Voice** offers **Use keyboard
> microphone** (the system keyboard’s mic key) to dictate into the Add item box instead.
>
> If you built a development client before adding `expo-speech-recognition`, rebuild it
> (`npx expo run:android` / `npx expo run:ios`). Until then the voice sheet uses the Android system
> dialog or the keyboard microphone instead of crashing.
>
> After updating the app code, fully close and reopen Expo Go. If an old bundle error persists,
> restart Metro with `npx expo start -c`.
>
> **Expo Go won’t open the project?** Make sure Expo Go is updated for SDK 58, keep phone and computer
> on the same Wi-Fi, and scan the QR from inside Expo Go. If your network blocks LAN connections, run
> `npx expo start --tunnel`.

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
| Jest suite | **17 suites, 229 tests passed** |
| TypeScript strict typecheck | **Passed** |
| Expo Doctor | **20/20 checks passed** |
| Android production bundle export | **Passed** |

<details>
<summary><b>UI remodel highlights</b></summary>

- **Theme tokens:** sakura cream background, white cel-outlined cards, hot-pink accent, deep indigo
  ink/outlines, violet ruled lines, pink margin rule, lemon highlighter (`#FFE45E`), sky/blush glow
  accents, hard offset shadows, and a shared bold italic display sans.
- **Shared components:** ruled-paper `Screen`, highlighter `ScreenHeader`, paper `Card`, pressed-scale
  `Button`/`Chip`, light `BottomSheetModal`, restyled `TripCard`/`PersonCard`/`PastePreview`, and
  highlighted totals, price fields, slip number, and receipt frame.
- **Screens restyled in place:** home, shopping workspace, trip detail, history search, paste/scan
  review, split preview, extras, slip preview, settings, forms, and tab bar — existing sections and
  workflows kept in their original positions.
- **Design reference:** mobile design philosophy prompt from
  [`mustafakendiguzel/claude-code-ui-agents`](https://github.com/mustafakendiguzel/claude-code-ui-agents)
  (48dp touch targets, 8px spacing rhythm, hierarchy, feedback, accessibility).

</details>

<details>
<summary><b>What still needs a device playtest</b></summary>

Headless checks can't verify native rendering, permissions, OCR accuracy, voice recognition, or OS integrations:

- Camera/gallery permission prompts, multi-page capture, and page previews
- On-device OCR quality on handwriting, print, lighting, and page angles
- Microphone + speech permission prompts, device speech service/network/language-pack
  availability, recognition accuracy, and the voice sheet on a real development build
- Android Expo Go system speech dialog round-trip (`ACTION_RECOGNIZE_SPEECH` result extras,
  cancellation, and no-recognizer devices) — `expo-intent-launcher` result plumbing is covered
  by unit tests but not on-device
- Deleting an item from the Shop & price workspace (confirmation dialog, total refresh, and
  removal of all merged request rows for that line)
- Clipboard reads on each platform and the Paste-for-review fallback on ambiguous text
- Typed price visibility, debounced saving, and keyboard behavior on small screens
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
- **`src/utils/`** — pure helpers (parser, spoken-list normalizer, scan, money, quantity, split,
  split-input builder, slips, QR) plus the lazy `expo-mlkit-ocr`, `expo-speech-recognition`, and
  `expo-intent-launcher` wrappers so Expo Go boots cleanly and can fall back to the Android system
  speech dialog without the native speech module.
- **`src/components/`** — shared anime-pop UI: `Screen` sky/blush backdrop and ruled paper,
  `ScreenHeader` highlighter title, `Card`, `Button`, `BottomSheetModal`, `PersonCard`, `TripCard`,
  receipt renderer, QR/logo pickers, paste preview, and voice sheet.
- **`src/i18n/` + `src/theme/`** — typed English/Hindi copy (`t()` / `tCount()`) and the
  anime-pop theme (`colors`, `states` interaction tokens, `anime` backdrop accents, `notebook`
  rules/highlighter, spacing, radius, typography, navigation theme, and matching receipt palette).

```text
Screen → Zustand action → TripRepository → SqliteTripRepository → expo-sqlite
```

<details>
<summary><b>Project structure</b></summary>

```text
.
├── App.tsx                     # Bootstrap + navigation
├── app.json                    # Expo config, permissions, OCR + speech plugins
├── assets/                     # Icons and splash assets
├── docs/                       # README banner + workflow art
└── src/
    ├── components/             # Shared UI, receipt, QR/logo pickers, paste preview, voice sheet
    ├── db/                     # SQLite bootstrap, migrations, models
    ├── hooks/                  # useBootstrap, useLanguage, useDebouncedValue
    ├── i18n/                   # en.ts, hi.ts, t()/tCount()
    ├── navigation/             # AppNavigator, typed route params
    ├── repositories/           # Repository contract + SQLite implementation + tests
    ├── screens/                # Screen components
    ├── store/                  # Zustand stores + tests
    ├── theme/                  # Colors, spacing, typography, receipt palette
    └── utils/                  # Pure helpers, OCR + speech wrappers, voice parser + tests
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
- **Voice** — a development build uses `expo-speech-recognition` for live in-app transcripts.
  Expo Go on Android uses the phone’s own speech input dialog via `expo-intent-launcher` (no
  development build needed), so availability and accuracy depend on the device’s speech service,
  downloaded language pack, and network. iOS Expo Go has no system speech intent and points to the
  keyboard microphone instead.
- **WhatsApp uses the system share sheet** — direct WhatsApp targeting needs platform APIs.
- **Slips are local and single-user** — no backup/restore, khata/payments UI, reminders, or app lock
  yet.

## 🗺️ Roadmap

### v2 — done

- [x] Paste parser + Paste-to-List live preview and draft review
- [x] Slip Header, slip profile settings, UPI QR, PDF/PNG/WhatsApp exports
- [x] Scan-to-List: multi-page capture, on-device OCR, mandatory image-beside-list review
- [x] Voice-to-list with editable transcript and parsed preview (native build + Android Expo Go fallback)

### v3 — anime-pop UI remodel (done)

- [x] Anime-pop theme: sakura cream/indigo ink tokens, sky/blush glows, sparkles, rules, margin
  rule, hard offset shadows, matching receipt palette
- [x] Whole-app UI remodel: highlighter headers/sections, cream paper cards, 48dp controls,
  pressed-scale micro-interactions, light date/time pickers, active tab pill
- [x] Shared `BottomSheetModal`, `splitInput` builder, and consistent screen typography/spacing
- [x] Reliability fixes: missing-trip states, stale form reloads, save-before-leave slip editing,
  history search races/loading, duplicate-submit guards, scan/voice session guards, strict money
  input parsing, zero-quantity split filtering, NFC names, and voice punctuation splitting
- [ ] Optional spiral binding, sticky-note decorations, doodles, motion presets, haptics

### Later

- [ ] Khata/payments ledger · reminders · reports · backup/restore · app lock
- [ ] Richer voice commands · templates · full Hindi UI
- [ ] Thermal printer support · optional cloud sync

## 🤝 Contributing

Run `npm install && npm test` first, then keep these rules green:

- **Anime-pop theme** — all colors flow through `src/theme`; keep the AA-contrast deep-pink action
  accent for primary actions/selection/focus, violet/indigo for structure and rules, deep indigo cel
  outlines, lemon highlighter, and sky/blush glow accents consistent. Use the shared `states`
  tokens for pressed/disabled/focus feedback.
- **Mobile design baseline** — follow the mobile design philosophy prompt from
  [`mustafakendiguzel/claude-code-ui-agents`](https://github.com/mustafakendiguzel/claude-code-ui-agents):
  48dp touch targets, 8px spacing rhythm, clear hierarchy, immediate pressed feedback, and
  accessible labels for every control.
- **No floats for stored values** — integer paise and `qty_milli` only.
- **No direct SQLite/key-value access in screens** — go through stores and repositories.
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
