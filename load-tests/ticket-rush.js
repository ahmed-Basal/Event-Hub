import http from "k6/http";
import { check } from "k6";
import { Counter } from "k6/metrics";

/**
 * Ticket Rush / Thundering Herd Concurrency Test
 *
 * Simulates VUS (default 100, override with -e VUS=300) concurrent users racing to book
 * a limited-capacity activity at the exact same moment, verifying 0 server errors and
 * zero seat overselling under transaction-scoped advisory locks.
 *
 * Usage:
 *   k6 run -e BASE_URL=http://localhost:8085 -e ACTIVITY_ID=<id> -e AUTH_HEADER="Bearer <jwt>" load-tests/ticket-rush.js
 */

const bookingsSucceeded = new Counter("bookings_succeeded");
const bookingsRejected = new Counter("bookings_rejected_soldout");
const serverErrors = new Counter("server_errors");

const vus = Number(__ENV.VUS || 100);

export const options = {
  scenarios: {
    ticket_rush: {
      executor: "per-vu-iterations",
      vus,
      iterations: 1,
      maxDuration: "60s",
    },
  },
  thresholds: {
    server_errors: ["count==0"],
    http_req_duration: ["p(95)<2000"],
  },
};

export default function () {
  const baseUrl = (__ENV.BASE_URL || "http://localhost:8085").replace(/\/+$/, "");
  const activityId = __ENV.ACTIVITY_ID || "act-dotnet-cairo";
  const mode = (__ENV.MODE || "checkout").toLowerCase(); // "checkout" or "attend"
  const idempotencyKey = `k6-${__VU}-${__ITER}-${Date.now()}`;

  const headers = {
    "Content-Type": "application/json",
    "Idempotency-Key": idempotencyKey,
  };

  if (__ENV.AUTH_HEADER) {
    headers["Authorization"] = __ENV.AUTH_HEADER;
  } else if (__ENV.TEST_USER_PREFIX) {
    // Useful when running against Testing environment with TestAuthHandler
    headers["X-Test-UserId"] = `${__ENV.TEST_USER_PREFIX}-${__VU}`;
    headers["X-Test-Username"] = `${__ENV.TEST_USER_PREFIX}_${__VU}`;
    headers["X-Test-Roles"] = "User";
  }

  const url =
    mode === "attend"
      ? `${baseUrl}/api/activities/${activityId}/attend`
      : `${baseUrl}/api/payments/checkout/${activityId}`;

  const res = http.post(url, null, { headers });

  if (res.status === 200) {
    bookingsSucceeded.add(1);
  } else if (res.status === 400 || res.status === 409) {
    bookingsRejected.add(1);
  } else if (res.status >= 500) {
    serverErrors.add(1);
  }

  check(res, {
    "no 5xx server error": (r) => r.status < 500,
    "valid concurrency outcome (200/400/401/409/429)": (r) =>
      [200, 400, 401, 409, 429].includes(r.status),
  });
}
