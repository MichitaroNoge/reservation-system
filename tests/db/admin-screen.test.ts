import assert from "node:assert/strict";
import { test } from "node:test";
import { GET } from "../../app/api/admin/screen/route";
import { createCalendarFixture } from "./calendar-fixture";

const request = (query: string, token = "calendar-test-admin") => new Request(`http://localhost/api/admin/screen?${query}`, {
  headers: token ? { authorization: `Bearer ${token}` } : {},
});

test("admin settings screens load summary data and retain query and access validation", async () => {
  const fixture = await createCalendarFixture();
  try {
    for (const view of ["administrators", "outboundSettings"]) {
      const response = await GET(request(`view=${view}&windowDays=7`));
      assert.equal(response.status, 200, view);
      assert.match(response.headers.get("cache-control") ?? "", /private, no-store/);
      const data = await response.json();
      assert.equal(data.summary.today, 0);
      assert.equal(data.summary.tasks.unansweredInquiries, 0);
      assert.deepEqual(data.reservations, []);
      assert.deepEqual(data.requests, []);
      assert.equal((await GET(request(`view=${view}`, ""))).status, 401);
      assert.equal((await GET(request(`view=${view}`, "calendar-test-member"))).status, 403);
    }
    for (const query of ["view=unknown", "view=administrators&view=dashboard", "view=administrators&windowDays=0", "view=administrators&extra=1"]) {
      assert.equal((await GET(request(query))).status, 400, query);
    }
  } finally {
    await fixture.close();
  }
});
