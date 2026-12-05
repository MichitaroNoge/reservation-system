import assert from "node:assert/strict";
import { test } from "node:test";
import { validateMenuInput } from "../lib/api-validation";
import { groupMenusByCategory, menuCategories, normalizeMenuCategory } from "../lib/menu-categories";
import type { Menu } from "../lib/domain";

const input = { name: "テスト", description: "", price: 1000, duration: "45分", displayOrder: 10 };

test("menu API accepts the supported categories and safely defaults legacy requests", () => {
  for (const category of menuCategories) assert.equal(validateMenuInput({ ...input, category }).category, category);
  assert.equal(validateMenuInput(input).category, "uncategorized");
  for (const category of [null, "", "unknown", "コース", 1, {}, []]) {
    assert.throws(() => validateMenuInput({ ...input, category }), /category/);
  }
});

test("menu groups follow category order, retain display order and include legacy menus exactly once", () => {
  const menus: Menu[] = [
    { ...input, name: "烏龍茶", category: "soft_drink" },
    { ...input, name: "肉玉そば", category: "okonomiyaki" },
    { ...input, name: "そばw", category: "option" },
    { ...input, name: "旧メニュー" },
    { ...input, name: "コース", category: "course" },
    { ...input, name: "コーラ", category: "soft_drink" },
  ];
  const original = structuredClone(menus);
  const groups = groupMenusByCategory(menus);
  assert.deepEqual(groups.map(group => group.category), ["course", "okonomiyaki", "option", "soft_drink", "uncategorized"]);
  assert.deepEqual(groups.find(group => group.category === "soft_drink")?.menus.map(menu => menu.name), ["烏龍茶", "コーラ"]);
  assert.equal(groups.flatMap(group => group.menus).length, menus.length);
  assert.deepEqual(menus, original);
  assert.deepEqual(groupMenusByCategory([]), []);
  assert.equal(normalizeMenuCategory("unknown"), "uncategorized");
});
