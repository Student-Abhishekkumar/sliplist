# SlipList

![Expo SDK](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB?logo=react&logoColor=000)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Platform](https://img.shields.io/badge/platform-Android%20%7C%20iOS-informational)

**Offline-first shared purchase lists and store-style slips.** SlipList helps families, hostels, and small groups collect what everyone needs, shop with a merged list, split costs accurately, and share clean slips — without an account or internet connection.

> **Project status:** Phases 1–3 are complete. v2 is in progress: Paste-to-List (parser + review flow) is implemented; Slip Header, Scan-to-List, and the v3 notebook theme are next.

---

## Features

### Trips, people, and items
- Create, edit, complete, reopen, and delete trips.
- Add people with optional phone numbers and item boxes per person.
- Add items with quantity (up to 3 decimal places), unit chips, and notes.
- Search History by trip, person, item, or date.

### Shopping and splitting
- **Merged shopping list:** identical items (normalised name + unit) is grouped into one purchase line.
- **Flexible pricing:** enter a total price or a per-unit rate; all money is calculated in integer paise.
- **Shared items:** choose who shares a line; unticked people get their own separate line.
- **Extras and discounts:** add delivery, bag, GST, packaging, or custom charge lines.
- **Exact splits:** largest-remainder distribution keeps every person's total and extras share equal to the grand total; supports round-off to none, ₹1, or ₹5.

### Slips and export
- Generate whole-trip or per-person slips from the same calculation used in Split preview.
- Receipt preview rendered as a monospace paper slip.
- Export and share as PDF (HTML print pipeline) or PNG (view capture).
- Sanitised, descriptive filenames such as `SlipList_Rahul_Sharma_Diwali_2026-12-18.pdf`.

### Paste-to-List (v2)
- Paste a WhatsApp message, note, or Hinglish list and get an instant preview.
- Supported formats include:
  - `Rahul:` headers and inline `Rahul - 2kg rice`
  - `Rahul ke liye … aur …`
  - WhatsApp lines like `[12/03, 9:14 am] Rahul: …`
  - Unnamed lists (assigned to **Me**) and standalone name lines
- Quantity parsing: `2kg`, `1.5L`, `½ kg`, `aadha kilo`, `dedh kilo`, `dozen eggs`, `12 eggs`, `2 packet`, `x3` / `3x`, and Devanagari numerals and units.
- Normalises units, merges duplicate people/items case-insensitively, counts low-confidence guesses (`1 piece` default), and keeps unparseable lines in **Needs review** — nothing is dropped silently.
- **Review before saving:** creating a list opens an in-memory draft with add/edit/delete support. Nothing touches SQLite until you confirm **Save list**; saving runs in one transaction.

### Design
- Dark-only AMOLED interface with high-contrast text and 48dp touch targets.
- Designed for one-handed use with bottom-docked primary actions.
- All app copy goes through a typed English dictionary with a Hindi fallback stub.

---

## Tech stack

| Area | Technology |
| --- | --- |
| Framework | Expo SDK 58, React Native 0.88, React 19 |
| Language | TypeScript (strict, `noUncheckedIndexedAccess`) |
| Navigation | React Navigation (bottom tabs + native stack) |
| State | Zustand |
| Local database | `expo-sqlite` with append-only migrations |
| Settings storage | `react-native-mmkv` with in-memory fallback |
| Export | `expo-print`, `expo-sharing`, `expo-file-system`, `react-native-view-shot` |
| Clipboard | `expo-clipboard` |
| Testing | Jest + `jest-expo` with in-memory Node SQLite |

---

## Getting started

### Prerequisites
- Node.js LTS and npm
- Expo Go on a device, or Android Studio / Xcode for a native development build

### Install and run

```bash
git clone <repository-url>
cd sliplist
npm install
npx expo start
```

Then scan the QR code with Expo Go, or press `a` / `i` to launch an emulator.

For a development build (needed for persistent MMKV settings):

```bash
npx expo run:android
# or
npx expo run:ios
```

> With Expo Go, settings fall back to in-memory storage when the MMKV native module is unavailable.

### Quality checks

```bash
npm run typecheck                  # TypeScript strict check
npm test                           # Jest: 9 suites, 141 tests
npx expo-doctor                    # Expo configuration and dependency health
npx expo export --platform android --output-dir dist-check
```

---

## Architecture

```text
App.tsx
└── useBootstrap() ── opens + migrates SQLite, hydrates settings
    ├── BootstrapScreen (loading / error + retry)
    └── AppNavigator (React Navigation, dark theme)
        └── Bottom tabs
            ├── TripsTab → TripsStack
            │   ├── TripListScreen        active trips (home)
            │   ├── HistoryScreen         completed trips + search
            │   ├── TripFormScreen        create / edit / delete trip (+ Paste a list entry)
            │   ├── PasteListScreen       paste box, clipboard, live preview, draft creation
            │   ├── TripDetailScreen      people cards + item rows + draft review/save
            │   ├── PersonFormScreen      add / edit person
            │   ├── ItemFormScreen        add / edit item (custom numeric keypad)
            │   ├── ShoppingListScreen    merged shopping lines, prices, tick-offs
            │   ├── ExtraChargesScreen    shared delivery / discount lines
            │   ├── ExtraFormScreen       add / edit an extra charge
            │   ├── SplitPreviewScreen    per-person split breakdown
            │   └── SlipPreviewScreen     slip preview + PDF/image share
            └── SettingsTab → SettingsStack
                └── SettingsScreen        placeholder for later phases
```

### Layers

| Layer | Location | Responsibility |
| --- | --- | --- |
| UI | `src/screens`, `src/components`, `src/theme` | Dark-only presentation, reusable controls, receipt components |
| State | `src/store` | Zustand stores (`useTripStore`, `usePasteDraftStore`, `useShoppingStore`, `useSettingsStore`) |
| Data access | `src/repositories` | `TripRepository` interface + `SqliteTripRepository` implementation |
| Database | `src/db` | `expo-sqlite` singleton, ordered migrations, row models |
| Settings | `src/utils/keyValueStore.ts` | Lazy `react-native-mmkv` wrapper with in-memory fallback |
| Pure utilities | `src/utils` | Money (`money.ts`), splits (`split.ts`), slip builders/HTML (`slip.ts`, `slipHtml.ts`), paste parser (`pasteParser.ts`), quantity, dates, phone, text |
| i18n | `src/i18n` | Typed dictionary and language subscription |

### Data flow

```text
Screen → Zustand action → TripRepository (interface) → SqliteTripRepository → expo-sqlite
                                      │
                                      └── in-memory Node SQLite adapter in Jest
```

Screens never access SQLite or MMKV directly.

---

## Data model and precision

### SQLite schema (migrations v1–v2)

| Table | Purpose |
| --- | --- |
| `trips` | Title, ISO date, cached `extra_charges_paise`, round-off mode, status |
| `trip_extras` | Signed charge/discount lines in paise |
| `people` | People belonging to a trip, optional phone |
| `purchase_groups` | One row per merged shopping line; holds total `price_paise` and `bought` |
| `items` | Request rows: person, group, name, `qty_milli`, unit, note |
| `payments` | Reserved for the later khata/payments phase |
| `item_catalog` | Normalised item names, last price, usage count (used for paste suggestions) |

### Rules
- **Money:** stored as integer paise; no floating-point arithmetic.
- **Quantities:** stored as integer thousandths (`qty_milli = qty × 1000`).
- **Auto-grouping:** an item with the same normalised name + unit joins the first matching purchase group in that trip; changing an item's name or unit re-groups it and removes any group left empty.
- **Paste batch saves:** `createTripWithPeople` and `addPeopleToTrip` validate input before opening an exclusive transaction, merge duplicate people case-insensitively (keeping the first spelling and filling a missing phone), and auto-group items across people.
- **Migrations:** append-only; never edit a shipped migration.

---

## Project structure

```text
.
├── App.tsx                     # App entry: bootstrap + navigation
├── index.ts                    # Expo entry point
├── app.json                    # Expo app configuration
├── assets/                     # Icons, splash assets
├── src/
│   ├── components/             # Shared UI (Button, TextField, PersonCard, PastePreview, SlipPaper, …)
│   ├── db/                     # Database bootstrap, migrations, models
│   ├── hooks/                  # useBootstrap, useLanguage, useDebouncedValue
│   ├── i18n/                   # en.ts, hi.ts, t()/tCount()
│   ├── navigation/             # AppNavigator, typed route params
│   ├── repositories/           # TripRepository types + SqliteTripRepository + tests
│   ├── screens/                # Screen components
│   ├── store/                  # Zustand stores + tests
│   ├── theme/                  # Colors, spacing, typography, navigation theme
│   └── utils/                  # Pure helpers + unit tests
├── jest.config.js
├── tsconfig.json
└── package.json
```

---

## Testing

The Jest suite runs **9 suites / 141 tests** covering:

- **Pure utilities:** quantity, money, split distribution/round-off, dates, phone, text, slip builders, HTML escaping.
- **Paste parser:** 33 tests across formats, quantities, units, duplicates, unassigned reasons, and suggestions.
- **SQLite repository:** real SQL against an in-memory Node SQLite database — trips, people, items, shared groups, shopping prices, extra charges, batch paste operations, rollback/validation, history search.
- **Draft store:** building drafts from parser output and all draft CRUD actions.

### Not verified on a device yet

Type checks, unit/repository tests, and Android bundling are verified in this environment. The following require a real device/emulator playtest:

- Native share sheet for PDF and PNG export, PDF rendering fidelity (including the ₹ glyph and long slips), and cache file handoff.
- Clipboard reads via `expo-clipboard`.
- Keyboard behavior, back-gesture discard, and overall screen layout at different screen sizes.
- Persistent MMKV settings in a development build.

---

## Roadmap

### v2 — in progress
- [x] Paste parser
- [x] Paste-to-List UI with live preview and review/confirm flow
- [ ] Slip Header: editable slip details, settings profile, v3 database migration, matching preview and exports
- [ ] Scan-to-List: camera/gallery multi-page capture, OCR, mandatory review with original image beside parsed list

### v3 — planned
- [ ] Dark notebook theme: paper/ink tokens, spiral binding, sticky notes, pen input, highlighter, doodle empty states, Reanimated motion with reduce-motion support, haptics
- [ ] Matching slip export styles: "Dark notebook" (default) and "Print-friendly"

### Later phases
- [ ] Payments, khata ledger, UPI QR, reminders, round-off settings UI
- [ ] Voice input, autocomplete, templates
- [ ] Reports, backup/restore, app lock, Hindi UI
- [ ] Thermal printer support, optional cloud sync

---

## Notes for contributors

- Keep the app **dark-only** until the v3 notebook theme lands; all colors flow through `src/theme`.
- Keep money in integer paise and quantities in `qty_milli`; never use floating point for stored values.
- Keep screens free of direct SQLite/MMKV access — go through stores and repositories.
- Add new UI strings to `src/i18n/en.ts` and use `t()` / `tCount()`; do not hardcode copy in screens.
- Add schema changes as new append-only migrations in `src/db/migrations.ts`.
- Run `npm run typecheck` and `npm test` before proposing changes.

---

## License

No license has been specified for this repository yet. All rights reserved unless a license is added.
