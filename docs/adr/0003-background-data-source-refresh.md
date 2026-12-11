# Startup renders the cached Data File immediately and refreshes Data Sources in the background

RxStation blocked the startup screen on sequential reads across every configured **Data Source**, freezing the UI whenever a NAS share (`pmhpha-nas01` or `nltpha-nas01`) stalled or a large multi-sheet workbook or Access database took seconds to parse. RxStation now opens straight into the UI as soon as the **Data File** (`\\nltpha-nas01\PharmShare\Programme Data\AppData\small-label-data.json`) is read, then refreshes all **Data Sources** in parallel off the UI thread with a 15-second per-source timeout, skipping unchanged payloads and flushing once at the end.

## Considered Options

- **Keep blocking startup with timeouts**: still delays every launch by the slowest healthy **Data Source** and forces staff to wait before scanning labels.
- **Disable startup refresh**: avoids launch delay, but leaves **Stock Report**, **Mobile Shelf**, and **Main Store Locator** stale until someone clicks refresh manually.

## Consequences

- For the first 1–3 seconds after launch, screens display the cached state from the **Data File** and update live as each **Data Source** finishes.
- A non-blocking status pill in the top bar shows background refresh progress or any timed-out/unreachable source with one-click retry.
