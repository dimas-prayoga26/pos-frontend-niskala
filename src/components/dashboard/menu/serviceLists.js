// "Dipakai saat" of a bahan baku line in a menu's recipe: every order
// ("semua"), Dine In and Crew orders only ("dine_in"), or Take Away and Online
// orders only ("take_away"), such as a plastik or a box.
export const SERVICE_CHOICES = [
  { scope: "semua", label: "Semua", activeClass: "bg-[#a79981] text-[#101010]" },
  { scope: "dine_in", label: "Dine In", activeClass: "bg-[#9CC3EE] text-[#101010]" },
  { scope: "take_away", label: "Take Away", activeClass: "bg-[#F2BB84] text-[#101010]" },
];

export const appliesToOf = (ingredient) => ingredient?.appliesTo || "semua";

// HPP of an order kind: the lines for every order plus that kind's own.
export const hppForService = (ingredients, scope, costOf) =>
  ingredients.reduce((total, ingredient) => {
    const appliesTo = appliesToOf(ingredient);
    return appliesTo === "semua" || appliesTo === scope ? total + costOf(ingredient) : total;
  }, 0);

// Whether a menu already has the bahan baku with that Dipakai saat.
export const hasServiceLine = (menu, stockItemId, scope) =>
  (menu.ingredients || []).some(
    (line) => String(line.stockItemId) === String(stockItemId) && appliesToOf(line) === scope
  );
