import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { readMigrationFiles } from "drizzle-orm/migrator";
import * as schema from "../../lib/db/schema";
import { DrizzleReservationRepository, type ReservationDatabase } from "../../lib/repositories/drizzle-reservation-repository";
import { menuCategories } from "../../lib/menu-categories";

test("category migration classifies existing menus, preserves their data and supports catalog editing", async () => {
  const client = new PGlite();
  try {
    const migrations = readMigrationFiles({ migrationsFolder: resolve("drizzle") });
    const categoryMigration = migrations[25];
    await client.exec("BEGIN");
    for (const migration of migrations.slice(0, 25)) for (const statement of migration.sql) await client.exec(statement);
    await client.exec("COMMIT");
    const names = ["かき焼きセット！", "コーネセット！", "贅沢セット！", "宴会プラン", "スペシャル焼", "共和国焼", "ひろしま村焼", "デラックス焼", "肉玉そば", "そばw", "コーラ", "オレンジ", "烏龍茶", "カルピス", "生ビール", "ハイボール", "サワー", "日本酒", "宅配弁当", "旧メニュー"];
    for (const name of names) await client.query("insert into menu (name,description,standard_price,duration_minutes,display_order) values ($1,'保持する説明',1000,45,10)", [name]);
    const old = (await client.query("select * from menu order by name")).rows;
    await client.exec("BEGIN");
    for (const statement of categoryMigration.sql) await client.exec(statement);
    await client.exec("COMMIT");
    const migrated = (await client.query<{ category: string }>("select * from menu order by name")).rows;
    assert.deepEqual(migrated.map(row => Object.fromEntries(Object.entries(row).filter(([key]) => key !== "category"))), old);
    const categories = (await client.query<{ name: string; category: string }>("select name, category from menu")).rows;
    const expected = ["course", "course", "course", "course", "okonomiyaki", "okonomiyaki", "okonomiyaki", "okonomiyaki", "okonomiyaki", "option", "soft_drink", "soft_drink", "soft_drink", "soft_drink", "alcohol", "alcohol", "alcohol", "alcohol", "bento", "uncategorized"];
    names.forEach((name, index) => assert.equal(categories.find(row => row.name === name)?.category, expected[index], name));
    await assert.rejects(client.exec("update menu set category='invalid'"), (error: { code?: string }) => error.code === "23514");
    await assert.rejects(client.exec("update menu set category=null"), (error: { code?: string }) => error.code === "23502");

    const db = drizzle(client, { schema }) as unknown as ReservationDatabase;
    const repo = new DrizzleReservationRepository(db);
    for (const category of menuCategories) {
      const menu = await repo.createMenu({ name: `カテゴリ-${category}`, description: "説明", price: 400, duration: "45分", displayOrder: 20, category });
      assert.equal(menu.category, category);
      assert.equal((await repo.listMenus()).find(item => item.id === menu.id)?.category, category);
    }
    const legacy = await repo.createMenu({ name: "カテゴリなし", description: "", price: 500, duration: "45分", displayOrder: 30 });
    assert.equal(legacy.category, "uncategorized");
    const reservation = await repo.createReservation({ name: "架空予約者", email: "fixture@example.test", phone: "09000000000", date: "2027-01-15", startTime: "13:00", people: 1, menuItems: [legacy.name], status: "confirmed" });
    const updated = await repo.updateMenu(legacy.name, { ...legacy, category: "a_la_carte" });
    assert.equal(updated.id, legacy.id);
    assert.equal(updated.category, "a_la_carte");
    assert.deepEqual(await repo.getReservation(reservation.id), reservation);
    await repo.deleteMenu(legacy.name);
    assert.equal((await repo.listInactiveMenus()).find(menu => menu.id === legacy.id)?.category, "a_la_carte");
    assert.equal((await repo.reactivateMenu(legacy.id!)).category, "a_la_carte");
  } finally { await client.close(); }
});
