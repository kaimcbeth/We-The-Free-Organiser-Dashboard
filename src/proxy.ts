import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Runs before every page: keeps the login session fresh and sends
// signed-out visitors to the login page.
const PUBLIC_PATHS = [
  "/login",
  "/auth",
  "/join",
  "/invite",
  "/desk-script", // the desk script the Apps Script loader fetches (0306)
  "/beeper", // Mac helper files for Organiser chats (0231; no secrets)
  "/start", // one-use link that makes someone an organiser (0213)
  "/pdr-invite", // PDR email link; also an RSL's way into the Hub (0256)
  "/checkin",
  "/drop", // temporary photo upload links (Photo Hub QR code)
  "/vote", // best photos of the year vote, anyone with the link (0316)
  "/phone-link", // opens the Hub Photos app with its connect code (0296)
  "/feedback", // volunteer feedback form (secret link per community)
  "/tell", // members' open feedback for their organisers (same secret link)
  "/calendar", // calendar feeds (secret link per community; apps can't log in)
  "/facts", // fact cards for outreach, anyone can read and share (0284)
  "/athletes", // plant-based athletes feed, Instagram style (0315)
  "/iron", // Outreach Companion iron card (28 Dec 2026)
  "/zinc", // Outreach Companion zinc card (28 Dec 2026)
  "/iodine", // Outreach Companion iodine card (28 Dec 2026)
  "/b6", // Outreach Companion vitamin B6 card (28 Dec 2026)
  "/vitamin-a", // Outreach Companion vitamin A card (28 Dec 2026)
  "/protein", // Outreach Companion protein card (29 Dec 2026)
  "/bible", // Outreach Companion Bible card (29 Dec 2026)
  "/satiety", // Outreach Companion Satiety Index card (29 Dec 2026)
  "/creatine", // Outreach Companion creatine card (28 Dec 2026)
  "/nutrients", // Outreach Companion essential vs non-essential list (28 Dec 2026)
  "/outreach", // the Outreach Companion nutrient menu and its card files
  "/savings", // how much you save eating vegan + calculator (14 Dec 2026)
  "/upcoming", // a community's upcoming events, to share with anyone
  "/guide", // Outreach guide questions (newcomers scan a QR code for it)
  "/v", // the V-Card's QR code: redirects to the link set on /vcard (0311)
  "/partner", // V-Card partner shop connect page (0274; the link is the secret)
  "/share", // a community's resources for anyone, link or QR (2 Dec 2026)
  "/stock-photos", // stock photo search + image for the graphic maker (2 Dec 2026)
  "/fx", // USD → local currency rate for the grant agreement (3 Dec 2026)
  "/gear-links", // equipment item links for the AI (8 Dec 2026)
  "/gear", // one equipment item, shared by link (8 Dec 2026)
  "/demo", // public demos to share (Build Your Kit, 11 Nov 2026)
  "/resources/movie-player.html", // blank offline player; the Hub's download adds the community link
];

// The Hub's home address. The old one still answers, but a browser keeps a
// separate login for each address, so being signed in on one looked like
// being logged out on the other (Kai, 7 Dec 2026). Login emails also land on
// the old address while it is Supabase's Site URL. So page visits to the old
// address move to the new one; the #fragment a login link carries survives
// the redirect and AuthFromLink signs them in there.
// Renamed to We The Free Labs on 11 Dec 2026 (Kai): the Movement Hub
// address is now an old one too.
const OLD_HOSTS = ["wtf-organiser.vercel.app", "wtf-movement-hub.vercel.app"];
const HOME_HOST = "we-the-free-labs.vercel.app";
// Fetched by apps, scripts and downloaded players, which can't follow a
// cross-site redirect (no CORS on it), don't follow redirects at all (the
// Beeper helper's curl self-update) or don't need a login: leave them where
// they are.
const STAY_ON_OLD_HOST = [
  "/resources/movie-player.html",
  "/calendar",
  "/beeper",
  "/desk-script",
];

// The personal desk (NEXT_PUBLIC_DESK_MODE=personal, Vercel project
// kai-desk): only the desk, its login and what the desk script and the
// Mac helper fetch. "/" shows the desk; anything else goes back to it.
const PERSONAL = process.env.NEXT_PUBLIC_DESK_MODE === "personal";
const PERSONAL_PATHS = ["/login", "/auth", "/desk-script", "/beeper"];

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (
    PERSONAL &&
    path !== "/" &&
    !PERSONAL_PATHS.some((p) => path === p || path.startsWith(p + "/"))
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }
  if (
    OLD_HOSTS.includes(
      (request.headers.get("host") ?? request.nextUrl.hostname).split(":")[0],
    ) &&
    (request.method === "GET" || request.method === "HEAD") &&
    // A tab opened on the old address keeps fetching page data from it
    // (router.refresh, links): a cross-site redirect breaks those fetches
    // and the page silently stops updating (Kai, 13 Dec 2026: My Desk's
    // emails froze). Serve them here; the next full load moves the tab.
    !request.headers.get("rsc") &&
    !request.headers.get("next-router-prefetch") &&
    !STAY_ON_OLD_HOST.some((p) => path === p || path.startsWith(p + "/"))
  ) {
    const url = request.nextUrl.clone();
    url.protocol = "https:";
    url.hostname = HOME_HOST;
    url.port = "";
    return NextResponse.redirect(url, 308);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (PERSONAL) {
    if (!user && path === "/") {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = "";
      return NextResponse.redirect(url);
    }
    if (path === "/") {
      const rewrite = NextResponse.rewrite(
        new URL("/personal-desk", request.url),
        { request },
      );
      response.cookies.getAll().forEach((c) => rewrite.cookies.set(c));
      return rewrite;
    }
    return response;
  }

  const isPublic = PUBLIC_PATHS.some(
    (p) => path === p || path.startsWith(p + "/"),
  );

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // My Desk (0273): a fresh visit to the Hub's front page (typed, bookmark,
  // login link) opens Kai's desk instead; clicking Events inside the Hub
  // (same-origin) still goes to Events. The desk sets the cookie itself.
  if (
    user &&
    path === "/" &&
    !request.nextUrl.search &&
    request.cookies.get("wtf-desk")?.value === "1" &&
    request.headers.get("sec-fetch-site") !== "same-origin" &&
    !request.headers.get("rsc") &&
    !request.headers.get("next-router-state-tree")
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/desk";
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|pdf|woff2)$).*)",
  ],
};
