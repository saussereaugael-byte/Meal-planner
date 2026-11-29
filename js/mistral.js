import { AISLE_ORDER, COUNT_UNITS, UNIT_BASE } from "./shopping.js";
import { normalizeText } from "./data/ingredients.js";

const MISTRAL_URL = "https://api.mistral.ai/v1/chat/completions";
const MODEL = "mistral-small-latest";

const VALID_UNITS = new Set([...Object.keys(UNIT_BASE), ...COUNT_UNITS]);
const VALID_AISLES = new Set(AISLE_ORDER);

const SYSTEM_PROMPT = [
  "Tu es un assistant culinaire francophone.",
  "On te donne le nom d'un plat à cuisiner.",
  'Réponds UNIQUEMENT avec un objet JSON de la forme {"ingredients": [{"name": "...", "qty": <nombre>, "unit": "...", "aisle": "..."}]}, pour 4 personnes.',
  "Sois concis : 5 à 6 ingrédients maximum, uniquement les indispensables au plat.",
  "N'inclus jamais l'eau dans la liste (ni « eau tiède », ni eau chaude, ni eau froide).",
  "N'ajoute du sucre (sucre, cassonade, sucre glace, miel, sirop, confiture, caramel) que si le plat est un dessert.",
  "Unités autorisées : g, kg, ml, cl, l, c. à soupe, c. à café, pièce, gousse, tranche, boîte, paquet, brique, sachet, botte, pincée.",
  "Rayons autorisés : " + AISLE_ORDER.join(", ") + ".",
  "Aucun texte hors du JSON.",
].join(" ");

const SUGAR_WORDS = ["sucre", "cassonade", "vergeoise", "miel", "sirop", "confiture", "gelée", "caramel"];
const DESSERT_RE = /dessert|gâteau|gateau|tarte|mousse|brioche|cookie|muffin|fondant|compot|panna cotta|tiramisu|glace|sorbet|clafoutis|crêpe|crepe|gaufre|beignet|Charlotte/i;

function isWaterName(name) {
  return normalizeText(name).split(" ").includes("eau");
}

function isSugarName(name) {
  const words = normalizeText(name).split(" ");
  return words.some((w) =>
    SUGAR_WORDS.some((s) => w === s || (s.length >= 4 && w.startsWith(s)))
  );
}

export function parseIngredientSuggestions(text, { isDessert = false } = {}) {
  if (!text) return [];
  const m = String(text).match(/\[[\s\S]*\]/);
  if (!m) return [];
  let arr;
  try {
    arr = JSON.parse(m[0]);
  } catch (e) {
    return [];
  }
  if (!Array.isArray(arr)) return [];
  const out = [];
  const seen = new Set();
  for (const item of arr) {
    if (!item || typeof item !== "object") continue;
    const name = String(item.name || "").trim();
    if (!name) continue;
    if (isWaterName(name)) continue; // jamais d'eau (ni « eau tiède »)
    if (!isDessert && isSugarName(name)) continue; // pas de sucre hors desserts
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    let qty = Number(item.qty);
    if (!Number.isFinite(qty) || qty <= 0) qty = 1;
    let unit = String(item.unit || "pièce").trim();
    if (!VALID_UNITS.has(unit)) unit = "pièce";
    let aisle = String(item.aisle || "").trim();
    if (!VALID_AISLES.has(aisle)) aisle = "Épicerie";
    out.push({ name, qty, unit, aisle });
  }
  return out.slice(0, 6); // concision : 5 à 6 ingrédients max
}

const DISH_SYSTEM_PROMPT = [
  "Tu es un assistant culinaire francophone.",
  "On te donne une liste d'ingrédients disponibles.",
  'Propose UN plat réalisable principalement avec ces ingrédients. Réponds UNIQUEMENT avec un objet JSON : {"plat": "nom du plat", "ingredients": [{"name": "...", "qty": <nombre>, "unit": "...", "aisle": "..."}]}.',
  "Ingrédients du plat pour 4 personnes, 5 à 6 maximum, en privilégiant ceux de la liste ; seuls sel, poivre et huile sont autorisés en plus.",
  "N'inclus jamais l'eau. N'ajoute du sucre que si le plat proposé est un dessert.",
  "Unités autorisées : g, kg, ml, cl, l, c. à soupe, c. à café, pièce, gousse, tranche, boîte, paquet, brique, sachet, botte, pincée.",
  "Rayons autorisés : " + AISLE_ORDER.join(", ") + ".",
  "Aucun texte hors du JSON.",
].join(" ");

export function parseDishSuggestion(text) {
  if (!text) return null;
  const m = String(text).match(/\{[\s\S]*\}/);
  if (!m) return null;
  let obj;
  try {
    obj = JSON.parse(m[0]);
  } catch (e) {
    return null;
  }
  if (!obj || typeof obj !== "object") return null;
  const name = String(obj.plat || obj.dish || obj.name || "").trim();
  if (!name) return null;
  const isDessert = DESSERT_RE.test(normalizeText(name));
  const ingredients = Array.isArray(obj.ingredients)
    ? parseIngredientSuggestions(JSON.stringify(obj.ingredients), { isDessert })
    : [];
  return { name, ingredients };
}

export async function suggestDishWithMistral(ingredients, apiKey, { timeoutMs = 20000 } = {}) {
  if (!apiKey) throw new Error("clé API Mistral manquante");
  if (!Array.isArray(ingredients) || ingredients.length === 0) throw new Error("aucun ingrédient fourni");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(MISTRAL_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.3,
        max_tokens: 600,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: DISH_SYSTEM_PROMPT },
          { role: "user", content: `Ingrédients disponibles : ${ingredients.join(", ")}` },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content || "";
    return parseDishSuggestion(content);
  } finally {
    clearTimeout(timer);
  }
}

const STEPS_SYSTEM_PROMPT = [
  "Tu es un chef cuisinier francophone.",
  "On te donne le nom d'un plat et sa liste d'ingrédients.",
  'Rédige les étapes de préparation du plat, ordonnées, courtes et actionnables. Réponds UNIQUEMENT avec un objet JSON : {"etapes": ["étape 1", "étape 2", ...]}.',
  "8 à 12 étapes maximum. Aucun texte hors du JSON.",
].join(" ");

export function parseRecipeSteps(text) {
  if (!text) return [];
  const m = String(text).match(/\{[\s\S]*\}/);
  if (!m) return [];
  let obj;
  try {
    obj = JSON.parse(m[0]);
  } catch (e) {
    return [];
  }
  if (!obj || typeof obj !== "object") return [];
  const arr = Array.isArray(obj.etapes) ? obj.etapes : Array.isArray(obj.steps) ? obj.steps : [];
  return arr.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 12);
}

export async function recipeStepsWithMistral(dishName, ingredients, apiKey, { timeoutMs = 30000 } = {}) {
  if (!apiKey) throw new Error("clé API Mistral manquante");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(MISTRAL_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.4,
        max_tokens: 800,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: STEPS_SYSTEM_PROMPT },
          {
            role: "user",
            content: `Plat : ${dishName}\nIngrédients : ${(ingredients || []).join(", ")}`,
          },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content || "";
    return parseRecipeSteps(content);
  } finally {
    clearTimeout(timer);
  }
}

export async function suggestWithMistral(dishName, apiKey, { timeoutMs = 20000 } = {}) {
  if (!apiKey) throw new Error("clé API Mistral manquante");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(MISTRAL_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.2,
        max_tokens: 600,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: `Plat : ${dishName}` },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content || "";
    const isDessert = DESSERT_RE.test(normalizeText(dishName));
    return parseIngredientSuggestions(content, { isDessert });
  } finally {
    clearTimeout(timer);
  }
}
