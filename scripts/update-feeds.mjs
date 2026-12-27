// Holt neueste Releases (Spotify Web API) und nächste Gigs (Resident Advisor)
// und schreibt sie nach data/releases.json und data/gigs.json.
// Läuft per GitHub Action alle 6 Stunden. Node 20+, keine Abhängigkeiten.
// Schlägt eine Quelle fehl, bleibt die letzte gute Datei stehen.
import { writeFile, mkdir, readFile, access } from 'node:fs/promises';

const SPOTIFY_ARTIST = process.env.SPOTIFY_ARTIST_ID || '1aBNQ54UH1JJ2A0JgkaJHr';
const RA_SLUG = process.env.RA_SLUG || 'elonbass';
const YT_CHANNEL = process.env.YT_CHANNEL_ID || 'UCsCNwK_pvVdleTQMSVArZJQ';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';
const readJson = async (f) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return {}; } };
const saveCover = async (id, src) => { await mkdir('img/covers', { recursive: true }); const r = await fetch(src); if (!r.ok) return ''; await writeFile(`img/covers/${id}.jpg`, Buffer.from(await r.arrayBuffer())); return `img/covers/${id}.jpg`; };
const now = new Date().toISOString();
// RA nennt manchmal nur die Region statt der Stadt. Hier gilt, was Jonas will.
const CITY_FIX = { 'Lower Saxony': 'Braunschweig' };

async function spotify() {
  const id = process.env.SPOTIFY_CLIENT_ID, secret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!id || !secret) throw new Error('SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET fehlen');
  const tok = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  }).then(r => r.json());
  if (!tok.access_token) throw new Error('Spotify-Token: ' + JSON.stringify(tok));
  const res = await fetch(`https://api.spotify.com/v1/artists/${SPOTIFY_ARTIST}/albums?include_groups=album,single,appears_on&market=DE&limit=20`,
    { headers: { Authorization: `Bearer ${tok.access_token}` } });
  if (!res.ok) throw new Error(`Spotify ${res.status}: ${await res.text()}`);
  const items = (await res.json()).items || [];
  const seen = new Set();
  const releases = items
    .sort((a, b) => b.release_date.localeCompare(a.release_date))
    .filter(a => { const k = a.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 12)
    .map(a => ({
      id: a.id, name: a.name,
      artists: a.artists.map(x => x.name).join(', '),
      type: a.album_type === 'album' ? 'Album' : a.album_group === 'appears_on' ? 'Feature' : a.total_tracks > 3 ? 'EP' : 'Single',
      date: a.release_date,
      url: a.external_urls.spotify,
      cover: (a.images.find(i => i.width >= 600) || a.images[0] || {}).url || '',
    }));
  // Cover lokal speichern, damit die Seite ohne Drittanbieter-Bilder auskommt
  for (const r of releases) if (r.cover) r.cover = await saveCover(r.id, r.cover);
  return releases;
}

// Beliebte Songs: dieselbe Liste wie im offiziellen Spotify-Künstler-Player (Embed), ohne API-Schlüssel.
// Hintergrund: Spotify hat "Artist Top Tracks" im Februar 2026 aus der Web API entfernt.
async function spotifyPopular() {
  const nd = async (u) => {
    const h = await fetch(u, { headers: { 'User-Agent': UA } }).then(r => r.text());
    const m = h.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!m) throw new Error('Spotify-Embed: keine Daten gefunden');
    return JSON.parse(m[1]).props.pageProps.state.data.entity;
  };
  const artist = await nd(`https://open.spotify.com/embed/artist/${SPOTIFY_ARTIST}`);
  const out = [];
  for (const t of (artist.trackList || []).slice(0, 8)) {
    const id = t.uri.split(':')[2];
    let cover = '', date = '';
    try {
      const e = await nd(`https://open.spotify.com/embed/track/${id}`);
      const imgs = (e.visualIdentity?.image || []).sort((a, b) => (b.maxWidth || 0) - (a.maxWidth || 0));
      if (imgs[0]?.url) cover = await saveCover(id, imgs[0].url);
      date = String(e.releaseDate?.isoString || '').slice(0, 10);
    } catch (e) { console.warn('Cover', id, e.message); }
    out.push({ id, name: t.title, artists: t.subtitle, ms: t.duration, date, url: `https://open.spotify.com/track/${id}`, cover });
  }
  if (!out.length) throw new Error('Spotify-Embed: leere Liste');
  return out;
}

async function releaseLength(albumId) {
  const h = await fetch(`https://open.spotify.com/embed/album/${albumId}`, { headers: { 'User-Agent': UA } }).then(r => r.text());
  const m = h.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  const t = m && JSON.parse(m[1]).props.pageProps.state.data.entity.trackList?.[0];
  return t?.duration || 0;
}

// Vorschaubild des Sets lokal ablegen (img/set-thumb.jpg), damit die Seite kein Bild von YouTube nachladen muss.
async function saveThumb(id, file = 'img/set-thumb.jpg') {
  if (!id) return;
  if (await access(file).then(() => true, () => false)) return; // vorhandenes (evtl. zugeschnittenes) Bild behalten
  for (const q of ['maxresdefault', 'hqdefault']) {
    const r = await fetch(`https://i.ytimg.com/vi/${id}/${q}.jpg`).catch(() => null);
    if (r?.ok) { await writeFile(file, Buffer.from(await r.arrayBuffer())); return; }
  }
}

// Neuestes Set: das neueste lange Video (keine Shorts) aus dem RSS-Feed des YouTube-Kanals.
// Feste Wahl möglich: in data/youtube.json "pinned": true setzen.
async function youtube() {
  const cur = await readJson('data/youtube.json');
  // Feste Auswahl (z.B. "sets": LKH Arena + Saltarus): nicht überschreiben, nur Vorschaubilder auffrischen.
  if (cur.pinned) { for (const x of cur.sets || [cur.latestSet]) if (x?.id && x.thumb) await saveThumb(x.id, x.thumb); return cur; }
  const xml = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${YT_CHANNEL}`).then(r => { if (!r.ok) throw new Error('YouTube ' + r.status); return r.text(); });
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => m[1]);
  const pick = entries.find(e => !/\/shorts\//.test(e));
  if (!pick) return cur; // nur Shorts im Feed: altes Set behalten
  const id = pick.match(/<yt:videoId>([^<]+)/)[1];
  const title = (pick.match(/<title>([^<]+)/) || [])[1] || '';
  await saveThumb(id, `img/set-${id}.jpg`);
  const dec = (x) => x.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  return { updated: now, source: 'youtube-rss', channel: `https://www.youtube.com/channel/${YT_CHANNEL}`, latestSet: { id, title: dec(title), start: 0, thumb: `img/set-${id}.jpg`, url: `https://www.youtube.com/watch?v=${id}` } };
}

// Resident Advisor hat keine offizielle API. Wir nutzen den GraphQL-Endpunkt, den ra.co selbst verwendet
// (Abfrage "Weg 1" am 21.12.2026 im Browser getestet: liefert die Tourdaten).
// Das kann sich ohne Ankündigung ändern oder geblockt werden; dann bleibt gigs.json unverändert.
async function ra() {
  const gql = async (query, variables) => {
    const r = await fetch('https://ra.co/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Referer: `https://ra.co/dj/${RA_SLUG}/tour-dates`, 'User-Agent': UA },
      body: JSON.stringify({ query, variables }),
    });
    if (!r.ok) throw new Error(`RA ${r.status}`);
    const j = await r.json();
    if (j.errors) throw new Error('RA: ' + j.errors.map(e => e.message).join('; '));
    return j.data;
  };
  const evFields = 'id title date startTime contentUrl venue { name area { name country { urlCode } } }';
  const map = list => list.map(e => ({
    date: String(e.date).slice(0, 10),
    time: e.startTime ? String(e.startTime).slice(11, 16) : '',
    title: e.title || '',
    venue: e.venue?.name || 'TBA',
    city: CITY_FIX[e.venue?.area?.name] || e.venue?.area?.name || '',
    country: e.venue?.area?.country?.urlCode || '',
    url: e.contentUrl ? `https://ra.co${e.contentUrl}` : `https://ra.co/dj/${RA_SLUG}`,
  }));
  // Weg 1: Künstler-Query mit kommenden Events
  try {
    const d = await gql(`query($slug:String!){ artist(slug:$slug){ id name events(type: LATEST, limit: 30){ ${evFields} } } }`, { slug: RA_SLUG });
    if (d?.artist?.events) return map(d.artist.events);
  } catch (e) { console.warn('RA Weg 1:', e.message); }
  // Weg 2: Event-Listings nach Künstler-ID filtern
  const a = await gql(`query($slug:String!){ artist(slug:$slug){ id } }`, { slug: RA_SLUG });
  const today = new Date().toISOString().slice(0, 10);
  const d = await gql(`query($filters: FilterInputDtoInput, $pageSize: Int){ eventListings(filters:$filters, pageSize:$pageSize, page:1){ data { event { ${evFields} } } } }`,
    { filters: { artists: { eq: Number(a.artist.id) }, listingDate: { gte: today } }, pageSize: 30 });
  return map(d.eventListings.data.map(x => x.event));
}

const tasks = [
  ['releases', async () => {
    const cur = await readJson('data/releases.json');
    let ok = 0;
    try { cur.releases = await spotify(); cur.source = 'spotify'; ok++; } catch (e) { console.warn('Releases:', e.message); }
    try { cur.popular = await spotifyPopular(); cur.popular_source = 'spotify'; ok++; } catch (e) { console.warn('Beliebt:', e.message); }
    // Länge der neuesten Single (erster Track des Releases) aus dem Spotify-Embed, ohne API-Schlüssel
    try { if (cur.releases?.[0]?.id) cur.releases[0].ms = await releaseLength(cur.releases[0].id) || cur.releases[0].ms; } catch (e) { console.warn('Länge:', e.message); }
    if (!ok) throw new Error('Spotify komplett fehlgeschlagen');
    return { ...cur, updated: now, artist: `https://open.spotify.com/artist/${SPOTIFY_ARTIST}` };
  }],
  ['youtube', youtube],
  ['gigs', async () => ({ updated: now, source: 'resident-advisor', profile: `https://ra.co/dj/${RA_SLUG}/tour-dates`, gigs: (await ra()).sort((a, b) => a.date.localeCompare(b.date)) })],
];
let failed = 0;
for (const [name, fn] of tasks) {
  try {
    const out = await fn();
    await writeFile(`data/${name}.json`, JSON.stringify(out, null, 2) + '\n');
    console.log(`✓ ${name}: aktualisiert`);
  } catch (e) { failed++; console.error(`✗ ${name}: ${e.message} (alte Datei bleibt)`); }
}
if (failed === tasks.length) process.exitCode = 1;
