// "How much do you save eating vegan?" (Kai, 14 Dec 2026: "a resource on
// labs that shows (evidence based) exactly how much money someone saves eating
// vegan vs non-vegan", plus "an inbuilt calculator for someone's
// weekly/fortnightly/monthly shopping bill"). Public page /savings.
//
// Activists quote this, so every number here is checked against its source
// (13–14 Dec 2026). If you change a figure, check the source again.

export type Period = "week" | "fortnight" | "month";

export const PERIODS: { key: Period; label: string; perYear: number }[] = [
  { key: "week", label: "Weekly", perYear: 52 },
  { key: "fortnight", label: "Fortnightly", perYear: 26 },
  { key: "month", label: "Monthly", perYear: 12 },
];

// The calculator's three estimates, as a share of the grocery bill.
export type Estimate = {
  key: string;
  label: string;
  low: number; // fraction of the bill
  high: number; // same as low when it's one number
  from: string; // which study, in a few words
  why: string;
};

export const ESTIMATES: Estimate[] = [
  {
    key: "cautious",
    label: "Cautious",
    low: 0.1,
    high: 0.1,
    from: "US trial, compared with the control group",
    // 0.90 / 9.31 = 9.7%
    why: "The vegan group's food costs fell US$0.90 a day more than the group who didn't change their diet (from US$9.31 a day), about 10%.",
  },
  {
    key: "trial",
    label: "Trial result",
    low: 0.16,
    high: 0.16,
    from: "US trial, vegan group",
    // (9.31 − 7.80) / 9.31 = 16.2%
    why: "People who went vegan for 16 weeks spent 16% less on food: US$9.31 a day down to US$7.80.",
  },
  {
    key: "oxford",
    label: "Oxford modelling",
    low: 0.22,
    high: 0.34,
    from: "Oxford study, high-income countries",
    why: "Healthy plant-based diets cost 22–34% less than what people eat now in countries like Australia. Vegan was the cheapest version: up to a third less.",
  },
];

export function yearly(amount: number, period: Period) {
  const p = PERIODS.find((x) => x.key === period);
  return amount * (p?.perYear ?? 52);
}

export type Study = {
  key: string;
  tag: string; // e.g. "Oxford · 2021"
  title: string;
  headline: string; // the number to quote
  what: string; // what the study did
  findings: string[];
  caveats: string[];
  cite: string; // short citation
  links: { label: string; url: string }[];
};

export const STUDIES: Study[] = [
  {
    key: "oxford",
    tag: "Oxford · 2021",
    title: "The Oxford study: up to a third cheaper",
    headline:
      "In high-income countries like Australia, vegan diets were the most affordable, cutting food costs by up to one third.",
    what: "University of Oxford researchers priced healthy, sustainable diets (vegan, vegetarian, flexitarian, pescatarian and more) against what people currently eat in 150 countries, using World Bank food price data.",
    findings: [
      "Healthy diets built around plants cost 22–34% less than current diets in upper-middle and high-income countries, on average.",
      "Vegan and vegetarian versions were generally the cheapest. Oxford's summary: vegan diets up to one third cheaper, vegetarian a close second.",
      "Flexitarian (low meat and dairy) was 14% cheaper. Pescatarian was the most expensive, up to 2% more.",
    ],
    caveats: [
      "It's a model of healthy diets, not a record of what real vegans spend.",
      "It priced whole foods only: highly processed meat replacements, restaurants and takeaway weren't included.",
      "In lower-income countries the picture is different: these diets cost more than what people eat now.",
    ],
    cite: "Springmann M, Clark MA, Rayner M, Scarborough P, Webb P. The global and regional costs of healthy and sustainable dietary patterns: a modelling study. The Lancet Planetary Health, November 2021.",
    links: [
      {
        label: "The study (Lancet Planetary Health)",
        url: "https://doi.org/10.1016/S2542-5196(21)00251-5",
      },
      {
        label: "Oxford's summary",
        url: "https://www.ox.ac.uk/news/2021-11-11-sustainable-eating-cheaper-and-healthier-oxford-study",
      },
    ],
  },
  {
    key: "trial",
    tag: "US trial · 2023",
    title: "A real-world trial: 16% off the food bill",
    headline:
      "People who went vegan cut their food costs by 16%, about US$1.51 a day or roughly US$550 a year.",
    what: "A randomised trial with 244 adults with overweight in Washington, DC. Half switched to a low-fat vegan diet for 16 weeks, half made no changes. Their food records were priced with US Department of Agriculture data.",
    findings: [
      "The vegan group's food costs fell from US$9.31 to US$7.80 a day (16%).",
      "Compared with the group who didn't change, the difference was US$0.90 a day (about 10%), because the other group's spending dipped a little too.",
      "Spending on meat fell US$1.77 a day and dairy US$0.74, while vegetables (+US$1.03), fruit (+US$0.40), legumes and whole grains (+US$0.30 each) went up.",
    ],
    caveats: [
      "The people were research volunteers with overweight, so they may not be typical shoppers.",
      "US prices, and diets were self-reported.",
      "Run by the Physicians Committee for Responsible Medicine, which promotes plant-based eating, and published in a peer-reviewed journal.",
    ],
    cite: "Kahleova H, Sutton M, Maracine C, et al. Vegan Diet and Food Costs Among Adults With Overweight: A Secondary Analysis of a Randomized Clinical Trial. JAMA Network Open, September 2023.",
    links: [
      {
        label: "The study (JAMA Network Open)",
        url: "https://jamanetwork.com/journals/jamanetworkopen/fullarticle/2808910",
      },
    ],
  },
  {
    key: "australia",
    tag: "Australia · 2026",
    title: "Australian modelling: about A$1,358 a household",
    headline:
      "A fully plant-based diet cut average household food spending by about A$1,358 in Australian modelling with 2026 Woolworths prices.",
    what: "Australia's Hidden Food Bill, by Bryant Research for ProVeg Australia, presented at Parliament House in November 2026. It took what Australians eat now (ABS 2023 nutrition survey) and priced four more plant-based options with Woolworths prices from April–July 2026.",
    findings: [
      "Fully plant-based: about A$1,358 lower household food spending.",
      "Plant-based lunches only: about A$611 a year.",
      "One plant-based day a week: about A$194 a year.",
    ],
    caveats: [
      "It's a model, not measured spending.",
      "Commissioned by ProVeg, a group that promotes plant-based eating, and not peer reviewed. We've only seen it reported in the news so far, not the full report.",
      "The lunch option swaps in some meat substitutes; the vegan option keeps junk food and sugary drinks.",
    ],
    cite: "Bryant Research for ProVeg Australia. Australia's Hidden Food Bill. November 2026 (as reported by vegconomist and Green Queen).",
    links: [
      {
        label: "News report (vegconomist)",
        url: "https://vegconomist.com/politics-law/proveg-australia-puts-a18b-health-value-plant-based-lunches-push-national-food-campaign/",
      },
      {
        label: "News report (Green Queen)",
        url: "https://www.greenqueen.com.hk/proveg-australia-plant-based-diet-lunches-health-emissions-alternative-proteins/",
      },
    ],
  },
  {
    key: "portugal",
    tag: "Portugal · 2022",
    title: "What people actually spend",
    headline:
      "In a survey of 1,040 people in Portugal, plant-based eaters, and vegans most of all, spent less on food than everyone else.",
    what: "An online survey, representative of Portugal's population, comparing food spending between vegans, vegetarians, flexitarians and meat eaters.",
    findings: [
      "Being vegan was linked to lower food spending.",
      "Plant-based eaters spent less than all the other groups.",
    ],
    caveats: [
      "A survey: it shows a link, not that going vegan caused the lower spending (income, age and household size all play a part).",
      "It doesn't give a dollar or percentage figure to quote.",
    ],
    cite: "Pais DF, Marques AC, Fuinhas JA. The cost of healthier and more sustainable food choices: Do plant-based consumers spend more on food? Agricultural and Food Economics, 2022.",
    links: [
      {
        label: "The study (Agricultural and Food Economics)",
        url: "https://doi.org/10.1186/s40100-022-00224-9",
      },
    ],
  },
];

// The fair counterpoint: be ready for it.
export const COUNTERPOINT = {
  title: "When vegan costs more",
  text: "Processed swaps can cost more than the meat they replace. Which? in the UK (2022) found vegan sausages and burgers often cost about twice as much per 100 g as the meat versions, and CHOICE in Australia (2021) found plant-based versions of processed foods often cost more than the regular ones, some about double. The savings in the studies come from beans, lentils, chickpeas, tofu, grains, fruit and vegetables. Mock meats are fine; just not every meal.",
  links: [
    {
      label: "Which? (UK)",
      url: "https://www.which.co.uk/news/article/plant-based-alternatives-can-cost-twice-as-much-as-meat-which-finds-a4AzY8r4gTpO",
    },
    {
      label: "CHOICE (Australia)",
      url: "https://www.choice.com.au/food-and-drink/meat-fish-and-eggs/meat-substitutes/articles/plant-based-food",
    },
  ],
};

// The line to say at a stall.
export const SAY_IT =
  "Studies keep finding vegan food bills come out lower: 16% lower in a US trial, and up to a third cheaper in Oxford's research for countries like Australia. The trick is eating mostly beans, grains, veggies and tofu rather than lots of mock meats.";
