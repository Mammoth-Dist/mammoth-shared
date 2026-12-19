# Column headers (kit 1.0.47, Dec 18)

Every table header in every app follows these four rules (Jared, Dec 18).

1. **One line.** A label is `white-space: nowrap`, with its sort arrow and its filter icon on the same line, the same
   gap (`.25rem`) everywhere. In a column of figures (right-aligned) the icon and arrow go **before** the label, so the
   label stays flush right over the figures; in a left-aligned column they go **after** it.
2. **Centred.** Every header cell is vertically centred in the header row (`align-items: center`), never top or bottom.
   Where a label truly has to wrap (a narrow column at a narrow width: mark the cell `data-wrap`), the icon and arrow
   stay on its first line (`align-self: flex-start`).
3. **Short words.** Shorten a label until it fits its column: one abbreviation per table (say "Pts" or "Points", not
   both), "Stock out" not "Out of stock count". Do not widen a column for a header.
4. **No sideways scroll.** If one-line headers make a table too wide at some width, drop a column with `m-fit`
   (`data-fit`), never `overflow-x`.

Where it lives
- `tables.js` (the dressed `.tbl > .tr.th > .c[data-mt]` cells): nowrap flex, icon and arrow ordered for `.c.n`, the
  "N of M" count inline after the label (no longer on its own line), `data-wrap` opts in to wrapping.
- `colmenu.js` `headCell({ ..., end: true })`: the same for the Settings tables (`.m-grid`).
- `kit.css` "Column headers": `.m-grid th` is vertically centred; the people list (`.m-people`) wraps "Sales Ops" and
  keeps its icon on line one.
- An app's own header cell (ecomm `GridHeader`, spiff's `.colhead`, build's `.th .c`) copies the same four rules in its
  own CSS. A grid header row needs `align-items: center` on the row (`.tr.th`).

Check: `audits/colhead/audit-headers.js` lists, for any page, a header icon above its label, a label wrapped while its
neighbours are not, content off the row's middle, and a label or icon running past its column.

Settings tab strip (Dec 18)
- An app's Settings tab row (`nav.m-set > .m-set__groups`: People, Products, Customers, Rules, Email, Data, Activity)
  wraps onto a second line instead of scrolling sideways (`flex-wrap: wrap; overflow: visible` in kit.css). An app's own
  copy of that row (ecomm `.ecomm-set`, leads `.leads-set`, core `.core-set`) must not set `overflow-x`; core's rule at
  `style.css` `.core-set .m-set__groups` still does until core takes the kit.
