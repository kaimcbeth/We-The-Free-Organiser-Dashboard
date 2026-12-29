// What's new in We The Free Labs (called the Movement Hub until 11 Dec 2026). Each change says who it's for:
//   organiser      – shown to Organisers and up (plain language)
//   regional_lead  – Regional Support Leads and God Mode
//   god            – God Mode only (the technical detail)
// Newest first. Add to this whenever something ships.

export type ChangeLevel = "organiser" | "regional_lead" | "god";
export type Change = { level: ChangeLevel; text: string };
export type Release = { date: string; title: string; changes: Change[] };

// What's being worked on next (shown at the top of What's new).
export const COMING_SOON: { title: string; text: string }[] = [
  {
    title: "Dealing with trolls and harassment at events",
    text: "A guide for handling hecklers, trolls and harassment at events: how to stay calm, keep members and the public safe, when to step in or walk away, and when to call for help.",
  },
  {
    title: "Fuller member feedback form",
    text: "More questions for members (training, events, how supported they feel), with results you can compare over time.",
  },
  {
    title: "Fuller briefing and debrief guides",
    text: "Much more detailed guides for running the member briefing before outreach and the debrief after.",
  },
  {
    title: "More in Resources & Training",
    text: "Our theory of change and a code of conduct.",
  },
  {
    title: "Nearby communities: shared members",
    text: "Link communities that share members (like Sydney and Parramatta) so the same person can be checked in at either, with one history across both and no duplicates.",
  },
  {
    title: "Outreach training framework",
    text: "A step-by-step training path for new outreach members, in Resources & Training.",
  },
  {
    title: "Equipment set-up and pack-down",
    text: "How to set up the Movie Challenge gear and pack it away (what to buy is in the Equipment guide now).",
  },
  {
    title: "Planning guides for community events",
    text: "Step-by-step guides for running socials, dinners, co-working and other community events.",
  },
];

export const CHANGELOG: Release[] = [
  {
    date: "2026-12-29",
    title: "Satiety Index card in the Outreach Companion",
    changes: [
      {
        level: "organiser",
        text: 'New in the Outreach Companion: Satiety Index, for "vegan food isn\'t filling". The 5 most filling plant and animal foods from the Holt 1995 study, side by side, per 100 g, per 100 calories, per meal or per dollar; tap a food for the sources and the maths. Anyone can open it at /satiety.',
      },
    ],
  },
  {
    date: "2026-12-29",
    title: "The Bible card in the Outreach Companion",
    changes: [
      {
        level: "organiser",
        text: "New in the Outreach Companion: The Bible, a card for talking with Christians. Five verses (Genesis 1:29, Matthew 19:8, Proverbs 12:10, James 4:17, Isaiah 11:9); tap one for the full King James passage and notes. Anyone can open it at /bible.",
      },
    ],
  },
  {
    date: "2026-12-29",
    title: "Protein card in the Outreach Companion",
    changes: [
      {
        level: "organiser",
        text: "New in the Outreach Companion: a protein card comparing pea protein, TVP, tempeh, firm tofu and lentils with whey, beef steak, chicken breast, tuna and eggs, per 100 g, per 100 calories, per meal (with the cost) or per $1 at Coles, for women, men or someone building muscle. Beef steak has a red meat warning. Anyone can open it at /protein.",
      },
    ],
  },
  {
    date: "2026-12-28",
    title: "Vitamin A card in the Outreach Companion",
    changes: [
      {
        level: "organiser",
        text: "New in the Outreach Companion: a vitamin A card comparing carrot, sweet potato, spinach, pumpkin and kale with butter, cheddar, eggs, milk and sardines, per 100 g, per 100 calories, per meal (with the cost) or per $1 at Coles. Anyone can open it at /vitamin-a.",
      },
    ],
  },
  {
    date: "2026-12-28",
    title: "Outreach Companion: essential vs non-essential",
    changes: [
      {
        level: "organiser",
        text: "New in the Outreach Companion: an essential vs non-essential list at /nutrients. It shows every nutrient you need to eat and the non-essential ones, split by whether they come from plants or animals. Creatine is in it too, and still on the menu.",
      },
      {
        level: "organiser",
        text: "On the creatine card, pork, lamb and beef carry a Warning tag in Per meal. Tap it to see how many times over the Heart Foundation, Dietary Guidelines and World Cancer Research Fund red meat limits 5 g of creatine a day would be.",
      },
      {
        level: "organiser",
        text: "The $ view on the iron, zinc, iodine, vitamin B6 and creatine cards now shows the cost per meal under each number.",
      },
    ],
  },
  {
    date: "2026-12-28",
    title: "Outreach Companion: cost per meal",
    changes: [
      {
        level: "organiser",
        text: "The Outreach Companion's Per meal view now shows what each meal costs at Coles next to its calories, on the iron, zinc, iodine, vitamin B6 and creatine cards.",
      },
    ],
  },
  {
    date: "2026-12-28",
    title: "Creatine card in the Outreach Companion",
    changes: [
      {
        level: "organiser",
        text: "New in the Outreach Companion: a creatine card comparing vegan creatine powder with pork, lamb, beef, salmon and chicken, cooked or raw, per 100 g, per 100 calories, per meal (with the cost) or per $1 at Coles. Anyone can open it at /creatine.",
      },
    ],
  },
  {
    date: "2026-12-28",
    title: "Vitamin B6 card in the Outreach Companion",
    changes: [
      {
        level: "organiser",
        text: "New in the Outreach Companion: a vitamin B6 card comparing pistachios, sunflower seeds, banana, potato and avocado with salmon, chicken, beef mince, tuna and eggs, per 100 g, per 100 calories, per meal or per $1 at Coles. Anyone can open it at /b6.",
      },
    ],
  },
  {
    date: "2026-12-28",
    title: "Iodine card in the Outreach Companion",
    changes: [
      {
        level: "organiser",
        text: "New in the Outreach Companion: an iodine card comparing iodised salt, nori and bread with tinned salmon, eggs and milk, per meal, per 100 g, per 100 calories or per $1 at Coles. Anyone can open it at /iodine.",
      },
    ],
  },
  {
    date: "2026-12-28",
    title: "Outreach Companion: one menu",
    changes: [
      {
        level: "organiser",
        text: "The Outreach Companion card in Resources now opens one menu: the plants vs animals nutrient cards, then fact cards, vegan savings, plant-based athletes and the handbook (the handbook only shows when you're signed in). The zinc card has a new $ view: how much zinc you get for $1 at Coles.",
      },
    ],
  },
  {
    date: "2026-12-28",
    title: "Zinc card and a nutrient menu",
    changes: [
      {
        level: "organiser",
        text: "The Outreach Companion's plants vs animals cards now open from one menu at /outreach. New: a zinc card (per 100 g, per 100 calories or per meal, for women or men). Anyone can open it at /zinc.",
      },
    ],
  },
  {
    date: "2026-12-28",
    title: "Iron card in the Outreach Companion",
    changes: [
      {
        level: "organiser",
        text: "New in the Outreach Companion: an iron card comparing five plant and five animal foods, per 100 g or per 100 calories, against the daily target for women or men, with how much you actually absorb. Anyone can open it at /iron.",
      },
    ],
  },
  {
    date: "2026-12-26",
    title: "Facts for outreach are now the Outreach Companion",
    changes: [
      {
        level: "organiser",
        text: "Facts & info for outreach has a new name: the Outreach Companion. It's in the same place in Resources, and the public fact card page and its links haven't changed.",
      },
    ],
  },
  {
    date: "2026-12-21",
    title: "Christmas lunch and Christmas BBQ graphics",
    changes: [
      {
        level: "organiser",
        text: "Two new graphic styles for Christmas. Candlelight is a Christmas lunch indoors: a candlelit dining room with a garland and fairy lights, your photo in a gold frame on the wall (or, with no photo, friends in paper crowns round the table, raising a glass), and the lunch table along the bottom. Backyard is a sunny Christmas BBQ: bunting, sun rays, your photo pegged to a string line (or a kettle BBQ with no photo), and vegan snags, corn and veg skewers on the hotplate. Both come as a post, story and event cover, with a landscape photo, portrait photo or no photo, in all four colours, and every word can be changed. Christmas lunches and Christmas BBQs open on them by themselves.",
      },
    ],
  },
  {
    date: "2026-12-21",
    title: "Restarting chats is one short line",
    changes: [
      {
        level: "regional_lead",
        text: "Chats: if your computer stops passing chats through, Set up again now starts with one short line to paste into Terminal (or PowerShell). It reuses the Beeper token and link already on your computer, so there's no new token and nothing pops up.",
      },
      {
        level: "regional_lead",
        text: 'Chats: if Beeper stops accepting your token, your Mac now asks for a new one in a pop-up (at most every 2 hours), and My Desk says "Beeper needs a new token" instead of "Beeper isn\'t open".',
      },
      {
        level: "god",
        text: "Beeper helper installers take `again` (install.sh `bash -s again`, install.ps1 WTF_LINK='again') and read the link code from the saved config.json. 21 Dec: Kai's LaunchAgent plist had been deleted (last run 11 Dec); reinstalled from Remote Control.",
      },
    ],
  },
  {
    date: "2026-12-14",
    title: "Upvotes in the Photo Hub",
    changes: [
      {
        level: "organiser",
        text: "Upvote photos right in the Photo Hub: tap the arrow on a photo to upvote it, or the double arrow to supervote (counts as 3; everyone gets 5 for each year's photos). Pick Most upvoted (and a year) to see the best photos at the top. Voting link at the top of the Photo Hub gives you a link and QR code so anyone can vote without an account. Members can vote from their Photo Hub too. Favourites are gone: carousels, the monthly recap and Find duplicates now start from the most upvoted photos.",
      },
      {
        level: "god",
        text: "0317 photo_upvotes (photo, voter 'u:<user>' or browser id, super, year, fp, ip_hash) replaces 0316's per-year votes; teams.photo_vote_token = the permanent public link (photo_vote_link). Public caps: per photo 2 per device fingerprint and 15 per IP; supervotes a year 5 per browser, 10 per fingerprint, 25 per IP; 600 changes an hour per IP. Shareable = not removed, not not-for-promo.",
      },
    ],
  },
  {
    date: "2026-12-14",
    title: "Photo Hub has its own page",
    changes: [
      {
        level: "organiser",
        text: "The Photo Hub is now its own 🖼️ card in Resources instead of sitting under all the cards, so it opens on a page of its own. A scroller down the right-hand side shows the years and months, with a dot for each event: drag it or tap it to jump straight to any month or event. Each month is split up by day and event.",
      },
    ],
  },
  {
    date: "2026-12-14",
    title: "Movie Challenge carousels end with the numbers",
    changes: [
      {
        level: "organiser",
        text: "Photo carousels from a past Movie Challenge now add a slide with the day in numbers (how many watched, the average impact, languages), just before the slide for the next Movie Challenge at the very end. Each one is left out when there's nothing to show, and you can untick either.",
      },
    ],
  },
  {
    date: "2026-12-14",
    title: "Plant-based athletes",
    changes: [
      {
        level: "organiser",
        text: "New 🏋️ card in Resources: a feed of plant-based athletes that looks and scrolls like Instagram, each post with a bit about the athlete and a link to their account. It's a public page, so you can share it with anyone, like when someone asks where you get your protein.",
      },
    ],
  },
  {
    date: "2026-12-14",
    title: "Meal swaps on the savings page",
    changes: [
      {
        level: "organiser",
        text: "The 🛒 savings page now has a meal search: find a meal people already eat (spag bol, tacos, butter chicken, shepherd's pie and more), tap it, and see exactly what to swap and what it costs at Coles. Swaps that cost more, like mock meats and vegan cheese, are labelled so, not counted as savings.",
      },
    ],
  },
  {
    date: "2026-12-14",
    title: "How much do you save eating vegan?",
    changes: [
      {
        level: "organiser",
        text: "New 🛒 card in Resources: what the research says about vegan grocery bills (the Oxford study, a US trial and new Australian modelling), with sources and caveats, plus a calculator. Type in a weekly, fortnightly or monthly shopping bill to see the yearly savings. It's a public page, so you can share it with anyone.",
      },
    ],
  },
  {
    date: "2026-12-14",
    title: "Labs feature ranking in Resources",
    changes: [
      {
        level: "god",
        text: "The feature ranking list now has its own 🧪 card in Resources (it's still Features in the God bar too).",
      },
    ],
  },
  {
    date: "2026-12-11",
    title: "Search events, and the GST meeting up top",
    changes: [
      {
        level: "organiser",
        text: 'Search box on the Events tab: type a name, a place or a date (like "potluck", "october 2025" or "18/10") to find any event, coming up or past.',
      },
      {
        level: "regional_lead",
        text: "The next GST meeting now sits in a purple strip near the top of Events, with Join and the agenda. God and Community Managers get Agenda and graphics there, or Add a GST meeting when none is coming up.",
      },
    ],
  },
  {
    date: "2026-12-11",
    title: "Hub features list (God Mode)",
    changes: [
      {
        level: "god",
        text: "New Features link in the God bar: every Hub feature (about 90) with an icon, what it does and who uses it, ranked by real use (pages opened + things made + actions ticked off). My order lets you drag them into the order you want to port them to the main system; it saves itself. Copy as a list pastes it anywhere. The usage stats page now also counts My Desk, Chats, V-Card, PDRs and the Resources pages separately.",
      },
    ],
  },
  {
    date: "2026-12-11",
    title: "Now called We The Free Labs",
    changes: [
      {
        level: "organiser",
        text: "The Movement Hub is now We The Free Labs, at a new address: we-the-free-labs.vercel.app. Old links, QR codes and bookmarks still work and bring you here. You may need to log in once more on the new address. The Alpha tag is gone too.",
      },
      {
        level: "god",
        text: "New Vercel domain we-the-free-labs.vercel.app on project wtf-organiser; the proxy 308s page visits from wtf-movement-hub and wtf-organiser to it (not /resources/movie-player.html, /calendar, /beeper, /desk-script). Hard-coded links, Edge Function APP_URL defaults, the Beeper helper and the Android app's HUB_URL now use the new address. STAGE / STAGE_TAG removed; What's new shows Version and build. Calendar UIDs (@movement-hub) and the movementhub:// app link left as they were so nothing duplicates or breaks.",
      },
    ],
  },
  {
    date: "2026-12-11",
    title: "Planner: download as a zip",
    changes: [
      {
        level: "organiser",
        text: "Planner posts now have Download zip beside Download: one file with every slide in order and the caption, handy for big carousels. Download (one photo at a time) is also more reliable with lots of slides: it spaces them out so none get skipped.",
      },
    ],
  },
  {
    date: "2026-12-11",
    title: "Sign-up list: just who's going",
    changes: [
      {
        level: "organiser",
        text: 'Sign-up list: a new "Just who\'s going" choice leaves the empty spots off, so the image and Copy as text show only the people who are coming ("12 people going"). Switch back to "With open spots" any time; it remembers your choice for each event.',
      },
    ],
  },
  {
    date: "2026-12-11",
    title: "My RSLs on My Desk",
    changes: [
      {
        level: "god",
        text: "My Desk: a My RSLs panel with a card for each RSL you line-manage, with their photo, current focus, capacity and nudges (missed standup, gone quiet, low capacity, big events, your next 1:1). Open a card for their weekly standups from Discord and your own notes in one timeline, notes you can type or talk, open loops Lana pulls out, wins to celebrate and 1:1 prep. Only you see it.",
      },
    ],
  },
  {
    date: "2026-12-11",
    title: "Time change graphics",
    changes: [
      {
        level: "organiser",
        text: "Event moved to a new time or day? Tap Time change on the event page (or in Make a post) and pick the new time: you get a post or story graphic with the old time crossed out and the new one big, plus a message for the chats.",
      },
    ],
  },
  {
    date: "2026-12-10",
    title: "GST meeting agendas and graphics",
    changes: [
      {
        level: "regional_lead",
        text: "GST meetings can now have their agenda in the Hub: tap Agenda on the meeting in Upcoming to read it.",
      },
      {
        level: "god",
        text: "Drop the agenda (Word, PDF or pasted text) onto a GST meeting and the Hub turns it into an agenda you can edit, then makes promo graphics from it: the agenda, highlights, or the time round the world. Dropping it into Add a GST meeting fills in the name, day and time too.",
      },
    ],
  },
  {
    date: "2026-12-10",
    title: "Bigger photos in the Photo Hub",
    changes: [
      {
        level: "organiser",
        text: "Photo Hub: tags on photos stay tidy. At the smallest size each photo just shows how many tags it has, and at other sizes the tags stay on one or two lines inside the photo.",
      },
      {
        level: "organiser",
        text: "Photo Hub: a size slider at the top right of the photo list makes them smaller or bigger (up to one photo across on a phone). On a phone you can also pinch the photos to zoom. Your size is remembered on that device.",
      },
      {
        level: "organiser",
        text: "Photo Hub big view (double-click a photo): arrows on each side (or the arrow keys, or a swipe on a phone) go to the next or previous photo. Tap Select (or press Space or S) to pick photos as you go, then close it to make a carousel or change them all together.",
      },
      {
        level: "organiser",
        text: "Carousels: the small preview strip at the bottom is gone. The chosen slides now show big at the top, in their real shape: drag to reorder, tap one to zoom and crop, × to take it out.",
      },
      {
        level: "organiser",
        text: 'Carousels: "Arrange slides" opens every chosen photo full screen, small enough to see them all at once. Drag one and the others move out of the way; drag near the top or bottom and it scrolls. Small / Medium / Large sets the size.',
      },
      {
        level: "organiser",
        text: "Carousels: new \"Mixed\" shape keeps each photo's own shape instead of cropping them all the same. Facebook and WhatsApp show them that way; Instagram still crops every slide to the first one's shape.",
      },
    ],
  },
  {
    date: "2026-12-09",
    title: "Lana sends messages and invites",
    changes: [
      {
        level: "regional_lead",
        text: "Chats have a new Other category, for chats worth keeping that aren't organisers, your local community or the WTF team. All five choices now fit on one line when you sort a chat.",
      },
      {
        level: "regional_lead",
        text: "In desk chats, Enter now starts a new line. Press Ctrl+Enter (or ⌘+Enter on a Mac) to send.",
      },
      {
        level: "regional_lead",
        text: "My Desk: send photos in chat replies. Use the paperclip, paste a photo into the reply box, or drag it onto the chat (up to 4 at a time). Your computer sends them through Beeper.",
      },
      {
        level: "regional_lead",
        text: "My Desk: plainer Setup steps that say exactly what to click on Google's script page, including the permission screens.",
      },
      {
        level: "regional_lead",
        text: "My Desk: Setup is now one step at a time, with a picture of exactly where to click on Google's page. It skips steps you've already done, and the extras only show once you're connected.",
      },
      {
        level: "regional_lead",
        text: "My Desk: Cmd+Enter (Ctrl+Enter on Windows) sends, in chat replies, email replies and Lana's message and invite cards. Add Shift to have it written for you instead.",
      },
      {
        level: "regional_lead",
        text: "My Desk: connect other Gmail inboxes (like join@) for Lana only. She searches them when you ask her something; they never show on your desk. Setup → Other inboxes for Lana.",
      },
      {
        level: "regional_lead",
        text: "My Desk: the email and calendar script now keeps itself up to date, so you paste it one last time and never again. Only one copy can run: starting it somewhere new switches the old one off. Setup is now three short steps.",
      },
      {
        level: "regional_lead",
        text: 'My Desk: ask Lana to message someone ("Tell Matt tomorrow arvo works") and she writes it in the right chat (WhatsApp, Messenger, Discord) for you to check and Send.',
      },
      {
        level: "regional_lead",
        text: "My Desk: Lana sends real calendar invites from your Google Calendar. If a guest's email isn't in the Hub she looks in your Gmail, or asks you. Needs the new desk script from Setup.",
      },
      {
        level: "regional_lead",
        text: 'My Desk: Lana works out "tomorrow" and weekdays in your own time zone. Confirmations like an accepted invite are no longer marked Pressing, and the Chats status shows when the newest message came in.',
      },
    ],
  },
  {
    date: "2026-12-08",
    title: "Share any piece of equipment",
    changes: [
      {
        level: "organiser",
        text: "Equipment guide: every item has a small Share link beside its name. It copies a link (or opens the share sheet on phones) that anyone can open without an account, straight to that item, highlighted, with its name and photo in the link preview.",
      },
    ],
  },
  {
    date: "2026-12-08",
    title: "Trackwork warnings for Sydney events",
    changes: [
      {
        level: "organiser",
        text: "When there's planned trackwork on Sydney trains (or Intercity and Metro lines) around one of your events in the next two weeks, a \"Trackwork warning shared\" action comes up with the lines, days and what's happening, so you can tell everyone how to get there. It goes away by itself if the trackwork is cancelled. You can switch it off in Plan actions.",
      },
      {
        level: "god",
        text: "trackwork-check Edge Function (cron daily 19:30 UTC) reads Transport for NSW add_info (announcementType trackwork, Sydney Trains/Intercity/Metro lines, not Hunter) per event day for communities within 100 km of Sydney, travel window start − 3 h → end + 3 h → record_trackwork (0300: event_trackwork table, one `trackwork` task per event via unique (event_id, kind), note refreshed each run, auto-dismissed when gone and revived if it returns). Needs the TFNSW_API_KEY secret. No AI.",
      },
    ],
  },
  {
    date: "2026-12-08",
    title: "Table banner: order the printed tablecloth yourself",
    changes: [
      {
        level: "organiser",
        text: "Equipment guide: the DIY table banner no longer has a block of text under it, and the button for DIY signs and the DIY table banner is now called Creation guide.",
      },
      {
        level: "organiser",
        text: "Equipment guide: the Best table banner is no longer bought from your Regional Support Lead. Its Purchasing guide now walks you through ordering it from our AliExpress supplier (6ft table, printed on the front and sides only), with the design file to download and an email to copy.",
      },
    ],
  },
  {
    date: "2026-12-08",
    title: "Lana knows where things are",
    changes: [
      {
        level: "regional_lead",
        text: "Suggested replies on My Desk and Lana now know our resource links (IBC, the IBC Masterclass, workshops, training, fact cards, the Outreach guide and Hub pages), so they give the real link instead of offering to find it.",
      },
      {
        level: "god",
        text: "Resources → Links Lana knows: add, change or remove the links she can give out.",
      },
      {
        level: "regional_lead",
        text: "Lana's ears now rest folded over, and both perk up when you hover over her.",
      },
      {
        level: "regional_lead",
        text: "My Desk: clicking a meeting opens it in the Hub with its agenda. Add items, tick them off as you cover them and reorder them; Google Calendar is a small link at the bottom.",
      },
      {
        level: "regional_lead",
        text: "My Desk: add an email, chat or action to a meeting's agenda from its hover menu or the reader. Meetings show how many items are on their agenda, and what's still to cover from an hour before.",
      },
      {
        level: "regional_lead",
        text: 'My Desk: chat replies waiting to go out now show in the chat as "Waiting to send", with a warning when your computer\'s chat helper is offline, and a count in the desk bar.',
      },
      {
        level: "regional_lead",
        text: "Lana and the suggested replies now link straight to the right equipment item (like the table banner) instead of the whole equipment guide.",
      },
      {
        level: "regional_lead",
        text: "Lana and the suggested replies give your community's WhatsApp joining page when someone wants to join the chat.",
      },
      {
        level: "regional_lead",
        text: "Chats on My Desk open much faster: the chat you open is fetched first, and your computer now checks for new chats and replies every few seconds.",
      },
      {
        level: "regional_lead",
        text: "Your chat replies show straight away. If one doesn't send it turns red with Try again, and the desk bar tells you.",
      },
      {
        level: "regional_lead",
        text: "Summarise a chat: the past day, week, month or from the start in a few lines, with anything waiting on you. Add to agenda is gone from chats.",
      },
    ],
  },
  {
    date: "2026-12-08",
    title: "Search inside each desk card",
    changes: [
      {
        level: "regional_lead",
        text: "Each card on My Desk (Today, Actions, Inbox, Chats) has its own small search icon that filters just that card. The big search still looks through everything.",
      },
      {
        level: "regional_lead",
        text: "Lana is calmer when you hover over her: the tail still wags, but her ear only flicks now and then.",
      },
    ],
  },
  {
    date: "2026-12-08",
    title: "Meet Lana",
    changes: [
      {
        level: "regional_lead",
        text: "The Hub's assistant is now Lana, an 8-bit version of Kai's dog. Ask Lana on My Desk: she tilts her head while she's looking things up and wags her tail when she has an answer.",
      },
      {
        level: "regional_lead",
        text: "Lana sits in the bottom-right corner of My Desk: hover for Ask Lana, click her to chat. It's a proper conversation now, so you can ask follow-ups, and each answer offers a few to tap.",
      },
      {
        level: "organiser",
        text: "Lana now does the Hub's writing and checking too: you'll see her thinking while she writes your posts and captions, finds wins, checks a laptop or summarises feedback.",
      },
    ],
  },
  {
    date: "2026-12-08",
    title: "GST meetings on the Events tab",
    changes: [
      {
        level: "regional_lead",
        text: "Global Support Team meetings now show in Upcoming on the Events tab for Regional Support Leads and Community Managers, with a violet GST tag. Tap one to join the call.",
      },
    ],
  },
  {
    date: "2026-12-08",
    title: "Ask My Desk about people",
    changes: [
      {
        level: "regional_lead",
        text: "My Desk's Assistant answers questions like \"What's happening with Devin Campbell?\": it looks through the Hub (people, check-ins, actions, your desk inbox, chats, calendar) and can search all of your Gmail too, then answers in a few lines with links to where it found things. Copy the new desk script from Setup to turn on the Gmail search.",
      },
      {
        level: "regional_lead",
        text: "My Desk's inbox shows a short summary of each email under the sender instead of the subject and preview. Pressing emails go to the top with a pink Pressing tag and what's needed.",
      },
      {
        level: "regional_lead",
        text: "Add an action straight from My Desk's Actions card: a name and a due date.",
      },
      {
        level: "regional_lead",
        text: "The Archive button is gone from My Desk's emails. Mark as read is still there.",
      },
    ],
  },
  {
    date: "2026-12-08",
    title: "Event photos straight from your phone",
    changes: [
      {
        level: "organiser",
        text: "Photos from my phone (in the Photo Hub): install the Hub Photos app on your Android phone and connect it once. Photos you take during your events, from an hour before until an hour after, go straight into that event's photos by themselves. Other photos stay on your phone.",
      },
    ],
  },
  {
    date: "2026-12-07",
    title: "Reply to emails from My Desk",
    changes: [
      {
        level: "regional_lead",
        text: "Chat stats (a card in Resources, also under Chats) shows how many messages your community's group chats get per day and per week, which groups are busiest and which have gone quiet. Pick the groups (for example the ones in your WhatsApp community) and set up the chats helper on your computer again. Only message times are counted, never what they say.",
      },
      {
        level: "regional_lead",
        text: "My Desk chats show photos (tap one to see it big), the message each reply is answering, and reactions. Set up the chats helper again on your computer to get them.",
      },
      {
        level: "regional_lead",
        text: "My Desk: chats that aren't sorted yet are read ahead when they've had messages in the last day, so they open straight away instead of after a wait. The Mac helper also checks twice as often once you set it up again.",
      },
      {
        level: "regional_lead",
        text: "My Desk: the desk script now reads and sends email through the Gmail API, which has a far bigger daily allowance, so email can't stop for a day again. Update the script and add Gmail API under Services (Setup shows how).",
      },
      {
        level: "regional_lead",
        text: "My Desk: Setup has a short animated walkthrough of updating your desk script (it opens by itself when there's a newer version). The card headers are tidier too: one line, with the counts as quiet text.",
      },
      {
        level: "regional_lead",
        text: "My Desk: star an email or chat to keep it at the top, or choose Reply later (tomorrow, in 3 days, next week or a date) to take it off the desk until then. It comes back at the top at 8 am that day; snoozed ones are folded under Snoozed at the bottom of each card.",
      },
      {
        level: "regional_lead",
        text: "My Desk: open a chat you haven't sorted yet and you can read the whole conversation and reply before choosing its category.",
      },
      {
        level: "regional_lead",
        text: 'My Desk: Assistant (in the top bar). Type something like "Book a call with Neil on Thursday at 3" and it fills in a Google Calendar event, with guests from your email, for you to check and save.',
      },
      {
        level: "regional_lead",
        text: "My Desk: type @ in a group chat reply to tag someone (trial: tell us if they don't get a notification). Today shows the rest of the week straight away when nothing's on today.",
      },
      {
        level: "regional_lead",
        text: "My Desk: sorted a chat into the wrong group? Click its category under the chat's name (in the list or the open chat) to change it.",
      },
      {
        level: "regional_lead",
        text: "My Desk: click Today (or Calendar ↗) to open your full Google Calendar in a new tab.",
      },
      {
        level: "regional_lead",
        text: "My Desk: the Hub's top bar tucks away so the desk gets the whole screen. Move the mouse to the very top of the window to bring it back.",
      },
      {
        level: "regional_lead",
        text: "My Desk: each email and chat shows a one-line AI summary of what they want instead of the raw message. Chats that don't need a reply have Mark as read (hover the row, or at the top of the chat), and the progress bars now count everything waiting on you, with replies, mark as read and archive counting as done.",
      },
      {
        level: "regional_lead",
        text: "My Desk: the row of tiles along the top (Pressing, Next up, Overdue, Due today, Unread) is gone, so the four cards get the whole screen. Pressing emails and chats still have a pink dot in their lists.",
      },
      {
        level: "regional_lead",
        text: "My Desk: the magnifying glass at the top searches your chats (names and messages), emails (including ones you've replied to, plus a link to search all of Gmail) and actions. Chats you reply to also clear from the list straight away.",
      },
      {
        level: "regional_lead",
        text: "My Desk: a progress bar on the Inbox and Chats cards shows how many of today's emails and chats you've replied to and how many are left.",
      },
      {
        level: "regional_lead",
        text: "My Desk: chat replies work like email now. The grey suggestion goes in with Tab or Space, the paper aeroplane sends what's in the box as is, Write it turns a quick note into a message, and Change it / Modify asks the AI for changes before you send.",
      },
      {
        level: "regional_lead",
        text: 'My Desk: chats you\'ve replied to stay on the desk for a day under "Replied in the last day", instead of vanishing once you answer. The "Local team" chat category is now "Local community".',
      },
      {
        level: "regional_lead",
        text: "My Desk: sort an unsorted chat right in its pop-up (Regional organiser, Local community, WTF team or Not relevant) and the whole conversation loads there, no trip to the Chats page.",
      },
      {
        level: "regional_lead",
        text: 'My Desk: when your chats stop syncing, a "Reconnect chats" link appears next to the Chats status and takes you straight to the setup steps. On Chats, the setup button says "Set up again" when your computer has gone quiet.',
      },
      {
        level: "regional_lead",
        text: "Chats now work on Windows too: the setup steps spot whether you're on a Mac or Windows and give you the right line (Terminal on a Mac, PowerShell on Windows). On Windows the Beeper token is kept in Credential Manager.",
      },
      {
        level: "regional_lead",
        text: "My Desk: a reply that doesn't send now stays at the top of the desk with your words, so you can edit it and send it again (or dismiss it), and its email stays on the desk until it goes. A copy of the desk script running in the wrong Google account is now stopped and flagged.",
      },
      {
        level: "organiser",
        text: "Equipment guide: the hand trolley now links to the one to buy, the Saxon 160kg folding hand trolley from Bunnings ($79).",
      },
      {
        level: "organiser",
        text: "Fact cards for the street: quick, sourced answers to the questions people ask at outreach (protein, B12, free-range eggs, cost…), with search, topic chips and a share link on every card. Anyone can open them at /facts, and they work with no signal once opened. Find them in Facts & info for outreach.",
      },
      {
        level: "organiser",
        text: "New in Resources: Facts & info for outreach, starting with the pre-release of The Animal Advocate's Handbook (chapters 1 and 2: health and nutrients of concern). Members see it on their Resources tab too. Only people signed in to the Hub can open it.",
      },
      {
        level: "organiser",
        text: "Nearby communities on Events is now saved for your community, and your public events link (Share on the Events tab) shows the same nearby communities' events, each labelled with its community.",
      },
      {
        level: "regional_lead",
        text: "My Desk shows emails like newsletters the way Gmail does (logos, headings, paragraphs), and an email leaves your inbox and Pressing as soon as you send a reply. Emails you've already answered from Gmail or your phone are marked read and left off. Needs the updated desk script (Setup).",
      },
      {
        level: "regional_lead",
        text: "CC and Forward on My Desk suggest your regular contacts as you type: people you've CC'd or forwarded to, people in your inbox and organisers.",
      },
      {
        level: "regional_lead",
        text: "Email replies on My Desk keep an email tone: they learn from emails you've sent, and no longer pick up emoji from your chats.",
      },
      {
        level: "regional_lead",
        text: "My Voice keeps learning from what you send on My Desk: every chat and email reply becomes an example. What you write or change yourself counts most; suggestions sent exactly as they were count less.",
      },
      {
        level: "regional_lead",
        text: "Small thumbs under each suggested reply: sounds like me, or doesn't (with an optional why). Your ratings and notes shape the next suggestions, and you can review them under My voice.",
      },
      {
        level: "god",
        text: "My Desk emails: like the grey suggested reply but want more in it? Press Change it, then tell the AI what to add or change (Redo as often as you like) before sending.",
      },
      {
        level: "regional_lead",
        text: "My Desk is now a tab in the Hub for Regional Support Leads and Community Managers: your own email, calendar, chats and actions due on one wide page. Setup on the desk connects your Gmail.",
      },
      {
        level: "god",
        text: "My Desk's top row now shows what's pressing beside the day at a glance: next up, overdue actions, due today and unread.",
      },
      {
        level: "god",
        text: "My Desk emails: type a reply and send it as is with the paper aeroplane, or press Write it to have it written for you. A suggested reply shows in grey (Tab or Space to use it). CC anyone, or Forward the email with a note. Emails read properly now: paragraphs kept, links show their words, image addresses hidden. Needs the updated desk script (Setup).",
      },
      {
        level: "god",
        text: 'My Desk: reply to emails right on the desk. Say what you want in a few words ("tell Neil I\'ll forward this to our EU RSL"), it writes the email, then Send or Save as a Gmail draft. Mark as read and Archive too.',
      },
      {
        level: "god",
        text: "My Desk has a cleaner, modern look, and actions on it can be moved to another day or removed with ×.",
      },
      {
        level: "organiser",
        text: "New accounts now ask for a birthday (day and month, no year), so nobody's birthday gets missed in the community chat.",
      },
      {
        level: "organiser",
        text: "Fewer surprise log-outs: the old wtf-organiser.vercel.app address now takes you to wtf-movement-hub.vercel.app, so you stay signed in on one address. You may need to log in once more.",
      },
    ],
  },
  {
    date: "2026-12-04",
    title: "V-Card partner shops",
    changes: [
      {
        level: "organiser",
        text: "Resources: Add your V-Card to Google Wallet, so it's on your phone when you pay at a partner shop.",
      },
      {
        level: "god",
        text: "V-Card partner shops can now connect Square, Shopify POS, Lightspeed Restaurant, Loyverse or Epos Now, as well as Lightspeed Retail. Their connect link asks which till they use.",
      },
      {
        level: "god",
        text: "My Desk → My voice: add your WhatsApp, Messenger or Instagram chat exports (or paste messages) so suggested replies sound like you. See the difference side by side with 0, 10, 50 and all your examples, plus how to export your chats.",
      },
      {
        level: "god",
        text: "My Desk: tap a letter or a chat to read it in full right on the desk. Chats show a suggested reply in grey; press Tab or Space to use it, then Enter to send. Whole emails need the updated desk script (Setup).",
      },
      {
        level: "god",
        text: "My Desk now looks like a desk and fits on one screen: pressing things are sticky notes along the top, today is a desk calendar, actions are a notepad, email sits in a letter tray and chats are on a phone. Each one scrolls on its own; Hub → takes you back.",
      },
      {
        level: "god",
        text: "V-Card partner shops (Resources, God and Community Managers): add a shop, send it a connect link, and it connects its Lightspeed till once (read-only). From 9 am on the 1st, the Hub adds up last month's sales on the shop's V-Card customer (excluding GST, refunds taken off), works out the 10% and can email the shop a statement with a link to pay.",
      },
      {
        level: "god",
        text: "V-Card payments through Stripe: each statement comes with a proper invoice and a Pay now page (card or bank account), and shops can set up direct debit once from their partner page so the donation comes out automatically every month. Paid shows up by itself when the money comes in.",
      },
    ],
  },
  {
    date: "2026-12-03",
    title: "Locked-in kits go to We The Free",
    changes: [
      {
        level: "god",
        text: "My Desk (link in the staff bar): your unread email, today's calendar, actions due and unread chats on one page, with the pressing ones flagged at the top. Email and calendar come from a Google Apps Script you paste in once (Setup on the page). It opens first when you come to the Hub.",
      },
      {
        level: "organiser",
        text: "The Build Your Kit demo shows the spare gear really on offer in Australia, with postage priced to any postcode. Picks go in the demo kit email; nothing is held.",
      },
      {
        level: "organiser",
        text: 'Spare gear: tap "Not using this" on anything in your equipment inventory to offer it to other communities in Australia. They see it in Build Your Kit and pay only the Australia Post postage from their grant. When one locks it in, you get an action to post it; add the postage receipt and We The Free pays you back.',
      },
      {
        level: "organiser",
        text: "Event graphics: add a partner organisation's logo. It sits right beside the We The Free logo in every style, with a line or × between them, and a white or navy box if it needs one. Logos stay on your device, and the last few are kept for next time.",
      },
      {
        level: "organiser",
        text: "Signing the grant agreement now takes you straight to the bank details form, right under your signature. The public Build Your Kit demo shows it too, but saves nothing.",
      },
      {
        level: "organiser",
        text: "Team Grant Agreement: tick each clause as you read it, and signing opens once they're all ticked. US dollar amounts now show today's Australian dollar amount beside them as a guide.",
      },
      {
        level: "god",
        text: "Grant payments: each signed agreement says whether We The Free has countersigned, with Read and countersign right there.",
      },
      {
        level: "organiser",
        text: "After signing the grant agreement, add the bank details for the grant. Only We The Free's finance team can see them; you'll only see the last 3 digits, any change alerts everyone, and they're deleted once the grant is paid.",
      },
      {
        level: "god",
        text: "Grant payments (Resources): every signed agreement with its bank details masked. Show full details (each look is logged), tick Checked with the organiser, then Mark as paid, which deletes the account numbers.",
      },
      {
        level: "organiser",
        text: "Lock in kit now opens the Team Grant Agreement straight away: sign it and your kit is locked in, so you only type your name once. The agreement is easier to read too (same wording).",
      },
      {
        level: "organiser",
        text: "WhatsApp joining page: tapping Join the group now opens a big pop-up asking people to add their name on WhatsApp first, with the three steps. Its button takes them to the chat.",
      },
      {
        level: "organiser",
        text: "When you lock in your kit in Build Your Kit, We The Free is emailed the list: each item, version, how many, the cost and the total against the $450 grant.",
      },
      {
        level: "organiser",
        text: "Lock in kit works on the public Build Your Kit demo too: people add their name and email (and community if they like) and the kit is emailed to We The Free.",
      },
      {
        level: "organiser",
        text: "Once your kit is locked in, read and sign the Team Grant Agreement right in the Hub: type your name, draw your signature and tick to agree. We The Free gets a signed copy, and a We The Free representative countersigns it.",
      },
      {
        level: "god",
        text: "grant_agreements (0267): sign_grant_agreement (organisers, kit must be locked), sign_demo_agreement (demo kit id, once, within a day), countersign_grant_agreement (God/CM); exact text + PNG signature saved; kit-locked-email v3 emails each signature. Wording in src/lib/grant-agreement.ts (AU-2026).",
      },
      {
        level: "god",
        text: "Edge Function kit-locked-email (to KIT_EMAIL_TO, default zachary@activism.wtf) sent by a team_kits trigger on lock + 15-min cron; kit_emails_due / kit_mark_emailed, team_kits.emailed_at (0265); demo lock-ins via anon submit_demo_kit → demo_kits (3 a day per email, 30 a day in all; 0266). Saved kit items now carry name, version, price and cost. Example and practice communities never send.",
      },
    ],
  },
  {
    date: "2026-12-02",
    title: "Graphic maker: Paperback",
    changes: [
      {
        level: "organiser",
        text: "The WhatsApp joining page now asks for a name and the best way to reach them (plus how they found us, if they like) before showing the join button, just like adding a newcomer at check-in. They land in People and you get a notification.",
      },
      {
        level: "organiser",
        text: "WhatsApp invites now open a joining page first: a quick welcome and the community guidelines, a tick to agree, a reminder to add their name on WhatsApp, then the button to join. Anyone can use it, no account needed. The WhatsApp chat invite card, the WhatsApp QR code at check-in and your shareable resources page all use it.",
      },
      {
        level: "organiser",
        text: 'Photo Hub upload links: people adding photos through the link or QR code can now pick the event, when they were taken, add a note and tags, and tick "Don\'t use these on social media", like in the Photo Hub.',
      },
      {
        level: "organiser",
        text: 'Photo Hub: "QR code for uploads" is now "Upload link + QR code", with the upload link shown in a clear box above the QR code so you can copy or send it as well. There\'s also a Permanent option that works until you stop it.',
      },
      {
        level: "organiser",
        text: "Resources: new WhatsApp chat invite card with your community chat's QR code, link and a ready-to-paste invite message that asks people to add their name on WhatsApp. You can change the link there too.",
      },
      {
        level: "organiser",
        text: "Equipment: the A1 sign carry bag is now $30.57 (the real checkout price with tax, free shipping).",
      },
      {
        level: "organiser",
        text: "Graphic maker: Ember is gone, and the styles are one list (no Everyday / Seasonal groups). Headliner and Twilight show the logo on its navy badge so it reads on any colour or photo, and Headliner's landscape photo now runs the full width. Carousels that used to end on the Ember poster end on a yellow Paperback one.",
      },
      {
        level: "organiser",
        text: "Graphic maker: the photo choices (landscape, portrait or no photo, and which photo) now sit up near the top, before the words, and each colour chip shows just its main colour.",
      },
      {
        level: "organiser",
        text: "Graphic maker: new Paperback style in We The Free colours (yellow, a chunky navy heading with a pink shadow), with a landscape photo, portrait photo or no photo.",
      },
      {
        level: "organiser",
        text: "Graphic maker: Paperback shows a photo box when you pick Landscape or Portrait photo. Drag a photo onto it, click it to choose one, or copy a photo and press Ctrl+V. Dragging or pasting a photo works on any style.",
      },
      {
        level: "organiser",
        text: 'Graphic maker: "Search stock photos" under the preview (and clicking Paperback\'s photo box) finds free photos to use, e.g. "pickleball". No credit needed. It works on the no-account graphic maker too.',
      },
      {
        level: "organiser",
        text: "Graphic maker: styles have names now, in a dropdown with Everyday (Paperback, Twilight, Headliner, Gallery, Postcard, Rally, Ember) and Seasonal (Midnight Drive, Tinsel, Golden Hour) groups. Midnight Drive takes a photo in the sun when you pick one. The new Paperback comes in Yellow, Pink, Cyan or Navy.",
      },
      {
        level: "organiser",
        text: "Graphic maker: every style now comes in Yellow, Pink, Cyan or Navy (the other colour sets are gone), and every style except Ember has Landscape photo, Portrait photo or No photo, with a box to drop, paste or search a photo into.",
      },
    ],
  },
  {
    date: "2026-12-02",
    title: "Share resources with anyone",
    changes: [
      {
        level: "organiser",
        text: 'Resources: "Share resources with anyone" gives a link and QR code to one page with the welcome, upcoming events, the Outreach guide, the graphic maker, the IBC Masterclass, legal and incident forms and mental health support. No account needed, and every page invites people to create one. Members can share it too.',
      },
      {
        level: "organiser",
        text: 'Social Media Hub → Make a post: "Share the graphic maker with anyone" gives a link and QR code so anyone can make a graphic for your upcoming events (or anything else) with their own photos, no account needed. Without a community photo to hand, the graphic maker now also takes a photo from your device.',
      },
    ],
  },
  {
    date: "2026-12-02",
    title: "Sign design in the signs guide",
    changes: [
      {
        level: "organiser",
        text: "Handheld Signs purchasing guide: the first step now downloads our Free Snack sign design (front and back) to upload when you order from Easy Signs.",
      },
    ],
  },
  {
    date: "2026-11-30",
    title: "Nearby events on the month calendar",
    changes: [
      {
        level: "organiser",
        text: "Month calendar now adds nearby communities' events (like Manly and Parramatta for Sydney), using the distance you picked under Nearby communities on your Events tab. They show the community's name with the place, and you can untick any you don't want.",
      },
    ],
  },
  {
    date: "2026-11-28",
    title: "Meeting graphics with time zones",
    changes: [
      {
        level: "god",
        text: "Meeting planner graphic: each row now shows the official time zone for that date (e.g. Central Standard Time · CST · UTC−6, switching to summer time names automatically), places in the same zone share a row, and the main date is shown big under the title. A row's day only shows when it's a different day. The message uses the time zone names too.",
      },
      {
        level: "god",
        text: "Meeting planner: Calgary added (and to the usual Global Support Team places). Alberta stays on UTC−6 all year since 1 November, shown as Alberta Time (ABT). Places on the same clock time now share one row with both flags and abbreviations (e.g. Central Standard Time · CST / ABT in December).",
      },
      {
        level: "god",
        text: "Meeting planner: the usual Global Support Team places now use Eastern Tennessee (Knoxville, New York time) instead of Nashville. Planners saved on a device switch to the new list by themselves (once). Flags are drawn as pictures; a row covering two countries gets one flag split corner to corner (e.g. US and Canada for Eastern Standard Time).",
      },
    ],
  },
  {
    date: "2026-11-26",
    title: "PDRs for Regional Support Leads",
    changes: [
      {
        level: "organiser",
        text: "New special event promo posts: What to bring, Why you should come, New Year's resolutions, Animal-friendly NYE, FAQs, Playlist, Location and Easy dishes. \"What to bring posted\" makes a carousel: a cover, one slide per thing with a big picture, the whole list, and the event's main poster as the last slide (five colours). Edit the list, share or download the slides, copy it as text or save it to the planner.",
      },
      {
        level: "organiser",
        text: '"Animal-friendly NYE posted" makes a carousel too: 7 kind ways to see the year out (plant-based food, vegan drinks, pets kept close, no balloons or glitter, a resolution for the animals), each with a big picture, then the list and the event poster. Every line can be changed.',
      },
      {
        level: "organiser",
        text: "What to bring and Animal-friendly NYE can use real photos: switch Pictures to Real photos, then pick a photo for each one from your Photo Hub or upload one from your phone. Anything without a photo keeps its emoji.",
      },
      {
        level: "god",
        text: "0260: 8 special_* task kinds (not in create_special_promo_tasks yet, so they're only made by hand until their days are set); Sydney NYE social tagged as a special event with all 9 made by hand. `WhatToBringMaker` in what-to-bring.tsx (carousel: drawBringCover / drawBringItem / drawWhatToBring; emoji per line or `pictureFor` keywords), `task.bring` from tasks.ts.",
      },
      {
        level: "organiser",
        text: 'The "Thank-you messages sent" action has been removed.',
      },
      {
        level: "organiser",
        text: "Paired with a regular: Make the post turns the week's newcomers and the first event each came to into an image and message for your regulars' chat.",
      },
      {
        level: "organiser",
        text: "Monthly recap now comes up once your last event of the month has finished, the month calendar 3 days before the month ends, and pairing newcomers with a regular every Monday for the week before.",
      },
      {
        level: "god",
        text: "Meeting planner in Resources: pick a meeting time and see it in every place you choose, with a ready-to-send message, Add to calendar and a graphic.",
      },
      {
        level: "organiser",
        text: 'Month calendar: repeat events (like weekly co-working) show once with "Also on the 9th, 16th & 23rd", and you can change any event\'s name or emoji for the calendar.',
      },
      {
        level: "organiser",
        text: "Month and season calendars: every event now has its own emoji (from the listing, the special event, or a guess from the title), the NEW tags and special-event highlights are gone, and long titles shrink to fit.",
      },
      {
        level: "regional_lead",
        text: "Your Performance & Development Review now lives in the Hub: fill in your draft before the meeting, see your community manager's notes in the meeting, tick to sign it off and download the PDF.",
      },
      {
        level: "god",
        text: "PDRs (0256): community manager starts a PDR (RSL + meeting date) from the RSL PDRs card in Resources; the RSL gets an email + bell, drafts every section, reviewer notes stay private until Start the meeting, both tick to lock, goals carry over to the next PDR, organisational goals with live progress, PDF download. Who can run PDRs is a switch on the PDRs page.",
      },
      {
        level: "organiser",
        text: "The member feedback survey card opens the responses when you tap it, with a small badge for new answers.",
      },
    ],
  },
  {
    date: "2026-11-25",
    title: "Tidier Actions",
    changes: [
      {
        level: "organiser",
        text: "Paired with a regular is now one card per week, with a row for each newcomer and a Pick a regular button on each.",
      },
      {
        level: "organiser",
        text: "Actions due before an event (Facebook event, promotion and so on) drop off once the event has started.",
      },
      {
        level: "organiser",
        text: "The sign-up list image now comes in five colours: Navy, Pink, Yellow, Cyan and White.",
      },
      {
        level: "organiser",
        text: "Past events on the Events tab now show the most recent first.",
      },
      {
        level: "organiser",
        text: "Insights has a new year so far card: events held, people, first-timers, films watched and impact, photos, events each month, kinds of events and highlights.",
      },
      {
        level: "organiser",
        text: "New month calendar: a What's on in December graphic for any month, from Social Media Hub, Make a post, Other posts.",
      },
      {
        level: "organiser",
        text: "Month calendar lists every date separately, and special events now glow pink with their emoji instead of a Special tag (seasonal calendar too).",
      },
      {
        level: "organiser",
        text: "Resources: the member feedback survey has its own card, with how many responses you've had and buttons to share it or read them.",
      },
      {
        level: "organiser",
        text: "Build Your Kit: save your starting kit and lock it in once you've settled on it.",
      },
      {
        level: "organiser",
        text: "New end-of-month action: Month calendar posted, with a button that makes next month's What's on graphic.",
      },
      {
        level: "god",
        text: "New Community Manager role, between God Mode and Regional Support Lead: every region at once, without test accounts, View as or usage stats. God Mode can give it and preview it.",
      },
      {
        level: "organiser",
        text: "New Movie Challenge action: Sign-up list posted, with a button that opens the sign-up list maker. It comes up 10 days before and is due 4 days before.",
      },
    ],
  },
  {
    date: "2026-11-23",
    title: "Save and lock in your starting kit",
    changes: [
      {
        level: "organiser",
        text: "Build Your Kit: Save kit keeps your picks for next time, and Lock in kit settles your community's starting kit (unlock it any time to change it).",
      },
      {
        level: "organiser",
        text: "Build Your Kit: add every Essential item before choosing extras. Tapping + on an extra too early says which Essential is still missing, with a link to it.",
      },
      {
        level: "god",
        text: "team_kits table + save_team_kit / unlock_team_kit (0251). The save buttons stay hidden until the table exists.",
      },
    ],
  },
  {
    date: "2026-11-19",
    title: "People moves into Insights; pin your own tabs",
    changes: [
      {
        level: "organiser",
        text: "Equipment guide: a $99 32\" TV (BIG W) as an upgrade, to show people's reactions live on the stall with the movie player's TV camera.",
      },
      {
        level: "organiser",
        text: "Equipment guide: the Purchasing guide button on DIY signs and the DIY table banner now opens the sign splitter straight away, and the kit backpack sits right after the headphone splitters.",
      },
      {
        level: "organiser",
        text: "Insights: a Newcomers list near the top (everyone whose first event was in the last 30 days), and one Milestones list (just reached and coming up). The event title on a carousel's first photo is smaller and quieter, and double-clicking a carousel photo now opens zoom and crop. Carousels can be saved to the social media planner with a caption you write or pick, and reordering photos is easier: while you drag, the others move out of the way so you see the order you'll get. In the planner, Share now works on phones, Download says when it's done, and Download everywhere in the Hub now saves each slide as its own photo, never a zip. The writer now learns from your edits: when you change a caption and copy, share or save it, your version becomes an example of your community's voice. Find wins now usually opens straight away: wins are found ahead of time and kept for 3 days; Search again looks for new ones.",
      },
      {
        level: "organiser",
        text: 'Moved away: tap "Moved away" beside someone in Quiet members (or switch it on in their profile) and they\'re left off every message list and reach-out list. Their history stays. The quiet members button now says Connect with them.',
      },
      {
        level: "organiser",
        text: "Fixed: closing an introduction now really saves, so it stops coming back. Also fixed: \"How did they find us\" and best contact from check-in, Don't show this again on the setup checklist, and marking chat prompts as posted weren't being saved.",
      },
      {
        level: "organiser",
        text: "Drag the tabs in the top bar to put them in your own order (on a computer).",
      },
      {
        level: "organiser",
        text: "Resources: cards now sit two across with shorter descriptions, so everything fits on one screen.",
      },
      {
        level: "organiser",
        text: "Insights: the month's numbers (events, check-ins, people, first-timers) now each have a little icon.",
      },
      {
        level: "organiser",
        text: "Search the Photo Hub: type an event, type, tag, note or month (e.g. potluck October 2025) and only matching photos show.",
      },
      {
        level: "organiser",
        text: "Photo Hub: photos on an event now take their event type from the event's listing, so there's no Event type box to fill in when uploading.",
      },
      {
        level: "organiser",
        text: 'Picking an event in the Photo Hub (when uploading, on a photo, or Attach to event) is now a search box: type a name or a date like 18 October 2025 and the best match comes first. Not there because it never went up on activism.wtf? "+ Add an event that isn\'t listed" at the bottom adds it (name, date, time optional) and picks it.',
      },
      {
        level: "organiser",
        text: "Upload a .zip of photos to the Photo Hub (button or drag and drop) and its photos are taken out and added one by one.",
      },
      {
        level: "organiser",
        text: "Event photo carousels now put the event's name and date on the first photo. Change the words or untick it in the carousel maker.",
      },
      {
        level: "organiser",
        text: "The throwback photo action only comes up when your Photo Hub has a photo from at least 4 weeks ago to share (not ones marked not for promo). No photos, no action.",
      },
      {
        level: "organiser",
        text: "Member feedback summaries now read like a friendly message, with no scores or counts, and come with a ready-to-paste version for the community chat (Copy button).",
      },
      {
        level: "organiser",
        text: "Fixed: the search box's words were invisible (white on white).",
      },
      {
        level: "organiser",
        text: "People is now inside Insights: use the Insights | People switch at the top. One less tab in the top bar.",
      },
      {
        level: "organiser",
        text: "Make the top bar your own: tap the pin at the end of the tabs to take off main tabs you don't use, and pin up to 4 things you open a lot (Social Hub, Photo Hub, Equipment, Movie player and more). Resources cards and the Photo Hub have their own pin button too.",
      },
    ],
  },
  {
    date: "2026-11-19",
    title: "Events introduction: open attendance, see a recap",
    changes: [
      {
        level: "organiser",
        text: "Spelt a name wrong at check-in? Tap the pencil beside the person to fix their first or last name straight from the list. Organisers also get a link to their full profile.",
      },
      {
        level: "organiser",
        text: 'The Events introduction\'s attendance step has an "Open attendance" button that takes you straight to the next event\'s check-in list, and the "After each event" step shows an example recap card.',
      },
    ],
  },
  {
    date: "2026-11-18",
    title: "Picture steps for DIY signs",
    changes: [
      {
        level: "organiser",
        text: 'Table banner steps now end with "Tape the boards together": face down in order, strong tape down every join, a hair\'s gap so it folds for carrying.',
      },
      {
        level: "organiser",
        text: "DIY handheld sign costs are now for double-sided signs, like the Best ones: about $9 for A2 and $20 for A1 (the PDF printed twice, one for each side of the foam board).",
      },
      {
        level: "organiser",
        text: "Sign splitter: one sheet layout each, no choosing: table banners print at exact size (Kings: 12 sheets on 6 whole boards, no cutting), signs slightly smaller so they sit on their board. Handheld signs get a What to buy box with the cost per sign (prints + foam board). Sizes are just A2 and A1, and A3 paper is marked recommended.",
      },
      {
        level: "organiser",
        text: "DIY handheld signs come in two sizes on 5 mm foam board (or a cardboard box): A2 (2 A3 prints, about $7) or A1 (4 A3 prints on one A1 board, about $16). The sign splitter starts on A2 and says what backing to buy.",
      },
      {
        level: "organiser",
        text: "DIY signs and banners now cost in colour printing and backing card: table banner ~$25 (Kings roll-up table) to ~$29 (6ft table), handheld signs ~$16 each. The sign splitter shows a What to buy list with the cost, and says thin, plain 80 gsm paper is fine because the card does the stiffening.",
      },
      {
        level: "organiser",
        text: "Table banners: a Backing to buy box in the sign splitter with how many sheets of black A2 card to get (Liviano 180gsm, $2.20 each at Officeworks: thin is fine because the table holds it up), the total, and a link to buy it.",
      },
      {
        level: "organiser",
        text: "Table banners: the sign splitter now says how many A2 boards to buy. Small end pieces only need half a board, so two of them share one cut in half (the Kings table banner on 10 A3 sheets: 5 boards).",
      },
      {
        level: "organiser",
        text: "Sign splitter: sheets are numbered 1, 2, 3… (they were A1, B2…, which looked like paper sizes).",
      },
      {
        level: "organiser",
        text: "Table banners in the sign splitter: backing boards are A2 at most, so the preview and the PDF now outline which sheets go on each A2 board (yellow), and the steps show taping and backing it in A2 pieces, then lining the boards up along the table.",
      },
      {
        level: "organiser",
        text: "Sign splitter: a table banner for the Kings roll-up table (1400 × 710 mm, the Best table in the equipment guide), with the Free snack design. The 6ft one is now called Table banner (6ft table).",
      },
      {
        level: "organiser",
        text: "Sign splitter: six picture steps for putting a DIY sign or table banner together (print at actual size, lay out, trim the white edges, overlap to the ticks, tape the back, back it). They're on the page and on the last page of the PDF. Each sheet's name is now printed further from the edge so printers don't cut it off.",
      },
    ],
  },
  {
    date: "2026-11-18",
    title: "Rolling views counter on the TV",
    changes: [
      {
        level: "organiser",
        text: "Movie player TV: the views worldwide number now keeps going up on its own in small, uneven jumps, and each digit rolls up to the next one like a turning block. Download the player again to get it.",
      },
      {
        level: "organiser",
        text: "Movie player: in TV camera, the camera choice now sits under Advanced options with the words, views and Instagram settings, so the panel is just the setting-up steps and Open the TV screen.",
      },
      {
        level: "organiser",
        text: "Movie player: the TV setting-up steps are now eight short cards with an icon each, no tick boxes.",
      },
      {
        level: "organiser",
        text: "Resources → Movie player shows the player's current version beside the Download button, so you can check a laptop's copy against it.",
      },
      {
        level: "organiser",
        text: 'Movie player TV camera now saves videos in Firefox too: turn on "Save to Downloads" in TV camera and each "On the TV and saved" clip goes to the laptop\'s Downloads folder when the film ends.',
      },
      {
        level: "organiser",
        text: 'Movie player: it now has a version number (this is version 3.23). It\'s in the downloaded file\'s name ("WTF Movie Player v3.23 - Sydney.html") and beside SETUP on the player, and the "newer version" note says which version is ready.',
      },
    ],
  },
  {
    date: "2026-11-17",
    title: "Laptop checker, TV camera",
    changes: [
      {
        level: "organiser",
        text: 'Equipment: the viewing devices purchasing guide has "Is this laptop OK?". Paste a listing link, add a screenshot or type a model, and it checks it\'s A$150 or under, posts from within your country and has a battery that lasts at least 3 hours.',
      },
      {
        level: "organiser",
        text: 'Movie player: "TV camera" in the setup bar puts the viewer\'s face live on a TV, with "LIVE" and your words on top, to draw people in. Each viewer is asked first, and it switches off straight away if they press stop. Download the player again to get it.',
      },
      {
        level: "organiser",
        text: 'Movie player: viewers now pick one of three before the film: "On the TV and saved", "On the TV only" or "No camera". Saved videos go into a folder you choose once in TV camera (Chrome or Edge), picture only, and only when the film is watched to the end.',
      },
      {
        level: "organiser",
        text: 'Movie player TV: the line under "Watching the 3 Minute Movie Challenge" now reads "Want to give it a shot? Ask us."',
      },
      {
        level: "organiser",
        text: 'Movie player: TV camera has a "Setting up" checklist with tick boxes: placing the TV, mounting the camera, running and protecting the HDMI cable, changing the TV\'s source, extending the laptop screen, opening the TV screen and checking the picture.',
      },
      {
        level: "organiser",
        text: 'Movie player: the "Video not working?" button is gone. With the TV camera on, viewers first pick "Happy to be on camera?" (all three choices), then see the tapout warning, "After the film, we\'ll ask you one quick question." and Start the film (the saved one only streams until a saving folder is chosen).',
      },
      {
        level: "organiser",
        text: 'Movie player: the Start here button "I\'m under 15" now reads "Someone\'s under 15", so a group with any under-15 gets the Children\'s film.',
      },
      {
        level: "organiser",
        text: 'Movie player TV: between films it now loops short bits of today\'s saved reactions under "Earlier today", shows how many have watched today across all your laptops (when online), and the We The Free logo works offline.',
      },
      {
        level: "organiser",
        text: 'Movie player TV: a views-worldwide counter for the film, and an Instagram QR code with "Want your reaction on our socials?" and a followers bubble. Change the words and numbers in TV camera.',
      },
    ],
  },
  {
    date: "2026-11-14",
    title:
      "Movie Challenge debrief, clickable clash check, new spot on the public list",
    changes: [
      {
        level: "organiser",
        text: "Movie Challenge debrief: on the day and after, the event page shows shout-outs for first-timers and milestones (5th, 10th, 25th event…), everyone's event count so far, the day's film numbers and what's coming up. It updates as people are checked in, and Copy as text gives you it ready for the group chat. Core Team see it too.",
      },
      {
        level: "organiser",
        text: "Meeting point: paste a Google Maps link (Share → Copy link) into the search box to drop the pin right on that place. The search also finds more shops by name now.",
      },
      {
        level: "organiser",
        text: "Weather update post: when you pick New location, one tap puts the new spot on your public events list (marked New location, old place crossed out). Take it off from the same place.",
      },
      {
        level: "organiser",
        text: "Also on that day: each event is now a link. Your community's events open their page in the Hub; nearby communities' events open on activism.wtf.",
      },
    ],
  },
  {
    date: "2026-11-13",
    title:
      "Tidier event pages, introductions point things out, park dinner graphic",
    changes: [
      {
        level: "organiser",
        text: "Tab introductions now stay at the top while you scroll, and each step lights up the part of the page it's talking about. No more Show me button.",
      },
      {
        level: "organiser",
        text: "New graphic style 10 for dinners and picnics in the park: festoon lights, a pink gingham picnic blanket, and your photo as a polaroid. Pick Landscape photo, Portrait photo or No photo (a drawn sunset picnic). Park dinner events open on it by themselves.",
      },
      {
        level: "organiser",
        text: "Event pages are tidier: Going, Checked in and Actions at the top, the tools (graphic, write post, sign-up list, meeting point, weather update and more) as a grid of tiles, and the order changes with the event: promotion first before it, check-in first on the day, recap and photos first after it.",
      },
    ],
  },
  {
    date: "2026-11-13",
    title: "Organiser hangouts",
    changes: [
      {
        level: "regional_lead",
        text: "Organiser hangouts (Resources): put together your monthly one-hour hangout from ready-made welcome, icebreaker, activity, announcement and wrap-up blocks, with a bar that keeps it to the hour.",
      },
      {
        level: "regional_lead",
        text: "Present the hangout full screen from the Hub with a notes window (or the notes on your phone), or download it as a PowerPoint with speaker notes or a PDF.",
      },
      {
        level: "regional_lead",
        text: "Blocks used in your region's other hangouts are marked, the Announcements slide suggests upcoming special events, last month's numbers and the next hangout, and you can write your own blocks or change any block just for one hangout.",
      },
      {
        level: "regional_lead",
        text: '"Plan the hangout" on the hangout promotion action and "Plan it" on hangouts in your Events list open it straight away.',
      },
      {
        level: "organiser",
        text: "Resources you haven't opened yet now have a New tag.",
      },
      {
        level: "organiser",
        text: "Two new suggested events for January: 🤝 First Community Event of the year (2nd Saturday) and 📣 First Outreach of the year (3rd Saturday).",
      },
      {
        level: "regional_lead",
        text: "Organiser hangouts: Delete under any block you can edit removes it for good (God: the shared library; RSLs: their own blocks), including from hangouts that used it.",
      },
      {
        level: "god",
        text: "0234 hangout_blocks (32 library blocks, God edits the shared library) + hangout_plans (per region, can_plan_region), hangout_suggestions, region_hangouts, hangout_region_for; 0235 resource_seen. pptxgenjs for the PowerPoint, pdf-lib for the PDF, BroadcastChannel for the notes window (/hangout-notes/<plan>).",
      },
    ],
  },
  {
    date: "2026-11-13",
    title: "Organiser chats",
    changes: [
      {
        level: "regional_lead",
        text: "Organiser chats (Actions → Organiser chats): link your WhatsApp, Instagram and other chats through Beeper on your Mac, mark which chats are with organisers, see who's waiting on a reply, and reply from the Hub with each community's events beside the chat.",
      },
      {
        level: "regional_lead",
        text: "Messaging an organiser (from the Hub or straight from Beeper) ticks that community's check-in, and each check-in row shows when you last messaged them.",
      },
      {
        level: "regional_lead",
        text: "Organiser chats is now just Chats, with four categories: Regional organiser, Local team, WTF team and Not relevant. You can read and reply to the first three from the Hub.",
      },
      {
        level: "organiser",
        text: "Adding someone new at check-in now needs their best contact (WhatsApp, text, call, email, Instagram or Facebook) and the number, email or handle.",
      },
      {
        level: "god",
        text: "0231: beeper_links / beeper_chats / beeper_messages / beeper_outbox (own rows only), beeper_sync for the Mac helper (public/beeper/relay.js, a LaunchAgent every 30 s, Beeper token in the Keychain). Message text is only kept for chats marked as organiser chats (last 40).",
      },
    ],
  },
  {
    date: "2026-11-12",
    title: "Signs guide and nearby events",
    changes: [
      {
        level: "organiser",
        text: "Clash check: an upcoming event's page now shows anything else on that day, in your community or a nearby one (within 50 km).",
      },
      {
        level: "organiser",
        text: 'Members who tap Going now get "Add to your calendar" on that event (Google Calendar, or Apple / Outlook).',
      },
      {
        level: "organiser",
        text: "Search: the magnifying glass at the top finds people, events, open actions and Hub pages. Ctrl + K (⌘ K on a Mac) opens it too.",
      },
      {
        level: "organiser",
        text: "New action: when a regular hasn't been in about six weeks, you'll get a nudge to send them a friendly message.",
      },
      {
        level: "organiser",
        text: "Monday summary: an email each Monday morning with last week's numbers and first-timers, this week's events, actions due and birthdays. Switch it off in Reminders.",
      },
      {
        level: "organiser",
        text: "Check-in works with bad reception: ticks and new people are kept on the phone and sent when the signal comes back.",
      },
      {
        level: "organiser",
        text: "Movie Challenge day summary: a graph of films watched through the day, with the busiest hour. Updates every minute while the event is on.",
      },
      {
        level: "organiser",
        text: "Photo Hub loads much faster, especially on phones: the grid now shows small preview copies and only loads photos as you scroll to them. The full photo still opens when you tap it.",
      },
      {
        level: "organiser",
        text: "Weather update post: when the forecast looks bad, make a graphic and a ready-made message saying the event is still on, cancelled or has moved to a new spot. On the Weather backup plan action and on every event page.",
      },
      {
        level: "organiser",
        text: "Equipment guide: the signs' Purchasing guide now walks you through ordering A1 handheld signs from Easy Signs, step by step (size, thickness, double-sided printing and the rest).",
      },
      {
        level: "organiser",
        text: "Events: a Nearby communities option above Upcoming (Off, 25, 50 or 100 km) adds nearby communities' events to your list, marked with their community and how far away they are. Tap one to see it on activism.wtf.",
      },
      {
        level: "organiser",
        text: 'Event pages: Sign-up list. A graphic of numbered spots (20 to start) with the names filled in so far, for asking the group chat who\'s coming. Type names, or paste replies straight from WhatsApp and it adds everyone who replied by first name. Saved on the event, with Copy as text for the chat. Above the list: "We are especially in need of help with" Photos, Newcomer welcomes and Equipment setup, with whoever has taken each one.',
      },
    ],
  },
  {
    date: "2026-11-11",
    title: "Insights charts and tab introductions",
    changes: [
      {
        level: "organiser",
        text: 'New action every two weeks: share a win for animals in your community chat. Find wins searches the web for recent good news for animals in your country and writes three ready-to-send messages with the source link. Regional Support Leads get the same for their organiser chat. Tap "Not our vibe" beside any win and future searches skip that kind of news.',
      },
      {
        level: "organiser",
        text: "Graphic style 8: the synthwave New Year's Eve look with your photo inside the retro sun, tinted sunset colours. Pick the photo under the preview.",
      },
      {
        level: "organiser",
        text: "New graphic style 7: a synthwave look with a neon sunset, a striped retro sun and a glowing grid floor, made for New Year's Eve (the big number is the year you're ringing in). New Year's events open on it by itself, and every word can be changed, so it works for any event.",
      },
      {
        level: "organiser",
        text: "Meeting point graphics: on any event page (or Make a post in the Social Media Hub), tap Meeting point, drop a pin on the map, say exactly where, and get a post or story with the map, the spot, the day and time. The spot is saved on the event, spots you've used before are one tap away, and Copy map link gives a Google Maps link for the caption.",
      },
      {
        level: "organiser",
        text: "Insights now opens with charts: people at events each week or month (first-timers and people coming back), where everyone's at, how many newcomers come back, which kinds of events bring people in, and your biggest events. Who to reach out to sits below, and the per-person table is folded away at the bottom.",
      },
      {
        level: "organiser",
        text: "Every tab has a short introduction card (navy, with a pink edge) at the top the first time you open it. Step through it or close it, and it's gone. The ? at the top brings it back.",
      },
      {
        level: "organiser",
        text: "The introduction for new organisers is much shorter: a quick look at each tab, then reminders and planning your actions.",
      },
      {
        level: "organiser",
        text: "Meeting point: a cleaner, softer map (light and dark), free with no API key. The calendar's area map works again too.",
      },
      {
        level: "organiser",
        text: "New suggested special event: the 2026 Finale Movie Challenge, on the second Saturday of December, to finish the year with one last big Movie Challenge, and the End of 2026 Celebration Dinner on the third Saturday.",
      },
      {
        level: "organiser",
        text: "Make a post: special events like Christmas and New Year's Eve have their own list at the top (up to four months ahead), and Coming up shows the next 8 events with Show all for the rest (it no longer scrolls inside a box).",
      },
      {
        level: "organiser",
        text: "Graphic maker style 9: a retro Christmas party poster (red and cream, checkered bands, snowflakes) with a choice of landscape photo, portrait photo or no photo (hanging baubles instead). Christmas events open on it. The photo fills the middle (date and time sit beside the script word) and the logo is cream.",
      },
      {
        level: "organiser",
        text: "Graphic maker: drag a photo on the preview to move it, and use the Size slider to zoom in. Reset puts it back.",
      },
      {
        level: "organiser",
        text: "Event carousels end with a slide for the next event of the same type (name, day, time and place, over your first photo), when there is one. This works from the Photo Hub too, when the photos you pick are attached to an event. Untick it under the preview to leave it off.",
      },
      {
        level: "organiser",
        text: "Equipment guide, for new organisers (and communities with none of the base kit yet): base kit and upgrades in one list (base kit marked Essential, headphone splitters Recommended; hover over an item's name or picture for its details; a Portable kit button for communities without a car switches to the roll-up table, adds a sign carry bag and recommends a kit backpack), a Build Your Kit box with a running total, and a quantity next to each price (upgrades start at 0) (about $430 on the budget options), which changes as you switch between Budget, DIY and Best. It shows how much of the $450 equipment grant every community gets is used (with a progress bar), and what's left over or what you'd cover yourselves, with and without the 2× sponsorship match. It counts 4 handheld signs (now our recommended start), 2 viewing devices and 2 pairs of headphones. The Build Your Kit box stays on screen as you scroll. The Best (roll-up) table is $99 including shipping; the budget table needs to be picked up from Bunnings.",
      },
      {
        level: "organiser",
        text: "Equipment guide: new upgrades: Sign carry bag (A2 and A1 sizes) and a portable power station. New upgrades: a sign pole bag and a kit backpack. The media wall now has its details and price, and headphone splitters are now an upgrade instead of base kit.",
      },
    ],
  },
  {
    date: "2026-11-05",
    title: "Birthdays",
    changes: [
      {
        level: "organiser",
        text: 'Member feedback: "Summarise" on the Responses tab groups the answers into what\'s working, what could be better and a few things to try.',
      },
      {
        level: "regional_lead",
        text: 'People with "All communities" now lists everyone across them, with each person\'s community, so you can search the lot.',
      },
      {
        level: "regional_lead",
        text: "Social media: three new RSL actions. \"What's on across the region\" every two weeks (Make the post has every community's events as an image and text), a monthly community spotlight (Pick a community suggests one and writes the caption), and regional milestones that pop up when something's worth celebrating.",
      },
      {
        level: "regional_lead",
        text: 'People: "Invite a new organiser" makes a one-use link. Whoever opens it makes an account, adds their name and becomes an organiser for that community.',
      },
      {
        level: "god",
        text: 'The header says "All communities" when that\'s picked, and leaving a region preview takes you back to your own community.',
      },
      {
        level: "regional_lead",
        text: "RSL Actions: a new Social media section for your regional Instagram and Facebook pages, with a new weekly action to repost the best post from the main We The Free page. The monthly regional recap and Meet the Organisers sit there too.",
      },
      {
        level: "regional_lead",
        text: "Plan RSL actions: the hours slider now goes from 2 hours up to the time every RSL action would take, like Plan actions for organisers.",
      },
      {
        level: "organiser",
        text: "Action cards fold up: tap the small arrow by the title (or double-click the title) to shrink a card to one line. The check-in cards fold their list of communities too. Your phone or computer remembers what you folded.",
      },
      {
        level: "god",
        text: "Previewing as a Regional Support Lead now has a Region menu instead of Community: pick Oceania + Japan, Asia, Europe, North America or the UK and see that RSL's whole view.",
      },
      {
        level: "regional_lead",
        text: "RSL Actions: check-ins and 1:1 calls are now one card each, with a row per community showing its last and next event. Tick a row off, or tap it for the details.",
      },
      {
        level: "regional_lead",
        text: 'New monthly RSL action: a recap for the regional socials. "Make the recap" shows last month\'s events, people and films across your communities, as text and a ready-to-post image.',
      },
      {
        level: "regional_lead",
        text: 'RSL Actions page: "+ Add an action" for a one-off with a due date, or one that repeats every week, month or 3 months, or for each community every month.',
      },
      {
        level: "regional_lead",
        text: "New RSL actions for the organiser group chat: share the incident report form, share the mental health resources and ask for feedback (each every 3 months), plus a monthly shout-out. Each has ready-made messages.",
      },
      {
        level: "regional_lead",
        text: "New monthly RSL action: a Meet the Organisers post. Send an organiser the questions, then make the carousel with the same maker as Meet the Members.",
      },
      {
        level: "regional_lead",
        text: "New monthly RSL action: read and reply to organiser feedback. Its time goes up with how much feedback came in (a 2-minute check when there's none), with a button straight to the feedback.",
      },
      {
        level: "regional_lead",
        text: "The weekly organiser group chat post has a Discussion questions button: pick one, tweak it and copy it.",
      },
      {
        level: "regional_lead",
        text: "New RSL action every 3 months: a 1:1 call with each community's organisers, with ideas for what to talk about.",
      },
      {
        level: "regional_lead",
        text: "New RSL action every week: a post in the organiser group chat, with ideas for what to share. Switch it off in Plan RSL actions if you don't want it.",
      },
      {
        level: "regional_lead",
        text: "Plan RSL actions: add your own actions, for each community every month, or once a week or once a month for your whole region. Remove them any time.",
      },
      {
        level: "regional_lead",
        text: "Your RSL actions now include a check-in with the organisers of every community you look after (Oceania now covers Japan too), named by community, soonest due first. One per community each month.",
      },
      {
        level: "regional_lead",
        text: "Plan RSL actions: a slider from 2 to 50 hours a week suggests which Regional Support Lead actions to take on, and you can switch each one on or off for your region.",
      },
      {
        level: "regional_lead",
        text: "If you're an RSL and also a community's organiser, Actions has a Both / RSL / organiser switch to show one side at a time. It's remembered on your device.",
      },
      {
        level: "organiser",
        text: "Graphic maker: style 6, a bold poster with the event name running up the side, rough diagonal stripes and your photo. Works with tall and wide photos, and has a new Black + white colour choice.",
      },
      {
        level: "organiser",
        text: 'Meet the Members: the first question slide now says "Answers in the caption" with an arrow pointing down.',
      },
      {
        level: "organiser",
        text: "Actions moved for later open when you double-click them (or tap the small arrow).",
      },
      {
        level: "organiser",
        text: "Make a post in the Social Media Hub now has Meet the Members, the monthly photo recap, the seasonal calendar and hosts wanted, as well as event posts.",
      },
      {
        level: "organiser",
        text: "Each ready-made post now ends with its own invitation to your events.",
      },
      {
        level: "organiser",
        text: '"Choose actions" is now called "Plan actions".',
      },
      {
        level: "organiser",
        text: "We say members now, not volunteers, everywhere in the Hub and in written posts.",
      },
      {
        level: "organiser",
        text: "Plan actions recommends 2 community events for every outreach event, and works out your weekly time with that mix.",
      },
      {
        level: "organiser",
        text: "The Rain backup plan is now a Weather backup plan: it also comes up when it'll be over 30°C during an outdoor event. The separate Weather checked action is gone.",
      },
      {
        level: "organiser",
        text: "Plan actions now counts your events in your weekly time (about 3 hours each) with a slider from 2 hours a week up to everything. Essential actions are always suggested. Actions you do during an event don't add extra time.",
      },
      {
        level: "god",
        text: "Action ranking is split into Essential, Good to do and Above and beyond. Drag or use the arrows to move actions between them.",
      },
      {
        level: "god",
        text: "Action ranking (God Mode bar): every action in order of importance, with a preview of what an organiser gets for 15 min, 30 min, 1 hour or 2+ hours a week. Choose actions now suggests from the top of this list.",
      },
      {
        level: "organiser",
        text: "New monthly action: Facebook invite list updated. It shows up on the 1st of each month so the list you invite to Facebook events stays current.",
      },
      {
        level: "organiser",
        text: "Rain backup plans now only come up when real rain is forecast (at least 1 mm while the event is on), not for light drizzle. The card shows how much rain, and the plan goes away if the forecast clears.",
      },
      {
        level: "organiser",
        text: "Tick boxes inside an action (like Instagram on Photos shared) have a small × to take that one off this action. Put it back from the Removed line underneath.",
      },
      {
        level: "organiser",
        text: "Co-working events no longer get a Rain backup plan action, since they're indoors.",
      },
      {
        level: "organiser",
        text: "Social Media Hub has a new Make a post tab: pick one of your events (or Something else) and make a graphic and write the words for it, then save them to the planner.",
      },
      {
        level: "organiser",
        text: 'Fewer actions: "Facebook event created" and "invites sent" are now one action, Facebook event set up. The three promo actions (WhatsApp, Facebook groups, Instagram) are now Event promoted, and the three photo ones are now Photos shared. Each has tick boxes inside for every place, and ticking them all finishes the action.',
      },
      {
        level: "god",
        text: "0191: task_kinds.checklist (jsonb [{key,label}]), tasks.checked text[], set_task_check(task, key, on) (all ticked = done, unticking undoes done). New kinds fb_event_setup / promote_event / photos_shared; the 8 old kinds archived, open ones dismissed and carried over (ticks kept), community on/off carried (on if any was on). TaskChecklist component on the card.",
      },
      {
        level: "organiser",
        text: '"Throwback photo posted" now comes every 2 weeks (on Thursdays) instead of every week. The next one shows up on 19 November.',
      },
      {
        level: "organiser",
        text: '"Event hosts asked for next season" now shows up on the 1st of the month before each season (1 November for summer), due about three weeks before the season starts.',
      },
      {
        level: "organiser",
        text: '"Event hosts asked for next season" has a Get graphic button: a "Host an event this summer" post or story with idea pills, every word editable.',
      },
      {
        level: "organiser",
        text: "Meet the Members posts can be saved to the planner too (slides and caption together).",
      },
      {
        level: "organiser",
        text: "Ready-made posts in the Social Media Hub have Save to planner too: all the slides (with your @username) and the caption go onto the day you pick.",
      },
      {
        level: "organiser",
        text: "Planner: drag an idea or post to another day to move it (on a computer), or use Move and Delete on it in the day's pop-up.",
      },
      {
        level: "organiser",
        text: "Social media planner: the Social Media Hub now opens on a calendar with your upcoming events and planned posts. Tap a day to jot a quick idea, then fill in the caption, platforms and images later. Write post and Get graphic in Actions have a new Save to planner button, and you can copy, share or mark each post as posted.",
      },
      {
        level: "organiser",
        text: "More suggested special events: 🌱 World Vegan Day Social (1 Nov), 🐁 World Day for Laboratory Animals (24 Apr), 🎂 your Community Anniversary (add your start date on its card), and for Australian communities 🐎 Melbourne Cup and 🍩 the 12/12 Krispy Kreme Movie Challenge.",
      },
      {
        level: "organiser",
        text: "New suggested special event: 💐 Mother's Day (2nd Sunday in May), outreach for every mother, with a focus on dairy cows and their calves. It shows up on your Events page about two months before.",
      },
      {
        level: "regional_lead",
        text: "Special events can now fall on the same weekday every year (like the 2nd Sunday of May), as well as a fixed date or moving with Easter.",
      },
      {
        level: "god",
        text: "0186: special_events.week_of_month (5 = last) + weekday (0 = Sun), private.nth_weekday; special_event_date handles it. Seeded Mother's Day (May, 2nd Sunday, lead 61).",
      },
      {
        level: "god",
        text: "0187: teams.founded_on + set_team_founded_on; special_events.anniversary + countries (matched to the country in the team name); private.team_special_date used by suggested_events, guess_special_event, plan_special_event_later; more generic words never auto-tag (world, vegan, animals, community, outreach, melbourne…).",
      },
      {
        level: "god",
        text: "0188: social_plan (team, day, note, caption, platforms, image_paths, event, posted_at; Core Team+ RLS) + private bucket social-plan (<team>/<uuid>.png). SocialPlanner (social-planner.tsx), SocialHubTabs (#planner / #posts), SaveToPlanner on CopyMaker options and GraphicMaker (planDay = the action's due date).",
      },
      {
        level: "organiser",
        text: "Write post now uses a few more emoji, placed naturally (beside the food, a wave, a heart), never one on every line.",
      },
      {
        level: "organiser",
        text: 'Write post sounds more like a person now: no more date, time and address listed on separate lines. It mentions when and where in a normal sentence ("this Sunday from 3 at Camperdown park") and leaves the rest to the event link.',
      },
      {
        level: "organiser",
        text: "Fixed: selecting text in a pop-up and letting go outside it no longer closes the pop-up.",
      },
      {
        level: "organiser",
        text: 'Make graphic: every word on the graphic can now be changed (empty a box to leave that line off; "Put the original words back" undoes it), in every style. Styles 3, 4 and 5 have more colours: Warm, Pink + yellow, Pink, Cyan, Yellow and Pink background.',
      },
      {
        level: "organiser",
        text: "Three new styles in Make graphic (styles are now numbered 1 to 5): 3 is a big save-the-date teaser, 4 puts your photo full page with a huge heading, 5 has the photo on top with the place and time below. Your community's @username goes on 4 and 5.",
      },
      {
        level: "organiser",
        text: 'New in the Social Media Hub: "We belong here, not here" (calves and their mothers in the dairy industry), "If the \'why\' is powerful, the \'how\' becomes easy" the Benjamin Hoff quote "Lots of people talk to animals" and "The first and probably the last time I feel the sunshine", each with your @username on it. The Hub is now a grid of covers: tap one to open it.',
      },
      {
        level: "organiser",
        text: "📲 Social Media Hub in Resources: posts from the We The Free main page with ready captions, to post on your own Instagram. Your community's @username goes on every slide automatically (add it once on the Hub page). Share to Instagram, Copy caption or Download all. First up: 5 animals you didn't know were exploited.",
      },
      {
        level: "organiser",
        text: '🗓️ Two new seasonal actions. "Event hosts asked for next season" (4 weeks before a season starts) has ready-made messages asking who\'d like to host an event. "Seasonal calendar posted" (a week before) has Make the calendar: one graphic with up to 8 of the season\'s events, special events first, then trainings, collabs and new events, with weekly regulars as one "Every Wednesday" line. Tick to swap events, then share or copy as text.',
      },
      {
        level: "organiser",
        text: "🐣 New suggested special event: Easter Movie Challenge, on Easter Saturday (27 March 2027), suggested 2 months before. Special events can now move with Easter, so it lands on the right weekend every year.",
      },
      {
        level: "organiser",
        text: "🌭 Sizzle for Change on Recommended prizes: Vegan Australia pays for the vegan sausages at a sausage sizzle (up to A$500 an event, once a year), with the steps and the application form.",
      },
      {
        level: "organiser",
        text: "Prize upgrades bar on Recommended prizes and Funding: your community's funding fills the bar, and each premium Movie Challenge treat unlocks once it covers the extra for the crowd you expect. Shows what's unlocked and how much more unlocks the next one.",
      },
      {
        level: "organiser",
        text: 'Special events: a new "After-party host asked for" action about 7 weeks before, due 5 weeks before, asking if someone can offer their place for an after party. It has Write post (WhatsApp and a story, written for you), Get graphic and three ready-made messages.',
      },
      {
        level: "organiser",
        text: '🙌 Engagement pod: members who join (a switch in Reminders, or "Engage with our posts" in How you can help) get an action to like and comment whenever you share a community member\'s Facebook post, like a newcomer\'s first post in a vegan group. Share posts from the weekly "Posts shared in the engagement pod" action or the Engagement pod card in Resources, see how many have done it, and add your pod\'s WhatsApp chat link.',
      },
      {
        level: "organiser",
        text: "💰 Team fundraising guide in Resources: WTF equipment grants, funding platforms, grant applications and crowdfunding tips.",
      },
      {
        level: "organiser",
        text: "Birthdays: members can add theirs (day and month) on their profile, and you can add anyone's on their People profile. On the day, your community gets a \"Birthday wished in the WhatsApp chat\" action. Switch it off in Choose actions if you'd rather not.",
      },
      {
        level: "organiser",
        text: "Special events now get an 8-week promo cycle instead of the same weekly reminder: save the date, big announcement, throwback, helpers wanted, spread the word, what to expect, who's coming, countdown, final details, live stories, then a thank-you recap. Each one's Write post already knows what that post is for.",
      },
      {
        level: "organiser",
        text: "New suggested special event: New Year's Eve.",
      },
      {
        level: "organiser",
        text: "New action every 3 months: share We The Free's mental health resources (activism.wtf/mental-health) in the WhatsApp chat, with ready-made caring messages to copy.",
      },
      {
        level: "organiser",
        text: "QR code for uploads: in the Photo Hub (or on an event page), make a QR code that lets anyone add their photos without logging in, for 2 hours up to a week. Stop it any time.",
      },
      {
        level: "organiser",
        text: "After uploading to the Photo Hub, a prompt offers to add details to just the new photos: event, date, type, tags and favourites, all at once. The select bar can now set a year and month too.",
      },
      {
        level: "organiser",
        text: "Drag and drop: drop photos anywhere on the Photo Hub (or an event page) to upload them. On the Photo Hub they get the event, date, type and tags picked in Add photos.",
      },
      {
        level: "organiser",
        text: "Photo Hub: tap a month's heading to fold it away (and again to open it), or Fold all. Your phone or computer remembers which months you folded.",
      },
      {
        level: "organiser",
        text: "Meet the Members: each question's emoji sits beside it on the slide, and a No logo button for photos that already have the WTF logo.",
      },
    ],
  },
  {
    date: "2026-11-04",
    title: "Sydney's history, back to January 2023",
    changes: [
      {
        level: "organiser",
        text: 'Meet the Members maker: on the "Meet the Members posted" action, tap Make the post. Add their name and 11 photos, paste their reply, and you get an Instagram carousel (a cover, then one question per photo) with each answer ready to copy as that slide\'s caption.',
      },
      {
        level: "organiser",
        text: "The WhatsApp join page is now two panels you click through: a welcome showing the smaller chats inside the community (join whichever you like), then the community guidelines.",
      },
      {
        level: "organiser",
        text: "Email reminders: tap Reminders at the top of the Events page and switch them on (everything) or off. Pick events you're going to and/or all upcoming events, and which kinds: Movie Challenges, other outreach, demos, socials, potlucks and dinners, co-working, workshops, sanctuary days, hikes and everything else. Potlucks and the rest are spotted from the event title.",
      },
      {
        level: "organiser",
        text: "Members who haven't joined the WhatsApp community see a green Join WhatsApp button in their top bar. It opens a page with the group's guidelines (based on the WTF Code of Conduct) with a tick box to agree before the Join the group button works.",
      },
      {
        level: "organiser",
        text: "Reminders can now come by text message. In Reminders, switch them on and choose Email or Text message under Send by. Texts go to the mobile on your profile.",
      },
      {
        level: "organiser",
        text: "The welcome tour is now the Introduction, for every role, and it includes setting up your email reminders as you go.",
      },
      {
        level: "organiser",
        text: "No more Maybe: people answer Going or Can't. The one Maybe answer so far was cleared, so that person will be asked again.",
      },
      {
        level: "organiser",
        text: 'Members\' Events page no longer has "Replay welcome tour" at the bottom.',
      },
      {
        level: "organiser",
        text: "Photo Hub: Shift-click two photos to select them and every photo in between. Shift-click a ticked photo to untick the run.",
      },
      {
        level: "organiser",
        text: "Everything from Kai's Facebook events list is in the Hub (349 events, back to January 2022), so old photos can go on the right event. They have a date but no time; the ones by other groups say who hosted them in the notes. Delete any you don't want.",
      },
      {
        level: "organiser",
        text: 'Events: "Show all past events" under the Past list, with the year on older ones. Events added by hand have a "Delete this event" link at the bottom of their page (their photos stay in the Photo Hub).',
      },
      {
        level: "organiser",
        text: "Show all past events → Select: tick as many events as you like and delete them in one go. Each row says who hosted it, for the ones from Facebook.",
      },
      {
        level: "organiser",
        text: "Event recap: after an event ends, a card at the top of Events shows how many came, the first-timers and (for outreach) how many watched the film, the average impact and tapouts. Close it with ×; it's also on the event's page.",
      },
      {
        level: "organiser",
        text: 'Newcomers: every Monday a card on Events lists last week\'s newcomers (Monday to Sunday) by event. "Make the image" gives a NEWCOMERS image with the week number, the dates (with the year) and their first names, to share with your regulars. Tap × on a name to leave them off; tap it under "Left off" to put them back.',
      },
      {
        level: "organiser",
        text: 'Check-in: "Add someone new" now also asks (all optional) how they found We The Free and the best way to reach them, with their number, email or handle. Profiles show and change the best contact too.',
      },
      {
        level: "organiser",
        text: "Recommended prizes: each prize has a photo square (Regional Support Leads add photos, like the equipment guide), pack sizes of the same product share one card (Oreo Mini), the green vegan labels are gone, and each list folds up from its heading.",
      },
    ],
  },
  {
    date: "2026-11-02",
    title: "Movie player understands the language files",
    changes: [
      {
        level: "organiser",
        text: "Photo Hub: Find duplicates (by Select) spots photos that were uploaded more than once, even at a different size, and ticks the extra copies so you can remove them in one go (they can be restored). Uploading a photo that's already there now tells you.",
      },
      {
        level: "god",
        text: "event_photos.phash (0163): 64-bit difference hash made in the browser (src/lib/photo-hash.ts), saved on upload and worked out for older photos the first time Find duplicates runs; cleared on crop. Look-alikes = 6 bits or fewer apart.",
      },
      {
        level: "organiser",
        text: "Sydney's past events from activism.wtf (back to May 2025) are now in the Hub, so you can attach old photos to them in the Photo Hub. The photo's event list now goes all the way back, with the year on older events.",
      },
      {
        level: "organiser",
        text: "Photo Hub: pick an event when you upload, and the photos go straight onto it (dated and typed by the event). Leave it blank for older photos, with a rough year and month as before.",
      },
      {
        level: "god",
        text: "import-events takes { teamId, backfill: true } to import a community's whole activism.wtf feed. Past events get no actions (create_event_tasks only looks 8 days back).",
      },
      {
        level: "organiser",
        text: 'Photo Hub: tap a photo to change which event it\'s from (or choose "Not attached to an event") and the month and year it was taken. Selecting photos and choosing "Attach to event…" now also has "Not attached to an event".',
      },
      {
        level: "organiser",
        text: "Monthly photo recap carousel: a big \"OCTOBER RECAP\" cover on your best photo, then one photo per slide with the event's name, date, place and type, and a last slide with next month's events. Pick the photos from the Photo Hub (select some, then Make a recap) or from the monthly recap action, which now shows up for every community 5 days before the month ends. Write caption is there too.",
      },
      {
        level: "organiser",
        text: '"Which laptop is this?" now has "Another name" under A–D, for a fifth laptop or a name of your own.',
      },
      {
        level: "organiser",
        text: 'Movie player: if someone taps a film and walks off at "How many people are watching?" or "Before you start", the laptop goes back to the start after a minute, ready for the next person.',
      },
      {
        level: "organiser",
        text: 'Movie player: films watched in setup mode are test plays and don\'t count in your results (the question says so). Press "Start the event" before viewers arrive. Event mode now survives a page reload.',
      },
      {
        level: "organiser",
        text: 'Movie player evens out the volume: louder films are turned down to match the quieter ones, so the slider sets one level for everything. It measures each film when you add it; laptops set up before today show an "Even out volume" link to measure them.',
      },
      {
        level: "organiser",
        text: "Movie player results show how many people skipped the question, per film and for each of your last few days, so you can see if fewer people are skipping.",
      },
      {
        level: "organiser",
        text: "Movie player: viewers can answer the question with the number keys (press 1 then 0 for 10).",
      },
      {
        level: "organiser",
        text: 'Movie player: every number on the question now has a label underneath (from "No impact" to "Most possible"), and the full wording, like "It made a strong impact", shows when someone points at a number. Translated for every language the player has screens for.',
      },
      {
        level: "organiser",
        text: 'Movie player: the "Before you start" screen now tells viewers they\'ll be asked one quick question after the film, the survey fades in over 3 seconds (was 5), and the Start here question sits on its own line.',
      },
      {
        level: "organiser",
        text: 'Movie player opens in setup mode (test, check films, answers waiting to send, laptop name, all the links). "Start the event" goes full screen and hides all of that, so viewers only see the films. Press and hold the heading for 2 seconds to get back to setup.',
      },
      {
        level: "organiser",
        text: "Live laptops: \"I've got it\" on laptops that need someone (finishing, answering, tapout, video not working). Everyone else sees who's on it, and the finished chime stays quiet for them.",
      },
      {
        level: "organiser",
        text: "Movie Challenge day summary on the Movie player page and on each Movie Challenge event: how many watched, average impact, languages, films and tapouts. Copy it as text, or make a We The Free post to share (tapouts aren't on the image).",
      },
      {
        level: "organiser",
        text: "Movie player updates itself less painfully: when a laptop is online, the player checks the Hub and says when a newer version is ready to download.",
      },
      {
        level: "organiser",
        text: 'Movie player: "Check films" at the bottom of the menu opens every film on the laptop and lists any that won\'t, so missing files show up at setup.',
      },
      {
        level: "organiser",
        text: 'Live laptops show each laptop\'s battery, with a red "Battery low" at 20% or less (Chrome and Edge share it; re-download the player first).',
      },
      {
        level: "organiser",
        text: "Movie player screens are now translated into Afrikaans, Arabic, Finnish, French, Hebrew, Hindi, Indonesian, Japanese, Lithuanian, Portuguese and Swedish (as well as Mandarin).",
      },
      {
        level: "organiser",
        text: 'Movie player: "Test video and sound" at the bottom of the menu plays 5 seconds of a film with sound, then asks whether you saw and heard it (with what to check if not). Nothing is recorded and the live screen isn\'t told.',
      },
      {
        level: "organiser",
        text: 'Movie player "Start here" screen: instead of picking a film, viewers read "The video you\'re about to watch explores the impact of food systems. Which of the following apply to you?" and tap I\'m under 15, I only eat halal, I\'m vegetarian or None of these; the matching film starts. "All films" at the bottom shows the usual tiles. Only answers whose film is on the laptop (in the chosen language) appear.',
      },
      {
        level: "organiser",
        text: 'The movie player now understands film names that start with the language, like "Afrikaans - WTF 3 min cut (with warning).mp4": each one goes into the Standard film under its own language button, instead of showing up as an odd extra film. Re-download the player on each laptop; films you\'ve already added are sorted out the next time it opens.',
      },
      {
        level: "god",
        text: 'movie-player.html: splitName reads a language before " - " too; canonLang ignores (brackets); tileFor (Standard / 3 min cut / A/B); one-off migration moves versions from the old odd tiles (oldTileFor) unless renamed by hand.',
      },
    ],
  },
  {
    date: "2026-11-01",
    title: "A new Poster style for event graphics, and rain backup plans",
    changes: [
      {
        level: "organiser",
        text: "Photos attached to an event now stay in the Photo Hub too (they used to disappear from it). They're dated by their event.",
      },
      {
        level: "organiser",
        text: "Make graphic from any photo: tap a photo in the Photo Hub, choose Make graphic, pick the event, and the graphic maker opens with that photo.",
      },
      {
        level: "organiser",
        text: "Poster graphics: change the bottom line to your own words, or remove it.",
      },
      {
        level: "organiser",
        text: 'Carousels: tick "No WTF logo" to leave the logo and website off the slides.',
      },
      {
        level: "organiser",
        text: 'Co-working events are now recognised from activism.wtf even when they\'re listed as just "Social": they\'re marked as Co-working and called "Vegan Co-Working Hang".',
      },
      {
        level: "organiser",
        text: "Rain on the way? When the forecast for an upcoming event (in the next week) is more than 30% chance of rain, you'll get an action to make a backup plan. The forecast is checked every 3 hours and shown on the action. You can switch it off in Choose actions.",
      },
      {
        level: "god",
        text: "rain-check Edge Function (cron :52 every 3 h) reads Open-Meteo hourly precipitation_probability at the team's lat/lng, max over the event's hours, → record_rain_forecast (events.rain_chance, rain_backup task, notifications). Migration 0158; task_kinds schedule 'weather'.",
      },
      {
        level: "organiser",
        text: "Make graphic now has a Poster style: a big bold heading, the day circled in pink, your photo, a tagline and the time and place. You can change the heading and tagline, and it works for posts, stories and Facebook covers.",
      },
      {
        level: "god",
        text: "graphic-poster.ts draws it (Archivo Black + Yellowtail in /public/fonts, loaded with FontFace); woff2 added to the proxy matcher's exclusions.",
      },
    ],
  },
  {
    date: "2026-10-31",
    title: "A simpler Events page for members",
    changes: [
      {
        level: "organiser",
        text: "Members' Events page is now just the essentials: live laptops (at Movie Challenges), the WhatsApp invite, what's coming up and their actions. The outreach card, welcome links, reminders and \"You're supporting a new member\" card are gone from it (the Outreach guide, Welcome and How you can help are still in their own tabs and Resources).",
      },
      {
        level: "organiser",
        text: "Members now choose how they get event reminders during their welcome tour, and can change it later in their profile.",
      },
      {
        level: "organiser",
        text: "Micro roles in members' How you can help: engage with our posts, take photos, do attendance, post event photos on socials, create Facebook events and plan community events. They open up one by one as members come to more events (0, 1, 3, 5, 8 and 12), so nobody sees them all at once. You get a notification when someone signs up.",
      },
      {
        level: "organiser",
        text: "Attendance, posting photos and Facebook events need your OK (they need access set up). Say Yes or Not right now at the top of People, where everyone helping out is also listed.",
      },
      {
        level: "organiser",
        text: "New in Resources for everyone (organisers, Core Team and members): the IBC Masterclass, the full Inspiring Behaviour Change training handout.",
      },
      {
        level: "organiser",
        text: 'Training for members: How you can help now suggests one training at a time (starting with the IBC Masterclass after 3 events). Members tap "I\'ve done this" to move on, and their Events page shows a one-line nudge that "Not now" hides for a month. See who\'s done what under Training done at the top of People.',
      },
      {
        level: "organiser",
        text: 'Movie player: if it\'s open twice on the same laptop, only the copy showing a film updates the live screen, so it no longer flicks to "Free". Download the player again to get this.',
      },
      {
        level: "organiser",
        text: "Movie player: if a video file stalls or pauses by itself in its last 10 seconds (some files claim to be a little longer than they are), the player now treats it as finished and goes to the question. Download the player again to get this.",
      },
      {
        level: "organiser",
        text: 'Live at the event: "Finished · ready to chat" is now pink too, so a laptop stays pink from the 10-second warning until someone goes over.',
      },
      {
        level: "organiser",
        text: 'Movie player: a small "Video not working?" link in the bottom-left corner (quieter than the tapout button), mentioned on the Before you start screen. Tapping it pauses the film, tells them someone\'s coming, and alerts your phone straight away (yellow card on the live screen). They can keep watching or start again. Download the player again to get it.',
      },
      {
        level: "organiser",
        text: 'Movie player: once the play controls fade away, the tapout and "Video not working?" buttons slide down to the very bottom of the screen, out of the way of subtitles. Download the player again to get this.',
      },
      {
        level: "organiser",
        text: "Movie player: after a film, the impact question fades in slowly over 5 seconds instead of appearing straight away. Download the player again to get this.",
      },
      {
        level: "organiser",
        text: 'Movie player: after the last person answers, "Thank you! Someone will be with you in a few seconds." now stays up for 10 seconds (was about 2) before going back to the films.',
      },
      {
        level: "organiser",
        text: "Movie player: the tapout button is now just a small red stop square in an outlined circle (no text), and the Before you start screen shows it the same way. There's also a volume control (slider and mute) on the play bar; up and down arrow keys work too, and each laptop remembers its volume. Download the player again to get these.",
      },
      {
        level: "organiser",
        text: 'Movie player: the impact question now fades in over 5 seconds, over the film\'s last frame (not the film menu). The thank-you screen reads "Thank you." (no exclamation mark). Download the player again to get these.',
      },
      {
        level: "organiser",
        text: "While Movie Challenge laptops are running, the full results (live watched today, and which film has the most impact, by language and A/B test) now show under the live laptops at the top of members' Events page, your Events tab, Core Team's Attendance page, and Movie Challenge event pages. They're also still in Resources → Movie player.",
      },
      {
        level: "organiser",
        text: "Notifications about an action now have a tick box, in the bell and on See all: tick it to mark the action done without opening it (tick again to undo). Done ones fade and get crossed out.",
      },
      {
        level: "organiser",
        text: "Movie player: if a film has more than one copy and one of them can't be found on the laptop, it now quietly plays a copy that works instead of showing \"Can't find\". Download the player again to get this.",
      },
      {
        level: "organiser",
        text: 'Movie player: ignores the hidden "._" files a Mac leaves on USB sticks (they were being added as broken copies of films), and removes any already in the menu. Download the player again to get this.',
      },
      {
        level: "organiser",
        text: 'On the day of an event, its card shows a live countdown: "Starts in 2h 15m", minutes and seconds in the last hour, then a pink "On now · 45m left". On your Today cards, Core Team\'s, and members\' Coming up.',
      },
      {
        level: "organiser",
        text: 'Movie player: "Choose a folder" (and "Add a folder") picks a whole folder of language folders at once, and each film gets its language from its folder. Now knows Afrikaans, Brazilian Portuguese, Croatian, Finnish, Hebrew, Lithuanian, Romanian, Swedish and Telugu too, and "Bahasa Indonesia" as Indonesian. Subtitle files are skipped. Download the player again to get this.',
      },
      {
        level: "organiser",
        text: 'Share our events: a public page listing your community\'s upcoming events that anyone can open, no account needed (with Details and RSVP links, Add to your calendar, and a nudge to create an account). Share it with "Share" next to Calendar on your Events tab; members have "Share our events" next to Coming up. It shows a link to copy, your phone\'s share sheet, and a QR code.',
      },
      {
        level: "organiser",
        text: 'Movie Challenge results: the section is now called "Average Impact Survey Responses", and tapouts show just how many (no average time).',
      },
      {
        level: "organiser",
        text: "Members' Photo Hub: a Share button on the big view of a photo, which sends the photo itself through the phone's share sheet (or downloads it on a computer). Photos marked not for promo can't be shared, only downloaded.",
      },
      {
        level: "organiser",
        text: "Members' Outreach tab: a link to the IBC Masterclass at the bottom of the questions.",
      },
      {
        level: "organiser",
        text: 'The Outreach guide\'s "Create your account" prompt now says what newcomers get: events and reminders, the Photo Hub, their impact, and a way to send feedback and ideas.',
      },
    ],
  },
  {
    date: "2026-10-30",
    title: "Movie player",
    changes: [
      {
        level: "organiser",
        text: "New in Resources: a movie player for Movie Challenge laptops. It works with no internet, shows a clean menu of your films, and asks viewers after each one how much it impacted them (0 to 10).",
      },
      {
        level: "organiser",
        text: "With the laptops online (a phone hotspot is fine), watch a live count of who's watched today. See which film has the most impact, and A/B test two versions of a film.",
      },
      {
        level: "organiser",
        text: "See every answer on the Movie player page, and delete any you made while testing.",
      },
      {
        level: "organiser",
        text: "Live at the event: see how far along each laptop's film is on your phone, with an alert 10 seconds before it ends so a volunteer can be there.",
      },
      {
        level: "organiser",
        text: 'A Stop button on the player ("I\'m not comfortable watching this anymore"): the film pauses, the live screen turns red with an alert so someone can go over, and each tapout is recorded with how far in. Before each film, viewers are encouraged to see it through and shown the button.',
      },
      {
        level: "organiser",
        text: "Members' Events page stops showing \"Welcome to We The Free\" once they've been through it (it's in their Resources to read again).",
      },
      {
        level: "organiser",
        text: "Photo Hub on phones: long-press a photo to start selecting, then tap more to add them. What to get next shows the dollar amounts in bold.",
      },
      {
        level: "organiser",
        text: "People on phones: names get their own line, with tags underneath. Set roles from each person's page.",
      },
      {
        level: "organiser",
        text: "Facebook groups moved from Actions to its own card in Resources, for all organisers.",
      },
      {
        level: "organiser",
        text: "Members' Events page is about events now: their photo, details and event history are on their profile (tap your photo in the top corner). The WhatsApp community card disappears once they've tapped it to join, or tapped \"Already joined? Hide this\".",
      },
      {
        level: "organiser",
        text: "Tidier on phones: event names get most of the row (two lines if needed), with a smaller date, just the number of actions, and a small ↗ for activism.wtf. The header keeps Movement Hub on one line with a smaller Alpha tag, and shows just your photo.",
      },
      {
        level: "organiser",
        text: "Event pages get you to check-in faster: actions fold into one line (tap to open), notes stay short, and event photos sit below the check-in list.",
      },
      {
        level: "organiser",
        text: "🍪 Recommended prizes in Resources: vegan Movie Challenge treats with the cost per prize against the US$0.50 reimbursement, where to buy, allergens, and how many packs for the crowd you expect. Premium prizes over the reimbursement are recommended when your community has funding banked.",
      },
      {
        level: "organiser",
        text: "Media wall added to the upgrades in the Equipment guide (details coming soon).",
      },
      {
        level: "organiser",
        text: "The bell is gone from the Equipment guide: the movie player's live screen tells you when someone's finishing.",
      },
      {
        level: "organiser",
        text: "The live screen also lets you know when a laptop's viewers have finished the question, with a chime and a light-blue card: ready for a chat.",
      },
      {
        level: "organiser",
        text: "Movie Challenge event pages show the live laptops too, from an hour before the event until an hour after.",
      },
      {
        level: "organiser",
        text: "Everyone in your community (Core Team and members too) sees the live laptops on their Events page while the player is running at an event.",
      },
      {
        level: "organiser",
        text: "The player asks which laptop it is (A, B, C or D) when you open it at each event, so you know which one to walk to. Change it any time from the corner of the menu.",
      },
      {
        level: "organiser",
        text: "The player asks how many people are watching, then asks each person the impact question. Language versions (like Mandarin) can be chosen on the menu, with the question in that language too.",
      },
      {
        level: "god",
        text: "Offline HTML player in public/resources/movie-player.html; /resources/movie-player/download injects the team's player_token. Answers go to film_survey_responses via submit_film_surveys (anon, token; client_id dedupes). Migration 0144.",
      },
    ],
  },
  {
    date: "2026-10-30",
    title: "Organiser hangouts",
    changes: [
      {
        level: "organiser",
        text: "Organiser hangouts from activism.wtf now show in your Upcoming events and on the calendar when they're for your community. They're just listed so you know they're on: tap one to RSVP on activism.wtf.",
      },
      {
        level: "organiser",
        text: "Photo Hub: new Reaction tag, for people's reactions to the footage.",
      },
      {
        level: "organiser",
        text: "Two feedback forms in Resources: 📢 Feedback for your Regional Support Lead (with your name or anonymously), and 📣 Member feedback form, a link to copy or share with members so they can give you feedback any time (one box, name optional). You get a notification for each one, and What they've said opens the Feedback page.",
      },
      {
        level: "regional_lead",
        text: "Organisers' feedback for you arrives as a notification; the Feedback page has a From organisers tab. With no Regional Support Lead for a region yet, God accounts get it.",
      },
      {
        level: "organiser",
        text: "Meet the Members: once a month (1st Monday, change the day on the action), Meet the Members: volunteer asked comes up with the questions to copy and send. Ticking it off brings up Meet the Members posted, due a week later. Change the questions for future months from the same place.",
      },
      {
        level: "organiser",
        text: "Members: the New members tab is now How you can help (more small roles to come), and there's a new Feedback tab: one box, any length, with your name or anonymously. It goes straight to the community's organisers (a notification, and a Feedback page with everything volunteers have sent).",
      },
      {
        level: "organiser",
        text: "Feedback Fridays: Volunteer feedback collected is now Feedback Friday: form shared, on by default on the 3rd Friday of each month (it was every 3 months). Change the week and day on the action itself.",
      },
      {
        level: "organiser",
        text: "Special events are now an event category: on an event's page, mark it as (say) 🎄 Christmas social. Events with Christmas, Halloween etc. in the title are marked automatically. Special events get a Special event promoted action every week from 8 weeks before, on top of the usual promote actions.",
      },
      {
        level: "organiser",
        text: "Graphic maker: Copy image, to paste straight into WhatsApp, Instagram or Facebook (as well as Download PNG).",
      },
      {
        level: "organiser",
        text: "Table banner in the sign splitter: print the 1830 × 750 mm banner design on 14 A3 sheets (or A4). The table banner's DIY option links straight to it.",
      },
      {
        level: "organiser",
        text: "Equipment Location: places you've typed before (like a storage unit) come up for every item, so you can pick them again.",
      },
      {
        level: "organiser",
        text: "New upgrade in the equipment guide: Sign clamps (Amazon, ~$15), good for attaching smaller signs to your tables.",
      },
      {
        level: "organiser",
        text: "What to get next shows each item's picture and a link to buy it. Things you can already afford aren't labelled; the rest say roughly when you'll have enough. Disinfectant spray and the hand trolley are left out (not every team needs them).",
      },
      {
        level: "organiser",
        text: "Equipment: double-click (or double-tap) a picture to see it large. Items ticked In community inventory now show who has them, with a Location button to change it, so the separate Your gear list is gone.",
      },
      {
        level: "organiser",
        text: "Equipment guide: prices added for the table banner (DIY ~$25, Best $50), viewing devices (<$150 each), headphones ($8.19), headphone splitters (~$4 each), disinfectant spray (~$4) and the hand trolley ($79). Signs now have a 🛠️ DIY option (8 portrait A3 sheets on thick cardboard, ~$5 each, printed with the sign splitter) next to ✨ Best (Easy Signs corrugated plastic).",
      },
      {
        level: "regional_lead",
        text: "New action when an organiser hangout is coming up in your region: Organiser hangout promoted, each week from 3 weeks before, with a link to the hangout page.",
      },
      {
        level: "god",
        text: "Hangouts import hourly from the activism.wtf sitemap (import-hangouts Edge Function); \"For organizers in Oceania + Japan\" matches region names and countries. Actions can now belong to a region rather than a community (tasks.region_id). A God account can also be a community's organiser and a region's RSL (organiser_team_id / lead_region_id).",
      },
    ],
  },
  {
    date: "2026-10-29",
    title: "Monthly recap carousel",
    changes: [
      {
        level: "organiser",
        text: "🖨️ Sign splitter in Resources (for members too): print the A1 Movie Challenge sign (or upload your own PDF or image) on A4 or A3 sheets at home. Choose exact size or fewer sheets slightly smaller; the PDF has a guide page and tick marks for lining the sheets up.",
      },
      {
        level: "organiser",
        text: "New weekly action for Throwback Thursday: Throwback photo posted. Find a throwback shows Photo Hub photos from this month 1, 2, 5... years ago (like Facebook memories), with a download button and a couple of captions.",
      },
      {
        level: "organiser",
        text: "What to get next (Funding page and the equipment guide): the gear your community doesn't have yet, base kit first, as the ✨ Best version, with Can get now or Enough in about N months from your banked funding (example numbers for now). Hand trolley, Video player box, Disinfectant spray and Spring clamps (for windy days) added to upgrades.",
      },
      {
        level: "organiser",
        text: "New action after each outreach event: Debrief video posted (due 2 days after). Switch it off in Choose actions if you don't do one.",
      },
      {
        level: "organiser",
        text: "💬 Group chat discussion prompts in Resources: 72 questions for your community chat. Pick one for me, Copy or Write post (ready-made or written in your community's voice), and tick Posted so you don't repeat them. The QR code for newcomers now sits inside the Outreach guide card.",
      },
      {
        level: "organiser",
        text: "New action every 3 months: Incident report form shared, with a Write message button (ready-made messages, or write new ones in your community's voice).",
      },
      {
        level: "god",
        text: "FB groups moved from its own tab into Resources (God Mode only).",
      },
      {
        level: "organiser",
        text: "📝 Incident report form added to Resources, for organisers and on members' Resources tab. Group chat discussion prompts are under Coming soon (organisers only). The Outreach guide card matches the other resources.",
      },
      {
        level: "organiser",
        text: "Members get the same top bar as the Hub, with their own tabs: Events, Outreach (the guide), Photo Hub, New members (who they're supporting) and Resources (starting with legal). Sign out is at the bottom of their Events page.",
      },
      {
        level: "organiser",
        text: "Members' Photo Hub no longer shows the Favourites filter (organisers still have it).",
      },
      {
        level: "organiser",
        text: "Funding tab: a first look, with example numbers (banked funds, monthly amount, last 4 months) until it's connected to the We The Free website.",
      },
      {
        level: "organiser",
        text: 'Equipment guide: Stand-up banner (✅ Budget Officeworks pull-up, ✨ Best Easy Signs fabric stand) Video station covers, Lanyards, VR headset and Lav mic (details to come) added to upgrades. The "Synced from activism.wtf" note on Events is now a quiet line (still a yellow box if the import fails).',
      },
      {
        level: "organiser",
        text: 'Suggested events come up 2 months before now, and have Plan later: pick tomorrow, next week or a few weeks away, and "Plan your …" turns up in Actions that morning.',
      },
      {
        level: "organiser",
        text: "Moving an action: two more choices, In 2 weeks and In a month.",
      },
      {
        level: "organiser",
        text: "Suggested events: a few weeks before special events like the Halloween Movie Challenge or a Christmas social, a faded card shows in Events with how many teams in your region and worldwide are on board. Plan it (opens activism.wtf to create it) or × to hide it until next year. Switch suggestions off on the Events page or in Get ready.",
      },
      {
        level: "regional_lead",
        text: "Special events (link on the Events page): add, edit or remove the special events suggested to teams in your region, and see which teams are on board.",
      },
      {
        level: "organiser",
        text: "New member support: the Call button is gone (WhatsApp and Save contact stay).",
      },
      {
        level: "god",
        text: "Usage page (God Mode, top bar): which parts of the app people open and how often, split by members, Core Team, organisers and RSLs. Counting starts today.",
      },
      {
        level: "organiser",
        text: "Members' page has a top bar like the organiser Hub: community name, version, the bell, and their name and photo (tap to jump to their details). The carousel maker shows one set of photos now: chosen first in order (drag to reorder, tap to take out), the rest faded below.",
      },
      {
        level: "organiser",
        text: "Carousel maker: Write caption writes Instagram and Facebook captions from what the photos show (event types, tags, notes, dates), in your community's voice, with an invite to your next events. Members' Photo Hub no longer shows the little tag labels.",
      },
      {
        level: "organiser",
        text: "Carousel maker: drag photos in the new Order row to rearrange the slides (the arrows still work); double-click a slide to zoom, crop and reposition it; pick the shape for every slide: Portrait 4:5, Square or Original (the first photo's own shape, as Instagram allows).",
      },
      {
        level: "organiser",
        text: "Photo Hub: select photos and Attach to event… to move them onto an event listing. Photos on an event (uploaded there or moved) are tagged automatically: the event type from the listing, plus Community event or Outreach.",
      },
      {
        level: "organiser",
        text: "Photo Hub: give photos an event type (Potluck, Social, Movie Challenge, Coworking and others from your event listings), when uploading, from a photo's menu or in bulk. Filter by it too. Fixed: Make carousel opened stuck at the bottom of the screen.",
      },
      {
        level: "organiser",
        text: "People: a Recently added filter shows everyone added in the last 30 days, newest first.",
      },
      {
        level: "organiser",
        text: "Members and Core Team can open the Photo Hub from their page: browse, filter and download your community's photos. Only organisers can add, tag, crop or remove them.",
      },
      {
        level: "organiser",
        text: "Volunteers' page: Your impact is gone, Coming up shows the next 3 events (Show more for the rest), and New member support has WhatsApp, Call and Save contact for the newcomer they're supporting.",
      },
      {
        level: "organiser",
        text: "Volunteers have a Feedback box on their own page: open feedback to their organisers, with their name or anonymously. It shows with the rest of your volunteer feedback.",
      },
      {
        level: "organiser",
        text: "Fixed: members' own page (and the Outreach guide) couldn't find their profile since 23 October, so it asked them to set one up. Their page works again.",
      },
      {
        level: "god",
        text: "people has two FKs to teams (team_id, pending_team_id since 23 Oct), so team:teams(...) embeds from people were ambiguous (PGRST201) and returned nothing. Now team:teams!people_team_id_fkey(...) in /me, /guide and the people export.",
      },
      {
        level: "organiser",
        text: "Logging in is now just a link: enter your email, tap the link in the email and you're in. It works on phones even when the email opens in a different browser. No more codes.",
      },
      {
        level: "organiser",
        text: "A small version tag (Alpha 0.29 to start with) sits next to Movement Hub at the top, and on What's new with the build number. It goes up by itself as changes ship.",
      },
      {
        level: "organiser",
        text: "Equipment guide: Viewing devices (laptops, with a purchasing guide), Table banner (DIY, or Best from your Regional Support Lead) and a Bell in Upgrades. Signs and A-frames have a purchasing guide (order vertical flute; cheaper past 4 signs). Budget and Best are now ticked separately in your inventory, with a dot on the ones you have.",
      },
      {
        level: "organiser",
        text: "Equipment: once an item is ticked In community inventory, pick its condition (Good, Fair or Needs replacing) and how many you have, right there. Quantity shows in Your gear too (×4). Gear uses the same three conditions now (New became Good, Worn became Fair, Needs repair and Broken became Needs replacing).",
      },
      {
        level: "organiser",
        text: "Photos: hold Cmd (Mac) or Ctrl (Windows) and click to select several at once for bulk changes; double-click a photo to see it full screen; tap the star in a photo's corner to favourite it, and filter by ⭐ Favourites; Make carousel from up to 20 selected photos; Removed photos (under Photo Hub) to restore anything removed. New tags: Community event, Holding sign and Training, and each photo shows its tags small in the corner. Not for promo is gone (any photos marked that way are back to normal).",
      },
      {
        level: "organiser",
        text: "Community photos in Resources & Training is now called Photo Hub.",
      },
      {
        level: "organiser",
        text: "Bulk changes for photos: tap Select on an event's photos or Community photos, tick the ones you want (or Select all), then tag, favourite or remove them all at once.",
      },
      {
        level: "organiser",
        text: "Equipment guide and inventory in Resources & Training: the recommended base kit (table, signs, headphones and splitters) and upgrades (A-frame sign), with Budget and Best options and where to buy each in Australia. Tick In community inventory to add an item to your gear, and Add your own for anything else your community owns. Gear (who has what) now lives on the same page, and Hide recommendations shows just your inventory. Regional Support Leads can add a photo to each recommended item, and anyone can add a photo to their own gear. Click a photo square to choose a file, right-click it for Paste photo, or hover and press Ctrl+V / ⌘V.",
      },
      {
        level: "organiser",
        text: "What's new has moved from the tabs to the sparkle button next to the bell (with a pink dot when there's something new), making room for a new Funding tab (coming soon). Hover over the sparkle to see what it is.",
      },
      {
        level: "organiser",
        text: "The Outreach guide is now just the conversation questions, and anyone can open it without logging in. In Resources & Training, Show QR code for newcomers gives a code they scan to open it on their phone. If they don't have an account, a small prompt above the questions invites them to create one (it never blocks the questions). Members can show the QR from the bottom of the guide too.",
      },
      {
        level: "organiser",
        text: "Monthly recap posted now has Make carousel: it gathers the month's event photos in event order, with your starred favourites already picked. Tap others to add them, drag to adjust, then share or download.",
      },
    ],
  },
  {
    date: "2026-10-28",
    title: "Welcome to We The Free",
    changes: [
      {
        level: "organiser",
        text: "New members get a short welcome when they connect: our mission, why we do it, our values, how we show up, and what to expect at a first event. It's also in Resources & Training to share.",
      },
      {
        level: "organiser",
        text: "Fixed: the Outreach guide link in Resources & Training.",
      },
      {
        level: "organiser",
        text: "WhatsApp posts for upcoming outreach now ask people to lock in, and end with a numbered sign-up list: everyone who's said Going so far, then empty lines up to the number you need (20 to start with, change it in Write post).",
      },
      {
        level: "organiser",
        text: "Crop photos: tap a photo, then Crop. Drag the box or its corners, or pick a shape (Square, Portrait 4:5, Story 9:16, Wide 16:9). The original is kept, so Reset to original undoes it.",
      },
      {
        level: "organiser",
        text: "Photo tags: Outreach, Group photo, Volunteers and Watching. Tap any photo to tag it, pick tags for a batch when uploading Community photos, and filter by tag in Community photos and when choosing a photo for a graphic.",
      },
      {
        level: "organiser",
        text: "Gear: optional model, where it's from (a link or a shop) and condition. Tap Handed to… then Edit details to add them to gear you've already listed. Anything that needs repair or is broken shows in red.",
      },
      {
        level: "organiser",
        text: "Community photos in Resources & Training: upload good photos that aren't from an event in the app (like older ones) with a rough date, a year and month if you know them. They're used on your promo graphics too.",
      },
      {
        level: "organiser",
        text: "Movie Challenge graphics now say 3 Minute Movie Challenge above Vegan Outreach, instead of the calendar title.",
      },
      {
        level: "god",
        text: "write-copy v7: sign-up list built in the function from event_rsvps (going, by updated_at, first names plus last initial for repeats); the AI never sees names. Outreach events and WhatsApp only.",
      },
    ],
  },
  {
    date: "2026-10-25",
    title: "Volunteers: who's coming, reminders and impact",
    changes: [
      {
        level: "organiser",
        text: "Volunteers can say Going, Maybe or Can't for upcoming events on their own page. You see who's coming at the top of each event page.",
      },
      {
        level: "organiser",
        text: "Everyone who says Going gets a reminder the day before: in the app, plus email or a phone notification if they chose one.",
      },
      {
        level: "organiser",
        text: "Volunteers' pages now show their impact: events, outreach, hours at outreach, their next milestone, months in a row and when they started.",
      },
      {
        level: "organiser",
        text: "Outreach guide, for between street conversations: a 10-second reflection (how it went, where it got stuck), the bit of the IBC method that helps, one thing to focus on next, plus a cheat sheet and objections. Volunteers see it on their page on outreach days; it's also in Resources & Training.",
      },
    ],
  },
  {
    date: "2026-10-25",
    title: "Suggest a feature, and more events on Actions",
    changes: [
      {
        level: "organiser",
        text: "Suggest something: send ideas for the Hub from this page.",
      },
      {
        level: "organiser",
        text: "When someone started with We The Free, and how they found us (a person, outreach, Instagram…). Add it on their profile, or members add their own on their page.",
      },
      {
        level: "organiser",
        text: "Organisers can add or fix anyone's phone number, email or Facebook link, from their profile or straight from the message lists. Members can still add their own.",
      },
      {
        level: "organiser",
        text: "Get your community ready: a short checklist on the Events page for new communities (community chat link, events, actions, Core Team). It ticks itself off.",
      },
      {
        level: "organiser",
        text: "Same person? Merge: on a profile, fold a duplicate into one record. Check-ins, messages and roles all come across.",
      },
      {
        level: "organiser",
        text: "Thank everyone: on Thank-you messages sent, a list of everyone who came with message links, first-timers first.",
      },
      {
        level: "organiser",
        text: "Feedback reviewed: a week after you tick off Volunteer feedback collected, if anyone answered, with a button to read the responses.",
      },
      {
        level: "organiser",
        text: "Resources & Training has a search box, and a list of what's coming.",
      },
      {
        level: "organiser",
        text: "Gear: in Resources & Training, list your community's kit and tap Handed to… to keep track of who has each thing.",
      },
      {
        level: "god",
        text: 'View as New organiser: after the tour you carry on in a fresh, empty Practice Community and can set it up for real (checklist, events, actions, people). It\'s wiped every time View as changes. teams.is_practice; private.reset_practice_team(); cookie "practice".',
      },
      {
        level: "organiser",
        text: "New to activism: a tag for newcomers who've never done any activism before. Tick it when adding someone at check-in, or on their profile.",
      },
      {
        level: "organiser",
        text: "Actions lists all your upcoming events now, 3 more at a time with Show more.",
      },
      {
        level: "organiser",
        text: "Quiet volunteers re-engaged only comes up when someone has actually gone quiet. Regulars list checked and Community social planned are gone for now.",
      },
      {
        level: "organiser",
        text: "Volunteer feedback (every 3 months): Ask for feedback gives you a ready message with a link to a short form for volunteers, to send in WhatsApp. See responses shows what they said.",
      },
    ],
  },
  {
    date: "2026-10-25",
    title: "Add events to your calendar",
    changes: [
      {
        level: "organiser",
        text: "Add to your calendar on each event (Google Calendar, or Apple and Outlook). On the Events page, Add all to your calendar subscribes Google Calendar to all your community's events, and it keeps up as events change.",
      },
      {
        level: "organiser",
        text: "Actions: collapse an event's actions with the arrow by its name; every action still to come shows under coming up; Guides on equipment set-up, tech check and pack-down; Message them on Quiet volunteers re-engaged.",
      },
    ],
  },
  {
    date: "2026-10-25",
    title: "Newcomer-based actions",
    changes: [
      {
        level: "organiser",
        text: "New volunteers reminded only comes up when you have newcomers, and names them, with Message newcomers. Photo consent checked is now per newcomer. Volunteers debriefed and Pack-down and gear check are for outreach events only.",
      },
    ],
  },
  {
    date: "2026-10-25",
    title: "Facebook event links, Co-working, and pop-up lists",
    changes: [
      {
        level: "organiser",
        text: "Paste the Facebook event link once (on the Facebook event actions) and every Facebook action gets Open Facebook event and Copy link. It shows on the event page too.",
      },
      {
        level: "organiser",
        text: "Co-working is its own event type under Community events. Event types are now grouped: Outreach events, Community events, Training.",
      },
      {
        level: "organiser",
        text: "Each event on the Actions page has its own progress bar. Message regulars and Open invite list now open as pop-ups. Questions answered is due the day before the event.",
      },
    ],
  },
  {
    date: "2026-10-24",
    title: "Resources & Training, and smarter role actions",
    changes: [
      {
        level: "organiser",
        text: "New Resources tab (for the Core Team too). First up: the NSW Notice of legal protections to show police at outreach events.",
      },
      {
        level: "organiser",
        text: "Onboarding sent and Paired with a regular now come up for each newcomer when they first check in, with their name and profile; pairing ticks itself off once a supporter is connected. Monthly recap shows in the last 3 days of the month. Briefing and debrief actions have a script. Set-up team organised has Message regulars. Chat moderation has gone.",
      },
    ],
  },
  {
    date: "2026-10-24",
    title: "Write post: social media copy in your voice",
    changes: [
      {
        level: "organiser",
        text: "Write post, on each event and on promo and photo actions, writes 3 options each for Instagram, Facebook groups, WhatsApp or stories. Add an optional line (\u201cbest moment from the day?\u201d) and it builds around it. After an event it shares how it went and invites people to your next one. You pick, tweak and post it yourself: nothing is posted for you.",
      },
      {
        level: "organiser",
        text: "Optional: paste up to 10 of your community's past posts and it'll sound like you.",
      },
    ],
  },
  {
    date: "2026-10-24",
    title: "Search your actions",
    changes: [
      {
        level: "organiser",
        text: "A search box on the Actions page: type an action or event name to find it, including actions for later events and ones still coming up.",
      },
      {
        level: "organiser",
        text: "Police approval: once your details are saved, it opens straight on Ready to send, so it's one tap. Late notices still come up, right up until the event.",
      },
    ],
  },
  {
    date: "2026-10-24",
    title: "Police approval, filled in and sent for you",
    changes: [
      {
        level: "organiser",
        text: "New action for outreach events: Police approval sent (shows 3 weeks before, due 8 days before). Fill in & send fills in the police form from the event and your saved details (name, address, signature: only you can see them), shows you a preview, and emails it as a PDF to the police with you CC'd. Send yourself a test first if you like.",
      },
      {
        level: "god",
        text: "approval_authorities per community (Sydney: sydcityevents@police.nsw.gov.au, NSW Form 1, 7 days), person_private, approval_submissions + approvals bucket, send-approval Edge Function (SMTP secrets). Forms live in src/lib/approval-forms.ts.",
      },
    ],
  },
  {
    date: "2026-10-24",
    title: "Tidier role actions",
    changes: [
      {
        level: "organiser",
        text: "Tech check and Volunteers briefed only come up for outreach events, not socials. New volunteers welcomed only comes up when someone new checks in. Checked in with everyone who came has gone.",
      },
      {
        level: "organiser",
        text: "Actions that are coming up now have a Remove button, for when one isn't needed for that event.",
      },
    ],
  },
  {
    date: "2026-10-24",
    title: "Personal invites before events",
    changes: [
      {
        level: "organiser",
        text: "New action: Personal invites sent (shows 5 days before, due 3 days before). “Open invite list” opens a window with who to message and why: first-timers, newcomers, people drifting off and occasionals first, then regulars, with WhatsApp and Messenger buttons. Tick people off as you go. It spaces messages out so nobody's pestered, and every few messages to a regular is an ask (help set up, bring a friend).",
      },
      {
        level: "organiser",
        text: "Profiles show when someone was last personally messaged, and a switch for people who'd rather not get messages.",
      },
    ],
  },
  {
    date: "2026-10-24",
    title: "Carousels",
    changes: [
      {
        level: "organiser",
        text: "Make graphics → Carousel: pick up to 20 of the event's photos, put them in order, and get them as 4:5 slides with the logo top-right and www.activism.wtf bottom-left. On your phone, Share sends them straight to Instagram or Facebook.",
      },
    ],
  },
  {
    date: "2026-10-24",
    title: "Our logo, everywhere",
    changes: [
      {
        level: "organiser",
        text: "The We The Free logo is now in the header, on the login and join pages, as the app icon on your phone, and on every graphic you make.",
      },
    ],
  },
  {
    date: "2026-10-24",
    title: "The full Core Team role lists",
    changes: [
      {
        level: "organiser",
        text: "22 new actions from the Events, Promo and Community Lead role lists (set-up team, weather check, briefing, pack-down, photo consent, monthly recap, thank-you messages, buddies, re-engaging quiet volunteers and more). They start switched off: turn on the ones you want, or a Core Team member can take them on. Anything switched on with no Core Team member looking after it comes to the organisers.",
      },
      {
        level: "organiser",
        text: "Each Core Team role now lists its as-needed duties too (like storing equipment or milestone posts), so people know what's theirs without getting reminders.",
      },
      {
        level: "god",
        text: "task_kinds.default_enabled (new kinds false) and a 'quarterly' schedule; Photos posted to WhatsApp moved to the Promo Lead.",
      },
    ],
  },
  {
    date: "2026-10-24",
    title: "Every action on the event page",
    changes: [
      {
        level: "organiser",
        text: "Each event page now lists all its actions — to do, done, and still to come, however far ahead. You can start any of them early or mark them done.",
      },
    ],
  },
  {
    date: "2026-10-24",
    title: "Event photos in your graphics",
    changes: [
      {
        level: "organiser",
        text: "Add photos to any event (event page, or “Upload photos” on the Event photos taken action, which ticks it off). Star favourites, or mark one “Not for promo”.",
      },
      {
        level: "organiser",
        text: "Graphics now use your community's photos: “Promote it” puts your best recent photo behind the event details, and “Thanks for coming” makes a photo collage after an event. Photo-posting actions get a Get graphic button too.",
      },
    ],
  },
  {
    date: "2026-10-24",
    title: "Event graphics, notes and quicker links",
    changes: [
      {
        level: "organiser",
        text: "“Make graphics” on each event page (and “Get graphic” on promo actions) makes a ready-to-post image for Instagram, stories or a Facebook event cover, from the event's details.",
      },
      {
        level: "organiser",
        text: "Each event has a Notes box, and a “3 actions →” link that shows just that event's actions.",
      },
      {
        level: "organiser",
        text: "New Core Team members get a short welcome tour that ends in picking their actions.",
      },
    ],
  },
  {
    date: "2026-10-24",
    title: "Statuses and engagement",
    changes: [
      {
        level: "organiser",
        text: "Everyone gets a status: First-timer, Newcomer (their first 3 months), Regular (5+ events in the last 3 months) or Occasional (been around a while, comes now and then), plus “Not seen in a while” when they're slower than their own usual rhythm.",
      },
      {
        level: "organiser",
        text: "A little engagement bar (0–10, red to green) shows how many of the community's recent events someone came to, with recent weeks counting most, and an arrow when it's going up or down.",
      },
      {
        level: "god",
        text: "src/lib/engagement.ts: engagementStatus (first match: first_timer, newcomer, regular, occasional; lapsed after 365 days), engagementScore (weights 3/2/1 by 30-day bands, community events since their first), trend vs 60 days ago. The supporter's congratulations fires when a newcomer reaches 5 events in 90 days.",
      },
    ],
  },
  {
    date: "2026-10-24",
    title: "Newcomers and first-timers",
    changes: [
      {
        level: "organiser",
        text: "People stay newcomers until their 5th event. The People list shows “First-timer” (first event) or “Newcomer”, with a × to clear it. Profiles show a First-timer banner, how far along a newcomer is, and a clear place to connect a regular volunteer to support them.",
      },
      {
        level: "organiser",
        text: "When a newcomer comes to their 5th event, the person supporting them gets a congratulations notification.",
      },
      {
        level: "god",
        text: "NEWCOMER_EVENTS = 5 in src/lib/newcomer.ts; trigger attendance_newcomer_graduated notifies the supporter (kind newcomer_graduated) and ends the pairing on the 5th check-in.",
      },
    ],
  },
  {
    date: "2026-10-24",
    title: "A guided tour of the app",
    changes: [
      {
        level: "organiser",
        text: "The welcome tour now walks new organisers through the real pages (Events, an event's check-in list, Insights, People and Actions), highlighting each part, using an example community with John, Paul, George and Ringo.",
      },
      {
        level: "god",
        text: "teams.is_example (Example Community) is readable by any staff during the tour, never writable; private.example_events re-dates its events (and their actions) hourly so the next event is always 4 days away. Organiser.exampleMode swaps team_id while showTour; homeTeamId keeps action choices on their real community.",
      },
    ],
  },
  {
    date: "2026-10-23",
    title: "Hundreds of Facebook groups added",
    changes: [
      {
        level: "organiser",
        text: "Your community's Facebook groups list now comes pre-filled with local vegan and animal rights groups from our worldwide list. Check it over and remove any that don't fit.",
      },
      {
        level: "organiser",
        text: "A group can be shared with nearby communities too (e.g. London groups show for Central and West London). Use “Also share with” when editing a group.",
      },
      {
        level: "god",
        text: "Imported 628 groups from the English-speaking groups sheet: 295 attached to 96 communities (by city, or nearby/region-wide), 333 with no community nearby kept God-only with the sheet section in notes. New facebook_groups.also_team_ids for shared groups; RLS covers them.",
      },
    ],
  },
  {
    date: "2026-10-23",
    title: "Local Facebook groups",
    changes: [
      {
        level: "organiser",
        text: "Keep a list of your local vegan and community Facebook groups (Actions → Facebook groups). The “Promoted in local Facebook groups” action for each event then has an “Open all” button that opens every group in its own tab. It appears a week before the event and is due the day before.",
      },
      {
        level: "god",
        text: "facebook_groups: organisers/RSLs manage their own communities' rows, Core Team can read them; groups with no community stay God-only.",
      },
    ],
  },
  {
    date: "2026-10-23",
    title: "No repeat nudges, and moving actions",
    changes: [
      {
        level: "organiser",
        text: "A blue Messenger button opens a Facebook chat with someone, once their Facebook profile link is added to their contact details.",
      },
      {
        level: "regional_lead",
        text: "When adding a person you can include their phone, email and Facebook link straight away, and edit anyone's contact details on their profile.",
      },
      {
        level: "regional_lead",
        text: "When you make someone an Organiser you can choose which community they'll run, and add their phone and email in the same pop-up (handy before they've connected).",
      },
      {
        level: "organiser",
        text: "“Move” on any action puts it out of the way until a better day (tomorrow, next week, the day before the event, or a day you pick). It shows up in Actions that morning.",
      },
      {
        level: "regional_lead",
        text: "Check-ins have a small “No reply yet” option. Use it and that community gets no more monthly check-ins until they reply; it sits in “Waiting to hear back”, where you can mark that they replied or try again when it feels right.",
      },
      {
        level: "god",
        text: "Actions with “All communities” in God Mode is now a compact overview by region: each region's Regional Support Lead, how many communities they've checked in with this month, who's waiting to hear back, and a one-line status per community.",
      },
      {
        level: "god",
        text: "teams.connect_waiting_since, tasks.outcome ('replied' | 'no_reply'); complete_check_in and resolve_check_in_wait RPCs; create_monthly_tasks skips regional check-ins for waiting teams.",
      },
    ],
  },
  {
    date: "2026-10-22",
    title: "Core Team lead roles",
    changes: [
      {
        level: "regional_lead",
        text: "Insights with “All communities” compares every community: check-ins and the trend, first-timers, events with attendance taken, organisers, Core Team and accounts, and whether each has started using the Movement Hub.",
      },
      {
        level: "organiser",
        text: "Core Team members now take ownership of an area: Community Lead, Events Lead or Promo Lead (or more than one). Pick it when you give someone the Core Team role, or tap their role chip to change it.",
      },
      {
        level: "organiser",
        text: "Core Team members choose the actions they'll look after under My actions. Those come to them every time, and anything nobody picks stays with you.",
      },
      {
        level: "organiser",
        text: "They can hand an action to a helper, or say they're away until a date (their actions come back to you until then).",
      },
      {
        level: "organiser",
        text: "Actions now has a “Core Team and helpers” overview, so you can see what everyone's looking after. The main list is just what's left for the organisers.",
      },
      {
        level: "organiser",
        text: "The People list shows lead roles, e.g. “Core Team · Promo Lead”.",
      },
      {
        level: "god",
        text: "person_core_roles, task_owners (owner + helper), task_kinds.core_role / schedule (event | weekly | monthly), people.away_until, private.task_assignee() priority: per-event-type delegate > helper > owner (not away) > organisers. Ending a role or action sets ended_at (no deletes). View as → New Core Team member previews the setup.",
      },
    ],
  },
  {
    date: "2026-10-22",
    title: "Roles before people connect",
    changes: [
      {
        level: "organiser",
        text: "The Calendar is now part of Events: switch between List and Calendar at the top. It remembers which one you used last.",
      },
      {
        level: "organiser",
        text: "What's new: this page, with the latest changes to the Movement Hub.",
      },
      {
        level: "organiser",
        text: "You can give someone a role before they've connected their account. It shows as “pending” and starts as soon as they connect.",
      },
      {
        level: "organiser",
        text: "People with a role have a WhatsApp number on their profile that you can add or change.",
      },
      {
        level: "regional_lead",
        text: "Your Actions page now only shows your own actions: a monthly “Organisers checked in with” action for each community, with the organisers' WhatsApp and email, recent and upcoming events, and a heads-up when a community has gone quiet.",
      },
      {
        level: "regional_lead",
        text: "“All communities” in the Community menu shows every community's events, and your check-ins for all of them, in one place.",
      },
      {
        level: "god",
        text: "people.pending_role / pending_region_id; grant_role stores a pending role when there's no account; trigger people_apply_pending_role turns it into an organisers row on link (ensure_organiser_member skips via wtf.linking_user so no duplicate person). clear_pending_role RPC.",
      },
      {
        level: "god",
        text: "task_kinds.audience ('community' | 'regional'), tasks.period with a unique (team, kind, period) index; private.create_monthly_tasks() on cron 'monthly-tasks' (hourly at :20), due the 15th. Actions policy hides regional actions from community organisers. community_organisers() RPC for contact details.",
      },
      {
        level: "god",
        text: "“All communities” uses the all_communities cookie; active_team keeps the last single community for pages that need one. Previewing as RSL limits the list to that region.",
      },
    ],
  },
  {
    date: "2026-10-21",
    title: "Facebook events, new actions and the Movement Hub",
    changes: [
      {
        level: "organiser",
        text: "The app is now called the Movement Hub.",
      },
      {
        level: "organiser",
        text: "“Make Facebook event” on upcoming events: copy the name, place and details, then open Facebook to paste them in.",
      },
      {
        level: "organiser",
        text: "New actions you can turn on: Facebook event created, Event photos taken, and Prizes purchased (Movie Challenges only).",
      },
      {
        level: "organiser",
        text: "Photos posted to Facebook and Instagram can now wait up to a week after the event.",
      },
      {
        level: "organiser",
        text: "Tap the bell for a quick look at your latest notifications.",
      },
      {
        level: "organiser",
        text: "“Buddy” is now called New member support.",
      },
      {
        level: "god",
        text: "Facebook groups directory (FB groups tab, God only): facebook_groups table with RLS on private.is_god(). Names are guessed from the link because Facebook serves its login page to servers (checked with pg_net).",
      },
      {
        level: "god",
        text: "View as → Fergus signs in as the community's test account. Fixed “Couldn't sign in”: test users had NULL token columns in auth.users, which GoTrue can't read; now ''.",
      },
      {
        level: "god",
        text: "task_kinds.event_type_id limits an action to one event type; create_event_tasks respects it. New kinds start off for communities that already chose their actions.",
      },
    ],
  },
  {
    date: "2026-10-15",
    title: "Actions, calendar and insights",
    changes: [
      {
        level: "organiser",
        text: "Actions: before, during and after each event, with time estimates, red/orange/yellow lights, delegating (just this once or every time), and your own custom actions.",
      },
      {
        level: "organiser",
        text: "Choose which actions are made automatically based on how much time you have each week.",
      },
      {
        level: "organiser",
        text: "Calendar, with a distance slider to see nearby communities' events.",
      },
      {
        level: "organiser",
        text: "Insights: tap a month for the detail; a colourful Everyone table.",
      },
      {
        level: "organiser",
        text: "Taking attendance: regulars show first, and Enter ticks or adds a name.",
      },
      {
        level: "organiser",
        text: "The Helper QR code opens whatever event is on that day.",
      },
      {
        level: "regional_lead",
        text: "Calendar shows every community in your region; tap a community to show just theirs.",
      },
      {
        level: "god",
        text: "Roles: God, Regional Support Lead, Organiser, Core Team (organisers.access), regions, team time zones, hidden test person per community, task_kinds / actions / team_task_kinds / task_delegates with private.create_event_tasks() hourly at :15.",
      },
    ],
  },
];

// The version, worked out from this file so it moves on by itself: the minor
// number is how many releases there have been, the build is how many changes
// in total.
export const VERSION = `0.${CHANGELOG.length}`;
export const BUILD = CHANGELOG.reduce((n, r) => n + r.changes.length, 0);

export const LATEST_CHANGE = CHANGELOG[0]
  ? `${CHANGELOG[0].date}-${CHANGELOG.length}`
  : "";

const RANK: Record<ChangeLevel, number> = {
  organiser: 0,
  regional_lead: 1,
  god: 2,
};

// The releases (and changes in them) someone at this level should see.
export function changelogFor(level: ChangeLevel): Release[] {
  return CHANGELOG.map((r) => ({
    ...r,
    changes: r.changes.filter((c) => RANK[c.level] <= RANK[level]),
  })).filter((r) => r.changes.length > 0);
}
