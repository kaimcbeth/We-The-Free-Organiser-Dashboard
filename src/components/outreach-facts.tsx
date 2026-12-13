import { OUTREACH_FACTS } from "@/lib/outreach-facts";

// The list on the Facts & info for outreach pages (organisers, Core Team,
// members).
export function OutreachFacts() {
  return (
    <ul className="space-y-3">
      {OUTREACH_FACTS.map((f) => (
        <li
          key={f.file}
          className="rounded-2xl bg-white p-4 text-navy shadow-sm ring-1 ring-black/5"
        >
          <p className="font-semibold leading-snug">
            {f.emoji && (
              <span aria-hidden className="mr-1.5">
                {f.emoji}
              </span>
            )}
            {f.title}
            {f.tag && (
              <span className="ml-2 inline-block rounded-full bg-yellow/60 px-2 py-0.5 align-middle text-[11px] font-semibold text-navy">
                {f.tag}
              </span>
            )}
          </p>
          <p className="mt-1 text-sm text-stone-600">{f.about}</p>
          {f.tip && <p className="mt-1 text-xs text-stone-500">{f.tip}</p>}
          <p className="mt-3 flex flex-wrap gap-2 text-sm font-semibold">
            <a
              href={f.file}
              {...(f.file.startsWith("/facts") ||
              f.file.startsWith("/savings") ||
              f.file.startsWith("/athletes")
                ? {}
                : { target: "_blank", rel: "noopener" })}
              className="rounded-full bg-navy px-4 py-1.5 text-white hover:bg-navy/90"
            >
              Open
            </a>
            {f.file.startsWith("/files/") && (
              <a
                href={`${f.file}?download`}
                className="rounded-full px-4 py-1.5 text-navy ring-1 ring-navy/20 hover:ring-navy"
              >
                Download
              </a>
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}
