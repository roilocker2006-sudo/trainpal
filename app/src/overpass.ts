// נתוני OpenStreetMap (מסילות ורציפים): כמה שרתים – אם אחד עמוס או לא עונה, עוברים לבא
const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];
let good = 0; // השרת שעבד בפעם האחרונה – מתחילים ממנו

export async function overpass(q: string): Promise<any | null> {
  for (let k = 0; k < SERVERS.length; k++) {
    const i = (good + k) % SERVERS.length;
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), 30000) : null;
    try {
      const r = await fetch(SERVERS[i], { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl?.signal });
      if (r.ok) { const j = await r.json(); if (j && Array.isArray(j.elements)) { good = i; return j; } }
    } catch {} finally { if (t) clearTimeout(t); }
  }
  return null;
}
