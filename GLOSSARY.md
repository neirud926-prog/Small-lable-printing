# RxStation

Pharmacy workstation app: prints small dispensing labels and shows what is in the Main Store, including stock that will expire soon.

## Stock and expiry

**Stock Report**:
The "HA: INV Stock onhand with lot details" export for Org NL0, Subinventory NL0-S-MAIN, listing every **Lot** in the Main Store.
_Avoid_: onhand file, Stock Onhand.xlsx, ps1 file

**Report Date**:
The date and time the **Stock Report** was run, from its second line.
_Avoid_: G1 date, source date

**Lot**:
One batch of one item in the **Stock Report**, with its own expiry date and quantity. An item can have several Lots.
_Avoid_: batch (on the Stock Report), row

**Weeks to Expiry**:
Days from today to a **Lot**'s expiry date, divided by 7. Negative when the Lot has expired.

**Short Expiry**:
A **Lot** with fewer than 30 **Weeks to Expiry**, expired Lots included. Shown in red.

**Near Expiry**:
A **Lot** with at least 30 but fewer than 40 **Weeks to Expiry**. Shown in orange.

**Item Expiry Status**:
An item's status from its longest-expiry **Lot**: **Short Expiry**, **Near Expiry**, or neither. An item is short only when every one of its Lots is.

**Expiry List**:
The items whose **Item Expiry Status** is under 30 weeks (or under 40), as shown on the **Dashboard** card and printed as the Short Expiry Report.

**Printed List**:
The last **Expiry List** printed for each week limit, kept to compare the next one against.

**Removed Item**:
An item on an earlier **Expiry List** (a **Printed List** or an earlier **Stock Report**'s) that is not on the current one: either no longer in stock, or now holding a **Lot** past the limit.
_Avoid_: dropped, cleared

## Screens

**Dashboard**:
The start page. It holds the **Expiry List** card, the **Expiry Filter** and the **Item Enquiry**.
_Avoid_: home, Drug Enquiry page

**Expiry Filter**:
A table of **Lots** whose **Weeks to Expiry** fall in a range the user sets.

**Item Enquiry**:
Search by item code or name, showing location, stock expiry and expiry after opening.
_Avoid_: Drug Enquiry

## Data

**Data File**:
The shared JSON file storing RxStation's pharmacy records, settings, and cached imports across workstations.
_Avoid_: local DB, backup file

**Data Source**:
An external pharmacy file or folder (such as PHQ, Item Location, **Mobile Shelf**, GTIN Database, **Stock Report**, or **Main Store Locator**) imported into the **Data File**.
_Avoid_: feed, input sheet

**Mobile Shelf**:
The bin assignment table for EV54 refill stock on the pharmacy's mobile shelves and wooden cabinets.
_Avoid_: MS sheet, cabinet list

**Main Store Locator**:
The daily Main Store shelf position of each item from the HA store-location export, shown without its `MAIN.` prefix.
_Avoid_: warehouse bin, NLT stock text
