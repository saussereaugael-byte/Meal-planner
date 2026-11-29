import test from "node:test";
import assert from "node:assert/strict";
import { parseIngredientSuggestions } from "../js/mistral.js";

test("parse un tableau JSON simple", () => {
  const r = parseIngredientSuggestions('[{"name":"Potimarron","qty":800,"unit":"g","aisle":"Fruits & Légumes"}]');
  assert.deepEqual(r, [{ name: "Potimarron", qty: 800, unit: "g", aisle: "Fruits & Légumes" }]);
});

test("parse un objet enveloppe {\"ingredients\": [...]} (response_format json_object)", () => {
  const r = parseIngredientSuggestions('{"ingredients":[{"name":"Ail","qty":2,"unit":"gousse","aisle":"Fruits & Légumes"}]}');
  assert.equal(r.length, 1);
  assert.equal(r[0].name, "Ail");
});

test("parse du JSON entouré de texte ou de balises markdown", () => {
  const r = parseIngredientSuggestions('Voici la liste :\n```json\n[{"name":"Riz","qty":300,"unit":"g","aisle":"Épicerie"}]\n```\nVoilà.');
  assert.equal(r.length, 1);
  assert.equal(r[0].name, "Riz");
});

test("unité et rayon inconnus sont ramenés à des valeurs sûres", () => {
  const r = parseIngredientSuggestions('[{"name":"X","qty":2,"unit":"tasse","aisle":"Rayon 12"}]');
  assert.deepEqual(r, [{ name: "X", qty: 2, unit: "pièce", aisle: "Épicerie" }]);
});

test("quantité invalide -> 1, doublons supprimés (première occurrence conservée), entrées sans nom ignorées", () => {
  const r = parseIngredientSuggestions('[{"name":"Lait","qty":0,"unit":"cl","aisle":"Crèmerie & Œufs"},{"name":"lait","qty":50,"unit":"cl","aisle":"Crèmerie & Œufs"},{"qty":3}]');
  assert.equal(r.length, 1);
  assert.equal(r[0].name, "Lait");
  assert.equal(r[0].qty, 1); // qty 0 invalide -> 1 ; le doublon "lait" est ignoré
});

test("entrées invalides -> liste vide", () => {
  assert.deepEqual(parseIngredientSuggestions("pas de json"), []);
  assert.deepEqual(parseIngredientSuggestions('{"ingredients": "non"}'), []);
  assert.deepEqual(parseIngredientSuggestions(""), []);
  assert.deepEqual(parseIngredientSuggestions(null), []);
});

test("la liste est plafonnée à 12 ingrédients", () => {
  const arr = Array.from({ length: 20 }, (_, i) => ({ name: "Ing" + i, qty: 1, unit: "pièce", aisle: "Épicerie" }));
  assert.equal(parseIngredientSuggestions(JSON.stringify(arr)).length, 12);
});
