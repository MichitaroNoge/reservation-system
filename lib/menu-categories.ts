import type { Menu } from "./domain";

export const menuCategories = [
  "course", "okonomiyaki", "option", "a_la_carte", "soft_drink", "alcohol", "bento", "uncategorized",
] as const;
export type MenuCategory = typeof menuCategories[number];

export const menuCategoryLabels: Record<MenuCategory, string> = {
  course: "コース",
  okonomiyaki: "単品（お好み焼き）",
  option: "オプション（お好み焼き向けの追加オプション）",
  a_la_carte: "単品（一品料理）",
  soft_drink: "ドリンク（ソフトドリンク）",
  alcohol: "ドリンク（アルコール）",
  bento: "お弁当",
  uncategorized: "未分類",
};

export function normalizeMenuCategory(value: unknown): MenuCategory {
  return menuCategories.includes(value as MenuCategory) ? value as MenuCategory : "uncategorized";
}

/** Preserve the catalog's display order within each category; omit empty groups. */
export function groupMenusByCategory(menus: Menu[]) {
  return menuCategories.map(category => ({
    category, label: menuCategoryLabels[category],
    menus: menus.filter(menu => normalizeMenuCategory(menu.category) === category),
  })).filter(group => group.menus.length > 0);
}
