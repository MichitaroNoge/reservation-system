import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { MenuPicker } from "@/app/reservations/reservation-shared";
import { MenuManagement } from "@/app/reservations/components/menu-management";
import { AdminInteractionProvider } from "@/components/ui/admin-interactions";
import type { Menu } from "@/lib/domain";

const fixtures: Menu[] = ([
  { name: "スペシャル焼", description: "肉・玉子・そば・牡蠣・生エビ・生イカ・ねぎ", price: 2500, category: "okonomiyaki" },
  { name: "共和国焼", description: "肉・玉子・そば・生エビ・生イカ・ねぎ", price: 1900, category: "okonomiyaki" },
  { name: "ひろしま村焼", description: "肉・玉子・そば・イカ天・ねぎ", price: 1600, category: "okonomiyaki" },
  { name: "デラックス焼", description: "肉・玉子・そば・チーズ", price: 1300, category: "okonomiyaki" },
  { name: "肉玉そば", description: "肉・玉子・そば", price: 1000, category: "okonomiyaki" },
  { name: "そばw", description: "", price: 300, category: "option" },
  ...["コーラ", "オレンジ", "烏龍茶", "カルピス"].map(name => ({ name, description: "", price: 400, category: "soft_drink" as const })),
  ...["生ビール", "ハイボール", "サワー", "日本酒"].map((name, index) => ({ name, description: "", price: index === 0 || index === 3 ? 650 : 550, category: "alcohol" as const })),
  { name: "宅配弁当", description: "肉玉そば", price: 1000, category: "bento" },
  { name: "かき焼きセット！", description: "共和国焼・かき焼き・ドリンク1杯付き", price: 3700, category: "course" },
  { name: "コーネセット！", description: "共和国焼・コーネ・ドリンク1杯付き", price: 3700, category: "course" },
  { name: "贅沢セット！", description: "共和国焼・かき焼き・コウネ・ドリンク1杯付き", price: 4900, category: "course" },
  { name: "宴会プラン", description: "飲放題付き100分（＊人数は要相談）", price: 6000, category: "course" },
  { name: "一品料理（表示例）", description: "カテゴリの表示例です", price: 800, category: "a_la_carte" },
  { name: "来店後に注文", description: "来店後にメニューを注文します", price: 0 },
] satisfies Omit<Menu, "duration" | "displayOrder">[]).map((menu, index) => ({ ...menu, id: `fixture-${index}`, duration: "45分", displayOrder: (index + 1) * 10 }));

function Example({ view = "customer", state = "ready" }: { view?: "customer" | "master"; state?: "ready" | "loading" | "error" | "empty" | "saveError" }) {
  const [menus, setMenus] = useState(fixtures);
  const [selected, setSelected] = useState<string[]>([]);
  const [retried, setRetried] = useState(false);
  if (view === "master") return <AdminInteractionProvider><div className="p-4"><MenuManagement menus={menus.filter(menu => menu.active !== false)} inactiveMenus={menus.filter(menu => menu.active === false)}
    onSaveMenu={async (input, name) => { if (state === "saveError") throw new Error("保存できませんでした。再試行してください。"); setMenus(current => name ? current.map(menu => menu.name === name ? { ...menu, ...input } : menu) : [...current, { ...input, id: "fixture-new" }]); }}
    onDeleteMenu={async name => setMenus(current => current.map(menu => menu.name === name ? { ...menu, active: false } : menu))}
    onReactivateMenu={async target => setMenus(current => current.map(menu => menu.id === target.id ? { ...menu, active: true } : menu))} notify={() => {}} /></div></AdminInteractionProvider>;
  return <main className="mx-auto max-w-customer-form p-4 sm:p-6"><h1 className="text-xl font-semibold">メニューを選択</h1>
    <MenuPicker menuCatalog={state === "empty" ? [] : menus} selected={selected} onChange={setSelected} loading={state === "loading"} error={state === "error" && !retried ? "メニューを取得できませんでした。" : ""} onRetry={() => setRetried(true)} />
    <p role="status" className="mt-5 text-sm">選択内容：{selected.join("、") || "未選択"}</p>
  </main>;
}

const meta = { title: "Patterns/MenuCategories", component: Example, parameters: { layout: "fullscreen" } } satisfies Meta<typeof Example>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Customer: Story = {};
export const Mobile: Story = { globals: { viewport: { value: "mobile", isRotated: false } } };
export const Master: Story = { args: { view: "master" } };
export const SaveError: Story = { args: { view: "master", state: "saveError" } };
export const Loading: Story = { args: { state: "loading" } };
export const LoadError: Story = { args: { state: "error" } };
export const Empty: Story = { args: { state: "empty" } };
export const CrossCategorySelection: Story = { play: async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /肉玉そば ¥1,000/ }));
  await userEvent.click(canvas.getByRole("button", { name: /そばw/ }));
  await userEvent.click(canvas.getByRole("button", { name: /コーラ/ }));
  await expect(canvas.getByRole("status")).toHaveTextContent("肉玉そば、そばw、コーラ");
  await userEvent.click(canvas.getByRole("button", { name: /来店後に注文/ }));
  await expect(canvas.getByRole("status")).toHaveTextContent("選択内容：来店後に注文");
} };
export const EditCategory: Story = { args: { view: "master" }, play: async ({ canvas, canvasElement, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /^肉玉そば$/ }));
  const body = within(canvasElement.ownerDocument.body);
  const dialog = within(await body.findByRole("dialog"));
  await userEvent.selectOptions(dialog.getByLabelText(/カテゴリ/), "a_la_carte");
  await userEvent.click(dialog.getByRole("button", { name: "保存する" }));
  await expect(canvas.getByRole("row", { name: /肉玉そば/ })).toHaveTextContent("単品（一品料理）");
} };
