// "Facts & info for outreach" in Resources (Kai, 7 Dec 2026: "start a thing
// in the resource hub for facts and info for outreach"). Facts, research and
// handbooks to have on hand for conversations at outreach.
//
// To add one: put the file in /files (not public/: those files are only for
// signed-in people, served by src/app/files/[name]/route.ts), add it to
// MEMBER_FILES there, then add a line here. A plain link (https://…) works
// too.
export type OutreachFact = {
  title: string;
  emoji?: string;
  about: string;
  file: string; // "/files/<name>" or a link
  tip?: string; // small line under, e.g. "PDF · 24 pages"
  tag?: string; // e.g. "Pre-release"
};

export const OUTREACH_FACTS: OutreachFact[] = [
  {
    title: "Fact cards for the street",
    emoji: "💬",
    about:
      "Quick answers to the questions people ask at outreach, each with its source. Search or pick a topic; works with no signal once opened, and every card has a link to share.",
    file: "/facts",
    tip: "Public: anyone can open these",
  },
  {
    title: "Plants vs animals: nutrients",
    emoji: "🩸",
    about:
      "Nutrients in common plant and animal foods side by side, per 100 g or per 100 calories, against the daily target for women and men. Pick a nutrient from the menu: iron and zinc so far, more coming.",
    file: "/outreach",
    tip: "Public: anyone can open and share it",
  },
  {
    title: "How much do you save eating vegan?",
    emoji: "🛒",
    about:
      "What the research says about grocery bills (Oxford, a US trial, Australian modelling), with a calculator: type in a shopping bill and see the yearly savings.",
    file: "/savings",
    tip: "Public: anyone can open and share it",
  },
  {
    title: "Plant-based athletes",
    emoji: "🏋️",
    about:
      "Scroll through top athletes fuelled by plants, Instagram style, with a bit about each one. Handy when someone asks about protein or strength.",
    file: "/athletes",
    tip: "Public: anyone can open this",
  },

  {
    title: "The Animal Advocate's Handbook: chapters 1 and 2",
    emoji: "📘",
    tag: "Pre-release",
    about:
      "Australian edition. Health on a vegan diet (athletes, children, pregnancy) and the nutrients people ask about, from B12 and calcium to protein, with the research behind each.",
    file: "/files/animal-advocates-handbook",
    tip: "PDF · 24 pages · for members only, please don't share it outside We The Free yet",
  },
];
