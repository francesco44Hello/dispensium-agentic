# Shop navigation: design proposal

Follow-up to #116 (shops and the By shop view). Status: **option B approved by the owner (2026-12-02)**, with the additions below. A and C are kept as alternatives; C (your route) may follow later and would then also order the shop chips.
Open `index.html` to see every option side by side (serve the repo root, see `design/README.md`).

## Problem
In **By shop**, shops follow creation order and every shop is always open. With 20 items at Conad and 5 at
Casa del Detersivo, someone who goes to Casa del Detersivo first has to scroll past all of Conad, and keep scrolling
back, while shopping.

## Options
| File | Option | What it does |
|---|---|---|
| `01-collapse-shops.html` | **A. Fold a shop** | Each shop banner is a button. Tap it to hide that shop's items (not rendered); tap again to show them. The banner keeps the count; open shops show "4 of 5 left". |
| `02-shop-tabs.html` | **B. One shop at a time** | A sideways-scrolling row of shop chips with counts, plus **All**. Picking a shop shows only its items, ending with a "Next: Conad" link. |
| `03-my-shop-order.html`, `04-my-shop-order-sheet.html` | **C. Your route** | Each person orders the shops in the order they visit them ("Your route" in the Shops tab, same arrows and drag as the category order). The list follows that order. |

## First recommendation (superseded): A, plus C
- **A** is the direct answer: fold Conad while you are in Casa del Detersivo, then swap. Small change, nothing hidden
  without a visible banner and count, works for any number of shops.
- **C** removes the scrolling for people whose route is always the same: Casa del Detersivo simply comes first.
  It is personal, like the category order, so mum and son can walk different routes on the same list.
- **B** gives the cleanest in-shop view but is a new mode on top of By shop, hides the other shops completely
  (easy to forget them), and repeats what A + C already solve.

## Decisions for the owner
1. Which option(s): A, B, C, or A + C (recommended)?
2. Folded shops: remembered **per device** (simple, resets nowhere else; recommended, folding is a "right now" choice)
   or **per person on every device** (`users/{uid}`)?
3. Should a shop fold itself once every item in it is ticked? (Recommended: no for now; it can surprise people.)
4. If C: new shops created by someone else join the end of your route.

## Data (if built)
- A: no database change if per device (local storage); per person would add `users/{uid}.collapsedShops: string[]`.
- C: `users/{uid}.shopOrder: string[]` (shop ids), cleaned on read like `categoryOrder`. `users/{uid}` is owner-only,
  so no rules change.

## New styles
`shop-navigation.css`, one block per future CSS Module: shop stack, collapsible banner (ShopSection), ShopTabs (B),
and the sheet subheading (C). Everything else reuses `list-personalization.css` and the app's modules.

## Decision: option B (2026-12-02)
The owner's reasoning: in Casa del Detersivo you do not need to see Conad at all, so showing one shop at a time
fits how the list is used in the shop. Built with these additions (`02-shop-tabs.html`, `02b-shop-tabs-scrolled.png`):
1. Chips: **All**, then each shop with items (creation order), then **Any shop** when it has items. Empty shops have no chip.
2. Chip counts are **items left** (not ticked). A shop with everything ticked shows a check mark instead of a number.
3. The chip row is sticky, so the shop can be changed from anywhere in a long list.
4. The selected chip is remembered **on this device** per household (local storage). First visit: **All**. If the
   remembered shop no longer has a chip, the list falls back to All.
5. Adding an item that belongs to another shop than the one shown: a short "Added to Conad" note, so it does not
   look lost.
6. "Next: Conad · 20 left" at the end of a shop's list moves to the next chip in order (skipping All); hidden on the
   last chip and on All.
No database or rules change. By category and the All chip behave as before.

## Pinned chip row: frosted band (2026-12-02)
Testing on staging showed items scrolling between the pinned chips. Three treatments were mocked scrolled
(`05-sticky-chips.html`, `05-sticky-*.png`): frosted, navy tray, matched gradient. The owner picked **frosted**:
only while the row is pinned, a 70% lilac band with a backdrop blur and rounded bottom corners. The matched gradient was
rejected because iPhone Safari ignores `background-attachment: fixed`, so the band would not match the page there.
