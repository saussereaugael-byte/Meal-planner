import test from "node:test";
import assert from "node:assert/strict";
import { DAYS, DEFAULT_SHOPPING_DAY, orderDays } from "../js/days.js";

test("le jour de courses par défaut est le samedi", () => {
  assert.equal(DEFAULT_SHOPPING_DAY, "samedi");
  assert.ok(DAYS.some((d) => d.id === DEFAULT_SHOPPING_DAY));
});

test("par défaut la semaine planifiée commence samedi et finit vendredi", () => {
  const days = orderDays(DAYS, DEFAULT_SHOPPING_DAY);
  assert.equal(days.length, 7);
  assert.deepEqual(
    days.map((d) => d.id),
    ["samedi", "dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi"]
  );
  assert.equal(days[0].id, "samedi");
  assert.equal(days[days.length - 1].id, "vendredi");
});

test("orderDays fait tourner la semaine à partir du jour de courses choisi", () => {
  assert.deepEqual(
    orderDays(DAYS, "lundi").map((d) => d.id),
    ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]
  );
  const mercredi = orderDays(DAYS, "mercredi").map((d) => d.id);
  assert.equal(mercredi[0], "mercredi");
  assert.equal(mercredi[mercredi.length - 1], "mardi");
});

test("orderDays retombe sur le samedi si le jour est inconnu ou absent", () => {
  assert.equal(orderDays(DAYS, "inconnu")[0].id, "samedi");
  assert.equal(orderDays(DAYS, undefined)[0].id, "samedi");
  assert.equal(orderDays(DAYS, "")[0].id, "samedi");
});
