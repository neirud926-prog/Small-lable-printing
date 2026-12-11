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

<!-- impeccable:design-map -->
Name: RxStation · NLTH
Colors: primary: sage-primary #8AA380; neutral: warm-paper #F6F5F2; semantic: status-danger #93372E; primary: sage-action #5B6E52; semantic: status-warning #7B5410
Fonts: Segoe UI Variable (headline, title, body, label); Cascadia Mono (mono)
Type sizes: headline 24px, title 15px, body 14px, label 12px, mono 13px
Spacing: xs 6px, sm 10px, md 14px, lg 20px, xl 28px
Radius: sm 6px, md 10px, lg 14px, pill 99px
North Star: "The Calm Dispensary Bench"
Rules:
- The Earned Accent Rule. Use Sage Action only for the screen's primary commitment, active navigation, and keyboard focus rings; keep inactive chrome in warm neutrals.
- The Readable Tint Rule. Never place saturated mid-tones directly as body text on tinted badges or notices; always pair semantic fills with their high-contrast text token.
- The Tabular Data Rule. All tables, expiry badges, day calculators, and sync progress counters enforce `tabular-nums` so numbers align vertically across rows.
- The Border-First Rule. Separate cards, toolbars, and table rows with crisp 1px warm borders before reaching for shadows.
Elevation:
- XS: 0 1px 2px rgba(60,50,40,.04)
- SM: 0 1px 3px rgba(60,50,40,.06), 0 1px 2px rgba(60,50,40,.04)
- Focus Ring: 0 0 0 3px rgba(91,110,82,.26)
- Modal LG: 0 12px 32px rgba(60,50,40,.14), 0 4px 8px rgba(60,50,40,.06)
Don't:
- Don't add one-sided 4px accent borders (`border-left`) to cards or alerts.
- Don't replace Segoe UI / Cascadia Mono UI chrome with decorative display fonts or alter `Arial` inside physical thermal label previews.
- Don't block the initial render behind network I/O when cached Data File state can open immediately.
Do:
- Do use Lucide stroke icons (`Icon.jsx`) consistently across buttons, nav rail, and status banners.
- Do keep `tabular-nums` on every stock table, date readout, and counter.
- Do use full 1px semantic borders and semantic text tokens for all notices and alerts.
Components (10): Buttons, Cards & Notices, Navigation, Label Preview, Primary Button, Ghost Button, Enquiry Search Input, Workstation Location Chip, Semantic Notice Banner, Rail Navigation Item
Full: .impeccable/design-full.md (read a section when you need its detail)
