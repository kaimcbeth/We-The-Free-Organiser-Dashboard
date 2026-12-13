"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import { Sheet } from "@/components/sheet";
import { shrink } from "@/components/photo-uploader";
import {
  ATHLETE_COLUMNS,
  ATHLETES_BUCKET,
  athletePhotoUrl,
  cleanHandle,
  instagramUrl,
  sortAthletes,
  type Athlete,
} from "@/lib/vegan-athletes";

// The plant-based athletes feed: looks and scrolls like an Instagram feed. Each post
// reads as if it's from the athlete's own account (their handle up top, a
// link to their Instagram), with a bit about them underneath.
export function AthletesFeed({
  initial,
  canEdit,
  supabaseUrl,
}: {
  initial: Athlete[];
  canEdit: boolean;
  supabaseUrl: string;
}) {
  const [posts, setPosts] = useState(initial);
  const [editing, setEditing] = useState<Athlete | "new" | null>(null);
  const url = (p: string) => athletePhotoUrl(p, supabaseUrl);

  async function reload() {
    const { data } = await createClient()
      .from("vegan_athletes")
      .select(ATHLETE_COLUMNS)
      .returns<Athlete[]>();
    if (data) setPosts(sortAthletes(data));
  }

  async function remove(a: Athlete) {
    if (!window.confirm(`Remove ${a.name}'s post?`)) return;
    const db = createClient();
    const { error } = await db.from("vegan_athletes").delete().eq("id", a.id);
    if (error) return window.alert("Couldn't remove it just now.");
    if (!a.photo_path.startsWith("/"))
      await db.storage.from(ATHLETES_BUCKET).remove([a.photo_path]);
    setPosts((p) => p.filter((x) => x.id !== a.id));
  }

  return (
    <div className="-mx-4 sm:mx-0">
      {posts.length > 1 && <Stories posts={posts} url={url} />}

      {canEdit && (
        <div className="px-4 sm:px-0">
          <button
            onClick={() => setEditing("new")}
            className="mb-4 w-full rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-2"
          >
            + New post
          </button>
        </div>
      )}

      {posts.length === 0 ? (
        <p className="px-4 py-10 text-center text-stone-500 sm:px-0">
          The first athletes are on their way.
        </p>
      ) : (
        <div className="space-y-5">
          {posts.map((a) => (
            <Post
              key={a.id}
              a={a}
              src={url(a.photo_path)}
              canEdit={canEdit}
              onEdit={() => setEditing(a)}
              onRemove={() => remove(a)}
            />
          ))}
          <p className="pb-2 pt-1 text-center text-sm text-stone-400">
            You&apos;re all caught up
          </p>
        </div>
      )}

      {editing && (
        <PostEditor
          athlete={editing === "new" ? null : editing}
          src={editing === "new" ? null : url(editing.photo_path)}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await reload();
          }}
        />
      )}
    </div>
  );
}

// The row of round photos across the top, like Instagram stories. Tapping
// one scrolls to that athlete's post.
function Stories({
  posts,
  url,
}: {
  posts: Athlete[];
  url: (p: string) => string;
}) {
  return (
    <div className="mb-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:px-0 [scrollbar-width:none]">
      {posts.map((a) => (
        <a
          key={a.id}
          href={`#${a.id}`}
          className="flex w-[72px] shrink-0 flex-col items-center gap-1"
        >
          <Avatar src={url(a.photo_path)} size={64} />
          <span className="w-full truncate text-center text-xs text-stone-700">
            {a.instagram ?? a.name.split(" ")[0]}
          </span>
        </a>
      ))}
    </div>
  );
}

function Avatar({ src, size }: { src: string; size: number }) {
  return (
    <span
      className="block shrink-0 rounded-full bg-gradient-to-tr from-yellow via-pink to-cyan p-[2px]"
      style={{ width: size, height: size }}
    >
      <span className="block h-full w-full rounded-full bg-white p-[2px]">
        {/* eslint-disable-next-line @next/next/no-img-element -- small crop of the post photo */}
        <img
          src={src}
          alt=""
          className="h-full w-full rounded-full object-cover object-top"
        />
      </span>
    </span>
  );
}

// Hearts are just for fun and stay on this device (no counts anywhere).
const LIKED_KEY = "wtf-athletes-liked";
const likedListeners = new Set<() => void>();
function readLiked() {
  try {
    return localStorage.getItem(LIKED_KEY) ?? "";
  } catch {
    return "";
  }
}
function useLiked(id: string): [boolean, (on: boolean) => void] {
  const raw = useSyncExternalStore(
    (cb) => {
      likedListeners.add(cb);
      return () => likedListeners.delete(cb);
    },
    readLiked,
    () => "",
  );
  const liked = raw.split("\n").includes(id);
  const set = (on: boolean) => {
    const ids = new Set(readLiked().split("\n").filter(Boolean));
    if (on) ids.add(id);
    else ids.delete(id);
    try {
      localStorage.setItem(LIKED_KEY, [...ids].join("\n"));
    } catch {
      // Private mode: the heart just won't stick.
    }
    likedListeners.forEach((l) => l());
  };
  return [liked, set];
}

function Post({
  a,
  src,
  canEdit,
  onEdit,
  onRemove,
}: {
  a: Athlete;
  src: string;
  canEdit: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const [liked, setLiked] = useLiked(a.id);
  const [burst, setBurst] = useState(0);
  const [more, setMore] = useState(false);
  const [menu, setMenu] = useState(false);
  const [shared, setShared] = useState(false);
  const handle = a.instagram;
  const ratio =
    a.photo_w && a.photo_h
      ? Math.min(Math.max(a.photo_w / a.photo_h, 0.8), 1.91)
      : 1;
  const long = a.caption.length > 120;

  function heart() {
    setLiked(true);
    setBurst((b) => b + 1);
  }

  async function share() {
    const link = `${window.location.origin}/athletes#${a.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${a.name}, plant-based athlete`,
          url: link,
        });
        return;
      }
      await navigator.clipboard.writeText(link);
      setShared(true);
      setTimeout(() => setShared(false), 2000);
    } catch {
      // Share sheet closed.
    }
  }

  return (
    <article
      id={a.id}
      className="scroll-mt-4 bg-white text-navy shadow-sm ring-1 ring-black/5 sm:rounded-2xl"
    >
      <header className="flex items-center gap-3 px-3 py-2.5">
        <Avatar src={src} size={38} />
        <div className="min-w-0 flex-1 leading-tight">
          {handle ? (
            <a
              href={instagramUrl(handle)}
              target="_blank"
              rel="noopener noreferrer"
              className="block truncate text-sm font-semibold hover:underline"
            >
              {handle}
            </a>
          ) : (
            <span className="block truncate text-sm font-semibold">
              {a.name}
            </span>
          )}
          <span className="block truncate text-xs text-stone-500">
            {handle ? `${a.name} · ${a.sport}` : a.sport}
          </span>
        </div>
        {handle && (
          <a
            href={instagramUrl(handle)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-stone-100 px-3 py-1 text-xs font-semibold hover:bg-stone-200"
          >
            Follow
          </a>
        )}
        {canEdit && (
          <div className="relative">
            <button
              onClick={() => setMenu((m) => !m)}
              aria-label="Post options"
              className="rounded-lg px-2 py-1 text-lg leading-none text-stone-500 hover:bg-black/5"
            >
              ⋯
            </button>
            {menu && (
              <div className="absolute right-0 top-8 z-10 w-36 overflow-hidden rounded-xl bg-white text-sm shadow-lg ring-1 ring-black/10">
                <button
                  onClick={() => {
                    setMenu(false);
                    onEdit();
                  }}
                  className="block w-full px-3 py-2 text-left hover:bg-stone-50"
                >
                  Edit
                </button>
                <button
                  onClick={() => {
                    setMenu(false);
                    onRemove();
                  }}
                  className="block w-full px-3 py-2 text-left text-red-600 hover:bg-stone-50"
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      <div
        className="relative select-none overflow-hidden bg-stone-100"
        style={{ aspectRatio: ratio }}
        onDoubleClick={heart}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- public photo, any size */}
        <img
          src={src}
          alt={`${a.name}, ${a.sport}`}
          loading="lazy"
          draggable={false}
          className="h-full w-full object-cover"
        />
        {burst > 0 && (
          <span
            key={burst}
            aria-hidden
            className="athlete-heart pointer-events-none absolute inset-0 flex items-center justify-center text-8xl text-white drop-shadow-lg"
          >
            ♥
          </span>
        )}
      </div>

      <div className="px-3 pb-3 pt-2">
        <div className="flex items-center gap-1">
          <button
            onClick={() => (liked ? setLiked(false) : heart())}
            aria-label={liked ? "Unlike" : "Like"}
            aria-pressed={liked}
            className={`rounded-lg p-1.5 hover:bg-black/5 ${liked ? "text-pink" : "text-navy"}`}
          >
            <HeartIcon filled={liked} />
          </button>
          <button
            onClick={share}
            aria-label="Share"
            className="rounded-lg p-1.5 text-navy hover:bg-black/5"
          >
            <ShareIcon />
          </button>
          {shared && (
            <span className="text-xs text-stone-500">Link copied</span>
          )}
          {handle && (
            <a
              href={instagramUrl(handle)}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-auto text-xs font-medium text-stone-500 hover:text-navy hover:underline"
            >
              See more on Instagram ↗
            </a>
          )}
        </div>
        {a.caption && (
          <p className="mt-1.5 whitespace-pre-line text-sm leading-snug">
            <span className="font-semibold">{handle ?? a.name}</span>{" "}
            {long && !more ? (
              <>
                {a.caption.slice(0, 120).replace(/\s+\S*$/, "")}…{" "}
                <button
                  onClick={() => setMore(true)}
                  className="text-stone-500 hover:underline"
                >
                  more
                </button>
              </>
            ) : (
              a.caption
            )}
          </p>
        )}
        {a.photo_credit && (
          <p className="mt-1.5 text-xs text-stone-400">
            Photo: {a.photo_credit}
          </p>
        )}
        {a.hidden && (
          <p className="mt-1.5 text-xs font-semibold text-amber-700">
            Hidden: only God and Community Managers can see this post.
          </p>
        )}
      </div>
    </article>
  );
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 20.5s-7.5-4.6-9.2-9.3C1.6 7.9 3.7 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.9 1.2-1.8 2.8-2.9 4.8-2.9 3.5 0 5.6 3.4 4.4 6.7-1.7 4.7-9.2 9.3-9.2 9.3z" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M22 3 9.2 10.1M22 3l-6.8 18-3.4-7.4L3 10.1 22 3z" />
    </svg>
  );
}

// Add or change a post: photo, name, sport, a bit about them, Instagram.
function PostEditor({
  athlete,
  src,
  onClose,
  onSaved,
}: {
  athlete: Athlete | null;
  src: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(src);
  const [name, setName] = useState(athlete?.name ?? "");
  const [sport, setSport] = useState(athlete?.sport ?? "");
  const [handle, setHandle] = useState(athlete?.instagram ?? "");
  const [caption, setCaption] = useState(athlete?.caption ?? "");
  const [credit, setCredit] = useState(athlete?.photo_credit ?? "");
  const [hidden, setHidden] = useState(athlete?.hidden ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file) return;
    const u = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preview follows the picked file
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const ig = handle.trim() ? cleanHandle(handle) : null;
    if (handle.trim() && !ig)
      return setError("That Instagram username doesn't look right.");
    if (!athlete && !file) return setError("Choose a photo first.");
    setBusy(true);
    const db = createClient();
    const row: Partial<Athlete> = {
      name: name.trim(),
      sport: sport.trim(),
      caption: caption.trim(),
      instagram: ig,
      photo_credit: credit.trim() || (ig ? `@${ig}` : null),
      hidden,
    };
    let oldPath: string | null = null;
    if (file) {
      try {
        const { blob, w, h } = await shrink(file, 1440);
        const path = `${crypto.randomUUID()}.jpg`;
        const up = await db.storage
          .from(ATHLETES_BUCKET)
          .upload(path, blob, { contentType: "image/jpeg" });
        if (up.error) throw up.error;
        row.photo_path = path;
        row.photo_w = w;
        row.photo_h = h;
        oldPath = athlete?.photo_path ?? null;
      } catch {
        setBusy(false);
        return setError("The photo didn't upload. Try again?");
      }
    }
    const res = athlete
      ? await db.from("vegan_athletes").update(row).eq("id", athlete.id)
      : await db.from("vegan_athletes").insert(row);
    if (res.error) {
      setBusy(false);
      return setError("Couldn't save the post just now.");
    }
    if (oldPath && !oldPath.startsWith("/"))
      await db.storage.from(ATHLETES_BUCKET).remove([oldPath]);
    onSaved();
  }

  const field =
    "mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-navy";

  return (
    <Sheet title={athlete ? "Edit post" : "New post"} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="block w-full overflow-hidden rounded-2xl border-2 border-dashed border-stone-300 bg-stone-50 text-sm text-stone-500 hover:border-pink"
        >
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- local preview
            <img
              src={preview}
              alt=""
              className="max-h-72 w-full object-cover"
            />
          ) : (
            <span className="block py-10">Choose a photo</span>
          )}
        </button>
        {preview && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="text-xs text-stone-500 underline"
          >
            Change photo
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        <label className="block text-sm font-medium">
          Name
          <input
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={field}
          />
        </label>
        <label className="block text-sm font-medium">
          Sport
          <input
            maxLength={60}
            value={sport}
            onChange={(e) => setSport(e.target.value)}
            placeholder="e.g. IFBB Pro bodybuilder"
            className={field}
          />
        </label>
        <label className="block text-sm font-medium">
          Their Instagram (optional)
          <input
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            placeholder="@username"
            className={field}
          />
        </label>
        <label className="block text-sm font-medium">
          A bit about them
          <textarea
            rows={4}
            maxLength={2200}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Their sport, big wins, when and why they went plant-based."
            className={field}
          />
        </label>
        <label className="block text-sm font-medium">
          Photo credit (optional)
          <input
            maxLength={120}
            value={credit}
            onChange={(e) => setCredit(e.target.value)}
            placeholder="Their @username if left blank"
            className={field}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={hidden}
            onChange={(e) => setHidden(e.target.checked)}
          />
          Hide this post for now
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          disabled={busy}
          className="w-full rounded-xl bg-pink px-4 py-2.5 text-sm font-semibold text-navy disabled:opacity-60"
        >
          {busy ? "Saving…" : athlete ? "Save" : "Post it"}
        </button>
      </form>
    </Sheet>
  );
}
