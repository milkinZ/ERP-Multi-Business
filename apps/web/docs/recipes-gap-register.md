# Recipes Gap Register

Verified against the current `apps/api` Recipes, Products, Ingredients, Inventory, Orders, Prisma, and RBAC implementation.

## Backend Contract Gaps

- `GET /recipes?page=&limit=&search=` with `recipe.read` returns a tenant-scoped, bounded recipe catalog searchable by product name or SKU, with product metadata and ingredient counts. Recipe composition is still retrieved by product.
- `GET /recipes/by-inventory-item/:inventoryItemId?page=&limit=` with `recipe.read` returns tenant-scoped recipe lines using an ingredient with product summaries.
- No recipe-by-ID endpoint exists; the supported read route is `GET /recipes/:productId`.
- `PUT /recipes/:productId` updates composition using an expected revision; conflicting edits are rejected, and ingredient/product tenancy and active state are validated in the transaction.
- `DELETE /recipes/:productId` archives the recipe without deleting composition/history; `POST /recipes/:productId/restore` restores it. Lifecycle and composition mutations are audited.
- Recipe quantity supports positive values up to six decimal places. Ingredient unit changes update active recipe quantities transactionally; released order snapshots remain independent of current recipe edits.
- Product stock policy is explicit: `RECIPE` menus require an active, published, non-empty recipe of active tenant-owned `INGREDIENT` or `SUPPLY` inventory items before new order snapshots are created; existing snapshots remain unchanged. Cafe products may instead track finished goods or be explicitly untracked. Creating a recipe sets its product to `RECIPE`.
- Recipe lines may use a unit different from the ingredient's stock unit when a valid standard, tenant, or ingredient conversion exists. Order reservation snapshots preserve recipe quantities and both units; ingredient unit conversions update open snapshots transactionally.
- Recipe usage by inventory item is exposed with bounded pagination.
- The recipe catalog supports bounded search, active/archive and publication filters, ingredient filters, and allowlisted sorting.
- `POST /recipes/:productId/duplicate` creates a draft recipe for an active tenant product with no recipe; existing target recipes are never overwritten.
- `POST /recipes/:productId/publish` and `/unpublish` use optimistic revision checks and audit changes. Editing a published composition returns it to draft.
- `GET /recipes/:productId/cost` returns a read-only estimate using each inventory item's configured valuation method; missing costs or conversions do not fall back to another basis or post accounting entries.
- Recipe reads and mutations are restricted to CAFE tenants.

## Frontend Gaps

- The workspace provides a searchable, filterable, sortable recipe catalog. Recipe composition is inspected by selecting a product from the catalog or product selector.
- The workspace supports composition edits, archive/restore, archived filtering, optimistic revision conflict handling, and searchable product/recipe-item dropdowns. Recipe items can be active `INGREDIENT` or `SUPPLY` inventory items.
- The workspace supports publishing/unpublishing, duplication, selectable cost bases, and recipe-change invalidation with a polling fallback.
- Recipe composition accepts an optional recipe unit, and the Product workspace requires a published recipe before showing recipe stock readiness.

## Test Infrastructure Gap

- The shared web Vitest runner covers product stock-policy and recipe-unit schema validation; dedicated recipe component interaction tests are not present.
- Focused API tests cover missing/draft recipes, captured recipe quantities/units, invalid unit conversions, safe duplication conflicts, publication validation, both cost bases, product stock-mode defaults, and no opening balance on product creation. Apply migration `20261126000000_recipe_publication` and complete PostgreSQL transaction/concurrency coverage before deployment.

## Realtime Infrastructure Gap

- Recipe mutations publish tenant-scoped `recipe.changed` events. The workspace invalidates recipe queries on that event and polls the catalog every 30 seconds as a fallback.
