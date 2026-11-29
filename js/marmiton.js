export function marmitonSearchUrl(dishName) {
  const q = String(dishName || "").trim();
  return "https://www.marmiton.org/recettes/recherche.aspx?aqt=" + encodeURIComponent(q);
}
