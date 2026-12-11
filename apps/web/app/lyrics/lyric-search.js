/* KEFE — LRCLIB lookup with fallbacks. Tags are rarely spelled exactly like the database
   (featured artists, "Remastered", single vs album edition), so search progressively looser
   and rank the results instead of requiring one exact hit. */
(() => {
  'use strict';
  const normalize = value => String(value || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/['’`]/g, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  const NOISE = /official|video|audio|lyrics?|visuali[sz]er|remaster|explicit|clean|version|edit|feat\.?|ft\.?|featuring|with |from |bonus|deluxe|mono|stereo|\bhd\b|\b4k\b|\bmv\b/i;
  const cleanTitle = value => {
    const out = String(value || '')
      .replace(/[([{][^)\]}]*[)\]}]/g, m => (NOISE.test(m) ? ' ' : m))
      .replace(/\s[-–—|]\s+[^-–—|]*(official|remaster|video|audio|lyrics|version|edit|visuali[sz]er)[^-–—|]*$/i, '')
      .replace(/\s(feat\.?|ft\.?|featuring)\s.*$/i, '')
      .replace(/\s+/g, ' ').trim();
    return out || String(value || '').trim();
  };
  const artistList = value => String(value || '')
    .split(/\s*(?:,|;|\/|&|\+|\sx\s|\sand\s|\bfeat\.?\s|\bft\.?\s|\bfeaturing\s|\bwith\s)\s*/i)
    .map(normalize).filter(Boolean);
  const primaryArtist = value => String(value || '').split(/\s*(?:,|;|\sfeat\.?\s|\sft\.?\s|\sfeaturing\s)\s*/i)[0].trim();

  function artistMatches(candidate, wanted) {
    if (!wanted) return true;
    const a = normalize(candidate), b = normalize(wanted);
    if (!a) return false;
    if (a === b || ` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `)) return true;
    const have = artistList(candidate);
    return artistList(wanted).some(x => have.includes(x));
  }
  function titleScore(candidate, wanted) {
    const a = normalize(cleanTitle(candidate)), b = normalize(cleanTitle(wanted));
    if (!a || !b) return 0;
    if (a === b) return 3;
    const bare = v => normalize(cleanTitle(v).replace(/[([{].*$/, '').replace(/\s[-–—]\s.*$/, ''));
    if (bare(candidate) && bare(candidate) === bare(wanted)) return 2;
    return ` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `) ? 1 : 0;
  }
  const VERSION = /\b(remix|nightcore|slowed|sped up|reverb|karaoke|instrumental|live|acoustic|cover)\b/;

  /* Returns {kind:'synced'|'plain', item, loose} for the best acceptable candidate, or null. */
  function choose(items, query) {
    const { title, artist, album, duration } = query;
    const wantsVersion = VERSION.test(normalize(title));
    const ranked = [];
    for (const item of items) {
      if (!item || !(item.syncedLyrics || item.plainLyrics)) continue;
      const t = titleScore(item.trackName, title);
      if (!t || !artistMatches(item.artistName, artist)) continue;
      const diff = duration && item.duration ? Math.abs(item.duration - duration) : null;
      /* Without an artist, only an exact title of near-identical length is safe to accept. */
      if (!artist && (t < 3 || diff === null || diff > 3)) continue;
      const close = diff === null || diff <= 8;
      /* A partial title on a different-length track is most likely another song. */
      if (!close && t < 2) continue;
      let score = t * 100;
      if (item.syncedLyrics) score += close ? 1000 : 400;
      if (!close) score -= 200;
      if (diff !== null) score -= Math.min(diff, 60);
      if (album && normalize(item.albumName) === normalize(album)) score += 20;
      if (!wantsVersion && VERSION.test(normalize(item.trackName))) score -= 150;
      ranked.push({ score, item, close });
    }
    ranked.sort((a, b) => b.score - a.score);
    const best = ranked[0];
    if (!best) return null;
    return { kind: best.item.syncedLyrics ? 'synced' : 'plain', item: best.item, loose: !best.close };
  }

  /* fetchJson(url) -> parsed JSON, null for "not found", throws when the service cannot be reached. */
  async function find(query, fetchJson) {
    const title = String(query.title || '').trim(), artist = String(query.artist || '').trim();
    const album = String(query.album || '').trim(), duration = Math.round(Number(query.duration) || 0);
    if (!title) return { result: null, unreachable: false };
    const short = cleanTitle(title), lead = primaryArtist(artist);
    const base = 'https://lrclib.net/api/';
    const url = (path, params) => base + path + '?' + new URLSearchParams(Object.fromEntries(Object.entries(params).filter(([, v]) => v)));
    const wanted = { title, artist, album, duration };
    const seen = new Set(), pool = [];
    let reached = false, fallback = null;
    const urls = [];
    if (artist) urls.push(url('get', { track_name: title, artist_name: artist, album_name: album, duration: duration || '' }));
    urls.push(url('search', { track_name: short, artist_name: lead }));
    urls.push(url('search', { q: [short, lead].filter(Boolean).join(' ') }));
    urls.push(url('search', { track_name: short }));
    for (const address of [...new Set(urls)]) {
      let payload;
      try { payload = await fetchJson(address); reached = true; }
      catch (error) {
        if (error?.name === 'KefeStale') throw error;
        console.warn('[KEFE lyrics] lookup failed:', error?.name || error);
        continue;
      }
      /* /get is an exact signature match: take its timed lyrics straight away. */
      if (address.startsWith(base + 'get')) {
        if (payload?.syncedLyrics) return { result: { kind: 'synced', item: payload, loose: false }, unreachable: false };
        if (payload?.plainLyrics) pool.push(payload);
        continue;
      }
      for (const item of Array.isArray(payload) ? payload : []) {
        const key = item?.id ?? JSON.stringify([item?.trackName, item?.artistName, item?.duration]);
        if (!seen.has(key)) { seen.add(key); pool.push(item); }
      }
      const pick = choose(pool, wanted);
      if (pick) {
        if (pick.kind === 'synced' && !pick.loose) return { result: pick, unreachable: false };
        fallback = pick;
      }
    }
    return { result: fallback || choose(pool, wanted), unreachable: !reached };
  }

  window.kefeLyricSearch = { normalize, cleanTitle, primaryArtist, choose, find };
})();
