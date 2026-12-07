-- Fact cards: no one-liner (Kai, 7 Dec 2026). Objections are just the
-- question, the spoken answer and the source; facts keep headline as their title.
alter table public.outreach_facts alter column headline drop not null;

update public.outreach_facts f set headline = null, answer = v.answer
from (values
  ('healthy-for-all-ages', 'Yes. The Academy of Nutrition and Dietetics, the world''s biggest body of dietitians, says well-planned vegan diets are healthy and nutritionally adequate at every stage of life. The British Dietetic Association and Dietitians of Canada say the same.'),
  ('vegan-athletes-muscle', 'Yes, just as well. In a 2021 study, vegans and meat-eaters eating the same amount of protein gained the same muscle size and strength from 12 weeks of weight training.'),
  ('vegan-kids', 'Yes, kids can thrive on a well-planned vegan diet. The British Dietetic Association says it supports healthy living at all ages, including children, and the Academy of Nutrition and Dietetics agrees.'),
  ('vegan-pregnancy', 'Dietitians say it can be healthy then too. The Academy of Nutrition and Dietetics names pregnancy and breastfeeding among the life stages where a well-planned vegan diet works. As with any pregnancy, plan it with a doctor or dietitian.'),
  ('dietitians-not-vegan-biased', 'If anything it''s the opposite. The Academy of Nutrition and Dietetics has taken sponsorship from beef, dairy and egg groups over the years, and it still says a well-planned vegan diet is healthy.'),
  ('protein', 'Beans, lentils, tofu, tempeh, seitan and nuts. Most adults need about 0.8 g per kilo of body weight a day, which a vegan diet covers easily: 100 g of tempeh has 18 g, peanuts 25 g and seitan 75 g.'),
  ('complete-protein', 'No, every plant food has all nine essential amino acids, just in different amounts. Eating a mix of foods across the day covers everything.'),
  ('b12', 'A cheap supplement or fortified foods cover it. B12 is made by bacteria, not animals; you need about 2.4 micrograms a day, and supplements keep vegans'' levels healthy.'),
  ('calcium', 'No. 100 g of sesame seeds has 975 mg of calcium, chia 631 mg and almonds 269 mg, and calcium-set tofu and fortified plant milks help too. Adults need about 1,000 to 1,300 mg a day.'),
  ('iron', 'Plants have plenty: Weet-Bix has 9.7 mg per 100 g, cashews 6.7 mg and lentils 3.3 mg. Eating them with vitamin C, like fruit or capsicum, can lift absorption to as much as 22%.'),
  ('omega-3', 'Fish get their omega-3 from algae, and so can you. Flaxseeds, chia and walnuts have ALA omega-3, and an algae oil supplement gives you DHA without the mercury.'),
  ('happy-lives', 'Most farmed animals are killed before their first birthday. Meat chickens at about 6 weeks, pigs at 6 months, lambs at 3 to 6 months; cows can live to 20 but most are killed at 1 or 2.'),
  ('dairy-calves', 'Cows only make milk after having a calf, and the calf is taken away so we can drink it. They''re made pregnant every year, and when their milk drops off after about 5 to 7 years they''re sent to slaughter.'),
  ('male-chicks', 'Free-range hens come from the same hatcheries as caged ones, and those hatcheries kill the male chicks on day one. Males don''t lay eggs and aren''t the meat breed, so around 7 billion a year are gassed or ground up.'),
  ('backyard-eggs', 'Hens were bred to lay around 300 eggs a year, when their wild relatives lay 10 to 20. That drains their calcium and causes painful problems, so feeding the eggs back to them helps them stay healthy.'),
  ('plants-feel-pain', 'Plants have no brain, no nerves and no pain receptors, and pain needs a nervous system. Even if they did, far more plants die to feed farmed animals than to feed people directly.'),
  ('crop-deaths', 'Far fewer, because most crops are grown to feed farmed animals. Most of the world''s soy goes to animals, so eating plants directly needs much less farmland: fewer animals die in fields and less habitat is cleared.'),
  ('local-meat', 'What you eat matters far more than how far it travelled. Transport is a small slice of most foods'' emissions, so swapping beef for plants cuts far more than buying it locally.'),
  ('personal-choice', 'A choice stops being personal when someone else gets hurt. We don''t call kicking a dog a personal choice, because there''s a victim, and here the animals are the ones paying.'),
  ('too-expensive', 'Rice, beans, lentils, oats and veg are some of the cheapest food in the shop. A few fancy mock meats cost more, but plenty of people find their grocery bill goes down.'),
  ('vegans-extreme', 'Vegans eat plants; the slaughterhouse is the extreme part. Most of us already believe hurting animals for no good reason is wrong, and veganism is just living in line with that.')
) as v(slug, answer)
where f.slug = v.slug;

update public.outreach_facts set headline = null where kind = 'objection';
