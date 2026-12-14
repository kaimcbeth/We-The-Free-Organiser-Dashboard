// Every feature on the Hub, for God Mode's feature list (/features).
// Kai, 11 Dec 2026: "a super clear but comprehensive list of basically every
// feature on the hub so I can prioritise what to port over to our main
// system … what is most used but I can also manually re-arrange it".
//
// Usage comes from hub_feature_usage() (0314):
//   paths   = page opens whose path matches (page_views)
//   metrics = records people made (keys of hub_feature_usage's `activity`)
//   done    = actions of these kinds ticked off (tasks.done_at)
// When you add a feature to the Hub, add it here too. A key never changes
// (Kai's saved order uses it).

export type FeatureArea =
  | "Events"
  | "Check-in and people"
  | "Actions"
  | "Insights"
  | "Photos"
  | "Social media and graphics"
  | "Movie Challenge"
  | "Equipment and funding"
  | "Resources"
  | "Feedback"
  | "Members' app"
  | "Regional and global staff"
  | "My Desk and Lana";

export const FEATURE_AREAS: FeatureArea[] = [
  "Events",
  "Check-in and people",
  "Actions",
  "Insights",
  "Photos",
  "Social media and graphics",
  "Movie Challenge",
  "Equipment and funding",
  "Resources",
  "Feedback",
  "Members' app",
  "Regional and global staff",
  "My Desk and Lana",
];

export type HubFeature = {
  key: string;
  icon: string;
  name: string;
  area: FeatureArea;
  who: string;
  about: string;
  paths?: RegExp[];
  metrics?: string[];
  done?: string[];
  auto?: boolean; // runs by itself, no one opens it
};

export const HUB_FEATURES: HubFeature[] = [
  // Events
  {
    key: "events_list",
    icon: "📅",
    name: "Events list",
    area: "Events",
    who: "Organisers",
    about:
      "Upcoming and past events for a community, with RSVPs, check-in counts, recaps and the weekly newcomers card.",
    paths: [/^\/$/],
  },
  {
    key: "event_page",
    icon: "🗓️",
    name: "Event page",
    area: "Events",
    who: "Organisers, Core Team",
    about:
      "One page per event: details, type, special event, check-in, photos, recap, its actions and links.",
    paths: [/^\/events\/(?!new|special)[^/]+$/, /^\/attendance\/[^/]+$/],
  },
  {
    key: "event_import",
    icon: "🔄",
    name: "activism.wtf event import",
    area: "Events",
    who: "Automatic",
    about:
      "Pulls every community's events from its activism.wtf calendar every hour, and past ones on request.",
    auto: true,
  },
  {
    key: "add_event",
    icon: "➕",
    name: "Add and delete events by hand",
    area: "Events",
    who: "Organisers",
    about:
      "Events that aren't on activism.wtf (Facebook history, quick add from the Photo Hub), with bulk delete.",
    paths: [/^\/events\/new/],
  },
  {
    key: "calendar",
    icon: "🗺️",
    name: "Calendar and map",
    area: "Events",
    who: "Organisers, RSLs",
    about:
      "Month calendar across communities with a map of who's included, plus a calendar feed for phones.",
    paths: [/^\/calendar/],
  },
  {
    key: "special_events",
    icon: "⭐",
    name: "Special events",
    area: "Events",
    who: "God, RSLs, organisers",
    about:
      "Yearly events (Halloween, Christmas, Easter, NYE, Finale…) suggested two months ahead, each with its own promo action cycle.",
    paths: [/^\/events\/special/],
    metrics: ["special_plans"],
    done: [
      "special_save_date",
      "special_announce",
      "special_throwback",
      "special_helpers",
      "special_spread",
      "special_expect",
      "special_signup",
      "special_countdown",
      "special_final",
      "special_live",
      "special_thanks",
      "special_afterparty",
      "special_bring",
      "special_why",
      "special_resolutions",
      "special_animal_friendly",
      "special_faq",
      "special_playlist",
      "special_location",
      "special_dishes",
    ],
  },
  {
    key: "rsvps",
    icon: "✋",
    name: "RSVPs and add to calendar",
    area: "Events",
    who: "Members",
    about:
      "Going or Can't on each event (no Maybe), Who's coming, and adding the event to a phone calendar.",
    metrics: ["rsvps"],
  },
  {
    key: "reminders",
    icon: "🔔",
    name: "Event reminders by email and text",
    area: "Events",
    who: "Everyone",
    about:
      "Day-before reminders for events people are going to, heads-ups for upcoming ones, filtered by event type.",
    metrics: ["reminders", "heads_up"],
    auto: true,
  },
  {
    key: "nearby",
    icon: "📍",
    name: "Nearby communities and clash check",
    area: "Events",
    who: "Organisers",
    about:
      "Show other communities' events within a distance, and a warning when an event clashes with one nearby.",
  },
  {
    key: "weather",
    icon: "⛈️",
    name: "Weather backup plans",
    area: "Events",
    who: "Automatic",
    about:
      "Checks rain and heat for every outdoor event and makes a backup-plan action, plus a weather update post.",
    done: ["rain_backup"],
    auto: true,
  },
  {
    key: "trackwork",
    icon: "🚆",
    name: "Trackwork warnings",
    area: "Events",
    who: "Automatic (Sydney)",
    about:
      "Checks Sydney trains for trackwork around each event and makes an action to warn people.",
    done: ["trackwork"],
    auto: true,
  },
  {
    key: "meeting_point",
    icon: "📌",
    name: "Meeting point graphic",
    area: "Events",
    who: "Organisers",
    about:
      "Pick a spot on a map and get a ready-to-post meeting point graphic with a Google Maps link.",
  },
  {
    key: "signup_list",
    icon: "📝",
    name: "Sign-up list graphic",
    area: "Events",
    who: "Organisers",
    about:
      '"We need 20 people" list graphic with names filled in, in five colours, plus its action for Movie Challenges.',
    done: ["mmc_signup_list"],
  },
  {
    key: "event_recap",
    icon: "📊",
    name: "Event recap and weekly newcomers",
    area: "Events",
    who: "Organisers",
    about:
      "After each event: who came, first-timers, films watched. Each week: a Newcomers image to find onboarding support.",
  },
  {
    key: "gst_meetings",
    icon: "🌐",
    name: "GST meetings and agendas",
    area: "Events",
    who: "God, CM, RSLs",
    about:
      "Global Support Team meetings in the events list; drop in an agenda and get promo graphics from it.",
    paths: [/^\/gst\//],
    metrics: ["gst"],
  },
  {
    key: "hangouts",
    icon: "🫂",
    name: "Organiser hangouts and hangout builder",
    area: "Events",
    who: "RSLs, organisers",
    about:
      "Imports organiser hangouts from activism.wtf, promo actions for RSLs, and a builder for the hangout plan (PowerPoint + PDF).",
    paths: [/^\/resources\/hangouts/, /^\/hangout-notes\//],
    metrics: ["hangout_plans"],
    done: ["promote_hangout"],
  },

  // Check-in and people
  {
    key: "checkin",
    icon: "✅",
    name: "Check-in",
    area: "Check-in and people",
    who: "Core Team, organisers",
    about:
      "Tick people in at events, quick-add newcomers with how they found us and best contact. Works offline.",
    paths: [/^\/attendance$/, /^\/checkin\//],
    metrics: ["checkins"],
    done: ["take_attendance"],
  },
  {
    key: "checkin_links",
    icon: "🎟️",
    name: "Check-in helper links",
    area: "Check-in and people",
    who: "Organisers",
    about:
      "A link or QR so someone without an account can run check-in for one event.",
    metrics: ["checkin_links"],
  },
  {
    key: "people",
    icon: "👥",
    name: "People list and profiles",
    area: "Check-in and people",
    who: "Organisers",
    about:
      "Everyone in a community (or all of them), with contact details, history, engagement, notes and merging.",
    paths: [/^\/people/],
    metrics: ["messages"],
  },
  {
    key: "roles",
    icon: "🛡️",
    name: "Roles and invites",
    area: "Check-in and people",
    who: "Organisers, RSLs, God",
    about:
      "Give people roles, and one-use invite links that let a new organiser or Core Team member make an account.",
    paths: [/^\/roles/, /^\/invites?\//, /^\/start\//],
    metrics: ["role_invites", "person_invites"],
  },
  {
    key: "birthdays",
    icon: "🎂",
    name: "Birthdays",
    area: "Check-in and people",
    who: "Members, organisers",
    about:
      "Day and month asked at sign-up, then an action on the day to wish them happy birthday in the chat.",
    done: ["com_birthday"],
  },
  {
    key: "newcomer_support",
    icon: "🤝",
    name: "Newcomer onboarding support",
    area: "Check-in and people",
    who: "Organisers",
    about:
      "Pair each newcomer with a regular, a weekly pairing card and a post naming who's new.",
    metrics: ["pairings"],
    done: ["com_buddies", "com_onboarding", "com_welcome", "com_remind_new"],
  },
  {
    key: "micro_roles",
    icon: "🙋",
    name: "Micro roles and trainings",
    area: "Check-in and people",
    who: "Members, organisers",
    about:
      "Small roles (photos, attendance, socials…) and trainings that unlock as members come to more events.",
    paths: [/^\/me\/support/],
    metrics: ["micro_roles", "trainings"],
  },
  {
    key: "reconnect",
    icon: "📞",
    name: "Reconnect with quiet members",
    area: "Check-in and people",
    who: "Organisers",
    about:
      "Actions to reach out to members who haven't come for a while, and the Who to reach out to lists.",
    done: ["com_reconnect", "com_reengage"],
  },

  // Actions
  {
    key: "actions",
    icon: "☑️",
    name: "Actions",
    area: "Actions",
    who: "Organisers, Core Team, RSLs",
    about:
      "The to-do list made automatically around events, weeks and months, with checklists, buttons and delegating.",
    paths: [/^\/tasks/, /^\/attendance\/tasks/],
    done: ["*"],
  },
  {
    key: "plan_actions",
    icon: "🎚️",
    name: "Plan actions (time slider)",
    area: "Actions",
    who: "Organisers, RSLs",
    about:
      "Say how many hours a week you have and get the most important actions that fit; switch any on or off.",
  },
  {
    key: "action_ranking",
    icon: "🏆",
    name: "Action ranking",
    area: "Actions",
    who: "God, CM",
    about:
      "Put every action in order of importance and sort them into Essential, Good to do and Above and beyond.",
    paths: [/^\/action-ranking/],
  },
  {
    key: "event_actions",
    icon: "🚀",
    name: "Event promo actions",
    area: "Actions",
    who: "Organisers",
    about:
      "Facebook event, promote the event, Instagram stories, photos shared, personal invites, with buttons for each.",
    done: [
      "fb_event_setup",
      "promote_event",
      "instagram_stories",
      "photos_shared",
      "take_photos",
      "personal_invites",
      "promo_answer_questions",
      "fb_invite_list",
    ],
  },
  {
    key: "community_actions",
    icon: "🗨️",
    name: "Community chat actions",
    area: "Actions",
    who: "Organisers",
    about:
      "Mental health resources, incident form, feedback Fridays and other regular posts, with ready-made messages.",
    done: [
      "com_mental_health",
      "com_incident_form",
      "com_feedback",
      "com_feedback_review",
    ],
  },
  {
    key: "engagement_pod",
    icon: "🙌",
    name: "Engagement pod",
    area: "Actions",
    who: "Members, Core Team",
    about:
      "Share a Facebook post and every pod member gets an action to like and comment on it.",
    metrics: ["pod_posts"],
    done: ["com_engagement_pod", "pod_boost"],
  },
  {
    key: "notifications",
    icon: "🛎️",
    name: "Bell notifications and phone alerts",
    area: "Actions",
    who: "Everyone",
    about:
      "The bell menu and page, with tick boxes to finish actions straight from a notification.",
    paths: [/^\/notifications/],
    metrics: ["notifications_read", "push"],
  },
  {
    key: "weekly_summary",
    icon: "📬",
    name: "Monday summary email",
    area: "Actions",
    who: "Organisers",
    about:
      "A short email each Monday with the week's events, actions and numbers.",
    metrics: ["weekly_summary"],
    auto: true,
  },

  // Insights
  {
    key: "insights",
    icon: "📈",
    name: "Insights",
    area: "Insights",
    who: "Organisers, RSLs",
    about:
      "Growth chart, regulars vs gone quiet, come-back rate, numbers by event type, year so far and month pages.",
    paths: [/^\/insights/],
  },
  {
    key: "usage_stats",
    icon: "👁️",
    name: "Usage stats",
    area: "Insights",
    who: "God",
    about: "Which parts of the Hub people open, and how often.",
    paths: [/^\/usage/],
  },

  // Photos
  {
    key: "photo_hub",
    icon: "🖼️",
    name: "Photo Hub",
    area: "Photos",
    who: "Organisers, Core Team, members",
    about:
      "Every community photo by month and event: tags, favourites, search, duplicates, zip uploads, drag and drop.",
    paths: [/^\/me\/photos/, /^\/(attendance\/)?resources\/photos/],
    metrics: ["photos"],
  },
  {
    key: "photo_vote",
    icon: "🏆",
    name: "Best photos vote",
    area: "Photos",
    who: "Organisers; anyone with the link votes",
    about:
      "A public link where anyone can upvote the year's Photo Hub photos (one vote per photo per browser), with a most-upvoted-first view for organisers.",
    paths: [/^\/resources\/photo-vote/, /^\/vote\//],
  },
  {
    key: "photo_drop",
    icon: "📷",
    name: "Upload link and QR code",
    area: "Photos",
    who: "Anyone with the link",
    about:
      "A temporary or permanent link so anyone can add photos to the Photo Hub without an account.",
    paths: [/^\/drop\//],
    metrics: ["photo_drops"],
  },
  {
    key: "phone_sync",
    icon: "📱",
    name: "Hub Photos Android app",
    area: "Photos",
    who: "Organisers",
    about: "Sends photos taken during events from a phone into the Photo Hub.",
    paths: [/^\/phone-link/],
    metrics: ["phone_photos"],
  },

  // Social media and graphics
  {
    key: "graphic_maker",
    icon: "🎨",
    name: "Graphic maker",
    area: "Social media and graphics",
    who: "Organisers, Core Team",
    about:
      "Event graphics in 11 styles (post, story, cover), any photo, editable words, colours, and a public version.",
    paths: [/^\/share\/[^/]+\/graphic/],
  },
  {
    key: "carousel",
    icon: "🎠",
    name: "Carousel and monthly recap maker",
    area: "Social media and graphics",
    who: "Organisers",
    about:
      "Photo carousels with a next-event slide, mixed shapes, and a monthly recap with what's coming up.",
    done: ["promo_monthly_recap"],
  },
  {
    key: "copy_writer",
    icon: "✍️",
    name: "AI post writer",
    area: "Social media and graphics",
    who: "Organisers, Core Team",
    about:
      "Write post words for an event or anything else, for each platform, in the community's own voice.",
    metrics: ["copy"],
  },
  {
    key: "social_hub",
    icon: "📲",
    name: "Social Media Hub: ready-made posts",
    area: "Social media and graphics",
    who: "Organisers, Core Team",
    about:
      "Posts from the main account with the community's @handle added, captions to copy, one tap to share.",
    paths: [/^\/resources\/social/, /^\/attendance\/resources\/social/],
  },
  {
    key: "planner",
    icon: "🗒️",
    name: "Social media planner",
    area: "Social media and graphics",
    who: "Organisers, Core Team",
    about:
      "A calendar and Instagram-feed view of planned posts, with saved graphics and captions.",
    metrics: ["social_plan"],
  },
  {
    key: "meet_members",
    icon: "👋",
    name: "Meet the Members maker",
    area: "Social media and graphics",
    who: "Organisers",
    about:
      "Paste a member's answers and photos and get a carousel with captions, plus Meet the Organisers for RSLs.",
    done: ["meet_members_ask", "meet_members_post"],
  },
  {
    key: "season_calendar",
    icon: "🌞",
    name: "Season and month calendars",
    area: "Social media and graphics",
    who: "Organisers",
    about:
      'What\'s on this season or month as a graphic, plus a "Wanna host something?" graphic.',
    done: ["promo_season_calendar", "promo_month_calendar", "com_season_hosts"],
  },
  {
    key: "share_win",
    icon: "🏅",
    name: "Share a win",
    area: "Social media and graphics",
    who: "Organisers, RSLs",
    about:
      "Finds a recent animal rights win and writes a message for the community chat.",
    metrics: ["win_feedback"],
    done: ["com_share_win", "rsl_share_win"],
  },
  {
    key: "throwback",
    icon: "🔙",
    name: "Throwback posts",
    area: "Social media and graphics",
    who: "Organisers",
    about: "Every two weeks, an older Photo Hub photo to post as a throwback.",
    done: ["promo_throwback"],
  },

  // Movie Challenge
  {
    key: "movie_player",
    icon: "🎬",
    name: "Offline movie player",
    area: "Movie Challenge",
    who: "Organisers",
    about:
      "A downloadable player for Movie Challenge laptops: films in 21 languages, start-here chooser, impact question.",
    paths: [/^\/resources\/movie-player/],
    metrics: ["film_answers"],
  },
  {
    key: "live_screen",
    icon: "📡",
    name: "Live laptop screen",
    area: "Movie Challenge",
    who: "Organisers, Core Team, members",
    about:
      "Each laptop's film and time left on a phone, alerts at the end, tapouts and \"I've got it\".",
    metrics: ["film_stops", "live_claims"],
  },
  {
    key: "film_results",
    icon: "🎯",
    name: "Impact results and day summary",
    area: "Movie Challenge",
    who: "Organisers",
    about:
      "Average impact by film, language and A/B version, views over the day, and a day summary post.",
  },
  {
    key: "tv_camera",
    icon: "📺",
    name: "TV camera",
    area: "Movie Challenge",
    who: "Organisers",
    about:
      "Shows a webcam of someone watching on a TV at the resource table, with an overlay, from the player.",
  },
  {
    key: "laptop_checker",
    icon: "💻",
    name: "Laptop checker",
    area: "Movie Challenge",
    who: "Organisers",
    about:
      "Paste a listing, screenshot or model and hear if the laptop is good enough for a Movie Challenge.",
  },
  {
    key: "prizes",
    icon: "🍪",
    name: "Recommended prizes",
    area: "Movie Challenge",
    who: "Organisers, Core Team",
    about:
      "Vegan snacks for viewers with pack sizes and cost for the crowd, unlocks with funding, Sizzle for Change.",
    paths: [/^\/resources\/prizes/, /^\/attendance\/resources\/prizes/],
    done: ["prizes_purchased"],
  },
  {
    key: "debrief",
    icon: "🗣️",
    name: "Movie Challenge debrief",
    area: "Movie Challenge",
    who: "Organisers",
    about:
      "A debrief panel with numbers, upcoming events and shout-outs for newcomers, and the debrief video action.",
    done: ["ev_debrief", "post_debrief_video"],
  },

  // Equipment and funding
  {
    key: "equipment",
    icon: "🧰",
    name: "Equipment guide and gear list",
    area: "Equipment and funding",
    who: "Organisers, Core Team",
    about:
      "Every item with Budget, Best and DIY versions and prices, plus what each community owns and where it is.",
    paths: [
      /^\/resources\/equipment/,
      /^\/attendance\/resources\/equipment/,
      /^\/gear\//,
    ],
    metrics: ["gear"],
  },
  {
    key: "build_kit",
    icon: "🛒",
    name: "Build Your Kit",
    area: "Equipment and funding",
    who: "New organisers",
    about:
      "Pick a starting kit against the grant, lock it in and have it emailed, with a public demo.",
    paths: [/^\/demo\/build-your-kit/],
    metrics: ["kits"],
  },
  {
    key: "grant",
    icon: "🧾",
    name: "Team grant agreement and payments",
    area: "Equipment and funding",
    who: "Organisers, God",
    about:
      "Read and sign the grant agreement in the Hub, safe bank details, countersigning and payments.",
    paths: [/^\/grant-payments/],
    metrics: ["grant_signed", "grant_bank"],
  },
  {
    key: "spare_gear",
    icon: "♻️",
    name: "Spare gear between communities",
    area: "Equipment and funding",
    who: "Organisers",
    about:
      "Offer gear you aren't using, another community claims it, with postage quotes and refunds.",
    metrics: ["spare_gear"],
    done: ["spare_gear_post", "spare_gear_arrived"],
  },
  {
    key: "sign_splitter",
    icon: "🪧",
    name: "Sign splitter and DIY signs",
    area: "Equipment and funding",
    who: "Organisers, Core Team",
    about:
      "Split a sign or table banner into A3 sheets with picture steps and a shopping list.",
    paths: [
      /^\/resources\/signs/,
      /^\/attendance\/resources\/signs/,
      /^\/demo\/diy-signs/,
    ],
  },
  {
    key: "funding",
    icon: "💰",
    name: "Funding tab",
    area: "Equipment and funding",
    who: "Organisers",
    about:
      "Money banked, monthly sponsorship and what to get next (mock numbers for now).",
    paths: [/^\/funding/],
  },
  {
    key: "vcard",
    icon: "💳",
    name: "V-Card partner shops",
    area: "Equipment and funding",
    who: "God",
    about:
      "Partner shops' tills (Lightspeed, Square, Shopify…) send a share of V-Card sales as donations each month.",
    paths: [/^\/vcard/, /^\/partner\//],
    metrics: ["vcard"],
  },

  // Resources
  {
    key: "resources",
    icon: "📚",
    name: "Resources tab",
    area: "Resources",
    who: "Everyone",
    about:
      "Cards for every guide and tool, with New tags, pins, fundraising guide and IBC Masterclass.",
    paths: [/^\/resources$/, /^\/attendance\/resources$/, /^\/me\/resources/],
  },
  {
    key: "facts",
    icon: "📘",
    name: "Fact cards and outreach info",
    area: "Resources",
    who: "Everyone (public)",
    about:
      "Answers to common questions for the street, works offline, plus the Animal Advocate's Handbook.",
    paths: [
      /^\/facts/,
      /^\/resources\/facts/,
      /^\/attendance\/resources\/facts/,
    ],
    metrics: ["facts"],
  },
  {
    key: "savings",
    icon: "🛒",
    name: "Vegan savings and calculator",
    area: "Resources",
    who: "Everyone (public)",
    about:
      "What the research says about vegan grocery bills (Oxford, a US trial, Australian modelling) with a shopping bill calculator.",
    paths: [/^\/savings/],
  },
  {
    key: "athletes",
    icon: "🏋️",
    name: "Plant-based athletes feed",
    area: "Resources",
    who: "Everyone (public)",
    about:
      "An Instagram-style feed of plant-based athletes with a bit about each; God and Community Managers add posts with a photo upload.",
    paths: [/^\/athletes/],
  },
  {
    key: "outreach_guide",
    icon: "🧭",
    name: "Outreach guide",
    area: "Resources",
    who: "Members (public QR)",
    about: "The questions to use between street conversations.",
    paths: [/^\/guide/, /^\/me\/guide/],
    metrics: ["conversations", "reflections"],
  },
  {
    key: "prompts",
    icon: "💭",
    name: "Discussion prompts",
    area: "Resources",
    who: "Organisers",
    about: "Questions to post in the community group chat.",
    paths: [/^\/resources\/prompts/],
    metrics: ["prompts"],
  },
  {
    key: "fb_groups",
    icon: "👍",
    name: "Facebook groups list",
    area: "Resources",
    who: "Organisers",
    about: "Local Facebook groups to share events in.",
    paths: [/^\/facebook-groups/],
  },
  {
    key: "whatsapp",
    icon: "🟢",
    name: "WhatsApp joining page",
    area: "Resources",
    who: "Members (public)",
    about:
      "Welcome, community guidelines and an add-your-name step before the chat link, with a sign-up form for guests.",
    paths: [/^\/me\/whatsapp/, /^\/share\/[^/]+\/whatsapp/],
  },
  {
    key: "share_page",
    icon: "🔗",
    name: "Share page (no login)",
    area: "Resources",
    who: "Public",
    about:
      "One link or QR with a community's resources for people without an account.",
    paths: [/^\/share\/[^/]+$/],
  },
  {
    key: "resource_links",
    icon: "🧷",
    name: "Resource links",
    area: "Resources",
    who: "Organisers",
    about: "Direct links to IBC and other resources (also what Lana uses).",
    paths: [/^\/resources\/links/],
  },
  {
    key: "meeting_planner",
    icon: "🌏",
    name: "Meeting planner",
    area: "Resources",
    who: "God, CM",
    about:
      "Pick a meeting time that works across time zones and make a graphic for it.",
    paths: [/^\/resources\/meetings/],
  },
  {
    key: "search",
    icon: "🔍",
    name: "Hub search",
    area: "Resources",
    who: "Organisers",
    about: "Cmd/Ctrl + K to find people, events, actions and resources.",
  },
  {
    key: "pins",
    icon: "🔖",
    name: "Pinned tabs and tab order",
    area: "Resources",
    who: "Organisers",
    about:
      "Pin up to four extra pages to the top bar, hide tabs and drag them into any order.",
    metrics: ["pins"],
  },
  {
    key: "intros",
    icon: "🎓",
    name: "Introductions",
    area: "Resources",
    who: "Everyone",
    about:
      "Step-by-step introductions for each role and tab, with reminders setup and a community setup checklist.",
    metrics: ["intros"],
  },
  {
    key: "whats_new",
    icon: "✨",
    name: "What's new",
    area: "Resources",
    who: "Everyone",
    about: "The changelog behind the sparkle button, with the version number.",
    paths: [/^\/whats-new/],
  },

  // Feedback
  {
    key: "member_feedback",
    icon: "📣",
    name: "Member feedback",
    area: "Feedback",
    who: "Members, organisers",
    about:
      "Feedback tab and a no-login link, an inbox for organisers and an AI summary for the chat.",
    paths: [/^\/me\/feedback/, /^\/tell\//, /^\/feedback\//],
    metrics: ["member_feedback"],
  },
  {
    key: "organiser_feedback",
    icon: "📢",
    name: "Feedback for Global Support",
    area: "Feedback",
    who: "Organisers, RSLs",
    about:
      "Organisers send feedback to their RSL (or God); read in the feedback inbox.",
    paths: [/^\/feedback-inbox/],
    metrics: ["organiser_feedback", "feature_ideas"],
  },
  {
    key: "approvals",
    icon: "🚓",
    name: "Police and council approvals",
    area: "Feedback",
    who: "Organisers",
    about:
      "Send an event's approval request to the right authority and track it.",
    paths: [/^\/approvals\//],
    metrics: ["approvals"],
    done: ["approval_submitted"],
  },

  // Members' app
  {
    key: "member_home",
    icon: "🏠",
    name: "Members' Events page",
    area: "Members' app",
    who: "Members",
    about: "Coming up, live laptops, Your actions and the WhatsApp card.",
    paths: [/^\/me$/],
  },
  {
    key: "member_profile",
    icon: "👤",
    name: "Member profile",
    area: "Members' app",
    who: "Members",
    about: "Photo, how they found us, event history, details and birthday.",
    paths: [/^\/me\/profile/],
  },
  {
    key: "welcome",
    icon: "🌱",
    name: "Welcome and member introduction",
    area: "Members' app",
    who: "Members",
    about: "A first-time welcome that sets up reminders and the WhatsApp chat.",
    paths: [/^\/me\/welcome/, /^\/share\/[^/]+\/welcome/],
  },
  {
    key: "join",
    icon: "🚪",
    name: "Join and sign-up",
    area: "Members' app",
    who: "Public",
    about:
      "Make an account by email code from a community's join link or a personal invite.",
    paths: [/^\/join\//, /^\/invite\//, /^\/login/],
    metrics: ["accounts"],
  },
  {
    key: "public_events",
    icon: "🌍",
    name: "Public upcoming events page",
    area: "Members' app",
    who: "Public",
    about:
      "A community's upcoming events for anyone, shared with a link or QR.",
    paths: [/^\/upcoming\//],
  },

  // Regional and global staff
  {
    key: "rsl_actions",
    icon: "🎛️",
    name: "RSL actions and planner",
    area: "Regional and global staff",
    who: "RSLs",
    about:
      "Region-wide actions (weekly post, feedback review, shout-outs…), own actions and an hours planner.",
    done: [
      "rsl_weekly_post",
      "rsl_feedback_review",
      "rsl_shout_out",
      "rsl_incident_form",
      "rsl_mental_health",
      "rsl_feedback_ask",
    ],
  },
  {
    key: "rsl_checkins",
    icon: "☎️",
    name: "Check-ins and 1:1s with organisers",
    area: "Regional and global staff",
    who: "RSLs",
    about: "One card per check-in round showing how each community is going.",
    done: ["connect_organisers", "rsl_one_to_one"],
  },
  {
    key: "rsl_social",
    icon: "📰",
    name: "Regional social posts",
    area: "Regional and global staff",
    who: "RSLs",
    about:
      "What's on, community spotlight, milestones, regional recap, Meet the Organisers and main-page reposts.",
    done: [
      "rsl_social_whats_on",
      "rsl_social_spotlight",
      "rsl_social_milestone",
      "rsl_region_recap",
      "rsl_main_repost",
      "rsl_meet_organisers",
    ],
  },
  {
    key: "pdrs",
    icon: "📋",
    name: "RSL PDRs",
    area: "Regional and global staff",
    who: "God, CM, RSLs",
    about:
      "Yearly and mid-year reviews with goals, meeting notes, sign-off and a PDF.",
    paths: [/^\/pdr/],
    metrics: ["pdrs"],
  },
  {
    key: "view_as",
    icon: "👓",
    name: "View as and Community Manager role",
    area: "Regional and global staff",
    who: "God",
    about:
      "Preview the Hub as any role or region, and the Community Manager role between God and RSL.",
  },
  {
    key: "test_accounts",
    icon: "🧪",
    name: "Test accounts",
    area: "Regional and global staff",
    who: "God",
    about: "Sign in as test people to check the member and Core Team views.",
    paths: [/^\/test-accounts/],
  },
  {
    key: "chats",
    icon: "💬",
    name: "Chats through Beeper",
    area: "Regional and global staff",
    who: "God, RSLs",
    about:
      "Read and answer WhatsApp and other chats in the Hub, sorted by who they're with, with AI replies.",
    paths: [/^\/chats$/],
    metrics: ["chat_replies"],
  },
  {
    key: "chat_stats",
    icon: "📶",
    name: "WhatsApp community stats",
    area: "Regional and global staff",
    who: "God",
    about:
      "Messages per day and week in each sub-chat of the WhatsApp community.",
    paths: [/^\/chats\/stats/],
  },

  // My Desk and Lana
  {
    key: "desk",
    icon: "🗂️",
    name: "My Desk",
    area: "My Desk and Lana",
    who: "God, RSLs",
    about:
      "Today, Actions, Inbox and Chats on one screen, with pressing items first, summaries and replies.",
    paths: [/^\/desk/, /^\/personal-desk/],
    metrics: ["email_replies", "desk_marks"],
  },
  {
    key: "lana",
    icon: "🤖",
    name: "Lana, the AI assistant",
    area: "My Desk and Lana",
    who: "God, RSLs",
    about:
      "Ask about people and get answers from the Hub, Gmail and calendar; Lana can send chats and invites.",
    metrics: ["lana"],
  },
  {
    key: "desk_agenda",
    icon: "📎",
    name: "Meeting agendas on the desk",
    area: "My Desk and Lana",
    who: "God, RSLs",
    about: "Attach agenda points to calendar meetings and tick them off.",
    metrics: ["desk_agenda"],
  },
];

// One feature's usage, worked out from hub_feature_usage().
export type FeatureUsageData = {
  paths: { path: string; views: number; people: number }[];
  activity: Record<string, { n: number; people: number }>;
  done: Record<string, { n: number; people: number }>;
  since: string | null;
};

export type FeatureUsage = {
  opens: number;
  made: number;
  ticked: number;
  total: number;
  tracked: boolean;
};

export function usageOf(
  f: HubFeature,
  u: FeatureUsageData | null,
): FeatureUsage {
  const tracked = !!(f.paths?.length || f.metrics?.length || f.done?.length);
  if (!u) return { opens: 0, made: 0, ticked: 0, total: 0, tracked };
  let opens = 0;
  if (f.paths?.length)
    for (const p of u.paths)
      if (f.paths.some((re) => re.test(p.path))) opens += p.views;
  let made = 0;
  for (const m of f.metrics ?? []) made += u.activity[m]?.n ?? 0;
  let ticked = 0;
  if (f.done?.includes("*"))
    ticked = Object.values(u.done).reduce((s, d) => s + d.n, 0);
  else for (const k of f.done ?? []) ticked += u.done[k]?.n ?? 0;
  return { opens, made, ticked, total: opens + made + ticked, tracked };
}

// Most used first; untracked and unused keep the list's own order after.
export function byUsage(
  features: HubFeature[],
  u: FeatureUsageData | null,
): HubFeature[] {
  const idx = new Map(features.map((f, i) => [f.key, i]));
  const total = new Map(features.map((f) => [f.key, usageOf(f, u).total]));
  return [...features].sort(
    (a, b) =>
      total.get(b.key)! - total.get(a.key)! ||
      idx.get(a.key)! - idx.get(b.key)!,
  );
}

// Kai's saved order, with features added since then after, most used first.
export function bySaved(
  features: HubFeature[],
  saved: string[],
  u: FeatureUsageData | null,
): HubFeature[] {
  const map = new Map(features.map((f) => [f.key, f]));
  const out = saved.map((k) => map.get(k)).filter((f): f is HubFeature => !!f);
  const seen = new Set(out.map((f) => f.key));
  return [...out, ...byUsage(features, u).filter((f) => !seen.has(f.key))];
}
