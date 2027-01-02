# Essentas

Author: Neil Paul<br>
Updated: 12/26/2026

Essentas is a mobile app for reducing food waste at home. You log what's in your fridge, freezer
and pantry, the app estimates when each item is likely to spoil, and it suggests recipes built
from what you already have, starting with whatever needs to be used first.

## Why

A large share of the food that is produced is never eaten. The UN Environment Programme estimates
that about 1.05 billion tonnes of food were wasted worldwide in 2022, roughly a fifth of the food
available to consumers, and that households were responsible for about 60% of it. In the United
States, the USDA puts food waste at 30–40% of the food supply.

At home, most of this waste is a tracking problem rather than a choice. Food gets pushed to the
back of the fridge, expiry dates go unchecked, and it is hard to remember what is in the pantry
when deciding what to cook. Essentas keeps a running inventory, shows what is closest to spoiling,
and turns those items into meal ideas.

## How it works

- **Inventory:** each item has a location (fridge, freezer or pantry), a quantity, the date it was
  added and an expiry date.
- **Barcode lookup:** scanning a product fills in its details from Open Food Facts. Results are
  cached, so a product only has to be looked up once.
- **Spoilage estimates:** when no expiry date is printed, the app estimates one from the USDA
  FoodKeeper storage guidelines. These are fixed rules, not AI guesses.
- **"Use it soon" list:** items sorted by how soon they expire.
- **Recipes:** an LLM suggests recipes from the current inventory, prioritising items that are
  about to expire. The server works out what it may use, converts units and caps amounts at what
  is on hand, so those rules don't depend on the LLM.
- **Diets and allergies:** set in Settings, and used only for recipes. Items that don't fit are
  left out, and code checks every recipe the LLM writes against word lists before it's shown.
  Looser wishes ("high protein", "no mushrooms") are free text for the LLM.
- **Photo input (planned):** take a photo of food, an expiry date or a receipt to add items
  without typing.

## Current status

### Backend: inventory and recipes working, deployed

- [x] Accounts and sign-in (Supabase Auth, verified by the API)
- [x] Add, edit and remove food items
- [x] Barcode lookup with a product cache (Open Food Facts)
- [x] Spoilage estimates from USDA FoodKeeper, filled in automatically on new items
- [x] "Use it soon" list sorted by expiry
- [x] Diet and allergy profiles, checked in code on the recipes that come back
- [x] App settings (theme, accent color, units) saved per account
- [ ] Account deletion
- [x] Recipe suggestions (LLM), with per-user and global daily limits
- [x] Abuse protection: request size cap, per-user rate limits, an item cap, and row-level
      security on every table
- [x] Deployed to Google Cloud Run
- [ ] Backup product source (USDA FoodData Central) for barcodes Open Food Facts doesn't know
- [x] Using up a cooked recipe's ingredients in one step, all or nothing
- [x] Checking whether the inventory still covers a recipe
- [ ] Photo recognition (LLM vision)

### Mobile app: in progress

- [x] App skeleton with tab navigation (Home, My Food, Add, Recipes, Settings)
- [x] Light, dark and midnight themes with 8 accent colors, checked for readable contrast in CI
- [x] Sign up and log in, with sessions stored securely on the device
- [x] Signed-in requests to the API (Settings shows the account the server sees)
- [x] Forgot-password screen. It works in the app, but needs a custom email sender, which
      requires a domain, before Supabase can email a reset code instead of a link.
- [x] Home and My Food show the real inventory, with expiry labels and search
- [x] Add food by name, with suggestions and an estimated expiry date
- [x] Barcode scanning with the phone camera
- [x] Filter My Food by place, expiry and category, and sort it
- [x] Edit and delete items, or mark them as used or thrown away
- [x] Recipe suggestions and a recipe screen, in US or metric units
- [x] "Cooked this": subtract a recipe's ingredients from the inventory, after checking the
      amounts. Blocked when there isn't enough food for the recipe
- [x] Dietary preferences: diets, allergies, and free text for preferences and dislikes
- [x] Settings: appearance, units, account screen, report an issue
- [ ] Resetting the password from Settings, and deleting the account (both say so for now)
- [ ] Photo input

## Tech stack

- **Mobile:** Expo (React Native, TypeScript) with Expo Router, built to run in Expo Go
- **Backend:** Python, FastAPI, SQLModel, Alembic
- **Database and auth:** PostgreSQL and Supabase Auth
- **Hosting:** Google Cloud Run
- **External data:** Open Food Facts, USDA FoodKeeper. Planned: USDA FoodData Central
- **LLM:** Claude Haiku for recipes. Planned: photos

The app only talks to the project's own API. Product lookups and LLM calls happen on the server,
so no API keys ship in the app.

## Documentation

- [Deployment](docs/deployment.md)
- [Data sources](docs/data-sources.md)
- [Frontend notes](docs/frontend-notes.md)
- [Running the app on a phone or emulator](docs/frontend-testing-guide.md)

## Sources

- UNEP, [Food Waste Index Report 2024](https://www.unep.org/resources/publication/food-waste-index-report-2024)
- USDA, [Food Waste FAQs](https://www.usda.gov/foodwaste/faqs)

## License

PolyForm Noncommercial 1.0.0. See [LICENSE.md](LICENSE.md).
