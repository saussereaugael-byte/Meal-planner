export const AISLE_ORDER = [
  "Fruits & Légumes",
  "Boucherie",
  "Poissonnerie",
  "Crèmerie & Œufs",
  "Boulangerie",
  "Épicerie",
  "Surgelé",
  "Boissons",
];

export const UNIT_BASE = {
  kg: { family: "mass", factor: 1000, base: "g" },
  g: { family: "mass", factor: 1, base: "g" },
  l: { family: "vol", factor: 1000, base: "ml" },
  cl: { family: "vol", factor: 10, base: "ml" },
  ml: { family: "vol", factor: 1, base: "ml" },
  "c. à soupe": { family: "vol", factor: 15, base: "ml" },
  "c. à café": { family: "vol", factor: 5, base: "ml" },
};

export const COUNT_UNITS = [
  "pièce",
  "gousse",
  "tranche",
  "boîte",
  "paquet",
  "brique",
  "sachet",
  "botte",
  "pincée",
];

export function normalizeName(name) {
  return String(name).trim().toLowerCase().replace(/\s+/g, " ");
}

export function toBaseQty(qty, unit) {
  const u = UNIT_BASE[unit];
  if (u) return { qty: qty * u.factor, base: u.base };
  return { qty, base: unit };
}

function trimZeros(n) {
  return String(Math.round(n * 100) / 100)
    .replace(/\.0+$/, "")
    .replace(/(\.\d*?)0+$/, "$1");
}

function roundTo5(n) {
  return Math.round(n / 5) * 5;
}

export function formatQty(qty, base) {
  if (base === "g") {
    if (qty >= 1000) return `${trimZeros(qty / 1000)} kg`;
    return `${roundTo5(qty)} g`;
  }
  if (base === "ml") {
    if (qty >= 1000) return `${trimZeros(qty / 1000)} L`;
    return `${roundTo5(qty)} ml`;
  }
  const n = Math.round(qty);
  const unit = n > 1 ? `${base}s` : base;
  return `${n} ${unit}`;
}

export function itemKey(name, base) {
  return `${normalizeName(name)}|${base}`;
}

export function buildShoppingList(slots, recipesById) {
  const map = new Map();
  for (const slot of slots) {
    const recipe = recipesById[slot.recipeId];
    if (!recipe) continue;
    const scale = (slot.servings ?? recipe.servings) / recipe.servings;
    for (const ing of recipe.ingredients) {
      const { qty, base } = toBaseQty(ing.qty * scale, ing.unit);
      const key = itemKey(ing.name, base);
      const cur = map.get(key);
      if (cur) cur.qty += qty;
      else
        map.set(key, {
          name: ing.name,
          qty,
          base,
          aisle: ing.aisle || "Épicerie",
        });
    }
  }

  const byAisle = new Map();
  for (const item of map.values()) {
    if (!byAisle.has(item.aisle)) byAisle.set(item.aisle, []);
    byAisle.get(item.aisle).push(item);
  }

  const ordered = [
    ...AISLE_ORDER,
    ...[...byAisle.keys()].filter((a) => !AISLE_ORDER.includes(a)),
  ];
  const groups = [];
  for (const aisle of ordered) {
    if (!byAisle.has(aisle)) continue;
    const items = byAisle
      .get(aisle)
      .map((i) => ({ ...i, label: formatQty(i.qty, i.base) }))
      .sort((a, b) => a.name.localeCompare(b.name, "fr"));
    groups.push({ aisle, items });
  }
  return groups;
}

export function listToText(groups, checked = {}) {
  const lines = ["🛒 Liste de courses — Menu de la semaine"];
  for (const g of groups) {
    lines.push("", g.aisle.toUpperCase());
    for (const it of g.items) {
      const mark = checked[itemKey(it.name, it.base)] ? "x" : " ";
      lines.push(`- [${mark}] ${it.name} : ${it.label}`);
    }
  }
  return lines.join("\n");
}
