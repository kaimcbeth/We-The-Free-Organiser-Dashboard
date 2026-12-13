// Meal swaps for the savings page (Kai, 14 Dec 2026: "help them identify what
// they can swap in the meals they already eat", "a comprehensive meal search
// database that when I click a meal will give me exactly the substitutes",
// "things that are cheaper definitively").
//
// Prices: Coles online, normal shelf prices (not specials), Melbourne 3000,
// checked 14 Dec 2026 (Woolworths online was down that day). Everyday packs,
// mostly Coles brand; bulk/value packs of meat can be a little cheaper.
// Recheck before changing any number.

export const PRICES_CHECKED = "Coles online, 14 December 2026";

type Unit = "kg" | "L" | "each" | "can";

type Price = { name: string; per: number; unit: Unit; pack: string };

// Unit price in dollars per unit.
export const PRICES = {
  beef_mince: {
    name: "Beef mince",
    per: 15,
    unit: "kg",
    pack: "Coles regular beef mince 1 kg, $15",
  },
  bolognese_mince: {
    name: "Pork and beef mince",
    per: 12.5,
    unit: "kg",
    pack: "Coles pork & beef mince 1 kg, $12.50",
  },
  pork_mince: {
    name: "Pork mince",
    per: 11,
    unit: "kg",
    pack: "Coles pork mince 1 kg, $11",
  },
  chicken_breast: {
    name: "Chicken breast",
    per: 11,
    unit: "kg",
    pack: "Coles chicken breast fillets large pack, $11/kg",
  },
  chicken_thigh: {
    name: "Chicken thigh",
    per: 14.5,
    unit: "kg",
    pack: "Coles chicken thigh fillets large pack, $14.50/kg",
  },
  sausages: {
    name: "Beef sausages",
    per: 11.82,
    unit: "kg",
    pack: "Coles beef sausages 550 g, $6.50",
  },
  bacon: {
    name: "Bacon",
    per: 24.5,
    unit: "kg",
    pack: "Coles short cut bacon 200 g, $4.90",
  },
  egg: {
    name: "Eggs",
    per: 5.1 / 12,
    unit: "each",
    pack: "Coles free range eggs 12 pack, $5.10",
  },
  butter: {
    name: "Butter",
    per: 14,
    unit: "kg",
    pack: "Coles salted butter 500 g, $7",
  },
  cheese: {
    name: "Cheese",
    per: 10.5,
    unit: "kg",
    pack: "Coles tasty cheese 1 kg, $10.50",
  },
  milk: {
    name: "Milk",
    per: 1.7,
    unit: "L",
    pack: "Coles full cream milk 2 L, $3.40",
  },
  cream: {
    name: "Thickened cream",
    per: 5.2 / 0.6,
    unit: "L",
    pack: "Coles thickened cream 600 mL, $5.20",
  },
  lentils: {
    name: "Canned lentils",
    per: 0.95,
    unit: "can",
    pack: "Coles Simply lentils 420 g, $0.95",
  },
  red_lentils: {
    name: "Dried red lentils",
    per: 4,
    unit: "kg",
    pack: "Coles red split lentils 1 kg, $4",
  },
  black_beans: {
    name: "Canned black beans",
    per: 0.9,
    unit: "can",
    pack: "Coles black beans 420 g, $0.90",
  },
  kidney_beans: {
    name: "Canned kidney beans",
    per: 0.95,
    unit: "can",
    pack: "Coles Simply red kidney beans 420 g, $0.95",
  },
  chickpeas: {
    name: "Canned chickpeas",
    per: 1.5,
    unit: "can",
    pack: "Coles organic chickpeas 420 g, $1.50",
  },
  tvp: {
    name: "TVP (dried soy mince)",
    per: 17.5,
    unit: "kg",
    pack: "Wellness Road textured vegetable protein 400 g, $7",
  },
  tofu: {
    name: "Firm tofu",
    per: 2.5 / 0.3,
    unit: "kg",
    pack: "Coles firm tofu 300 g, $2.50",
  },
  nuttelex: {
    name: "Nuttelex",
    per: 8.9,
    unit: "kg",
    pack: "Nuttelex Buttery 1 kg, $8.90",
  },
  coconut_cream: {
    name: "Coconut cream",
    per: 1.7 / 0.4,
    unit: "L",
    pack: "Coles Simply coconut cream 400 mL, $1.70",
  },
} satisfies Record<string, Price>;

export type PriceKey = keyof typeof PRICES;

// Something in the meal: an amount of a priced item, or free (left out,
// cooking water), or a plant version we don't claim a price for because it
// usually costs more.
export type Part =
  | { what: string; items: [PriceKey, number][] }
  | { what: string; free: true }
  | { what: string; dearer: true };

export type Swap = {
  from: Part;
  to: Part;
  tip?: string;
};

export type Meal = {
  key: string;
  name: string;
  emoji: string;
  // Other names people search for.
  aka: string[];
  serves: number;
  swaps: Swap[];
  // The main swap costs more, so don't headline the small savings.
  costsMore?: boolean;
  note?: string;
};

export function costOf(p: Part): number | null {
  if ("free" in p) return 0;
  if ("dearer" in p) return null;
  return p.items.reduce((sum, [k, q]) => sum + PRICES[k].per * q, 0);
}

export type Verdict = "cheaper" | "dearer" | "same";

// A swap only counts as cheaper when it saves at least 10c and 5%.
export function verdictOf(s: Swap): Verdict {
  const a = costOf(s.from);
  const b = costOf(s.to);
  if (b === null) return "dearer";
  if (a === null) return "same";
  if (a - b >= 0.1 && b <= a * 0.95) return "cheaper";
  if (b - a >= 0.1) return "dearer";
  return "same";
}

// Savings for the whole meal, counting only swaps with a price on both sides.
export function mealSavings(m: Meal) {
  let from = 0;
  let to = 0;
  const dearer: string[] = [];
  for (const s of m.swaps) {
    const a = costOf(s.from);
    const b = costOf(s.to);
    if (b === null) dearer.push(s.to.what);
    if (a === null || b === null) continue;
    from += a;
    to += b;
  }
  return { from, to, saved: from - to, dearer };
}

const meat = (what: string, key: PriceKey, qty: number): Part => ({
  what,
  items: [[key, qty]],
});
const mix = (what: string, ...items: [PriceKey, number][]): Part => ({
  what,
  items,
});
const free = (what: string): Part => ({ what, free: true });
const dearer = (what: string): Part => ({ what, dearer: true });

export const MEALS: Meal[] = [
  {
    key: "bolognese",
    name: "Spaghetti bolognese",
    emoji: "🍝",
    aka: ["spag bol", "bolognaise", "pasta", "mince", "ragu"],
    serves: 4,
    swaps: [
      {
        from: meat("500 g beef mince", "beef_mince", 0.5),
        to: meat("2 cans lentils, drained", "lentils", 2),
        tip: "Or 200 g dried red lentils ($0.80) simmered in the sauce for 20 minutes.",
      },
      {
        from: meat("40 g grated cheese on top", "cheese", 0.04),
        to: free("Leave it off, or fresh basil"),
      },
    ],
  },
  {
    key: "chilli",
    name: "Chilli con carne",
    emoji: "🌶️",
    aka: ["chili", "chilli beans", "mince", "mexican"],
    serves: 4,
    swaps: [
      {
        from: meat("500 g beef mince", "beef_mince", 0.5),
        to: mix(
          "1 can black beans + 1 can lentils",
          ["black_beans", 1],
          ["lentils", 1],
        ),
        tip: "Keep the kidney beans you'd already use. A spoon of cocoa or soy sauce adds the deep, meaty flavour.",
      },
      {
        from: meat("50 g grated cheese", "cheese", 0.05),
        to: free("Leave it off, or fresh coriander and lime"),
      },
    ],
  },
  {
    key: "tacos",
    name: "Tacos and nachos",
    emoji: "🌮",
    aka: ["taco", "nachos", "burrito", "mexican", "mince"],
    serves: 4,
    swaps: [
      {
        from: meat("500 g beef mince", "beef_mince", 0.5),
        to: mix(
          "1 can black beans + 1 can lentils",
          ["black_beans", 1],
          ["lentils", 1],
        ),
        tip: "Mash half the beans with the taco seasoning so it holds together.",
      },
      {
        from: meat("100 g grated cheese", "cheese", 0.1),
        to: free("Leave it off, or salsa and lime"),
      },
    ],
  },
  {
    key: "burgers",
    name: "Burgers",
    emoji: "🍔",
    aka: ["burger", "patties", "rissoles", "mince"],
    serves: 4,
    swaps: [
      {
        from: meat("500 g beef mince", "beef_mince", 0.5),
        to: meat(
          "2 cans black beans, mashed with breadcrumbs",
          "black_beans",
          2,
        ),
        tip: "Bake or fry them firm. A spoon of flour and some oats help them hold.",
      },
      {
        from: meat("4 cheese slices (80 g)", "cheese", 0.08),
        to: free("Leave it off, or extra pickles and sauce"),
      },
    ],
  },
  {
    key: "butter-chicken",
    name: "Butter chicken",
    emoji: "🍛",
    aka: ["curry", "chicken curry", "indian", "tikka masala"],
    serves: 4,
    swaps: [
      {
        from: meat("600 g chicken breast", "chicken_breast", 0.6),
        to: meat("2 cans chickpeas", "chickpeas", 2),
        tip: "Or 1 can chickpeas and 300 g firm tofu ($4 together).",
      },
      {
        from: meat("300 mL thickened cream", "cream", 0.3),
        to: meat("300 mL coconut cream", "coconut_cream", 0.3),
      },
      {
        from: meat("30 g butter", "butter", 0.03),
        to: meat("30 g Nuttelex", "nuttelex", 0.03),
      },
    ],
  },
  {
    key: "curry",
    name: "Chicken curry",
    emoji: "🥘",
    aka: ["curry", "thai curry", "green curry", "red curry", "korma"],
    serves: 4,
    swaps: [
      {
        from: meat("600 g chicken thigh", "chicken_thigh", 0.6),
        to: mix(
          "1 can chickpeas + 1 can lentils",
          ["chickpeas", 1],
          ["lentils", 1],
        ),
        tip: "Add potato or pumpkin chunks so it's just as filling.",
      },
    ],
  },
  {
    key: "stir-fry",
    name: "Chicken stir fry",
    emoji: "🥢",
    aka: ["stirfry", "stir-fry", "noodles", "teriyaki", "honey soy"],
    serves: 4,
    swaps: [
      {
        from: meat("500 g chicken breast", "chicken_breast", 0.5),
        to: meat("600 g firm tofu", "tofu", 0.6),
        tip: "Press it, cube it and fry it first until golden, then add the sauce at the end.",
      },
    ],
    note: "A small saving with chicken breast; bigger if you normally use thigh ($7.25 for 500 g).",
  },
  {
    key: "shepherds-pie",
    name: "Shepherd's pie",
    emoji: "🥧",
    aka: ["cottage pie", "mince", "potato pie"],
    serves: 4,
    swaps: [
      {
        from: meat("500 g beef mince", "beef_mince", 0.5),
        to: meat("2 cans lentils", "lentils", 2),
      },
      {
        from: meat("40 g butter in the mash", "butter", 0.04),
        to: meat("40 g Nuttelex", "nuttelex", 0.04),
      },
      {
        from: meat("100 mL milk in the mash", "milk", 0.1),
        to: free("A splash of the potato cooking water"),
      },
    ],
  },
  {
    key: "lasagne",
    name: "Lasagne",
    emoji: "🫕",
    aka: ["lasagna", "pasta bake", "mince"],
    serves: 6,
    swaps: [
      {
        from: meat("500 g pork and beef mince", "bolognese_mince", 0.5),
        to: meat("2 cans lentils", "lentils", 2),
      },
      {
        from: meat("60 g butter in the white sauce", "butter", 0.06),
        to: meat("60 g Nuttelex", "nuttelex", 0.06),
      },
      {
        from: meat("150 g cheese on top", "cheese", 0.15),
        to: free("Leave it off and bake until golden"),
      },
      {
        from: meat("750 mL milk in the white sauce", "milk", 0.75),
        to: dearer("Unsweetened soy milk"),
      },
    ],
  },
  {
    key: "meatballs",
    name: "Meatballs in tomato sauce",
    emoji: "🧆",
    aka: ["meatballs", "spaghetti and meatballs", "mince"],
    serves: 4,
    swaps: [
      {
        from: meat("500 g pork and beef mince", "bolognese_mince", 0.5),
        to: meat("150 g TVP, soaked in stock", "tvp", 0.15),
        tip: "Mix the soaked TVP with breadcrumbs, a spoon of flour and herbs, roll and bake.",
      },
    ],
  },
  {
    key: "sausage-rolls",
    name: "Sausage rolls",
    emoji: "🥐",
    aka: ["sausage roll", "party food", "pastry"],
    serves: 6,
    swaps: [
      {
        from: meat("500 g pork mince", "pork_mince", 0.5),
        to: meat("2 cans lentils, mashed with breadcrumbs", "lentils", 2),
      },
      {
        from: meat("1 egg to glaze", "egg", 1),
        to: free("A brush of oil"),
      },
    ],
    note: "Many supermarket puff pastries are already made without butter: check the label.",
  },
  {
    key: "fried-rice",
    name: "Fried rice",
    emoji: "🍚",
    aka: ["fried rice", "nasi goreng", "rice"],
    serves: 4,
    swaps: [
      {
        from: meat("200 g bacon", "bacon", 0.2),
        to: meat("300 g firm tofu, crumbled", "tofu", 0.3),
      },
      {
        from: meat("3 eggs", "egg", 3),
        to: free("Leave them out, add extra peas and corn"),
      },
    ],
  },
  {
    key: "soup",
    name: "Chicken and vegetable soup",
    emoji: "🍲",
    aka: ["soup", "chicken soup", "minestrone", "winter"],
    serves: 4,
    swaps: [
      {
        from: meat("400 g chicken thigh", "chicken_thigh", 0.4),
        to: mix(
          "1 can chickpeas + 1 can lentils",
          ["chickpeas", 1],
          ["lentils", 1],
        ),
      },
    ],
  },
  {
    key: "baking",
    name: "Cakes and muffins",
    emoji: "🧁",
    aka: ["baking", "cake", "muffins", "banana bread", "cookies", "biscuits"],
    serves: 12,
    swaps: [
      {
        from: meat("125 g butter", "butter", 0.125),
        to: meat("125 g Nuttelex", "nuttelex", 0.125),
      },
      {
        from: meat("2 eggs", "egg", 2),
        to: free("½ mashed banana or 4 Tbsp apple sauce each"),
        tip: "Or 1 Tbsp ground linseed in 3 Tbsp water per egg, left for 5 minutes. In banana bread, the banana does the work.",
      },
      {
        from: meat("250 mL milk", "milk", 0.25),
        to: dearer("Soy or oat milk"),
      },
    ],
  },
  {
    key: "pancakes",
    name: "Pancakes",
    emoji: "🥞",
    aka: ["pancakes", "pikelets", "breakfast", "crepes"],
    serves: 4,
    swaps: [
      {
        from: meat("2 eggs", "egg", 2),
        to: free("Leave them out, add 1 tsp extra baking powder"),
      },
      {
        from: meat("30 g butter in the pan", "butter", 0.03),
        to: meat("30 g Nuttelex", "nuttelex", 0.03),
      },
      {
        from: meat("375 mL milk", "milk", 0.375),
        to: dearer("Soy or oat milk"),
      },
    ],
  },
  {
    key: "scrambled-eggs",
    name: "Scrambled eggs on toast",
    emoji: "🍳",
    aka: ["eggs", "breakfast", "scrambled", "omelette"],
    serves: 4,
    swaps: [
      {
        from: meat("8 eggs", "egg", 8),
        to: meat("600 g firm tofu, crumbled with turmeric", "tofu", 0.6),
      },
      {
        from: meat("20 g butter", "butter", 0.02),
        to: meat("20 g Nuttelex", "nuttelex", 0.02),
      },
    ],
    note: "Tofu scramble costs a bit more than eggs. It's here so you know: it's worth it for other reasons, not to save money.",
  },
  {
    key: "sausages",
    name: "Sausages and mash",
    emoji: "🌭",
    aka: ["bangers and mash", "snags", "bbq", "sausage sizzle"],
    serves: 4,
    costsMore: true,
    swaps: [
      {
        from: meat("550 g beef sausages", "sausages", 0.55),
        to: dearer("Plant-based sausages"),
        tip: "For a cheaper plate, serve the mash with lentil gravy or baked beans instead.",
      },
      {
        from: meat("40 g butter in the mash", "butter", 0.04),
        to: meat("40 g Nuttelex", "nuttelex", 0.04),
      },
    ],
  },
];

// Ingredient swaps at a glance: cheaper ones, and ones that cost more.
export const CHEAPER_SWAPS: { from: string; to: string; why: string }[] = [
  {
    from: "Mince",
    to: "Canned lentils or beans, dried red lentils, TVP",
    why: "$7.50 of beef mince → $1.90 of lentils",
  },
  {
    from: "Chicken",
    to: "Chickpeas, lentils, firm tofu",
    why: "$6.60 of chicken breast → $3 of chickpeas",
  },
  {
    from: "Butter",
    to: "Nuttelex",
    why: "$14 a kg → $8.90 a kg",
  },
  {
    from: "Cream",
    to: "Coconut cream",
    why: "$8.67 a litre → $4.25 a litre",
  },
  {
    from: "Eggs in baking",
    to: "Banana, apple sauce or ground linseed",
    why: "Usually already in the cupboard",
  },
  {
    from: "Cheese on top",
    to: "Leave it off",
    why: "Free",
  },
];

export const DEARER_SWAPS: { item: string; why: string }[] = [
  {
    item: "Mock meats (burgers, sausages, nuggets)",
    why: "Often cost more than the meat they replace.",
  },
  {
    item: "Vegan cheese",
    why: "Usually costs more than supermarket cheese.",
  },
  {
    item: "Plant milk",
    why: "Usually costs more than supermarket dairy milk.",
  },
  {
    item: "Tofu instead of eggs",
    why: "A bit more than supermarket eggs.",
  },
];

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z0-9 ]/g, " ");

// Every word has to appear in the meal's name, other names or ingredients.
export function searchMeals(q: string): Meal[] {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return MEALS;
  return MEALS.filter((m) => {
    const text = norm(
      [m.name, ...m.aka, ...m.swaps.map((s) => s.from.what)].join(" "),
    );
    return words.every((w) => text.includes(w));
  });
}
