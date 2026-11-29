import test from "node:test";
import assert from "node:assert/strict";
import { bestLocalDish, normalizeText, suggestIngredients } from "../js/data/ingredients.js";
import { RECIPES } from "../js/data/recipes.js";

test("la soupe de potimarron est dans le catalogue", () => {
  const r = RECIPES.find((x) => x.id === "soupe-potimarron");
  assert.ok(r, "recette soupe-potimarron présente");
  assert.equal(r.name, "Soupe de potimarron");
  assert.ok(r.ingredients.some((i) => i.name === "Potimarron"));
});

test("suggestIngredients trouve le potimarron (sans accent)", () => {
  const s = suggestIngredients("Soupe de potimarron");
  assert.ok(s.some((i) => i.name === "Potimarron"));
});

test("suggestIngredients est insensible aux accents et à la casse", () => {
  const s = suggestIngredients("CREVETTES à l'AIL");
  assert.ok(s.some((i) => i.name === "Crevettes"));
  assert.ok(s.some((i) => i.name === "Ail"));
});

test("les mots-clés plus longs priment (pomme de terre vs pomme)", () => {
  const s = suggestIngredients("purée de pommes de terre");
  const names = s.map((i) => i.name);
  assert.ok(names.includes("Pommes de terre"));
  assert.ok(!names.includes("Pommes"));
});

test("lait de coco ne suggère pas « Lait »", () => {
  const s = suggestIngredients("curry au lait de coco");
  const names = s.map((i) => i.name);
  assert.ok(names.includes("Lait de coco"));
  assert.ok(!names.includes("Lait"));
});

test("aucune correspondance -> liste vide", () => {
  assert.deepEqual(suggestIngredients("xyzzy incongru"), []);
  assert.deepEqual(suggestIngredients(""), []);
});

test("normalizeText retire accents, œ et ponctuation", () => {
  assert.equal(normalizeText("Œufs à la crème !"), "oeufs a la creme");
});

test("les suggestions ont nom, quantité, unité et rayon valides", () => {
  const s = suggestIngredients("poulet rôti et pommes de terre");
  assert.ok(s.length > 0);
  for (const i of s) {
    assert.ok(i.name && i.qty > 0 && i.unit && i.aisle);
  }
});

test("bestLocalDish retrouve un plat à partir d'ingrédients saisis", () => {
  const r = bestLocalDish(["potimarron"], RECIPES);
  assert.ok(r);
  assert.equal(r.name, "Soupe de potimarron");
  const r2 = bestLocalDish(["poulet", "riz"], RECIPES);
  assert.ok(r2 && /poulet/i.test(r2.name));
});

test("bestLocalDish renvoie null sans correspondance", () => {
  assert.equal(bestLocalDish(["ananas", "wasabi"], RECIPES), null);
  assert.equal(bestLocalDish([], RECIPES), null);
});
