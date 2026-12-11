/* KEFE — embedded tag reader: ID3v2/v1 (MP3, plus ID3 chunks in WAV/AIFF), MP4/M4A atoms,
   FLAC and Ogg/Opus Vorbis comments, and WAV INFO. Returns {title,artist,album,year,artworkBlob}. */
(() => {
  'use strict';
  const LIMIT = 32 * 1024 * 1024;
  const latin = (b, from = 0, to = b.length) => {
    let s = '';
    for (let i = from; i < to && i < b.length; i++) s += String.fromCharCode(b[i]);
    return s;
  };
  const decode = (bytes, label) => {
    try { return new TextDecoder(label).decode(bytes); } catch (_) { return latin(bytes); }
  };
  const tidy = value => String(value || '').replace(/\0+$/g, '').replace(/\0+/g, ', ').replace(/\s+/g, ' ').trim();
  const be32 = (b, o) => b[o] * 16777216 + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
  const le32 = (b, o) => b[o + 3] * 16777216 + (b[o + 2] << 16) + (b[o + 1] << 8) + b[o];
  const syncsafe = (b, o) => ((b[o] & 127) << 21) | ((b[o + 1] & 127) << 14) | ((b[o + 2] & 127) << 7) | (b[o + 3] & 127);
  const set = (out, key, value) => {
    const text = tidy(value);
    if (text && !out[key]) out[key] = key === 'year' ? text.slice(0, 4) : text;
  };
  const picture = (out, data) => {
    if (out.artworkBlob || data.length < 12) return;
    const type = data[0] === 0x89 && data[1] === 0x50 ? 'image/png' : data[0] === 0x52 && data[1] === 0x49 ? 'image/webp' : 'image/jpeg';
    out.artworkBlob = new Blob([data], { type });
  };

  /* ---------- ID3 ---------- */
  function id3Text(data) {
    if (data.length < 2) return '';
    const enc = data[0], body = data.subarray(1);
    if (enc === 1) return decode(body, body[0] === 0xfe && body[1] === 0xff ? 'utf-16be' : 'utf-16le').replace(/﻿/g, '');
    if (enc === 2) return decode(body, 'utf-16be');
    if (enc === 3) return decode(body, 'utf-8');
    return latin(body);
  }
  const unsync = data => {
    const out = new Uint8Array(data.length);
    let n = 0;
    for (let i = 0; i < data.length; i++) {
      out[n++] = data[i];
      if (data[i] === 0xff && data[i + 1] === 0) i++;
    }
    return out.subarray(0, n);
  };
  const ID3_KEYS = { TIT2: 'title', TPE1: 'artist', TALB: 'album', TYER: 'year', TDRC: 'year', TT2: 'title', TP1: 'artist', TAL: 'album', TYE: 'year' };
  function id3v2(bytes, out) {
    if (latin(bytes, 0, 3) !== 'ID3') return;
    const version = bytes[3], flags = bytes[5];
    let tag = bytes.subarray(10, Math.min(bytes.length, 10 + syncsafe(bytes, 6)));
    if (flags & 0x80 && version < 4) tag = unsync(tag);
    let o = 0;
    if (flags & 0x40 && version > 2) o = version === 4 ? syncsafe(tag, 0) : be32(tag, 0) + 4;
    const idLen = version === 2 ? 3 : 4, headLen = version === 2 ? 6 : 10;
    while (o + headLen <= tag.length) {
      const id = latin(tag, o, o + idLen);
      if (!/^[A-Z0-9]+$/.test(id)) break;
      let size = version === 2 ? (tag[o + 3] << 16) + (tag[o + 4] << 8) + tag[o + 5] : version === 4 ? syncsafe(tag, o + 4) : be32(tag, o + 4);
      /* Some encoders write plain big-endian sizes into v2.4 tags. */
      if (version === 4) {
        const plain = be32(tag, o + 4), next = o + headLen + size;
        if (plain !== size && next < tag.length && tag[next] !== 0 && !/^[A-Z0-9]{4}$/.test(latin(tag, next, next + 4))) size = plain;
      }
      if (!size || o + headLen + size > tag.length) break;
      let data = tag.subarray(o + headLen, o + headLen + size);
      if (version === 4 && tag[o + 9] & 0x02) data = unsync(data);
      if (ID3_KEYS[id]) set(out, ID3_KEYS[id], id3Text(data));
      else if (id === 'APIC' || id === 'PIC') {
        const enc = data[0];
        let p = 1;
        if (id === 'PIC') p += 3;
        else { while (p < data.length && data[p]) p++; p++; }
        p++; /* picture type */
        if (enc === 1 || enc === 2) { while (p + 1 < data.length && (data[p] || data[p + 1])) p += 2; p += 2; }
        else { while (p < data.length && data[p]) p++; p++; }
        picture(out, data.slice(p));
      }
      o += headLen + size;
    }
  }
  function id3v1(tail, out) {
    const b = tail.subarray(Math.max(0, tail.length - 128));
    if (b.length < 128 || latin(b, 0, 3) !== 'TAG') return;
    set(out, 'title', latin(b, 3, 33).split('\0')[0]);
    set(out, 'artist', latin(b, 33, 63).split('\0')[0]);
    set(out, 'album', latin(b, 63, 93).split('\0')[0]);
    set(out, 'year', latin(b, 93, 97).split('\0')[0]);
  }

  /* ---------- MP4 / M4A ---------- */
  const MP4_KEYS = { '©nam': 'title', '©ART': 'artist', aART: 'albumArtist', '©alb': 'album', '©day': 'year' };
  function mp4Boxes(b, start, end, visit) {
    let o = start;
    while (o + 8 <= end) {
      let size = be32(b, o), head = 8;
      if (size === 1) { size = be32(b, o + 8) * 4294967296 + be32(b, o + 12); head = 16; }
      else if (size === 0) size = end - o;
      if (size < head) return;
      visit(latin(b, o + 4, o + 8), o + head, Math.min(end, o + size));
      o += size;
    }
  }
  function mp4Moov(b, start, end, out) {
    mp4Boxes(b, start, end, (type, from, to) => {
      if (type === 'moov' || type === 'udta') mp4Moov(b, from, to, out);
      else if (type === 'meta') mp4Moov(b, latin(b, from + 4, from + 8) === 'hdlr' ? from : from + 4, to, out);
      else if (type === 'ilst') mp4Boxes(b, from, to, (name, itemFrom, itemTo) => {
        mp4Boxes(b, itemFrom, itemTo, (child, dataFrom, dataTo) => {
          if (child !== 'data' || dataTo - dataFrom <= 8) return;
          const kind = be32(b, dataFrom) & 0xffffff, value = b.subarray(dataFrom + 8, dataTo);
          if (name === 'covr') picture(out, value.slice());
          else if (MP4_KEYS[name]) set(out, MP4_KEYS[name], decode(value, kind === 2 ? 'utf-16be' : 'utf-8'));
        });
      });
    });
  }
  async function mp4(file, out) {
    /* Walk the top level by reading box headers only, so a moov after gigabytes of media is still found. */
    let o = 0;
    while (o + 8 <= file.size) {
      const head = new Uint8Array(await file.slice(o, o + 16).arrayBuffer());
      let size = be32(head, 0), headLen = 8;
      if (size === 1) { size = be32(head, 8) * 4294967296 + be32(head, 12); headLen = 16; }
      else if (size === 0) size = file.size - o;
      if (size < headLen) return;
      if (latin(head, 4, 8) === 'moov') {
        const moov = new Uint8Array(await file.slice(o + headLen, o + Math.min(size, LIMIT)).arrayBuffer());
        mp4Moov(moov, 0, moov.length, out);
        return;
      }
      o += size;
    }
  }

  /* ---------- Vorbis comments (FLAC, Ogg Vorbis, Opus) ---------- */
  const VORBIS_KEYS = { TITLE: 'title', ARTIST: 'artist', ALBUMARTIST: 'albumArtist', ALBUM: 'album', DATE: 'year', YEAR: 'year' };
  function vorbis(b, o, out) {
    if (o + 4 > b.length) return;
    o += 4 + le32(b, o);
    if (o + 4 > b.length) return;
    const count = le32(b, o);
    o += 4;
    const artists = [];
    for (let i = 0; i < count && o + 4 <= b.length; i++) {
      const len = le32(b, o);
      o += 4;
      if (o + len > b.length) break;
      const entry = decode(b.subarray(o, o + len), 'utf-8'), eq = entry.indexOf('=');
      const key = VORBIS_KEYS[entry.slice(0, eq).toUpperCase()];
      if (key === 'artist') artists.push(entry.slice(eq + 1));
      else if (key) set(out, key, entry.slice(eq + 1));
      o += len;
    }
    set(out, 'artist', artists.join(', '));
  }
  function flac(b, o, out) {
    o += 4;
    while (o + 4 <= b.length) {
      const last = b[o] & 0x80, type = b[o] & 0x7f, len = (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
      const data = b.subarray(o + 4, o + 4 + len);
      if (type === 4) vorbis(data, 0, out);
      if (type === 6 && data.length > 32) {
        let p = 4;
        p += 4 + be32(data, p);
        p += 4 + be32(data, p) + 16;
        picture(out, data.slice(p + 4, p + 4 + be32(data, p)));
      }
      o += 4 + len;
      if (last) break;
    }
  }
  function ogg(b, out) {
    /* Rebuild packets from the first pages; comments can span several. */
    const parts = [];
    let o = 0, total = 0;
    while (o + 27 <= b.length && latin(b, o, o + 4) === 'OggS' && total < 4 * 1024 * 1024) {
      const segs = b[o + 26];
      let len = 0;
      for (let i = 0; i < segs; i++) len += b[o + 27 + i];
      parts.push(b.subarray(o + 27 + segs, o + 27 + segs + len));
      total += len;
      o += 27 + segs + len;
    }
    const data = new Uint8Array(total);
    let n = 0;
    for (const part of parts) { data.set(part.subarray(0, total - n), n); n += part.length; }
    const text = latin(data, 0, Math.min(data.length, 65536));
    const opus = text.indexOf('OpusTags'), vorb = text.indexOf('\x03vorbis');
    if (opus >= 0) vorbis(data, opus + 8, out);
    else if (vorb >= 0) vorbis(data, vorb + 7, out);
  }

  /* ---------- WAV / AIFF chunks ---------- */
  async function chunks(file, little, out) {
    const INFO = { INAM: 'title', IART: 'artist', IPRD: 'album', ICRD: 'year' };
    let o = 12;
    while (o + 8 <= file.size) {
      const head = new Uint8Array(await file.slice(o, o + 8).arrayBuffer());
      const id = latin(head, 0, 4), size = little ? le32(head, 4) : be32(head, 4);
      if (/^(id3 |ID3 |LIST|NAME|AUTH)$/.test(id) && size < LIMIT) {
        const data = new Uint8Array(await file.slice(o + 8, o + 8 + size).arrayBuffer());
        if (id.toLowerCase() === 'id3 ') id3v2(data, out);
        else if (id === 'NAME') set(out, 'title', latin(data));
        else if (id === 'AUTH') set(out, 'artist', latin(data));
        else if (latin(data, 0, 4) === 'INFO') {
          for (let p = 4; p + 8 <= data.length;) {
            const key = latin(data, p, p + 4), len = le32(data, p + 4);
            if (INFO[key]) set(out, INFO[key], decode(data.subarray(p + 8, p + 8 + len), 'utf-8'));
            p += 8 + len + (len & 1);
          }
        }
      }
      o += 8 + size + (size & 1);
    }
  }

  async function read(file) {
    const out = {};
    try {
      let head = new Uint8Array(await file.slice(0, Math.min(file.size, LIMIT)).arrayBuffer());
      const magic = latin(head, 0, 4);
      if (latin(head, 0, 3) === 'ID3') {
        id3v2(head, out);
        const after = 10 + syncsafe(head, 6);
        if (latin(head, after, after + 4) === 'fLaC') flac(head, after, out);
      } else if (magic === 'fLaC') flac(head, 0, out);
      else if (magic === 'OggS') ogg(head, out);
      else if (magic === 'RIFF') await chunks(file, true, out);
      else if (magic === 'FORM') await chunks(file, false, out);
      else if (latin(head, 4, 8) === 'ftyp') await mp4(file, out);
      if (!out.title || !out.artist) id3v1(new Uint8Array(await file.slice(Math.max(0, file.size - 128)).arrayBuffer()), out);
    } catch (error) {
      console.warn('[KEFE tags]', error);
    }
    if (!out.artist && out.albumArtist) out.artist = out.albumArtist;
    delete out.albumArtist;
    return out;
  }

  window.kefeTrackMetadata = { read };
})();
