// A rough fingerprint of this phone or computer, for the public photo vote
// (Kai, 14 Dec 2026: "Anyway to stop clearing the browser"). It stays the
// same when the browser's storage is cleared, so the vote can cap votes per
// device. It isn't unique: phones of the same model often look the same, so
// the caps leave a little room (0317). Nothing here identifies a person.

function canvasPrint() {
  try {
    const c = document.createElement("canvas");
    c.width = 240;
    c.height = 60;
    const g = c.getContext("2d");
    if (!g) return "";
    g.textBaseline = "top";
    g.font = "16px 'Arial'";
    g.fillStyle = "#f60";
    g.fillRect(100, 1, 62, 20);
    g.fillStyle = "#069";
    g.fillText("We The Free 🐷 votes", 2, 15);
    g.fillStyle = "rgba(102, 204, 0, 0.7)";
    g.fillText("We The Free 🐷 votes", 4, 17);
    return c.toDataURL();
  } catch {
    return "";
  }
}

export async function deviceFingerprint(): Promise<string | null> {
  try {
    const n = navigator as Navigator & { deviceMemory?: number };
    const parts = [
      n.userAgent,
      n.language,
      (n.languages ?? []).join(","),
      n.platform,
      n.hardwareConcurrency,
      n.deviceMemory,
      n.maxTouchPoints,
      screen.width,
      screen.height,
      screen.colorDepth,
      window.devicePixelRatio,
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      canvasPrint(),
    ].join("|");
    const hash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(parts),
    );
    return Array.from(new Uint8Array(hash).slice(0, 16), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
  } catch {
    return null;
  }
}
