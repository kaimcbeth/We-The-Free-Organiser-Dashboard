// Tills a V-Card partner shop can connect (Kai, 7 Dec 2026; 0278).
export const TILLS = [
  { key: "lightspeed", name: "Lightspeed Retail" },
  { key: "lightspeed_restaurant", name: "Lightspeed Restaurant" },
  { key: "square", name: "Square" },
  { key: "shopify", name: "Shopify POS" },
  { key: "loyverse", name: "Loyverse" },
  { key: "eposnow", name: "Epos Now" },
  { key: "other", name: "Something else" },
] as const;
export type Till = (typeof TILLS)[number]["key"];
export const tillName = (k: string | null | undefined) =>
  TILLS.find((t) => t.key === k)?.name ?? "Lightspeed Retail";
