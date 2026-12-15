# Load Testing & SQL Benchmark Suite (`load-tests/`)

Reproducible performance and concurrency verification scripts for **DevMeet Egypt**.

## 1. Ticket Rush / Thundering Herd Concurrency Test (`k6`)

Simulates `300` concurrent users racing for seats on the same activity simultaneously to verify zero server errors (`5xx`) and zero overselling under transaction-scoped advisory locks (`pg_advisory_xact_lock` / `sp_getapplock`).

```bash
# Local k6 binary
k6 run -e BASE_URL=http://localhost:8085 -e ACTIVITY_ID=act-dotnet-cairo -e VUS=300 -e AUTH_HEADER="Bearer <jwt>" load-tests/ticket-rush.js

# Or via Docker without installing k6 locally
docker run --rm -i --network host -v "${PWD}/load-tests:/scripts" grafana/k6 run \
  -e BASE_URL=http://localhost:8085 -e ACTIVITY_ID=act-dotnet-cairo -e VUS=300 -e AUTH_HEADER="Bearer <jwt>" /scripts/ticket-rush.js
```

## 2. Search & Keyset Cursor Pagination Benchmark (`k6`)

```bash
k6 run -e BASE_URL=http://localhost:8085 load-tests/search-benchmark.js
```

## 3. PostgreSQL 50,000-Row `EXPLAIN (ANALYZE, BUFFERS)` Benchmark

Seeds 50,000 synthetic activities (`Category = 'loadtest-50k'`) and compares:
- **GIN Full-Text Search** (`IX_Activities_SearchVector`) vs leading-wildcard `ILIKE`
- **Keyset Cursor Seek** (`WHERE "Date" > ...`) vs deep `OFFSET 40000`

```bash
psql "$DATABASE_URL" -f load-tests/seed-benchmark-data.sql
```

To remove the synthetic rows afterward:

```sql
DELETE FROM "Activities" WHERE "Category" = 'loadtest-50k';
```
