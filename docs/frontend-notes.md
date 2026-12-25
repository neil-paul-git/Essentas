# Frontend notes

Product decisions for the Expo app, some built and some planned. Not a spec: details can
change when the screens are built.

## Expiry labels

The app works these out from the phone's local date and the item's dates. The backend
stores no "expired" flag. `expires_on` is the early end of an estimate and
`expires_on_latest` is the late end; confirmed dates have no late end.

| Label | When | Look |
|---|---|---|
| Expired | Confirmed date before today, or an estimate's late end before today | Red "danger" |
| Use it soon | Expires today or tomorrow, **or** an estimate is between its early and late end | Orange / light red "caution" |
| Fine | Anything else | No warning |

An estimate is a guess, so an item stays "use it soon" while it sits inside the
estimated range, and is only called expired once the whole range has passed.

## Disclaimer

Small print on the inventory page footer and/or in Settings / About: estimates are rough,
food can spoil early (storage, moisture, appliance faults, a bad batch), so inspect food
and use your own judgement before eating it. The app helps people waste less; it
should never push anyone to eat food that has gone off.

## Inventory page

- Search bar (built), separate from the sort/filter control. Filters the loaded list on the
  phone (`mobile/src/inventory/search.ts`): every typed word must start a word of the name,
  product name or brand. `GET /api/v1/items?q=…` is there if lists get too long to load
  whole. Category, place and expiry filters can work the same way.
- Sort/filter control: `sort`, `location`, `expires_by` (combine freely, like a shop's
  product filters). "Use it soon" = `expires_by=<local tomorrow>&sort=expiring`,
  which already includes expired items.
- Grid and list layouts (frontend only).
- Categories: `?category=dairy_eggs`, repeatable for several. Either an option in the
  sort/filter control, or a category mode (icon grid of the 15 values in
  `app.models.item.Category`, tap one to list its items). Users can change an item's
  category with PATCH.

## Recipe page

- "May contain" disclaimer: when a recipe uses an item whose label lists one of the
  user's allergens as a trace (`may_contain` from `app.services.dietary_rules`), show a
  small note such as "Butter may contain nuts, check the label". Traces never hide a
  recipe or count as the allergen itself.

## Using up food

Inventory has to go down as well as up.

**Manual (built, on the edit form at `/add-item?id=`).** "Used some" subtracts an
amount from the quantity (`PATCH /items/{id}`, saved together with any other edits on
the form); "Used it all", "Threw it away" and "Delete" remove the item
(`DELETE /items/{id}`), as does using the whole quantity. No backend change needed.

**From a recipe (build right after LLM recipe suggestions, MVP item 6).** A "Cooked this"
button with a servings picker works out how much of each inventory item the recipe used
for x servings, then shows a **confirmation sheet** listing each proposed deduction,
which the user can edit before applying. Never subtract silently.
- The sheet is small and slides up from the bottom, with an ✕ (cancel) and a ✓ (confirm).
- A **Servings cooked** field on the sheet scales every deduction live. It starts at the
  recipe's servings and takes whole numbers for now.
- When several items are the same food (two milks with different dates), use up the one that
  expires first, then the next.
- The recipe response must reference inventory items by `id` with an amount per serving
  in the item's own unit, so plan for this when designing the recipe schema.
- Units won't always match ("200 g" of spinach vs. "1 bag"); when they don't, the sheet
  asks the user instead of guessing.
- Needs a new batch endpoint (e.g. `POST /items/consume`) that applies every deduction in
  one transaction, so a half-applied recipe can't happen.

**Later idea (post-MVP, needs a schema change):** record *why* food left the inventory
(eaten vs. thrown away) as events, to show "food saved vs. wasted" stats.

## Duplicate items (planned)

Today every add creates a new item, even an exact copy of an existing one. Plan: one shared
"same food" rule in the backend, used in two ways.

**Same food:** same barcode, or same `foodkeeper_id`, or the same name (ignoring case and
plurals). Two brands with different names stay different foods.

| | When | Result |
|---|---|---|
| **Merge** (on add) | Same food, place and expiry, and units that convert | One item, amounts added |
| **Add up** (when reading) | Same food, but different expiry or place | Items stay separate; recipes use the total |

- Example: a can added twice on one day becomes "2 cans". New milk next to older milk stays
  two items, because each needs its own expiry label.
- "Same expiry" means the same dates and the same kind: an estimate never merges with a date
  the user set.
- Different barcodes never merge, even if the names match: the products can differ in
  ingredients and allergens.
- Never merge silently: say "Added to your chickpeas, now 2 cans".
- "2" and "2 cans" don't convert, so they stay separate. A unit picker would make this rarer.

## Storage place warnings (planned)

Moving Milk to the pantry keeps a date the user set, with no warning. Plan:
1. Backend: add `locations` (where FoodKeeper gives a storage time) to `GET /foods`
   results, and a `food` summary (`id, name, subtitle, locations`) to `ItemRead`
   (also gives the edit form's "Matched" chip its subtitle).
2. Mobile: warn (don't block) when the chosen place isn't one of the food's
   `locations`, on the form and in My Food. Word it "usually kept in the fridge": 296 of
   648 foods have fridge but no pantry data, and some (butter) are often kept out.
3. Bug: re-matching a name-matched item after a move prefers foods with a storage time
   in the new place, so "Milk" in the pantry becomes canned evaporated milk (12 months);
   29 foods do this. Items added from a suggestion are safe (they keep their
   `foodkeeper_id`); fix the rest by saving the matched food's id too.

## Adding items

A single "+" button offering: add by name, barcode scan, receipt scan (planned).

- Barcode (built: `/scan`): scans or takes a typed code, looks it up with
  `GET /api/v1/products/{barcode}` and opens the add form with the name filled in. If the
  lookup fails (Open Food Facts is down, or too many new barcodes in a minute), the user
  types the name and the item is saved without the barcode, like one added by hand. It has
  no product details (brand, allergens), and they aren't filled in later.
- Add by name (built: `/add-item`): a form with name, location, quantity, an optional
  free-text unit and an optional expiry date. As you type, it suggests FoodKeeper foods from
  `GET /api/v1/foods?q=` (word-prefix search in `app.services.food_search`). The picked
  food's `id` is sent with the item (`foodkeeper_id`), because 99 FoodKeeper names are
  shared ("Cheese" has five entries) and re-matching by name picks the wrong food for
  about a quarter of them. FoodKeeper rather than Open Food Facts text search: OFF lists
  packaged branded products (barcode scan covers those), misses loose produce and
  leftovers, and its search rate limit is stricter than barcode reads.
- Before saving, the form shows the date the item will get, from
  `GET /api/v1/spoilage/estimate`. It isn't tied to the suggestions: "canned chickpeas" has
  none but gets a date, while some known foods have no time for a place (Nutella: FoodKeeper
  only says "Package use-by date"). Without a date it says to check the package.
- Units stay free text. Possible extension: a dropdown next to the unit box to fill in
  common metric and imperial units (g, kg, mL, L, oz, lb, cups, pcs). No per-food units:
  there is no nutrient tracking, so amounts only need to make sense to the user.
- Photo and receipt: the LLM vision feature (MVP item 7). `expo-camera` and
  `expo-image-picker` both work in Expo Go.
