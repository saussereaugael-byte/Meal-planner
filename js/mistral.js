import { AISLE_ORDER, COUNT_UNITS, UNIT_BASE } from "./shopping.js";

const MISTRAL_URL = "https://api.mistral.ai/v1/chat/completions";
const MODEL = "mistral-small-latest";

const VALID_UNITS = new Set([...Object.keys(UNIT_BASE), ...COUNT_UNITS]);
const VALID_AISLES = new Set(AISLE_ORDER);

const SYSTEM_PROMPT = [
  "Tu es un assistant culinaire francophone.",
  "On te donne le nom d'un plat à cuisiner.",
  'Réponds UNIQUEMENT avec un objet JSON de la forme {"ingredients": [{"name": "...", "qty": <nombre>, "unit": "...", "aisle": "..."}]}, pour 4 personnes.',
  "Unités autorisées : g, kg, ml, cl, l, c. à soupe, c. à café, pièce, gousse, tranche, boîte, paquet, brique, sachet, botte, pincée.",
  "Rayons autorisés : " + AISLE_ORDER.join(", ") + ".",
  "Aucun texte hors du JSON.",
].join(" ");

export function parseIngredientSuggestions(text) {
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
  return out.slice(0, 12);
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
    return parseIngredientSuggestions(content);
  } finally {
    clearTimeout(timer);
  }
}
