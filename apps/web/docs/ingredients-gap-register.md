# Ingredient Management

Ingredients are inventory items with type `INGREDIENT`; there is no separate Ingredients API or UI.

## Current workflow

- Create an ingredient from the Inventory workspace. `POST /inventory/items` uses the authenticated tenant, requires `inventory.adjust`, and requires a stock unit for items of type `INGREDIENT`.
- Recipe composition loads active inventory items filtered by type `INGREDIENT` using `inventory.read`.
- Inventory remains the source of truth for item details, stock balances, and movement history. Recipe and kitchen workflows retain their ingredient terminology where it describes recipe contents.

## Removed

- The `/ingredients` API endpoints, Ingredients navigation and pages, and `ingredient.*` permissions have been removed.
- Tenant-configurable unit-conversion management endpoints and the ingredient-specific unit-conversion UI were part of the removed module. The unit-conversion helper remains internal to inventory and recipe stock calculations.
