// We The Free Team Grant Agreement (Australia 2026), from Kai's Word file
// "Australia_Team_Grant_Agreement_2026.docx" (3 Dec 2026), word for word.
// Organisers sign it in the Hub after locking in their kit (Build Your Kit).
// A new wording needs a new VERSION: signed copies keep the text they signed
// (grant_agreements.text, 0267).

export const GRANT_AGREEMENT_VERSION = "AU-2026";
export const GRANT_AGREEMENT_TITLE = "Team Grant Agreement";
// Amounts in the agreement are in USD (We The Free's base currency). The
// local currency for this version, shown beside them as a guide at today's
// rate (Kai, 3 Dec 2026). Not part of the signed text.
export const GRANT_LOCAL_CURRENCY = { code: "AUD", symbol: "A$" };

export const GRANT_AGREEMENT_INTRO =
  "Individual We The Free (WTF) teams may apply for funding to be directed towards equipment, materials, and prize purchases. At the discretion of WTF and given available funding, WTF may choose to provide funding for use by individual teams. Under these circumstances, rules will be agreed and adhered to for the use of provided funding. These rules are enforced because of our duty to ensure fiscal responsibility on behalf of nonhuman animals who we collectively advocate for. Rules are set out as follows:";

export type Clause = { text: string; sub?: string[] };

export const GRANT_AGREEMENT_CLAUSES: Clause[] = [
  {
    text: "Unless otherwise agreed in writing, equipment purchased using a Grant received from We The Free C.I.C. remains the property of We The Free C.I.C.",
    sub: [
      "This only applies where the WTF Grant covers more than 50% of the purchase cost of the equipment.",
      "This only applies to purchases above £50 GBP or $65 USD in value.",
    ],
  },
  {
    text: "We permit equipment purchased by We The Free be used for other events where the objective is vegan advocacy, however:",
    sub: [
      "Equipment should be mostly used (more than 50% for We The Free events).",
      "The WTF Organizer should be present at the event and is responsible for ensuring the equipment is taken care of.",
    ],
  },
  {
    text: "Should the organizer's voluntary role with We The Free end, the equipment will be returned in similar condition to how it was originally received, excluding “wear and tear” that reasonably occurs from its intended use.",
    sub: [
      "WTF may choose to pass the equipment onto another organizer of the same team, or another nearby WTF volunteer team.",
    ],
  },
  {
    text: "WTF may request equipment return at any time and the organizer is required to oblige.",
    sub: [
      "WTF will arrange for equipment to be collected by another volunteer, or by a courier at WTF's expense.",
      "Failure to return equipment within 14 days of being asked to do so will be considered as theft, and may be reported to local authorities.",
    ],
  },
  {
    text: "The allocated funds must be used within 12 months or WTF may request the return of remaining funds.",
  },
  {
    text: "You agree to the following record keeping measures:",
    sub: [
      "You will keep receipts for all items purchased with the grant, for a period of 12 months",
      "You will detail all spends on your team's finance tracker spreadsheet which we have created for you.",
    ],
  },
  {
    text: "If you received funding through an individual or team fundraiser, you agree to:",
    sub: [
      "Represent WTF in good faith and spend the funds in alignment with WTF's mission and values.",
      "If the team is disbanded before half of the team's allocated funds are spent, WTF will disburse the remaining amount raised, excluding the portion contributed by WTF's matching funds. The remaining amount of matching funds will be distributed to nearby teams.",
    ],
  },
];

// The whole agreement as plain text: saved with every signature and sent in
// the email, so there's a record of exactly what was signed.
export function grantAgreementText(): string {
  const letters = "abcdefghij";
  return [
    `We The Free ${GRANT_AGREEMENT_TITLE} (${GRANT_AGREEMENT_VERSION})`,
    "",
    GRANT_AGREEMENT_INTRO,
    "",
    ...GRANT_AGREEMENT_CLAUSES.flatMap((c, n) => [
      `${n + 1}. ${c.text}`,
      ...(c.sub ?? []).map((s, i) => `   ${letters[i]}. ${s}`),
    ]),
  ].join("\n");
}
