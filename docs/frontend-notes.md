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
  whole.
- Filters and sorting (built), also on the phone (`mobile/src/inventory/filters.ts`). Place is
  always visible under the search bar. Sort, expiry and category are in a sheet that covers most
  of the screen (`mobile/src/components/FilterSheet.tsx`), and every tap applies at once.
  - Choices in one group widen the list, groups narrow each other: (fridge or freezer) and dairy.
  - Expiry uses the same rule as the labels above, so the two always agree. The API's
    `expires_by` can't tell "Expired" from "Use it soon".
  - Only categories in the kitchen are offered. Their counts follow the search and the other
    filters.
  - Filters stay on across tabs and are forgotten when the app restarts, so old ones don't make
    food look missing. The ones that are on show above the list, next to "4 of 23 items".
  - `npm run check:filters` checks the rules, also in CI.
- Category (built): picked by the server, and can be changed on the edit form. Renaming an item
  makes the server pick again, which replaces the user's choice unless a category is picked in the
  same edit. Remembering that it was the user's would need a new column.
  The category is also the last fallback of the diet checks (see "Dietary preferences"), and the
  form says so.
- Grid layout (planned, frontend only).

## Recipe page

- "May contain" disclaimer: when a recipe uses an item whose label lists one of the
  user's allergens as a trace (`may_contain` from `app.services.dietary_rules`), show a
  small note such as "Butter may contain nuts, check the label". Traces never hide a
  recipe or count as the allergen itself.

## Settings and themes

- **Theme, accent color and units belong to the account** (`GET` and `PATCH /me/settings`). No
  saved row means the defaults: Dark, green, US. `PATCH` only carries what changed, so two phones
  changing different settings don't undo each other.
- **A change shows at once and is sent afterwards** (`mobile/src/settings/store.ts`). A copy on
  the phone lets the app start in the right colors. A change that couldn't be sent is kept and
  retried when the app starts or comes back to the foreground, and never goes to another account.
- Signed-out screens keep the last theme used on that phone.
- The database stores names ("midnight", "pink"). The colors are in
  `mobile/src/theme/palettes.ts`, so changing a shade needs no backend change. A new name does:
  deploy the backend first, because the API rejects names it doesn't know. An older app that
  gets a new name uses the default.

| Color | Rule |
|---|---|
| `accentFill` | The vibrant color, for buttons, always with black text |
| `accent` | For text, icons and outlines. Darker in Light and sometimes lighter in the dark themes, because yellow text on white can't be read |
| Expired, use soon | Always red and orange, whatever the accent |

Text has at least 4.5:1 contrast (WCAG AA) in every theme and accent. `npm run check:contrast`
checks all combinations, also in CI. The camera screen is always black.

Not built yet: **Reset password** needs our own email sender (a domain), and **Delete account**
needs the server to remove the Supabase login too. Both say they aren't available.

## Dietary preferences

Settings → Dietary Preferences (`/dietary-preferences`). **They only affect recipe
suggestions**, never what can be added, scanned, edited or used up.

| Input | How it's used |
|---|---|
| Diet and allergy buttons | Strict: checked in code |
| Preferences, dislikes (free text, 300 characters each) | Passed to the LLM as wishes, not checked |

Anything hard to define (keto, Mediterranean, whole foods) is free text. The screen says that
allergies typed there aren't checked.

**The strict checks** use word lists with exceptions (`services/food_terms.py`), in three places:
1. Inventory items that conflict don't go into the prompt. Open Food Facts tags count first,
   then the name, then the category.
2. Conflicting staples (butter, flour, pasta) aren't offered to the LLM.
3. Every recipe that comes back is checked: title, description, staples, missing items, steps.

A recipe that fails is replaced with **one** extra LLM call, and the same lists check the
replacement. The LLM is never asked whether a conflict is real, so it can't talk its way past an
allergy. The extra call counts towards the overall daily limit but not the user's, and is skipped
if the first took over 20 seconds. Recipes that couldn't be replaced are counted (`left_out`) and
the Recipes tab says so.

- Limits: a list can't know every food, and says nothing about halal or kosher certification or
  kosher's meat and dairy rule. Carnivore has no list, only item categories.
- Changing the diet or allergies clears the recipes on screen. Changing only free text doesn't.
- The form never opens on a failed load: saving replaces the whole profile, so an empty form
  would wipe the user's allergies.

## Using up food

Inventory has to go down as well as up.

**Manual (built, on the edit form at `/add-item?id=`).** "Used some" subtracts an
amount from the quantity (`PATCH /items/{id}`, saved together with any other edits on
the form); "Used it all", "Threw it away" and "Delete" remove the item
(`DELETE /items/{id}`), as does using the whole quantity. No backend change needed.

**From a recipe (built).** "Cooked this" on the recipe screen opens a sheet with the amounts
filled in (`mobile/src/components/CookedSheet.tsx`). The user can change or clear each one.
Never subtract silently: some amounts are the AI's estimates.
- The sheet slides up from the bottom, with an ✕ (cancel) and a ✓ (confirm).
- **It's blocked when the kitchen doesn't cover the recipe.** The button turns into a greyed-out
  red "Needs More Ingredients". The recipe screen checks when it opens, and the sheet checks
  again, because the recipe may be hours old:

  | On hand | Result |
  |---|---|
  | 98% or more of what's needed | Fine |
  | 75% to 98% | Allowed, uses all of it; the shortage is shown in orange |
  | Under 75%, or none left | Blocked, shown in red |
  | Units that don't convert ("1 cup" of spinach kept in bags) | Allowed. The AI's estimate from when the recipe was written is filled in and marked "≈" |

- Anything under "You need" blocks it too, so every "Need 1–3 Items" recipe is blocked. After
  shopping, add the food and ask for new recipes.
- `POST /items/availability` does the check with `services/units.py`, not the LLM. It's a rule
  of the app: `/items/consume` never sees the recipe, and only refuses more than is on hand.
- It looks at the items the recipe picked. The same food added again is a new item and doesn't
  count (see "Several batches" below).
- If an item's unit was changed and doesn't convert, the amount is left blank and the user is
  asked.
- Within 2% of what's on hand counts as all of it, so no 0.01 lb is left behind.
- `POST /items/consume` applies everything in one transaction. Each entry carries the item's
  `updated_at`; if the item changed since, the server subtracts nothing (409). This is what
  stops a retry after a timeout from subtracting twice, without a table of request keys.
- After a try with no answer, or once a recipe is cooked, the button asks before opening again.
  That is remembered with the recipes, so only until the app restarts.

Left for later:
- A **Servings cooked** field that scales every amount. It belongs with recipe scaling: an
  amount that was cut to what's on hand can't be scaled correctly without the uncut one.
- Several batches of one food (two milks): use up the one that expires first, then the next.
  For now the amount comes from the item the recipe picked. The endpoint already takes a list
  of items, so only the recipe response and the sheet need to change.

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
