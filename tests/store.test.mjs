import test from "node:test";
import assert from "node:assert/strict";

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const { loadState, saveState } = await import("../js/store.js");

test("saveState/loadState : aller-retour via localStorage (dont plats perso)", async () => {
  const state = {
    slots: { "lundi-midi": { recipeId: "poulet-roti", servings: 4 } },
    checked: { "sel|g": true },
    customRecipes: {
      "custom-1": {
        id: "custom-1",
        name: "Ma soupe maison",
        category: "Personnalisé",
        time: 30,
        servings: 2,
        ingredients: [{ name: "Potimarron", qty: 800, unit: "g", aisle: "Fruits & Légumes" }],
        custom: true,
      },
    },
    shoppingDay: "mercredi",
  };
  saveState(state);
  const loaded = await loadState();
  assert.deepEqual(loaded.slots, state.slots);
  assert.deepEqual(loaded.checked, state.checked);
  assert.deepEqual(loaded.customRecipes, state.customRecipes);
  assert.equal(loaded.shoppingDay, "mercredi");
  assert.equal(loaded.view, "planning");
});

test("loadState applique samedi comme jour de courses par défaut (état ancien sans shoppingDay)", async () => {
  mem.clear();
  mem.set(
    "menu-de-la-semaine:v1",
    JSON.stringify({ slots: { "lundi-midi": { recipeId: "x", servings: 2 } }, checked: {} })
  );
  const loaded = await loadState();
  assert.equal(loaded.shoppingDay, "samedi");
  assert.deepEqual(loaded.slots, { "lundi-midi": { recipeId: "x", servings: 2 } });
});

test("loadState sans stockage retourne un état vide propre", async () => {
  mem.clear();
  const loaded = await loadState();
  assert.deepEqual(loaded, {
    view: "planning",
    slots: {},
    checked: {},
    customRecipes: {},
    apiKey: "",
    shoppingDay: "samedi",
  });
});

test("saveState ne lève pas si localStorage est indisponible", () => {
  const old = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => {
      throw new Error("quota dépassé");
    },
  };
  assert.doesNotThrow(() =>
    saveState({ slots: { a: 1 }, checked: {} })
  );
  globalThis.localStorage = old;
});
