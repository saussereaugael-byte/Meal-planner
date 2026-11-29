import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const appSrc = fs.readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
const htmlSrc = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("app.js ne référence plus les anciens identifiants supprimés (recipesById/CATEGORIES)", () => {
  assert.ok(!/\brecipesById\b/.test(appSrc), "recipesById encore référencé dans app.js");
  assert.ok(!/\bCATEGORIES\b/.test(appSrc), "CATEGORIES encore référencé dans app.js");
});

test("toutes les data-action utilisées (HTML + templates JS) ont un gestionnaire", () => {
  const actions = new Set();
  for (const src of [htmlSrc, appSrc]) {
    for (const m of src.matchAll(/data-action="([^"]+)"/g)) actions.add(m[1]);
  }
  assert.ok(actions.size > 0);
  for (const a of actions) {
    const handled = appSrc.includes(`case "${a}"`) || appSrc.includes(`action === "${a}"`);
    assert.ok(handled, `data-action non géré dans app.js : ${a}`);
  }
});

test("les actions clés du parcours de sélection sont présentes", () => {
  for (const a of ["open-slot", "pick-recipe", "confirm-pick", "clear-slot"]) {
    assert.ok(appSrc.includes(`case "${a}"`) || appSrc.includes(`action === "${a}"`), `action manquante: ${a}`);
  }
});
