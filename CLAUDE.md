# Small Label Printing — Project Context

Tauri 2.x desktop app for pharmacy label printing (React + Vite frontend, Rust backend).
Target: Windows pharmacy workstations.

## Repository
- GitHub: `neirud926-prog/Small-lable-printing`
- **Always commit and push to `main`** — GitHub Actions then builds `release/SmallLabelPrinting.exe`
- CI note: commits that include `[skip ci]` in the body will skip the build;
  push a plain source-file change to `main` to re-trigger if needed.

## Stack
| Layer | Tech |
|---|---|
| UI | React 18 + Vite, `src/` |
| Desktop shell | Tauri 2.x, `src-tauri/` |
| Printing | Small label: hidden WebView2 silent print (`src-tauri/src/printing.rs`, `docs/adr/0002-silent-printing-through-webview2.md`). Other labels: PowerShell + `System.Drawing` (GDI) in `src-tauri/src/lib.rs`, run with no console window |
| Drug data | localStorage (imported from Excel via Maintenance page) |
| Stock | Stock Report (HA "INV Stock onhand with lot details", NL0-S-MAIN) → `src/utils/stockReport.js`, every lot kept (`docs/adr/0001-…`) |
| GTIN lookup | MS Access `.accdb` via OleDb in PowerShell |
| Settings | localStorage, defaults in `src/utils/storage.js` |

## Key files
```
src/
  utils/
    barcodeDecoder.js   GS1 AI parser (default) + legacy P0-P6 fallback
    storage.js          getSettings(), findDrugByCode(), findByGtin(), GTIN map
    labelPrint.js       buildSmallLabelHTML() + CSS for print/preview
    batchNumber.js      todayYYMMDD(), formatDateLabel()
    stockReport.js      Stock Report parser + all-or-nothing validation, weeks to expiry, red/orange status
  components/
    Dashboard/          "Short Exp item" start page: one "Short Exp item (Main Store)" card (under 30 / under 40 weeks, sort by expiry or name; rows red <30, orange 30–40;
                        compare with last printed list or an earlier report; Print report), Item Enquiry tab, Expiry Filter tab
    expiryList.js       (utils) report snapshots, list comparison (removed / new), printable A4 report HTML
    SmallLabelPrint.jsx Main scan/print page (Standard + Short-Exp tabs)
    Settings.jsx        All label settings + barcode decoder toggle
    Maintenance/
      index.jsx         Tab host (Import, ExpAfterOpen, GTIN viewer)
      GtinViewer.jsx    Read-only GTIN → ItemCode table loaded from Access DB
src-tauri/src/lib.rs    Rust commands: print_label_webview, print_label_powershell, query_gtin_db, …
src-tauri/src/printing.rs  WebView2 silent print (ported from Tiny-2Dcode-Printing-App)
```

## Default label settings (src/utils/storage.js)
- Padding: 0 mm all sides
- Font family: Arial
- Drug name: 6 pt, bold
- Batch / Sign lines: 5 pt
- Barcode decoder method: `gs1` (GS1 AI parser)

## Barcode decoder (src/utils/barcodeDecoder.js)
### GS1 AI parser (default)
- Strips symbology identifiers: `]C1`, `]d2`, `]Q3`, `]e0`
- Normalises FNC1: ASCII 29 (`\u001d`) or `^` substitute
- **AI map used on label:**
  - `01` / `02` → GTIN-14 (02 is fallback if 01 absent)
  - `10` → Batch / Lot (variable length)
  - `17` → Expiry date YYMMDD (preferred)
  - `15` → Best-before date YYMMDD (fallback)
  - `11`, `21`, `90`-`99` → parsed but NOT placed on label
- **`findNextAIBoundary()`**: when a variable-length field has no FNC1 terminator,
  scans forward for the next valid date AI (11/15/17 with valid YYMMDD) or
  company-internal AI (90-99) to find the field boundary.
  Prevents batch from swallowing expiry + company data in HK pharma barcodes
  that omit FNC1 (e.g. `010489512660471510A520005A11727123190HK-28748`).

### Legacy fallback (P0–P6)
- Original positional patterns from MReadingBarCode.bas
- Used when GS1 parser returns null, or when user switches to "Legacy" in Settings

## Label logic (SmallLabelPrint.jsx)
- **6-char input** → OP label (no expiry); nothing auto-prints: cursor goes to the Lot field, Enter prints (blank lot → underline)
- **GTIN barcode** → IP/OP modal → look up item code via GTIN map → resolve drug
  - IP: prints batch + expiry from barcode (user can edit expiry if blank)
  - OP: Lot field pre-filled from the barcode, Enter prints — expiry is always empty
- **13-char IP barcode** → IP label, item code = chars 5-10
- Expiry input accepts `DDMMYYYY` (auto-formats to `DD-Mon-YYYY`)

## GTIN lookup
- Access DB table: `GTIN`, columns `[Item Code]` (with space) and `GTIN`
- SQL: `SELECT [Item Code], GTIN FROM GTIN`
- PowerShell reader key: `$reader["Item Code"]`
- `normaliseGtin()` pads short GTINs (EAN-13 etc.) to 14 digits before lookup

## Print
- Settings → Silent print → method: WebView2 (default) | PowerShell (legacy, remove after one release)
- Check Rust for Windows here with `cargo check --target x86_64-pc-windows-msvc` in `src-tauri`

### PowerShell / GDI (legacy small label, recon / GTIN labels)
- Expiry line: bold font
- Bat. No. underline: uses `MeasureString()` for accurate `x` position
- Label padding defaults: all 0 mm

## Maintenance page tabs
1. Import Excel (Drugs PHQ + GTIN data)
2. Expiry After Opening rules
3. GTIN Viewer (read-only table, reload from Access DB)

## Settings page
- All font sizes, padding, font family
- Barcode Decoder Method: GS1 AI Parser (default) | Legacy P0-P6

## Stock Report / Dashboard
- Mobile shelf: `\\nltpha-nas01\PharmShare\Programme Data\Cabinet & Mobile Shelf Label.xlsm`, sheet **Summary** (Item Code, Location), `mobileShelfSheet()` in `src/utils/excelImporter.js` (same rule as BCS `packages/core/src/importSheets.ts`)
- Page tabs: Item Enquiry | Short Exp item (Main Store) = card + Expiry Filter below it
- Main Store locator: newest `stock_nlt_YYYYMMDD.txt` in `\\pmhpha-nas01\pmhpharmacy\PMS share\PHS Monthly Download\NLT` (`src/utils/mainStoreLocator.js`): no header, column 6 = locator, item code column detected; `MAIN.` locators kept, shown without `MAIN.`; re-read every 15 min after 09:30 until today's file is in (`App.jsx`). Parsed locators are also persisted to `main-store-locator.json` beside the shared Data File (`\\nltpha-nas01\PharmShare\Programme Data\AppData\main-store-locator.json`) so PCs without `pmhpha-nas01` access read from shared JSON without triggering sync warnings.
- Default Stock Report folder: `\\nltpha-nas01\PharmShare\Small Label\StockOnhand`
- Default Data File path: `\\nltpha-nas01\PharmShare\Programme Data\AppData\small-label-data.json` (`src/utils/tauriStorage.js`); startup opens the UI immediately from the cached Data File and refreshes all configured Data Sources in parallel in the background with a 15s per-source timeout (`docs/adr/0003-background-data-source-refresh.md`)
- List tables page 10 rows by default (`src/components/Pager.jsx`); a full item code in Item Enquiry opens its lots, locations (bin shelf, mobile shelf, main store) and the report time
- CI builds the portable exe only (`tauri build --no-bundle`)
- Settings → Data Sources → Stock Report: a folder (newest `HA__INV_Stock_onhand_with_lot*` file is read) or one file
- Any failed check refuses the whole file and keeps the previous data
- Weeks to expiry counted from today; an item's status comes from its LONGEST lot (short only when every lot is)
- Each import keeps a snapshot (last 60 report dates); Print report saves the printed list per week limit
- Expiry Filter tab stays lot-level: it lists every lot in the week range, whatever the item's other lots
- Terms: `GLOSSARY.md`

## Known patterns / gotchas
- GitHub Actions only triggers on path changes in `src/**`, `src-tauri/src/**`,
  `Cargo.toml/Lock`, `tauri.conf.json`, `package*.json`, `vite.config.js`
- Binary merge conflicts (`release/*.exe`, `release/*.msi`) happen when merging
  main into feature branch; resolve with `git checkout --ours` (keep branch version)
- `[skip ci]` anywhere in a squash-merge commit body will suppress the build trigger

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues (`neirud926-prog/Small-lable-printing`). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five triage labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` and `docs/adr/` at repo root). See `docs/agents/domain.md`.

### Development workflow

Always work in `poteto-mode` and run the `no-comments` skill after developing new features or fixes.
