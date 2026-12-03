# Smart categories: decisions

**Status:** approved and built, 2026-12-03. Covers layers 1 and 2 of the plan. Layer 3 (asking at add time) and a larger keyword list come later.

## The problem

`getCategory` only recognises a word that exactly matches one of about 980 keywords. An English plural ("apples") is the only variation it accepts. A typo ("potate"), a brand ("Fairy") or a word missing from the list lands in **Other**. Other has no shop, so in By shop the item ends up under **Any shop**. Once there, nothing can move it.

## Layer 1: fix it once, remembered for the household

### Screens

| File | What it shows |
| --- | --- |
| `01b-more-on-every-row.html` | **Variant B (chosen by the owner, 2026-12-03).** A quiet ⋮ button on every row opens the sheet. Items in Other show the dashed **Choose** button instead, and the group explains why. A real button works the same way with touch, mouse, keyboard and screen readers, with no hidden gesture to learn. |
| `01a-choose-in-other.html` | Variant A (not chosen). Choose on Other only; every other item would open the sheet with a long-press, which people can't discover and needs a separate accessible path. |
| `02-move-sheet.html` | The sheet: "Where does **Fairy** go?" with a two-column grid of the 11 categories. Each one shows the shop it leads to, so the category is also the choice of shop. The current category is highlighted. A tick for "Remember for the household" is on by default. |
| `03-after-move.html` | Fairy is now under Household. A toast says "Fairy now goes to Household" and offers **Undo**. |
| `04-any-shop-tab.html` | The same Choose buttons on the **Any shop** tab in By shop, which is where you noticed the problem. |

### Behaviour

- **One tap does the move.** Tapping a category closes the sheet, updates the item, and saves the rule when "Remember" is ticked. There is no Save button.
- **Moving an item updates its stored `category`.** The existing grocery rule already allows this, so no item-rule change is needed.
- **With Remember on**, the household learns `name → category`. Next time anyone in the household adds that name, it goes straight to that category, and so to that category's shop.
- **With Remember off**, only this item moves. This is for one-offs, such as "candles" that are a gift this time.
- **Undo** puts the old category back and removes the learned rule if this move created it. The toast reuses the existing "Added to {shop}" toast style and lasts 4 seconds.
- **The ⋮ button** is 44×44px. It's labelled "Move {item} to another category" and sits outside the checkbox label, so tapping it never ticks the item. In Other, Choose takes its place.
- **Changing your mind later:** moving the item again overwrites the rule. A screen to list and delete learned words is left for later. It isn't needed for a first version, because a wrong rule is fixed the same way it was made.

### What counts as "the same item"

The learned key is the item name after the same cleaning `getCategory` uses: `sanitizeInput`, trim, lowercase, accents removed, spaces collapsed. So "Fairy", "fairy " and "FAIRY" share one rule.

Learned names also work as **phrases inside a longer name**, like keywords do: learning "fairy" also files "Fairy limone". Learned names are checked **before** the built-in list, so the household's own choice always wins (learning "latte" as drinks overrides dairy).

### Data

`households/{hid}/configuration/itemCategories` = `{ map: { "<cleaned name>": "<category key>" } }`

- This is one document, the same pattern as `shopAssignments`. One `onSnapshot` gives the whole household's vocabulary, which the matcher needs in memory anyway.
- Writes use `setDoc(…, { map: { [name]: category } }, { merge: true })`, and Undo uses `deleteField()`. Two people saving different words at the same moment do not overwrite each other.
- **Size:** 1,000 entries of about 40 bytes is around 40 KB, far below Firestore's 1 MB document limit. Rules cap the map at 600 entries: even at Firestore's 1,500-byte maximum field name, 600 names stay under the 1 MiB document limit (security review, 2026-12-03).
- **Rules** (in the existing `configuration/{doc}` block):
  - `doc == 'itemCategories' && isMember(hid)`
  - `keys().hasOnly(['map'])`
  - `map is map`, `map.size() <= 600`
  - `map.values().hasOnly([11 category keys])`
  - No delete.
  - Each change comes with tests in `tests/rules/`.
- **Limit the client enforces, not the rules:** keys are at most 60 characters (the item-name limit). Rules can't loop over map keys to check their length.
- **Tier:** T2 (new rule and data access), so `security-reviewer` and `code-reviewer` are both required.

**Alternative rejected:** one document per learned word (`itemCategories/{name}`). Rules could check each entry more strictly, but a name containing `/` can't be a document id, every read becomes a collection query, and it breaks the pattern `shopAssignments` set.

## Layer 2: typo tolerance

There's no new UI. Better matching means fewer items need layer 1.

### Order of matching (first hit wins)

1. **The household's learned names** (layer 1), as whole-word phrases.
2. **Built-in keywords, exact.** This is today's behaviour, unchanged.
3. **Italian plural forms, generated:**
   - a final `-o` matches `-i`, `-a` matches `-e`, `-e` matches `-i`;
   - `-ca`/`-ga` match only `-che`/`-ghe`, and `-co`/`-go` match `-chi`/`-ghi` or `-ci`/`-gi`.
   - Example: "pomodoro" also catches "pomodori", "albicocca" catches "albicocche".
   - The hand-written Italian plurals can then be removed from the list later, without changing behaviour.
4. **Close spelling (Damerau–Levenshtein):**
   - a word of 5–7 letters may be off by **1** edit; a word of 8 or more letters by **2**;
   - words under 5 letters never fuzzy-match;
   - an edit is one letter added, removed, changed, or two neighbours swapped.
5. Otherwise **Other**, as today. The item then shows the Choose button.

### Safety rules

- **An exact match always beats a fuzzy one.** "pesca" (peach) and "pesce" (fish) are both keywords, so they always file correctly.
- **No guessing on a tie:** if a misspelt word is equally close to keywords in two different categories, the result is Other, not a coin flip.
- Fuzzy matching runs **only when no exact keyword matched anywhere in the name**. So "pesto" can never be pulled toward another category when the name also contains an exact word.

### Measured on today's keyword list

Measured with a throwaway script over the 740 single-word keywords:

| Typo | Result |
| --- | --- |
| potate | vegetables (potato, patate) |
| bananna | fruits |
| tomatoe | vegetables |
| brocoli | vegetables |
| mozarella | dairy |
| parmiggiano | dairy |
| yougurt | dairy |
| spagheti | pantry |
| zuchine | vegetables |
| carrote | vegetables |
| latet | dairy (latte) |
| detersvo | household |
| pesc | other (too short) |

Only **11 pairs** of keywords in different categories are close enough to be confused. All of them are themselves keywords, so exact matching settles them. A typo that lands between them is equally close to both and goes to Other:

> mango/manzo · lampone/zampone · pesca/pesce · pesca/pesci · pesche/pesce · peperone/pepperoni · peperoni/pepperoni · stracchino/tacchino · pollo/polpo · trota/torta · wafer/water

The build ticket turns this table into unit tests, including every pair above.

### Cost

- Comparing one item name with about 1,000 keywords takes well under a millisecond.
- It runs only on add and rename, not on every render.
- The current code already caches the keyword words.

## Questions for the owner

1. ~~Variant A or B?~~ **B**, decided 2026-12-03.
2. ~~Remember ticked by default?~~ **Yes**, built as proposed.
3. ~~Move items already on the list?~~ **Yes, unticked ones with the same name**, and only when Remember is on. Undo puts all of them back.

## Changes from the old behaviour

Earlier unit tests asserted that typos stay in Other. They now expect the close-spelling result: "appel" goes to fruits, "gorgonzolla" and "mozarella" to dairy, "zuchini" to vegetables, and "d'oliva" to pantry. "more" (alone) now files as fruits, because it is the Italian plural of "mora" (blackberry).
