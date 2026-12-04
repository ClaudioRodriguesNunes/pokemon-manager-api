-- Keep the global uniqueness protection in place until the active-only index exists.
-- This migration changes indexes only; it neither deletes nor updates capture history.
CREATE UNIQUE INDEX "captures_trainerId_pokeApiId_active_key"
ON "captures"("trainerId", "pokeApiId")
WHERE "active" = true;

DROP INDEX "captures_trainerId_pokeApiId_key";
