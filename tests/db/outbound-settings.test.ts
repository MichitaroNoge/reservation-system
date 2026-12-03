import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { getDatabase } from "../../lib/db/client";
import { outboundSettings } from "../../lib/db/schema";
import { readOutboundSettings, saveOutboundSettings } from "../../lib/db/outbound-settings-store";
import { notificationEmailsEnabled, googleCalendarSyncEnabled } from "../../lib/outbound-policy";
import { DrizzleReservationRepository } from "../../lib/repositories/drizzle-reservation-repository";
import { dispatchQueuedMail, enqueueMail } from "../../lib/mail-dispatch";
import { GET, PUT } from "../../app/api/admin/outbound-settings/route";
import { createCalendarFixture } from "./calendar-fixture";

const request = (body?: object, token = "calendar-test-admin", origin = "http://localhost") => new Request("http://localhost/api/admin/outbound-settings", { method: body ? "PUT" : "GET", headers: { origin, "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
test("master settings default to off, persist independent flags, reject forged/stale writes and affect existing clients and workers", async () => {
  const fixture = await createCalendarFixture(), db = await getDatabase();
  try {
    await db.delete(outboundSettings);
    const before = { revision: 0, notificationEmailsEnabled: false, googleCalendarSyncEnabled: false };
    assert.deepEqual(await readOutboundSettings(db), before);
    assert.equal((await GET(request(undefined, ""))).status, 401);
    assert.equal((await GET(request(undefined, "calendar-test-member"))).status, 403);
    const loaded = await GET(request()); assert.equal(loaded.status, 200); assert.match(loaded.headers.get("Cache-Control")!, /no-store/); assert.deepEqual((await loaded.json()).settings, before);
    const input = { ...before, notificationEmailsEnabled: true, confirmed: true };
    for (const [response, status] of [
      [await PUT(request(input, "")), 401],
      [await PUT(request(input, "calendar-test-member")), 403],
      [await PUT(request(input, "calendar-test-admin", "https://foreign.example.test")), 403],
      [await PUT(request({ ...input, confirmed: false })), 400],
      [await PUT(request({ ...input, notificationEmailsEnabled: "true" })), 400],
      [await PUT(request({ ...input, unsupported: true })), 400],
    ] as const) assert.equal(response.status, status);
    assert.deepEqual(await readOutboundSettings(db), before);
    // Environment values from the earlier implementation no longer override master settings.
    process.env.NOTIFICATION_EMAILS_ENABLED = "true"; process.env.GOOGLE_CALENDAR_SYNC_ENABLED = "true";
    assert.equal(await notificationEmailsEnabled(fixture.repo), false); assert.equal(await googleCalendarSyncEnabled(db), false);
    const saved = await PUT(request(input)); assert.equal(saved.status, 200);
    let settings = (await saved.json()).settings;
    assert.equal(settings.revision, 1); assert.equal(settings.googleCalendarSyncEnabled, false);
    assert.equal(await notificationEmailsEnabled(new DrizzleReservationRepository(db)), true);
    assert.equal((await PUT(request({ ...input, googleCalendarSyncEnabled: true }))).status, 409);
    assert.equal(await googleCalendarSyncEnabled(db), false);
    const calendar = await PUT(request({ ...settings, googleCalendarSyncEnabled: true, confirmed: true })); assert.equal(calendar.status, 200);
    settings = (await calendar.json()).settings;
    assert.equal(await googleCalendarSyncEnabled(), true);
    await enqueueMail(db, { kind: "reservation_receipt", reservationId: "RSV-existing-job" });
    settings = await saveOutboundSettings({ ...settings, notificationEmailsEnabled: false }, db);
    const deliver = mock.fn(async () => {});
    assert.equal((await dispatchQueuedMail(fixture.repo, db, deliver)).processed, 0);
    assert.equal(deliver.mock.callCount(), 0);
    assert.equal(await googleCalendarSyncEnabled(db), true);
    settings = await saveOutboundSettings({ ...settings, notificationEmailsEnabled: true }, db);
    assert.equal((await dispatchQueuedMail(fixture.repo, db, deliver)).processed, 1);
    assert.equal(deliver.mock.callCount(), 1);
    await saveOutboundSettings({ ...settings, notificationEmailsEnabled: false, googleCalendarSyncEnabled: false }, db);
    assert.equal(await notificationEmailsEnabled(fixture.repo), false); assert.equal(await googleCalendarSyncEnabled(db), false);
  } finally { await fixture.close(); }
});
