# Frontend notes

Product decisions for the Expo app, recorded before the app exists so the backend can
support them. Not a spec: details can change when the screens are built.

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

- Search bar, separate from the sort/filter control: `GET /api/v1/items?q=…`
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

Planned; not built yet. Inventory has to go down as well as up.

**Manual (build with "edit and delete an item", frontend task 3).** From an item:
"Used some" (lower the quantity), "Used it all" and "Threw it away" (remove it).
Uses the existing `PATCH /items/{id}` (quantity) and `DELETE /items/{id}`; a quantity
that reaches 0 removes the item. No backend change needed for this part.

**From a recipe (build right after LLM recipe suggestions, MVP item 6).** A "Cooked this"
button with a servings picker works out how much of each inventory item the recipe used
for x servings, then shows a **confirmation sheet** listing each proposed deduction,
which the user can edit before applying. Never subtract silently.
- The recipe response must reference inventory items by `id` with an amount per serving
  in the item's own unit, so plan for this when designing the recipe schema.
- Units won't always match ("200 g" of spinach vs. "1 bag"); when they don't, the sheet
  asks the user instead of guessing.
- Needs a new batch endpoint (e.g. `POST /items/consume`) that applies every deduction in
  one transaction, so a half-applied recipe can't happen.

**Later idea (post-MVP, needs a schema change):** record *why* food left the inventory
(eaten vs. thrown away) as events, to show "food saved vs. wasted" stats.

## Adding items (far future)

A single "+" button offering: barcode scan, search, photo, receipt scan.

- Barcode: done on the backend (`GET /api/v1/products/{barcode}`).
- Add by name (built: `/add-item`): a form with name, location, quantity and an
  optional free-text unit. Planned: as you type, suggest FoodKeeper foods from
  `GET /api/v1/foods?q=` (built: word-prefix search in `app.services.food_search`). The
  picked food's `id` must be sent with the item (planned `foodkeeper_id`), because 99
  FoodKeeper names are shared ("Cheese" has five entries) and re-matching by name picks
  the wrong food for about a quarter of them. Names with no match are still allowed (leftovers, homemade food) but
  get a "we can't estimate this, add a date" hint. FoodKeeper rather than Open Food Facts
  text search: OFF lists packaged branded products (barcode scan covers those), misses
  loose produce and leftovers, and its search rate limit is stricter than barcode reads.
- Units stay free text. Possible extension: a dropdown next to the unit box to fill in
  common metric and imperial units (g, kg, mL, L, oz, lb, cups, pcs). No per-food units:
  there is no nutrient tracking, so amounts only need to make sense to the user.
- Photo and receipt: the LLM vision feature (MVP item 7). `expo-camera` and
  `expo-image-picker` both work in Expo Go.
