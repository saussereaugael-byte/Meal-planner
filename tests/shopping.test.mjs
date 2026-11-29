import test from "node:test";
import assert from "node:assert/strict";
import {
  AISLE_ORDER,
  COUNT_UNITS,
  UNIT_BASE,
  buildShoppingList,
  formatQty,
  itemKey,
  listToText,
  normalizeName,
  toBaseQty,
} from "../js/shopping.js";
import { RECIPES } from "../js/data/recipes.js";

const recipesById = Object.fromEntries(RECIPES.map((r) => [r.id, r]));

test("toBaseQty convertit les unités en base", () => {
  assert.deepEqual(toBaseQty(2, "kg"), { qty: 2000, base: "g" });
  assert.deepEqual(toBaseQty(1.5, "l"), { qty: 1500, base: "ml" });
  assert.deepEqual(toBaseQty(50, "cl"), { qty: 500, base: "ml" });
  assert.deepEqual(toBaseQty(4, "c. à soupe"), { qty: 60, base: "ml" });
  assert.deepEqual(toBaseQty(2, "c. à café"), { qty: 10, base: "ml" });
  assert.deepEqual(toBaseQty(3, "pièce"), { qty: 3, base: "pièce" });
});

test("formatQty met en forme masses, volumes et décomptes", () => {
  assert.equal(formatQty(1500, "g"), "1.5 kg");
  assert.equal(formatQty(1000, "g"), "1 kg");
  assert.equal(formatQty(335, "g"), "335 g");
  assert.equal(formatQty(1500, "ml"), "1.5 L");
  assert.equal(formatQty(60, "ml"), "60 ml");
  assert.equal(formatQty(3, "pièce"), "3 pièces");
  assert.equal(formatQty(1, "pièce"), "1 pièce");
});

test("buildShoppingList fusionne les ingrédients identiques de plusieurs plats", () => {
  const slots = [
    { key: "lundi-midi", recipeId: "poulet-roti", servings: 4 },
    { key: "mardi-soir", recipeId: "magret-canard", servings: 4 },
  ];
  const groups = buildShoppingList(slots, recipesById);
  const fl = groups.find((g) => g.aisle === "Fruits & Légumes");
  const pdt = fl.items.find((i) => i.name === "Pommes de terre");
  assert.equal(pdt.label, "2 kg"); // 1 kg + 1 kg
});

test("buildShoppingList met à l'échelle selon le nombre de portions", () => {
  const slots = [{ key: "lundi-midi", recipeId: "poulet-roti", servings: 2 }];
  const groups = buildShoppingList(slots, recipesById);
  const boucherie = groups.find((g) => g.aisle === "Boucherie");
  const poulet = boucherie.items.find((i) => i.name === "Poulet entier");
  assert.equal(poulet.label, "1 pièce"); // les décomptes sont arrondis à l'entier
  const fl = groups.find((g) => g.aisle === "Fruits & Légumes");
  const pdt = fl.items.find((i) => i.name === "Pommes de terre");
  assert.equal(pdt.label, "500 g");
});

test("les rayons suivent l'ordre prévu et les items sont triés", () => {
  const slots = RECIPES.map((r, i) => ({
    key: `slot-${i}`,
    recipeId: r.id,
    servings: r.servings,
  }));
  const groups = buildShoppingList(slots, recipesById);
  const indexes = groups.map((g) => AISLE_ORDER.indexOf(g.aisle));
  assert.ok(indexes.every((v, i, a) => v === -1 || i === 0 || a[i - 1] === -1 || a[i - 1] < v));
  for (const g of groups) {
    const names = g.items.map((i) => i.name);
    const sorted = [...names].sort((a, b) => a.localeCompare(b, "fr"));
    assert.deepEqual(names, sorted);
  }
});

test("listToText produit une liste cochable lisible", () => {
  const slots = [{ key: "lundi-midi", recipeId: "pates-bolognaise", servings: 4 }];
  const groups = buildShoppingList(slots, recipesById);
  const checked = { [itemKey("Viande hachée", "g")]: true };
  const text = listToText(groups, checked);
  assert.match(text, /liste de courses/i);
  assert.match(text, /- \[x\] Viande hachée : 400 g/);
  assert.match(text, /- \[ \] Coulis de tomate : 400 ml/);
});

test("normalizeName uniformise la casse et les espaces", () => {
  assert.equal(normalizeName("  Pommes   de Terre "), "pommes de terre");
});

test("intégrité de la base de recettes", () => {
  const ids = new Set();
  for (const r of RECIPES) {
    assert.ok(r.id && !ids.has(r.id), `id unique: ${r.id}`);
    ids.add(r.id);
    assert.ok(r.name && r.category, `nom/catégorie: ${r.id}`);
    assert.ok(Number.isInteger(r.servings) && r.servings > 0, `portions: ${r.id}`);
    assert.ok(r.time > 0, `temps: ${r.id}`);
    assert.ok(r.ingredients.length > 0, `ingrédients: ${r.id}`);
    for (const ing of r.ingredients) {
      assert.ok(ing.name, `nom ingrédient: ${r.id}`);
      assert.ok(ing.qty > 0, `qté > 0: ${r.id}/${ing.name}`);
      assert.ok(
        ing.unit in UNIT_BASE || COUNT_UNITS.includes(ing.unit),
        `unité inconnue "${ing.unit}" dans ${r.id}`
      );
      assert.ok(AISLE_ORDER.includes(ing.aisle), `rayon inconnu "${ing.aisle}" dans ${r.id}`);
    }
  }
});
