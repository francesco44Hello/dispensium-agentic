# List personalization: design decisions

Epic #113, spike #114. Mockups in this folder; start with `index.html` (all screens side by side). Status: **option A approved by the owner (2026-12-01).** Build from screens 01–04. Screen 05 (option B) is kept only as the rejected alternative.

## Screens
| File | What it shows |
|---|---|
| `01-list-by-category.html` | The list with a Customize button (tune icon) beside the title and a **By category / By shop** switch under the input |
| `02-customize-order.html` | Bottom sheet, **Order** tab: every category as a row with a drag handle and up/down arrows, shown mid-drag |
| `03-customize-shops.html` | Bottom sheet, **Shops** tab: add a shop, shop cards with category chips, "Move to" menu, an "Any shop" group |
| `04-list-by-shop.html` | The list grouped under shop banners, categories in the user's order inside each shop |
| `05-option-b-profile.html` | Alternative: a "Shopping list" section in Profile that opens the same editors |

## Recommendation: option A (customize from the list)
- The settings change how the list looks, so they live where the list is: one tap from the list, and you see the result as soon as you close the sheet.
- One sheet with two tabs (Order, Shops) keeps it to one new entry point instead of two buttons.
- Option B (Profile) keeps the list screen cleaner, but puts it three taps away. It also places shops, which the household shares, inside a personal page.

## Principle: one shared list, personal views
The list and the facts about it are shared by the household: the items, the shops, and which category is bought at which shop. How each person *looks* at the list is personal: the category order and whether to group by shop. Customizing never changes what someone else sees. Example: mum groups by shop (Conad, Casa del Detersivo); her son keeps **By category** with his own order, on the same list.

## Behaviour
**Category order (personal)**
- Each person has their own order. It follows them to every device. Stored on `users/{uid}` (`categoryOrder: string[]`), so it needs no rules change.
- Reorder by dragging the handle, or with the up/down arrows. The arrows work for accessibility and one-handed use; drag is the fast path. Drag uses pointer events, so no new dependency.
- Changes save as you go. **Reset to default** restores the standard order (`constants/categories.ts`, with `other` last).
- With no saved order, the list uses the default order. That replaces today's "order things were first added".

**Shops (shared with the household)**
- Stored under `households/{hid}/shops`. Any member can add, rename or delete a shop.
- Each category belongs to at most one shop. Tapping a chip opens "Move <category> to", with the shops and **Any shop**.
- Deleting a shop moves its categories back to Any shop. Items are never deleted.

**By shop view (personal)**
- The switch appears only once the household has at least one shop.
- The choice is per person, remembered on `users/{uid}` (`listView: 'category' | 'shop'`). Default is **By category**, so nobody gets shop grouping until they pick it.
- Each shop is a navy banner with its item count. Shops appear in the order they were created, and **Any shop** comes last. Shops with no items are hidden.
- Inside a shop, categories follow *your* order. Two people can see the same shops with different category orders.

## New components (CSS in `list-personalization.css`, one block per future module)
`ViewToggle` (segmented switch), `CustomizeSheet` (bottom sheet + tabs), `CategoryOrderList` (order rows), `ShopCard` + `MoveMenu` (shops tab), `ShopSection` (by-shop banners). The existing grocery, input and category styles are reused unchanged.

## Open questions for the owner
1. ~~Option A or B?~~ **Decided: A.**
2. ~~Is the By shop / By category choice remembered?~~ **Decided: yes, per person, default By category.**
3. ~~Who can edit shops?~~ **Decided: any member, like the list itself.**
4. ~~Shops per person or per household?~~ **Decided: per household; order and view per person.**

## Later (not in #115/#116)
- **"My shops" filter:** each person ticks the shops they go to; By shop then shows only those plus Any shop. A lighter take on "mum goes to Conad".
