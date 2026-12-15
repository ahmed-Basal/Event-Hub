import http from "k6/http";
import { check } from "k6";

/**
 * Search & Keyset Cursor Pagination Benchmark
 *
 * Exercises GET /api/activities across PostgreSQL GIN full-text search queries,
 * city/category filters, and keyset cursor traversal under sustained load.
 *
 * Usage:
 *   k6 run -e BASE_URL=http://localhost:8085 load-tests/search-benchmark.js
 */

export const options = {
  stages: [
    { duration: "10s", target: 20 },
    { duration: "30s", target: 50 },
    { duration: "10s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<250"],
  },
};

const queries = [
  "search=Cairo&city=Cairo",
  "search=dotnet&category=backend",
  "search=React&pricing=free",
  "city=Alexandria&sortBy=date",
  "category=ai&pageSize=20",
];

export default function () {
  const baseUrl = (__ENV.BASE_URL || "http://localhost:8085").replace(/\/+$/, "");
  const qs = queries[Math.floor(Math.random() * queries.length)];

  const page1 = http.get(`${baseUrl}/api/activities?${qs}`);
  check(page1, {
    "page 1 status is 200": (r) => r.status === 200,
  });

  if (page1.status === 200) {
    try {
      const body = page1.json();
      const nextCursor = body?.meta?.nextCursor;
      if (nextCursor) {
        const page2 = http.get(
          `${baseUrl}/api/activities?${qs}&cursor=${encodeURIComponent(nextCursor)}`
        );
        check(page2, {
          "cursor page 2 status is 200": (r) => r.status === 200,
        });
      }
    } catch (_) {
      // Ignore non-JSON edge responses during threshold evaluation
    }
  }
}
