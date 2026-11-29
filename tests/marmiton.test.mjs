import test from "node:test";
import assert from "node:assert/strict";
import { marmitonSearchUrl } from "../js/marmiton.js";

test("marmitonSearchUrl encode correctement le nom du plat", () => {
  assert.equal(
    marmitonSearchUrl("Poulet rôti"),
    "https://www.marmiton.org/recettes/recherche.aspx?aqt=Poulet%20r%C3%B4ti"
  );
});

test("marmitonSearchUrl gère espaces, accents et caractères spéciaux", () => {
  const u = marmitonSearchUrl("Bœuf bourguignon & vin");
  assert.ok(u.startsWith("https://www.marmiton.org/recettes/recherche.aspx?aqt="));
  assert.ok(u.includes("B%C5%93uf%20bourguignon%20%26%20vin"));
});

test("marmitonSearchUrl avec nom vide", () => {
  assert.equal(
    marmitonSearchUrl("  "),
    "https://www.marmiton.org/recettes/recherche.aspx?aqt="
  );
});
