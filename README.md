# SlipList

**Offline-first shared purchase lists, exact splits, and store-style slips for families, hostels, and small groups.**

SlipList replaces the group-chat chaos of “who bought what and who owes how much” with a single local workflow: collect requests, merge the shopping list, price it once, split it to the paisa, and share a clean receipt — no account, no server, no internet connection required.

> **Current status:** Phases 1–3 and v2 Slip Header are complete. v2 Scan-to-List and the v3 notebook theme are next. Data stays on-device; settings are stored locally and all money is calculated in integer paise.

---

## What SlipList does

### 1. Collect requests per person
Create a trip, add the people who need things, and record each person’s items with quantity, unit, and optional notes. Quantities support up to three decimal places, and duplicate people or items are handled case-insensitively.

### 2. Paste a message, get a list
Instead of typing everything manually, paste a WhatsApp message, a note, or a Hinglish list:

```text
Rahul: 2 kg rice, 1 L oil
Priya - 1 dozen eggs, 2 packet maggi
```

SlipList parses person headers, inline assignments, “ke liye” phrasing, WhatsApp timestamps, English and Hinglish quantities, Devanagari numerals/units, and common shorthand. Anything it cannot confidently parse is kept in **Needs review** rather than dropped. You review and edit the draft before anything is written to SQLite.

### 3. Shop from one merged list
Identical items with the same name and unit are merged into a single purchase line. Enter either a total price or a per-unit rate, tick items off while shopping, and choose exactly who shares each line. People who are not sharing get their own separate line.

### 4. Split accurately
Extra charges and discounts — delivery, bag, GST, packaging, or a custom line — are shared proportionally to each person’s item subtotal. Largest-remainder distribution guarantees that per-person totals always add up exactly to the trip total. Round-off modes are supported for none, ₹1, and ₹5.

### 5. Share a real receipt
Every trip gets a dark, monospace store-receipt preview built from the same split calculation shown in Split preview. The slip header is editable per trip:

- Auto-incrementing slip number such as `SL-0001`
- Date and time picker with an optional show-time toggle
- Trip title and whole-trip or per-person billing
- Shop name, address, and phone
- Buyer name and phone — person slips fill this automatically from the selected person
- Payment mode (`Cash`, `UPI`, `Card`, `Credit`, `Other`)
- Optional GSTIN, footer note, and shop logo from the gallery
- Per-field show/hide toggles for time, shop address/phone, GSTIN, billed-to, logo, payment mode, UPI QR, and note
- Optional “Scan to pay” UPI QR generated from the trip total and configured UPI ID

Exports are generated from the same receipt design:

- **PDF** via a print-ready HTML document with embedded logo and inline SVG QR
- **PNG** via view capture
- **WhatsApp** via the system share sheet with the receipt PNG and a WhatsApp dialog title

Files use descriptive, sanitised names such as `SlipList_Rahul_Sharma_Diwali_2026-12-18.pdf`.

### 6. Reuse your shop profile
Settings stores reusable defaults for future slips: shop and buyer details, payment mode, UPI ID, GSTIN, footer note, logo, and visibility switches. Existing trips keep their own slip details. The same screen manages the slip-number prefix and a confirmed numbering reset; existing slips are never renumbered.

---

## Highlights

- **Offline by design:** trips, people, items, splits, and slips live in local SQLite. No account or network is required.
- **Exact arithmetic:** stored prices and totals are integer paise; stored quantities are integer `qty_milli` (`qty × 1000`). No floating-point math for money.
- **Review before write:** paste parsing creates an in-memory draft with full add/edit/delete support; saving runs in one transaction.
- **Single source of truth:** the on-screen receipt, PDF, and PNG all derive from the same `SlipDocument`, the same split result, and the same visibility flags.
- **Append-only schema:** database changes are shipped as ordered migrations; existing data is preserved.

---

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | Expo SDK 58, React Native 0.88, React 19 |
| Language | TypeScript (strict, `noUncheckedIndexedAccess`) |
| Navigation | React Navigation — bottom tabs + native stack |
| State | Zustand |
| Local database | `expo-sqlite` with append-only migrations |
| Settings storage | `react-native-mmkv` with in-memory fallback when native storage is unavailable |
| Export & sharing | `expo-print`, `expo-sharing`, `expo-file-system`, `react-native-view-shot` |
| Logo picker | `expo-image-picker`, copied into app document storage |
| QR encoding | `qrcode` core encoder, rendered as native Views and inline SVG |
| Clipboard | `expo-clipboard` |
| Tests | Jest + `jest-expo` with an in-memory Node SQLite adapter |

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

Scan the QR code with Expo Go, or press `a` / `i` to launch an emulator.

For a development build with persistent MMKV settings and native modules:

```bash
npx expo run:android
# or
npx expo run:ios
```

> In Expo Go, settings fall back to in-memory storage when the MMKV native module is unavailable.

### Quality checks

```bash
npm run typecheck                  # TypeScript strict check
npm test                           # Jest: 10 suites, 164 tests
npx expo-doctor                    # Expo configuration and dependency health
npx expo export --platform android --output-dir dist-check
```

---

## Architecture

```text
App.tsx
└── useBootstrap() ── opens + migrates SQLite, hydrates MMKV settings
    ├── BootstrapScreen (loading / error + retry)
    └── AppNavigator (React Navigation, dark theme)
        └── Bottom tabs
            ├── TripsTab → TripsStack
            │   ├── TripListScreen        active trips (home)
            │   ├── HistoryScreen         completed trips + search
            │   ├── TripFormScreen        create / edit / delete trip (+ Paste a list entry)
            │   ├── PasteListScreen       paste box, clipboard, live preview, draft creation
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

### Layers

| Layer | Location | Responsibility |
| --- | --- | --- |
| UI | `src/screens`, `src/components`, `src/theme` | Dark-only presentation, reusable controls, receipt preview |
| State | `src/store` | Zustand stores: `useTripStore`, `usePasteDraftStore`, `useShoppingStore`, `useSlipStore`, `useSettingsStore` |
| Data access | `src/repositories` | `TripRepository` interface + `SqliteTripRepository` implementation |
| Database | `src/db` | `expo-sqlite` singleton, ordered migrations, row models |
| Settings | `src/utils/keyValueStore.ts` | Lazy `react-native-mmkv` wrapper with in-memory fallback |
| Pure utilities | `src/utils` | Money, splits, slip builders/HTML, slip profile, QR matrix, logo storage, paste parser, quantity, dates, phone, text |
| i18n | `src/i18n` | Typed English dictionary with Hindi fallback layer |

### Data flow

```text
Screen → Zustand action → TripRepository (interface) → SqliteTripRepository → expo-sqlite
                                      │
                                      └── in-memory Node SQLite adapter in Jest
```

Screens never access SQLite or MMKV directly.

---

## Data model

### SQLite schema (migrations v1–v3)

| Table | Purpose |
| --- | --- |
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

- **Money** is stored as integer paise; **quantities** are stored as integer thousandths (`qty_milli = qty × 1000`).
- **Auto-grouping:** an item with the same normalised name + unit joins the first matching purchase group in that trip. Renaming or changing its unit re-groups it and removes groups left empty.
- **Paste batch saves:** `createTripWithPeople` and `addPeopleToTrip` validate input before opening an exclusive transaction, merge duplicate people case-insensitively (keeping the first spelling and filling a missing phone), and auto-group items across people.
- **Slip profile vs slip header:** reusable defaults live in MMKV (`slip_profile`, kept in sync with the legacy `upi_id` key); per-trip overrides live in `slips`. `ensureSlip` copies profile defaults and allocates the next slip number inside one exclusive transaction. Profile edits affect only future slips.
- **Numbering:** changing the prefix affects future slips; resetting the counter restarts the next new slip at 1 without changing existing slips.
- **Migrations** are append-only; shipped migrations are never edited.

---

## Project structure

```text
.
├── App.tsx                     # App entry: bootstrap + navigation
├── index.ts                    # Expo entry point
├── app.json                    # Expo app configuration
├── assets/                     # Icons and splash assets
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
│   └── utils/                  # Pure helpers + unit tests
├── jest.config.js
├── tsconfig.json
└── package.json
```

---

## Testing

The Jest suite runs **10 suites / 164 tests**:

- **Pure utilities:** quantity, money, split distribution and round-off, dates, phone, text, slip builders, slip profile normalisation and number formatting, QR matrix generation, receipt HTML rendering, escaping, and logo data-URI validation.
- **Paste parser:** 33 tests covering formats, quantities, units, duplicates, unassigned reasons, and suggestions.
- **SQLite repository:** real SQL against an in-memory Node SQLite database — trips, people, items, shared groups, shopping prices, extra charges, batch paste operations, rollback and validation, history search, slip creation/update/cascade, slip counters, resets, and v3 tables.
- **Draft store:** building drafts from parser output and all draft CRUD actions.

### Verified here

Type checking, unit and repository tests, Expo configuration checks, and Android bundle export pass in this environment.

### Requires device playtesting

Headless checks cannot verify native UI, rendering, or hardware behavior. Still to verify on a real device or emulator:

- Gallery permission prompt, logo picking, file copy, and logo rendering in PNG and PDF
- Native date/time picker behavior on Android and iOS, including hiding time
- Auto-save status, flushing edits on back navigation, and error/retry states
- Native share sheet for PDF/PNG, cache file handoff, and PDF fidelity for the dark receipt (₹ glyph, inline SVG QR, embedded logo, long slips)
- WhatsApp handoff — the app opens the system share sheet with the receipt PNG; direct WhatsApp targeting is not available without platform-specific APIs
- Scannability of the UPI QR in real UPI apps
- MMKV persistence of the slip profile and prefix in a development build
- Keyboard behavior, back gestures, and layouts across screen sizes

---

## Roadmap

### v2 — in progress

- [x] Paste parser
- [x] Paste-to-List UI with live preview and review/confirm flow
- [x] Slip Header: editable slip details, settings profile, v3 migration, matching preview and exports
- [ ] Scan-to-List: camera/gallery multi-page capture, OCR, mandatory review with the original image beside the parsed list

### v3 — planned

- [ ] Dark notebook theme: paper/ink tokens, spiral binding, sticky notes, pen input, highlighter, doodle empty states, Reanimated motion with reduce-motion support, haptics
- [ ] Matching slip export styles: “Dark notebook” (default) and “Print-friendly”

### Later

- [ ] Payments and khata ledger
- [ ] Reminders and round-off settings UI
- [ ] Voice input, autocomplete, templates
- [ ] Reports, backup/restore, app lock, Hindi UI
- [ ] Thermal printer support, optional cloud sync

---

## Contributing

- Keep the app **dark-only** until the v3 notebook theme lands; all colors flow through `src/theme`.
- Keep money in integer paise and quantities in `qty_milli`; never use floating point for stored values.
- Keep screens free of direct SQLite/MMKV access — go through stores and repositories.
- Add UI copy to `src/i18n/en.ts` and render it through `t()` / `tCount()`; do not hardcode strings in screens.
- Add schema changes as new append-only migrations in `src/db/migrations.ts`.
- Run `npm run typecheck` and `npm test` before proposing changes.

---

## License

No license has been specified for this repository yet. All rights reserved unless a license is added.
