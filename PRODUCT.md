# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Hospital pharmacy staff at North Lantau Hospital (NLTH) operating Windows workstations in dispensing, reconstitution, EV54 robot refill, and store stock management roles.

## Product Purpose

RxStation speeds up thermal small-label dispensing, compounded preparation labeling, and Main Store expiry/location lookup from one workstation app backed by shared hospital pharmacy data.

## Positioning

Combines GS1 AI and hospital internal-GTIN barcode decoding, silent Zebra thermal printing, and multi-source Main Store short-expiry tracking in an offline-capable portable desktop app tailored to NLTH workflows.

## Operating Context

- Runs on Windows workstations as a single-file React/Vite UI inside a Tauri 2.x shell (`tauri build --no-bundle`).
- Reads shared pharmacy records from `\\nltpha-nas01\PharmShare\Programme Data\AppData\small-label-data.json` and refreshes external hospital **Data Sources** (PHQ, Item Location, **Mobile Shelf**, EV54 Drugs, Access GTIN DB, **Stock Report**, **Main Store Locator**) in the background.
- Driven heavily by barcode scanner keyboard input (`Enter` flows, `F1`/`F2`/`F3` workflows, quick item-code entry).

## Capabilities and Constraints

- Must launch straight into cached data without blocking on slow or unreachable NAS shares.
- Must preserve physical Zebra thermal label geometry, `Arial` label typography, and existing silent-print behavior across WebView2 and legacy GDI fallback paths.
- Per-computer feature flags control workstation access unless unlocked by an admin PIN (`nlthadmin`); Maintenance and Settings use a separate PIN.
- Domain vocabulary must follow `GLOSSARY.md` (`Stock Report`, `Report Date`, `Lot`, `Weeks to Expiry`, `Short Expiry`, `Near Expiry`, `Expiry List`, `Dashboard`, `Item Enquiry`, `Expiry Filter`, `Data File`, `Data Source`, `Mobile Shelf`, `Main Store Locator`).

## Brand Commitments

- **Name:** `RxStation · NLTH`
- **Asset:** NLTH logo (`src/assets/logo-nlth.jpg`) in the persistent navigation rail.
- **Voice:** Clear, restrained clinical utility; concise Hong Kong pharmacy English labels and error messages that state the cause and next action.

## Evidence on Hand

- Sample stock and item datasets in repo root (`Small Label Printing.xlsx`, `ItemLocationXls.xls`, `HA__INV_Stock_onhand_with_lot__021226.ps`) and bundled fallback seed (`src/assets/small-label-backup.json`).
- No fabricated metrics, testimonials, or clinical certifications; UAT test cases live in `doc/UAT.md`.

## Product Principles

- Never block urgent dispensing or lookup behind network timeouts.
- Refuse invalid Stock Reports whole rather than silently dropping a short-expiry lot.
- Keep physical printed output predictable across workstation updates.
- Make location, expiry risk, and data freshness scannable at a glance.

## Accessibility & Inclusion

- Target WCAG AA text contrast (≥4.5:1) across primary actions, tabs, tables, and semantic status notices.
- Maintain visible keyboard focus indicators and keyboard-first scanner input paths.
