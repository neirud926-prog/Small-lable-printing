---
name: "RxStation · NLTH"
description: "Calming clinical utility for hospital pharmacy dispensing, thermal label printing, and Main Store expiry lookup."
colors:
  sage-50: "#F1F5F0"
  sage-100: "#E2EADF"
  sage-200: "#CBD8C5"
  sage-primary: "#8AA380"
  sage-action: "#5B6E52"
  sage-deep: "#4E5B47"
  warm-paper: "#F6F5F2"
  warm-surface: "#FFFFFF"
  warm-surface-alt: "#FAF9F6"
  warm-surface-recessed: "#F2F0EB"
  warm-border: "#DDD9D0"
  warm-border-soft: "#EAE7E0"
  ink-primary: "#2E2B26"
  ink-muted: "#5E5A50"
  ink-subtle: "#6B665B"
  status-success: "#2F6448"
  status-success-bg: "#E4EFE7"
  status-warning: "#7B5410"
  status-warning-bg: "#F6ECD3"
  status-danger: "#93372E"
  status-danger-bg: "#F4DDD9"
  status-info: "#3D5B78"
  status-info-bg: "#E1E8F0"
typography:
  headline:
    fontFamily: "'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  title:
    fontFamily: "'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "0em"
  body:
    fontFamily: "'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0.04em"
  mono:
    fontFamily: "'Cascadia Mono', Consolas, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0em"
rounded:
  sm: "6px"
  md: "10px"
  lg: "14px"
  pill: "99px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "14px"
  lg: "20px"
  xl: "28px"
components:
  button-primary:
    backgroundColor: "{colors.sage-action}"
    textColor: "{colors.warm-surface}"
    rounded: "{rounded.md}"
    padding: "9px 18px"
  button-primary-hover:
    backgroundColor: "{colors.sage-deep}"
    textColor: "{colors.warm-surface}"
  button-ghost:
    backgroundColor: "{colors.warm-surface}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.md}"
    padding: "9px 18px"
  input-field:
    backgroundColor: "{colors.warm-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
  chip-location:
    backgroundColor: "{colors.sage-50}"
    textColor: "{colors.sage-deep}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
  card-surface:
    backgroundColor: "{colors.warm-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.lg}"
    padding: "18px 20px"
---

# Design System: RxStation · NLTH

## Overview

**Creative North Star: "The Calm Dispensary Bench"**

RxStation is an Operate-mode hospital pharmacy workstation where accuracy and speed outrank visual drama. Warm linen surfaces reduce harsh screen glare during full shifts, muted sage marks active focus and primary commitments, and desaturated status tones distinguish short-expiry lots and network sync warnings without visual noise.

Every surface stays disciplined and scanner-first so staff can look up an item code, read its Main Store expiry risk, and print thermal labels without scanning past decorative chrome.

**Key Characteristics:**
- Warm linen background with crisp white work cards and low-contrast neutral hairlines
- Desaturated Pale Pharmacy Sage reserved for active navigation, focus rings, and primary actions
- Monospace tabular numerals for item codes, lot numbers, dates, and remaining weeks
- Full-perimeter semantic status banners and pills instead of side-border bars

## Colors

A restrained warm-neutral canvas paired with Pale Pharmacy Sage and AA-checked semantic status pairs.

### Primary
- **Sage Action** (`sage-action`): Primary buttons, focus ring borders, and active inline highlight accents where white text requires high contrast.
- **Sage Primary** (`sage-primary`): Soft brand accent in selection fills and subtle tinted highlights.
- **Sage Deep** (`sage-deep`): Primary button hover, active rail item text, active tab text, and active location chip labels.
- **Sage 50 / 100 / 200** (`sage-50`, `sage-100`, `sage-200`): Active navigation background wash, text selection highlight, and chip borders.

### Neutral
- **Warm Paper** (`warm-paper`): App canvas behind cards and navigation chrome.
- **Warm Surface** (`warm-surface`): Cards, left navigation rail, top bar, inputs, and thermal label preview frame.
- **Warm Surface Alt / Recessed** (`warm-surface-alt`, `warm-surface-recessed`): Table headers, search field rest state, and tab track wells.
- **Warm Border / Soft** (`warm-border`, `warm-border-soft`): 1px structural boundaries and table row dividers.
- **Ink Primary / Muted / Subtle** (`ink-primary`, `ink-muted`, `ink-subtle`): Three-step warm charcoal hierarchy ensuring ≥4.5:1 readability on linen and white.

### Semantic
- **Success** (`status-success`, `status-success-bg`): Printed confirmation, Mobile Shelf bin chips, and completed background sync state.
- **Warning** (`status-warning`, `status-warning-bg`): Near-expiry lots (30–40 weeks), Main Store locator chips, stale Stock Report warnings, and background sync issues.
- **Danger** (`status-danger`, `status-danger-bg`): Short-expiry lots (<30 weeks or expired), validation errors, and developer-unlock warnings.
- **Info** (`status-info`, `status-info-bg`): OP label badges, background sync in-progress pills, and Data File active status notices.

### Named Rules
**The Earned Accent Rule.** Use Sage Action only for the screen's primary commitment, active navigation, and keyboard focus rings; keep inactive chrome in warm neutrals.
**The Readable Tint Rule.** Never place saturated mid-tones directly as body text on tinted badges or notices; always pair semantic fills with their high-contrast text token.

## Typography

**Display Font:** Segoe UI Variable (with Segoe UI, system-ui, sans-serif fallback)
**Body Font:** Segoe UI Variable (with Segoe UI, system-ui, sans-serif fallback)
**Label/Mono Font:** Cascadia Mono (with Consolas, ui-monospace, monospace fallback)

**Character:** Familiar native Windows sans-serif clarity paired with crisp monospace alignment for item codes, dates, quantities, and network UNC paths.

### Hierarchy
- **Headline** (700, 24px, 1.25, -0.015em): Page titles inside the view header.
- **Title** (600, 15px, 1.35): Card section headings and table detail headers.
- **Body** (400, 14px, 1.5): Standard prose, settings explanations, and table rows.
- **Label** (600, 12px, uppercase, 0.04em–0.05em): Form labels and table column headers.
- **Mono** (600, 13px, tabular-nums): Item codes, lot strings, DDMMMYYYY expiry dates, weeks remaining, and file paths.

### Named Rules
**The Tabular Data Rule.** All tables, expiry badges, day calculators, and sync progress counters enforce `tabular-nums` so numbers align vertically across rows.

## Layout

A persistent two-column desktop grid pairs a fixed 240px left rail (`--rail-w`) with a flexible main column (`minmax(0, 1fr)`). A sticky 52px top bar (`--topbar-h`) holds breadcrumb context, global drug search, background sync state, and active pharmacy location. Page content sits inside a centered 1200px (`--content-max`) work area with 22px top padding and 28px horizontal padding.

## Elevation & Depth

Surfaces rely primarily on 1px warm borders and tonal contrast between Warm Paper and Warm Surface, reinforced by low-opacity warm shadows (`rgba(60, 50, 40, ...)`). Modals lift with a deeper warm drop shadow over a 45% dark backdrop.

### Shadow Vocabulary
- **XS** (`box-shadow: 0 1px 2px rgba(60,50,40,.04)`): Active segmented tab button inside its recessed track.
- **SM** (`box-shadow: 0 1px 3px rgba(60,50,40,.06), 0 1px 2px rgba(60,50,40,.04)`): Standard work cards (`card` and `ds-card`).
- **Focus Ring** (`box-shadow: 0 0 0 3px rgba(91,110,82,.26)`): Keyboard focus indicator across inputs, buttons, rail items, and tabs.
- **Modal LG** (`box-shadow: 0 12px 32px rgba(60,50,40,.14), 0 4px 8px rgba(60,50,40,.06)`): IP/OP modal, PIN unlock modal, and toast notifications.

### Named Rules
**The Border-First Rule.** Separate cards, toolbars, and table rows with crisp 1px warm borders before reaching for shadows.

## Shapes

Consistent soft rounding balances clinical precision with calm ergonomics: small 6px corners on compact day-calculator inputs and secondary status tags, 10px corners on buttons, segmented tab tracks, text inputs, and notices, 14px corners on work cards and modals, and 99px full pills for workstation location chips, sync pills, and status badges.

## Components

Every interactive control presents clear default, hover, keyboard `:focus-visible`, and disabled states.

### Buttons
- **Shape:** Gently rounded rectangle (10px radius)
- **Primary:** Sage Action (`#5B6E52`) background with white text and `9px 18px` padding (compact `5px 12px` for `btn-sm`)
- **Hover / Focus:** Transitions smoothly to Sage Deep (`#4E5B47`) on hover and shows the 3px sage focus ring on keyboard focus
- **Ghost / Danger / Success:** White surface with 1px Warm Border for secondary actions; semantic Danger or Success fills strictly for destructive or IP confirmation buttons

### Chips & Sync Pill
- **Style:** Full pill (99px radius) with 1px semantic border, tinted background, and 12px semibold label
- **State:** Topbar location chip stays soft sage with a live green dot; Sync Pill cycles between Info (spinning refresh icon + progress), Success (brief synced state), and interactive Warning button (click to retry failed Data Sources)

### Cards & Notices
- **Corner Style:** Rounded panel (14px for cards, 10px for inline notices)
- **Background:** Crisp white for cards; full-bordered semantic tint (`notice-info`, `notice-success`, `notice-warning`, `notice-danger`) for banners and status callouts
- **Border:** Full 1px perimeter border on all four sides (never a one-sided accent bar)
- **Internal Padding:** `18px 20px` on `ds-card`, `10px 14px` on `notice`

### Inputs / Fields
- **Style:** 1.5px Warm Border on Warm Surface (10px radius; 12px radius for the prominent Item Enquiry search bar)
- **Focus:** Border shifts to Sage Action (`#5B6E52`) with a 3px sage focus ring and custom sage text caret

### Navigation
- Persistent 240px left rail with NLTH logo mark, section labels (`Work`, `Data`, `System`), icon-prefixed nav items highlighting active selection in Sage 50 + Sage Deep text, and a single-row footer housing the admin unlock control and workstation identifier.

### Label Preview
- Fixed 248px × 180px white thermal sticker frame (`2px dashed` neutral border, `6px` radius, Arial typography) mirroring the physical 34.4mm × 25mm Zebra label layout faithfully.

## Do's and Don'ts

### Do:
- **Do** use Lucide stroke icons (`Icon.jsx`) consistently across buttons, nav rail, and status banners.
- **Do** keep `tabular-nums` on every stock table, date readout, and counter.
- **Do** use full 1px semantic borders and semantic text tokens for all notices and alerts.

### Don't:
- **Don't** add one-sided 4px accent borders (`border-left`) to cards or alerts.
- **Don't** replace Segoe UI / Cascadia Mono UI chrome with decorative display fonts or alter `Arial` inside physical thermal label previews.
- **Don't** block the initial render behind network I/O when cached Data File state can open immediately.
