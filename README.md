# Essentas

Author: Neil Paul<br>
Updated: 12/04/2026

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
- **Diets and allergies:** saved per user and checked against products.
- **Recipes (planned):** an LLM suggests recipes from the current inventory, prioritising items
  that are about to expire and respecting diets and allergies.
- **Photo input (planned):** take a photo of food, an expiry date or a receipt to add items
  without typing.

## Current status

### Backend: feature-complete for the core inventory, deployed

- [x] Accounts and sign-in (Supabase Auth, verified by the API)
- [x] Add, edit and remove food items
- [x] Barcode lookup with a product cache (Open Food Facts)
- [x] Spoilage estimates from USDA FoodKeeper, filled in automatically on new items
- [x] "Use it soon" list sorted by expiry
- [x] Diet and allergy profiles
- [x] Deployed to Google Cloud Run
- [ ] Backup product source (USDA FoodData Central) for barcodes Open Food Facts doesn't know
- [ ] Recipe suggestions (LLM)
- [ ] Photo recognition (LLM vision)

### Mobile app: in progress

- [x] App skeleton with tab navigation (Home, My Food, Add, Recipes, Settings) and light/dark themes
- [x] Sign up and log in, with sessions stored securely on the device
- [x] Signed-in requests to the API (Settings shows the account the server sees)
- [x] Forgot-password screen. It works in the app, but needs a custom email sender, which
      requires a domain, before Supabase can email a reset code instead of a link.
- [ ] Inventory screens using real data (they show placeholder data for now)
- [ ] Barcode scanning with the phone camera
- [ ] Recipe and photo features, once the backend supports them

## Tech stack

- **Mobile:** Expo (React Native, TypeScript) with Expo Router, built to run in Expo Go
- **Backend:** Python, FastAPI, SQLModel, Alembic
- **Database and auth:** PostgreSQL and Supabase Auth
- **Hosting:** Google Cloud Run
- **External data:** Open Food Facts, USDA FoodKeeper. Planned: USDA FoodData Central and Claude
  Haiku for recipes and photos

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
