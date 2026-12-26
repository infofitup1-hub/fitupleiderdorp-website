// TIJDELIJK (26-12-2026): eenmalige telling van het ledental, na akkoord van de eigenaar.
// Geeft alleen aantallen en veldnamen terug, nooit ledengegevens. Werkt alleen met het
// juiste token en verloopt vanzelf. Wordt na de telling verwijderd.
import { createHash } from "node:crypto";

const HASH = "30542f406aca6a31105248d6c071ae3540607adddfa27f9fe67da313f31d000a";
const VERLOOPT = Date.parse("2026-12-26T21:00:00Z");
const STATUSVELD = /(activ|status|deleted|archiv|member_?type|is_pro)/i;

export default async (req) => {
  const token = req.headers.get("x-telling") || "";
  if (Date.now() > VERLOOPT || createHash("sha256").update(token).digest("hex") !== HASH) {
    return new Response("Not found", { status: 404 });
  }
  const key = Netlify.env.get("VIRTUAGYM_API_KEY");
  const secret = Netlify.env.get("VIRTUAGYM_CLUB_SECRET");
  const club = Netlify.env.get("VIRTUAGYM_CLUB_ID") || "104091";
  if (!key || !secret) return Response.json({ fout: "niet ingesteld" }, { status: 500 });

  const leden = new Map();
  let params = {};
  let compleet = false;
  try {
    for (let pagina = 0; pagina < 10; pagina++) {
      const q = new URLSearchParams({ api_key: key, club_secret: secret, ...params });
      const res = await fetch(`https://api.virtuagym.com/api/v1/club/${encodeURIComponent(club)}/member?${q}`, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) return Response.json({ fout: "virtuagym", http: res.status }, { status: 502 });
      const data = await res.json();
      const lijst = Array.isArray(data?.result) ? data.result : [];
      const voor = leden.size;
      for (const lid of lijst) if (lid?.member_id != null) leden.set(String(lid.member_id), lid);
      if (!(Number(data?.status?.results_remaining) > 0)) { compleet = true; break; }
      const volgende = String(data?.status?.next_page || "").replace(/^\?/, "");
      const ids = lijst.map((l) => Number(l.member_id)).filter(Number.isFinite);
      params = volgende ? Object.fromEntries(new URLSearchParams(volgende)) : { from_id: String(Math.max(...ids)) };
      if (leden.size === voor) break;
    }
  } catch {
    return Response.json({ fout: "ophalen mislukt" }, { status: 502 });
  }

  const velden = new Set();
  for (const lid of leden.values()) for (const k of Object.keys(lid)) velden.add(k);
  const statussen = {};
  for (const veld of velden) {
    if (!STATUSVELD.test(veld)) continue;
    const telling = {};
    for (const lid of leden.values()) {
      const v = lid[veld];
      const w = typeof v === "boolean" || typeof v === "number" || (typeof v === "string" && v.length <= 20) ? String(v) : typeof v;
      telling[w] = (telling[w] || 0) + 1;
    }
    statussen[veld] = Object.keys(telling).length <= 6 ? telling : "te veel verschillende waarden";
  }
  return Response.json({ totaal: leden.size, compleet, velden: [...velden].sort(), statussen }, { headers: { "Cache-Control": "no-store" } });
};
