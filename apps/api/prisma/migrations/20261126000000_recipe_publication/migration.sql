CREATE TYPE "RecipePublicationStatus" AS ENUM ('DRAFT', 'PUBLISHED');

ALTER TABLE "Recipe"
ADD COLUMN "publicationStatus" "RecipePublicationStatus" NOT NULL DEFAULT 'PUBLISHED';

ALTER TABLE "Recipe"
ALTER COLUMN "publicationStatus" SET DEFAULT 'DRAFT';
