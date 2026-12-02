# The Stock Report replaces Stock Onhand.xlsx as the only stock source

RxStation read `Stock Onhand.xlsx` and kept only the longest-expiry lot of each item, so a short-expiry lot was hidden whenever a longer lot of the same item was also in stock. We now import the HA "INV Stock onhand with lot details" report (NL0 / NL0-S-MAIN), which lists every lot, and drop the xlsx so two stock files can never disagree.

The import is all or nothing: if the title, the Subinventory header, the column row, or any row (Org NL0, Subinventory NL0-S-MAIN, item code, DD/MM/YYYY expiry, numeric quantity) fails its check, nothing is imported and the previous data stays. Skipping bad rows could quietly hide a short-expiry lot. The file is judged by its content, not its extension (`.ps`, `.ps1`, `.csv` and `.txt` are accepted).

## Considered options

- **Keep the xlsx and add the report as a second source**: rejected; the report covers everything the xlsx has, and two sources would drift.
- **Skip invalid rows and import the rest**: rejected; a dropped row is a lot nobody sees expiring.
