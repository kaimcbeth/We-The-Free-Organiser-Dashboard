-- Fact cards for outreach (Kai, 7 Dec 2026): short facts and answers to
-- common objections for conversations on the street. Drafted from the
-- pre-release Animal Advocate's Handbook (chapters 1-2) and the activism.wtf
-- blog; Kai approves each card before it goes live. Approved cards are public
-- (anyone can read them, each has its own link); drafts are only seen by
-- God / Community Manager.

create table if not exists public.outreach_facts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  kind text not null default 'fact' check (kind in ('fact', 'objection')),
  topic text not null check (topic in ('health', 'nutrition', 'animals', 'environment', 'everyday')),
  question text, -- objections: what someone might ask
  headline text not null, -- the punchy one-liner
  answer text not null, -- 2-3 sentences to say out loud
  source_label text,
  source_url text check (source_url is null or source_url ~ '^https?://'),
  origin text, -- where the draft came from: handbook, blog
  status text not null default 'draft' check (status in ('draft', 'approved', 'hidden')),
  sort_order int not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by_name text
);

alter table public.outreach_facts enable row level security;

drop policy if exists "approved facts for everyone" on public.outreach_facts;
create policy "approved facts for everyone" on public.outreach_facts
  for select to anon, authenticated using (status = 'approved');

drop policy if exists "staff read facts" on public.outreach_facts;
create policy "staff read facts" on public.outreach_facts
  for select to authenticated using (private.is_global_staff());

drop policy if exists "staff write facts" on public.outreach_facts;
create policy "staff write facts" on public.outreach_facts
  for all to authenticated
  using (private.is_global_staff())
  with check (private.is_global_staff());

grant select on public.outreach_facts to anon, authenticated;
grant insert, update, delete on public.outreach_facts to authenticated;

-- Approving stamps who and when; any change bumps updated_at.
create or replace function private.outreach_facts_stamp()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  new.updated_at := now();
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
    new.approved_at := now();
    new.approved_by_name := coalesce(
      (select o.name from organisers o where o.id = auth.uid()),
      new.approved_by_name
    );
  end if;
  return new;
end;
$$;

create or replace trigger outreach_facts_stamp
  before insert or update on public.outreach_facts
  for each row execute function private.outreach_facts_stamp();

-- Starter drafts for Kai to review.
insert into public.outreach_facts
  (slug, kind, topic, question, headline, answer, source_label, source_url, origin, sort_order)
values
-- Health
('healthy-for-all-ages', 'objection', 'health',
 'Is a vegan diet actually healthy?',
 'The world''s biggest body of dietitians says yes, at every age.',
 'The Academy of Nutrition and Dietetics says well-planned vegan diets are healthy and nutritionally adequate for every stage of life. The British Dietetic Association and Dietitians of Canada say the same thing.',
 'Academy of Nutrition and Dietetics position paper (2016)', 'https://pubmed.ncbi.nlm.nih.gov/27886704/', 'handbook', 10),
('vegan-athletes-muscle', 'objection', 'health',
 'Can you build muscle without meat?',
 'Vegans build muscle and strength just as well.',
 'In a 2021 study, vegans and meat-eaters eating the same amount of protein gained the same muscle size and strength from 12 weeks of weight training. Dietitians also say vegan diets suit athletes.',
 'Hevia-Larraín et al., Sports Medicine (2021)', 'https://pubmed.ncbi.nlm.nih.gov/33599941/', 'handbook', 20),
('vegan-endurance', 'fact', 'health', null,
 'Vegans have shown better endurance than meat-eaters.',
 'A 2020 study comparing vegans and meat-eaters found the vegans had higher endurance and VO2 max, with no difference in strength. Eating plants doesn''t hold you back.',
 'Boutros et al., European Journal of Clinical Nutrition (2020)', 'https://pubmed.ncbi.nlm.nih.gov/32332862/', 'handbook', 30),
('vegan-kids', 'objection', 'health',
 'Is it safe for kids to be vegan?',
 'Kids can thrive on a well-planned vegan diet.',
 'The British Dietetic Association says well-planned vegan diets support healthy living in people of all ages, including children. The Academy of Nutrition and Dietetics and Dietitians of Canada agree.',
 'British Dietetic Association (2017)', 'https://www.bda.uk.com/resource/british-dietetic-association-confirms-well-planned-vegan-diets-can-support-healthy-living-in-people-of-all-ages.html', 'handbook', 40),
('vegan-pregnancy', 'objection', 'health',
 'What about during pregnancy?',
 'Dietitians say a vegan diet can be healthy during pregnancy too.',
 'The Academy of Nutrition and Dietetics names pregnancy and breastfeeding among the life stages where a well-planned vegan diet is healthy. As with any pregnancy, it''s worth planning it with a doctor or dietitian.',
 'Academy of Nutrition and Dietetics position paper (2016)', 'https://pubmed.ncbi.nlm.nih.gov/27886704/', 'handbook', 50),
('dietitians-not-vegan-biased', 'objection', 'health',
 'Aren''t those dietitians just biased towards vegans?',
 'If anything it''s the opposite: they''ve been sponsored by meat, dairy and egg groups.',
 'The Academy of Nutrition and Dietetics has taken sponsorship from the beef, lamb, dairy and egg industries over the years. Even so, it still says a well-planned vegan diet is healthy.',
 'Eat Drink Politics report on the Academy''s sponsors (2013)', 'http://graphics8.nytimes.com/packages/pdf/business/AND_Corporate_Sponsorship_Report.pdf', 'handbook', 60),
-- Nutrition
('protein', 'objection', 'nutrition',
 'Where do you get your protein?',
 'Beans, lentils, tofu, tempeh, seitan, nuts: plants have plenty.',
 'Most adults need about 0.8 g of protein per kilo of body weight a day, and people eating enough food on a vegan diet meet that easily. 100 g of tempeh has 18 g of protein, peanuts 25 g and seitan 75 g.',
 'Mariotti & Gardner, Nutrients (2019)', 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6893534/', 'handbook', 10),
('complete-protein', 'objection', 'nutrition',
 'Isn''t plant protein incomplete?',
 'Every plant food has all nine essential amino acids.',
 'The amounts vary from food to food, but eating a mix of foods across the day covers everything. Studies of people eating fully plant-based diets show they get enough of every essential amino acid.',
 'Mariotti & Gardner, Nutrients (2019)', 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6893534/', 'handbook', 20),
('b12', 'objection', 'nutrition',
 'What about B12?',
 'A cheap supplement or fortified foods cover it.',
 'B12 is made by bacteria, not by animals. You need about 2.4 micrograms a day, and studies show supplements keep vegans'' B12 levels healthy.',
 'US National Institutes of Health: Vitamin B12 fact sheet', 'https://ods.od.nih.gov/factsheets/VitaminB12-HealthProfessional/', 'handbook', 30),
('calcium', 'objection', 'nutrition',
 'Don''t you need dairy for calcium?',
 'Sesame, chia, almonds and kale are all packed with calcium.',
 'Adults need about 1,000 to 1,300 mg of calcium a day. 100 g of sesame seeds has 975 mg, chia seeds 631 mg and almonds 269 mg, and calcium-set tofu and fortified plant milks help too.',
 'US National Institutes of Health: Calcium fact sheet', 'https://ods.od.nih.gov/factsheets/Calcium-HealthProfessional/', 'handbook', 40),
('iron', 'objection', 'nutrition',
 'Won''t you be low in iron?',
 'Plants have plenty of iron, and vitamin C helps you absorb it.',
 'Weet-Bix has 9.7 mg of iron per 100 g, cashews 6.7 mg and lentils 3.3 mg. Eating it with vitamin C, like fruit or capsicum, can lift absorption to as much as 22%.',
 'US National Institutes of Health: Iron fact sheet', 'https://ods.od.nih.gov/factsheets/Iron-HealthProfessional/', 'handbook', 50),
('omega-3', 'objection', 'nutrition',
 'Don''t you need fish for omega-3?',
 'Fish get their omega-3 from algae, and so can you.',
 'Flaxseeds, chia seeds and walnuts are rich in ALA omega-3. For DHA, an algae oil supplement is the most reliable source, without the mercury.',
 'Harvard T.H. Chan School of Public Health: Omega-3 fats', 'https://www.hsph.harvard.edu/nutritionsource/what-should-you-eat/fats-and-cholesterol/types-of-fat/omega-3-fats/', 'handbook', 60),
('body-makes-these', 'fact', 'nutrition', null,
 'Cholesterol, creatine, carnitine and taurine: your body makes them itself.',
 'None of these are essential nutrients, so you don''t need to eat them. Athletes who want extra creatine take a vegan supplement, which is how most meat-eating athletes get theirs anyway.',
 'US Institute of Medicine: Dietary Reference Intakes', 'https://nap.nationalacademies.org/catalog/11537/dietary-reference-intakes-the-essential-guide-to-nutrient-requirements', 'handbook', 70),
('vitamin-d', 'fact', 'nutrition', null,
 'Vitamin D comes from the sun, not from animals.',
 'Your skin makes vitamin D in sunlight. If you don''t get much sun, fortified foods, UV-exposed mushrooms or a supplement cover the 15 micrograms a day you need.',
 'US National Institutes of Health: Vitamin D fact sheet', 'https://ods.od.nih.gov/factsheets/VitaminD-HealthProfessional/', 'handbook', 80),
('iodine', 'fact', 'nutrition', null,
 'Iodised salt or a bit of nori covers your iodine.',
 'You need about 150 micrograms of iodine a day for your thyroid. Iodised salt or seaweed like nori gives you enough on a fully plant-based diet.',
 'Harvard T.H. Chan School of Public Health: Iodine', 'https://www.hsph.harvard.edu/nutritionsource/iodine/', 'handbook', 90),
('zinc', 'fact', 'nutrition', null,
 'Seeds, nuts and legumes are full of zinc.',
 'Adults need 8 to 11 mg of zinc a day. 100 g of hemp seeds has 10 mg, pumpkin seeds 7.8 mg and cashews 5.7 mg.',
 'US National Institutes of Health: Zinc fact sheet', 'https://ods.od.nih.gov/factsheets/Zinc-HealthProfessional/', 'handbook', 100),
('vitamin-a', 'fact', 'nutrition', null,
 'One sweet potato covers a day''s vitamin A.',
 'Plants give you vitamin A as beta-carotene, which your body turns into vitamin A. 100 g of sweet potato has 961 micrograms, more than the 700 to 900 adults need in a day.',
 'US National Institutes of Health: Vitamin A fact sheet', 'https://ods.od.nih.gov/factsheets/VitaminA-HealthProfessional/', 'handbook', 110),
-- Animals
('happy-lives', 'objection', 'animals',
 'Isn''t it fine if they had a good life?',
 'Most farmed animals are killed before their first birthday.',
 'Meat chickens are killed at about 6 weeks old, pigs at 6 months and lambs at 3 to 6 months. Cows can live to 20, but most are killed at 1 or 2.',
 'We The Free: Debunking myths about veganism', 'https://activism.wtf/blog/debunking-myths-and-misconceptions-about-veganism', 'blog', 10),
('83-billion', 'fact', 'animals', null,
 'About 83 billion land animals are killed for food every year.',
 'That''s more than ten animals for every person on Earth, every single year, and it doesn''t count fish. Each one is an individual who didn''t want to die.',
 'Viva: How many animals are killed for food', 'https://viva.org.uk/animals/number-animals-killed/', 'blog', 20),
('dairy-calves', 'objection', 'animals',
 'Milk doesn''t hurt the cow, does it?',
 'Cows only make milk after having a calf, and the calf is taken away.',
 'Dairy cows are made pregnant every year so they keep producing milk, and their calves are taken from them so we can drink it. When their milk drops off after about 5 to 7 years, they''re sent to slaughter.',
 'We The Free: Debunking myths about veganism', 'https://activism.wtf/blog/debunking-myths-and-misconceptions-about-veganism', 'blog', 30),
('male-chicks', 'objection', 'animals',
 'What about free-range eggs?',
 'Hatcheries kill the male chicks on their first day, free-range included.',
 'Males don''t lay eggs and aren''t the breed raised for meat, so they''re gassed or ground up as soon as they''re sorted: around 7 billion a year worldwide. Free-range and caged hens come from the same hatcheries.',
 'We The Free: Why don''t vegans eat backyard eggs?', 'https://activism.wtf/blog/why-dont-vegans-eat-backyard-eggs', 'blog', 40),
('backyard-eggs', 'objection', 'animals',
 'What about eggs from my own backyard chickens?',
 'Hens were bred to lay 300 eggs a year, and it wears their bodies out.',
 'Their wild relatives lay 10 to 20 eggs a year. Laying that many drains hens of calcium and causes painful problems, so feeding the eggs back to them helps them stay healthy.',
 'We The Free: Why don''t vegans eat backyard eggs?', 'https://activism.wtf/blog/why-dont-vegans-eat-backyard-eggs', 'blog', 50),
('plants-feel-pain', 'objection', 'animals',
 'Don''t plants feel pain too?',
 'Plants have no brain, no nerves and no pain receptors.',
 'Pain needs a nervous system, and plants don''t have one. Even if they did, far more plants die to feed farmed animals than to feed people directly.',
 'Sentient Media: Do plants feel pain?', 'https://sentientmedia.org/do-plants-feel-pain/', 'blog', 60),
('crop-deaths', 'objection', 'animals',
 'Don''t vegans kill animals in crop harvests?',
 'Far fewer: most crops are grown to feed farmed animals.',
 'Most of the world''s soy is fed to farmed animals, not people. Eating plants directly needs much less farmland, so fewer animals die in fields and fewer habitats are cleared.',
 'Our World in Data: Land use and diets', 'https://ourworldindata.org/land-use-diets', 'blog', 70),
('angora-fur', 'fact', 'animals', null,
 'Angora rabbits are plucked every three months, usually while awake.',
 'About 90% of angora comes from factory farms, where rabbits are tied down and plucked bare for two to three years before being killed. Plenty of soft fabrics need no animals at all.',
 'We The Free: Rabbit fur, the horror behind luxury', 'https://activism.wtf/blog/rabbit-fur-horror-behind-luxury', 'blog', 80),
-- Environment
('land-75', 'fact', 'environment', null,
 'If the world ate plants, farmland could shrink by 75%.',
 'That frees up an area about the size of the US, China, the EU and Australia combined, while still feeding everyone. That land could go back to forest and wildlife.',
 'Our World in Data: Land use and diets', 'https://ourworldindata.org/land-use-diets', 'blog', 10),
('local-meat', 'objection', 'environment',
 'Isn''t local, grass-fed meat fine for the planet?',
 'What you eat matters far more than how far it travelled.',
 'Transport is only a small slice of most foods'' emissions, so swapping beef for plants cuts far more than buying beef locally. Beef also uses more land than any other food.',
 'Our World in Data: Food choice vs eating local', 'https://ourworldindata.org/food-choice-vs-eating-local', 'blog', 20),
-- Everyday
('personal-choice', 'objection', 'everyday',
 'Isn''t it a personal choice?',
 'A choice stops being personal when someone else gets hurt.',
 'We don''t call kicking a dog a personal choice, because there''s a victim. Animals are the ones paying for this choice, so it''s worth a second look.',
 'We The Free: Debunking myths about veganism', 'https://activism.wtf/blog/debunking-myths-and-misconceptions-about-veganism', 'blog', 10),
('too-expensive', 'objection', 'everyday',
 'Isn''t it expensive?',
 'Rice, beans, lentils, oats and veg are some of the cheapest food in the shop.',
 'A few fancy mock meats cost more, but the staples of a vegan diet are cheap. Plenty of people find their grocery bill goes down.',
 'We The Free: Debunking myths about veganism', 'https://activism.wtf/blog/debunking-myths-and-misconceptions-about-veganism', 'blog', 20),
('vegans-extreme', 'objection', 'everyday',
 'Isn''t veganism a bit extreme?',
 'Vegans eat plants. The slaughterhouse is the extreme part.',
 'Most of us already believe hurting animals for no good reason is wrong. Veganism is just living in line with that.',
 'We The Free: Debunking myths about veganism', 'https://activism.wtf/blog/debunking-myths-and-misconceptions-about-veganism', 'blog', 30)
on conflict (slug) do nothing;
