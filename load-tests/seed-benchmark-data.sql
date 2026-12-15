-- ============================================================================
-- DevMeet Egypt — 50,000-Row PostgreSQL Benchmark Seed & EXPLAIN ANALYZE Suite
-- ============================================================================
-- Safely seeds 50,000 synthetic activities tagged with Category='loadtest-50k'
-- so you can measure GIN Full-Text Search & Keyset Seek vs legacy OFFSET/ILIKE,
-- and cleanly delete the synthetic rows afterward.
-- ============================================================================

INSERT INTO "Activities" (
    "ID", "Title", "Slug", "Date", "Description", "Category", "IsCancelled",
    "City", "Venue", "Latitude", "Longitude", "Image", "Level", "Price",
    "Currency", "MaxCapacity", "Tags"
)
SELECT
    'loadtest-' || g::text,
    (ARRAY['.NET 11 Architecture', 'React 19 Deep Dive', 'Kubernetes & DevOps', 'AI Agents Workshop', 'PostgreSQL Tuning'])[1 + (g % 5)]
        || ' #' || g::text,
    'loadtest-event-' || g::text,
    NOW() + ((g % 365) || ' days')::interval + ((g % 24) || ' hours')::interval,
    'Hands-on engineering session covering distributed systems, outbox patterns, advisory locks, and full-text search in Egypt.',
    'loadtest-50k',
    false,
    (ARRAY['Cairo', 'Alexandria', 'Giza', 'Mansoura', 'Smart Village'])[1 + (g % 5)],
    (ARRAY['The Greek Campus', 'Creativa Hub', 'Smart Village Tech Park', 'Bibliotheca Alexandrina'])[1 + (g % 4)],
    30.0444,
    31.2357,
    '',
    'Intermediate',
    CASE WHEN g % 3 = 0 THEN 150.00 ELSE 0.00 END,
    'egp',
    100,
    ARRAY['dotnet', 'backend', 'egypt']
FROM generate_series(1, 50000) AS g
ON CONFLICT ("ID") DO NOTHING;

ANALYZE "Activities";

-- 1. Optimized GIN Full-Text Search (uses IX_Activities_SearchVector)
EXPLAIN (ANALYZE, BUFFERS)
SELECT "ID", "Title", "Date", "City"
FROM "Activities"
WHERE to_tsvector('simple', coalesce("Title", '') || ' ' || coalesce("Description", '') || ' ' || coalesce("City", '') || ' ' || coalesce("Venue", '') || ' ' || coalesce("Category", ''))
      @@ to_tsquery('simple', 'Cairo:* & distributed:*')
ORDER BY "Date" ASC, "ID" ASC
LIMIT 20;

-- 2. Legacy Leading-Wildcard ILIKE (causes Sequential Scan)
EXPLAIN (ANALYZE, BUFFERS)
SELECT "ID", "Title", "Date", "City"
FROM "Activities"
WHERE "Title" ILIKE '%distributed%' OR "Description" ILIKE '%distributed%'
ORDER BY "Date" ASC, "ID" ASC
LIMIT 20;

-- 3. Optimized Keyset / Cursor Seek (deep page, constant O(1) index seek)
EXPLAIN (ANALYZE, BUFFERS)
SELECT "ID", "Title", "Date", "City"
FROM "Activities"
WHERE "Date" > NOW() + interval '300 days'
ORDER BY "Date" ASC, "ID" ASC
LIMIT 20;

-- 4. Legacy Deep OFFSET Pagination (linear scan of skipped rows)
EXPLAIN (ANALYZE, BUFFERS)
SELECT "ID", "Title", "Date", "City"
FROM "Activities"
ORDER BY "Date" ASC, "ID" ASC
OFFSET 40000 LIMIT 20;

-- Cleanup synthetic benchmark rows when finished:
-- DELETE FROM "Activities" WHERE "Category" = 'loadtest-50k';
