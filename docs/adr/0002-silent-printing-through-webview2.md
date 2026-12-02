# Small labels print silently through a hidden WebView2 window

Printing the small label ran a PowerShell `System.Drawing` script, which opened a console window on every print, and fell back to Edge in kiosk mode, which switched the Windows default printer. The small label now prints the same HTML as the on-screen preview through WebView2's silent print in a hidden window, naming the printer directly, as Tiny 2D Code Print does (`src-tauri/src/printing.rs` there, proven on the pharmacy's printer since its v0.2.1). No console window opens and the default printer is never changed.

## Consequences

- The printed label is the preview, not a GDI drawing, so spacing can differ slightly from labels printed before.
- The PowerShell method stays selectable in Settings for one release as a fallback, then is removed.
- Reconstitution / ABX, Prepack / Extemp and the EV54 GTIN label still print through PowerShell until each is test-printed on the new path; their PowerShell runs with no console window meanwhile.
