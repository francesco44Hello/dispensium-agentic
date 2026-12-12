# Shopping list: less clutter above the list

Status: approved and built (round 3). Glass add bar shaped like the bottom nav, ticked items in "In the basket" with Clear, By category / By shop inside Customize, shop tabs stay. Basket rows have no ⋮: a ticked item is already bought.

## Problem
With shops set up, the first item starts almost halfway down the phone screen. Above it sit: the "What's missing?" title, Customize, the add box, the By category / By shop switch, and the shop tabs.

## Options
- **A. Switch moves into Customize.** Smallest change; saves one row. Switching between category and shop view costs two taps more, which is fine if people set it once and leave it.
- **B. One picker.** A single pill ("Conad 9 ▾") opens a menu: everything by category, all shops in route order, or one shop. Saves almost two rows. Changing shop is two taps instead of one, and you can't see the other shops' counts without opening it.
- **C. Two rows, no title.** Customize joins the add row; "Categories" becomes the first shop tab, so the switch disappears. Keeps shop switching at one tap. Loses the "What's missing?" title.
- **D. Add box at the bottom.** The add box sits above the bottom nav like a chat composer; "Categories" is the first tab. The list starts highest. "Grocery completed" moves to the end of the list, and the keyboard opens at the bottom, where thumbs already are.

Options can be combined (for example C's "Categories" tab with D's bottom add box).

## Open questions for the build
- What "All" means once "Categories" is a tab (C, D): today "All" shows every shop stacked in route order. Keep it as its own tab, or drop it.
- Where the toast ("Moved to…", "Added to…") sits in D, so it does not cover the add box.

## Round 2 (owner feedback on D)
The add box goes to the bottom, nearer the thumb; the white box behind it in D looked bad. "Grocery completed" is replaced by a way to clear ticked items.

Bar looks:
1. **Fade**: no box; the list fades into the page colour (secondary) behind the add row.
2. **Tray**: a navy tray that matches the bottom nav.
3. **Glass**: a see-through lavender pill with a blur behind it.

Ways to clear ticked items (replace "Grocery completed"):
- **Clear pill**: appears above the add row only when something is ticked ("Clear 3 ticked").
- **In the basket**: ticked items move to a group at the end of the list, with Clear. The list keeps only what is still missing.
- **Clear by the title**: a "Clear 3" button next to Customize when something is ticked.

Build notes: clearing is the same action "Grocery completed" does today (removes ticked items for the household), so it needs no new data or rules. Toasts must sit above the add row.

## Round 3
Owner's pick to review: the glass bar (now 68px tall with a 34px radius, like the bottom nav; pill input; round add button) with "In the basket" and Clear at the end of the list. Mockup: 14-glass-basket.html.
