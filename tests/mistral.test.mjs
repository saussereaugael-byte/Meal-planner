import test from "node:test";
import assert from "node:assert/strict";
import { parseDishSuggestion, parseIngredientSuggestions, parseRecipeSteps } from "../js/mistral.js";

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

test("la liste est plafonnée à 6 ingrédients (concision demandée)", () => {
  const arr = Array.from({ length: 20 }, (_, i) => ({ name: "Ing" + i, qty: 1, unit: "pièce", aisle: "Épicerie" }));
  assert.equal(parseIngredientSuggestions(JSON.stringify(arr)).length, 6);
});

test("parseDishSuggestion extrait le nom du plat et ses ingrédients", () => {
  const r = parseDishSuggestion('{"plat":"Poulet rôti au citron","ingredients":[{"name":"Poulet","qty":1,"unit":"pièce","aisle":"Boucherie"},{"name":"Citron","qty":1,"unit":"pièce","aisle":"Fruits & Légumes"},{"name":"Eau tiède","qty":20,"unit":"cl","aisle":"Épicerie"}]}');
  assert.equal(r.name, "Poulet rôti au citron");
  assert.equal(r.ingredients.length, 2); // eau tiède filtrée
  assert.ok(r.ingredients.every((i) => i.name !== "Eau tiède"));
});

test("parseDishSuggestion gère markdown et entrées invalides", () => {
  const r = parseDishSuggestion('```json\n{"plat": "Riz cantonais", "ingredients": []}\n```');
  assert.equal(r.name, "Riz cantonais");
  assert.deepEqual(r.ingredients, []);
  assert.equal(parseDishSuggestion("pas de json"), null);
  assert.equal(parseDishSuggestion('{"ingredients": []}'), null); // pas de nom
  assert.equal(parseDishSuggestion(""), null);
});

test("parseRecipeSteps extrait les étapes (clé etapes ou steps)", () => {
  const r = parseRecipeSteps('{"etapes": ["Éplucher le potimarron", "Faire revenir", "Mixer"]}');
  assert.deepEqual(r, ["Éplucher le potimarron", "Faire revenir", "Mixer"]);
  const r2 = parseRecipeSteps('{"steps": ["a", "", "  ", "b"]}');
  assert.deepEqual(r2, ["a", "b"]);
});

test("parseRecipeSteps : markdown, plafond 12, entrées invalides", () => {
  const r = parseRecipeSteps('Texte intro\n```json\n{"etapes": ["x"]}\n```');
  assert.deepEqual(r, ["x"]);
  const many = Array.from({ length: 20 }, (_, i) => "étape " + i);
  assert.equal(parseRecipeSteps(JSON.stringify({ etapes: many })).length, 12);
  assert.deepEqual(parseRecipeSteps("pas de json"), []);
  assert.deepEqual(parseRecipeSteps('{"etapes": "non"}'), []);
  assert.deepEqual(parseRecipeSteps(null), []);
});

test("l'eau (et « eau tiède ») est toujours filtrée", () => {
  const r = parseIngredientSuggestions('[{"name":"Eau tiède","qty":50,"unit":"cl","aisle":"Épicerie"},{"name":"Farine","qty":300,"unit":"g","aisle":"Épicerie"}]');
  assert.deepEqual(r.map((i) => i.name), ["Farine"]);
});

test("le sucre est filtré hors desserts, conservé pour un dessert", () => {
  const input = '[{"name":"Sucre","qty":100,"unit":"g","aisle":"Épicerie"},{"name":"Miel","qty":2,"unit":"c. à soupe","aisle":"Épicerie"},{"name":"Poulet","qty":600,"unit":"g","aisle":"Boucherie"}]';
  const plat = parseIngredientSuggestions(input); // plat salé par défaut
  assert.deepEqual(plat.map((i) => i.name), ["Poulet"]);
  const dessert = parseIngredientSuggestions(input, { isDessert: true });
  assert.deepEqual(dessert.map((i) => i.name), ["Sucre", "Miel", "Poulet"]);
});
