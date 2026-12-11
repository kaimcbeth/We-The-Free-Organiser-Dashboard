// V-Card in Google Wallet (Kai, 6 Dec 2026). A signed-in person asks for
// their pass; this makes (or refreshes) a Generic pass for them through the
// Google Wallet API and returns the "Save to Google Wallet" link.
//
// Secrets: GOOGLE_WALLET_ISSUER_ID (Google Pay & Wallet Console) and
// GOOGLE_WALLET_KEY (the whole JSON key file of a Google Cloud service
// account that has the Google Wallet API on and is a Developer user in the
// Wallet console). APP_URL (default the Hub) for the pictures and origin.

import { createClient } from "npm:@supabase/supabase-js@2";
import { importPKCS8, SignJWT } from "npm:jose@5";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const APP_URL = (
  Deno.env.get("APP_URL") ?? "https://we-the-free-labs.vercel.app"
).replace(/\/$/, "");
const ISSUER = Deno.env.get("GOOGLE_WALLET_ISSUER_ID")?.trim();
const KEY = Deno.env.get("GOOGLE_WALLET_KEY");
const API = "https://walletobjects.googleapis.com/walletobjects/v1";
const CUSTOMER_CODE = "WTF-VCARD";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

type ServiceAccount = { client_email: string; private_key: string };

function serviceAccount(): ServiceAccount | null {
  if (!KEY) return null;
  try {
    const sa = JSON.parse(KEY);
    if (!sa.client_email || !sa.private_key) return null;
    return {
      client_email: sa.client_email,
      private_key: String(sa.private_key).replace(/\\n/g, "\n"),
    };
  } catch {
    return null;
  }
}

type Key = Awaited<ReturnType<typeof importPKCS8>>;

async function accessToken(sa: ServiceAccount, key: Key) {
  const assertion = await new SignJWT({
    scope: "https://www.googleapis.com/auth/wallet_object.issuer",
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(sa.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token)
    throw new Error(
      `Google sign-in: ${body.error_description ?? body.error ?? res.status}`,
    );
  return body.access_token as string;
}

async function google(
  token: string,
  method: string,
  path: string,
  body?: unknown,
) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const out = await res.json().catch(() => ({}));
  return { status: res.status, body: out };
}

const text = (value: string) => ({
  defaultValue: { language: "en-AU", value },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  const auth = req.headers.get("Authorization");
  if (!auth) return json({ error: "Sign in first." }, 401);
  const userClient = createClient(
    SUPABASE_URL,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: auth } } },
  );
  const {
    data: { user },
  } = await userClient.auth.getUser();
  if (!user) return json({ error: "Sign in first." }, 401);

  const sa = serviceAccount();
  const body = await req.json().catch(() => ({}));
  if (body?.check) return json({ ready: !!ISSUER && !!sa });
  if (!ISSUER || !sa) return json({ error: "not_ready" });

  const db = createClient(
    SUPABASE_URL,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { data: person } = await db
    .from("people")
    .select("id, first_name, last_name")
    .eq("user_id", user.id)
    .maybeSingle();
  const name =
    [person?.first_name, person?.last_name].filter(Boolean).join(" ").trim() ||
    (user.email ?? "").split("@")[0] ||
    "Member";
  const holder = (person?.id ?? user.id).replace(/[^a-zA-Z0-9_-]/g, "");

  const { data: shops } = await db
    .from("vcard_partners")
    .select("name")
    .eq("active", true)
    .order("name");
  const shopNames = (shops ?? [])
    .map((s) => s.name as string)
    .filter((n) => !/^(zz|test shop)/i.test(n));

  try {
    const key = await importPKCS8(sa.private_key, "RS256");
    const token = await accessToken(sa, key);

    const classId = `${ISSUER}.wtf_vcard`;
    const cls = await google(token, "GET", `/genericClass/${classId}`);
    if (cls.status === 404) {
      const made = await google(token, "POST", "/genericClass", {
        id: classId,
      });
      if (made.status >= 300 && made.status !== 409)
        throw new Error(
          `Wallet class: ${made.body?.error?.message ?? made.status}`,
        );
    } else if (cls.status >= 300) {
      throw new Error(
        `Wallet class: ${cls.body?.error?.message ?? cls.status}`,
      );
    }

    const objectId = `${ISSUER}.vcard_${holder}`;
    const object = {
      id: objectId,
      classId,
      state: "ACTIVE",
      cardTitle: text("We The Free"),
      subheader: text("V-Card"),
      header: text(name),
      hexBackgroundColor: "#071130",
      logo: {
        sourceUri: { uri: `${APP_URL}/brand/icon-512.png` },
        contentDescription: text("We The Free"),
      },
      heroImage: {
        sourceUri: { uri: `${APP_URL}/brand/wtf-logo.png` },
        contentDescription: text("We The Free"),
      },
      barcode: {
        type: "CODE_128",
        value: CUSTOMER_CODE,
        alternateText: CUSTOMER_CODE,
      },
      textModulesData: [
        {
          id: "how",
          header: "How it works",
          body: `Show this card when you pay at a partner shop. They ring up your sale to the We The Free V-Card customer (code ${CUSTOMER_CODE}), and part of what you spend goes to We The Free.`,
        },
        {
          id: "shops",
          header: "Partner shops",
          body: shopNames.length
            ? shopNames.join("\n")
            : "Our first partner shops are coming soon.",
        },
      ],
      linksModuleData: {
        uris: [
          {
            id: "site",
            uri: "https://www.activism.wtf",
            description: "activism.wtf",
          },
        ],
      },
    };
    const existing = await google(token, "GET", `/genericObject/${objectId}`);
    const saved =
      existing.status === 404
        ? await google(token, "POST", "/genericObject", object)
        : await google(token, "PUT", `/genericObject/${objectId}`, object);
    if (saved.status >= 300)
      throw new Error(
        `Wallet pass: ${saved.body?.error?.message ?? saved.status}`,
      );

    const origin = req.headers.get("Origin");
    const save = await new SignJWT({
      typ: "savetowallet",
      origins: [origin ?? APP_URL],
      payload: { genericObjects: [{ id: objectId }] },
    })
      .setProtectedHeader({ alg: "RS256", typ: "JWT" })
      .setIssuer(sa.client_email)
      .setAudience("google")
      .setIssuedAt()
      .sign(key);
    return json({ url: `https://pay.google.com/gp/v/save/${save}` });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error("vcard-wallet", message);
    return json({ error: message });
  }
});
