/* ===== Doplňování akordů do dalších slok/refrénů podle první sloky s akordy ===== */
const AutoFill = (() => {
  const VOW = /[aeiouyáéěíóúůýäôAEIOUYÁÉĚÍÓÚŮÝ]+/g;
  const LABEL = /^\s*((?:R|Ref|Refrén|Rf)\s*\d?\s*[.:]+|Refrén\s*\d?:?|Sloka\s*\d+\s*:|\d+\s*\.|Rec\s*:)\s*/i;
  const REP = /^\s*(?:\d+x\s*)?(R|Ref|Refrén|Rf)\s*\d?\s*[.:…]*\s*(\.{2,}|…+)?\s*(\d+x)?\s*$/i;
  const REF_EQ = /^\s*(\d+\.?\s*=|R\s*=|Ref)/i;

  const strip = (l) => l.replace(/\[[^\]]*\]/g, "");
  const hasCh = (l) => /\[[^\]]+\]/.test(l);

  // pozice "slabik" v textu: začátek slova u první samohlásky ve slově, jinak souhláska před samohláskou
  function anchors(text) {
    const res = [];
    let m;
    VOW.lastIndex = 0;
    while ((m = VOW.exec(text))) {
      let i = m.index;
      let ws = i;
      while (ws > 0 && /[\p{L}'’]/u.test(text[ws - 1])) ws--;
      const firstInWord = !res.length || res[res.length - 1].ws !== ws;
      let a = i;
      if (firstInWord) a = ws;
      else if (i > ws && /\p{L}/u.test(text[i - 1])) {
        a = i - 1;
        if (a - 1 > ws && /ch/i.test(text.slice(a - 1, a + 1))) a--;
      }
      res.push({ a, ws });
    }
    return res.map((r) => r.a);
  }

  // rozložit řádek s akordy na čistý text + [{pos, chord}]
  function parseLine(l) {
    const out = [];
    let text = "";
    const parts = l.split(/\[([^\]]*)\]/);
    for (let k = 0; k < parts.length; k++) {
      if (k % 2) out.push({ pos: text.length, ch: parts[k] });
      else text += parts[k];
    }
    return { text, chords: out };
  }

  function mapLine(tpl, target) {
    // tpl: řádek se značkami akordů, target: čistý text
    const { text: tt, chords } = parseLine(tpl);
    if (!chords.length) return target;
    const lead = tt.match(LABEL);
    const tText = lead ? tt.slice(lead[0].length) : tt;
    const off = lead ? lead[0].length : 0;
    const tLead = target.match(LABEL);
    const gText = tLead ? target.slice(tLead[0].length) : target;
    const gOff = tLead ? tLead[0].length : 0;
    const A = anchors(tText), B = anchors(gText);
    const tLen = tText.replace(/\s+$/, "").length;
    const ins = {};
    for (const { pos, ch } of chords) {
      const p = pos - off;
      let at;
      if (p >= tLen || !/\p{L}/u.test(tText.slice(Math.max(0, p))) || !A.length || !B.length) {
        if (!/\p{L}/u.test(tText.slice(Math.max(0, p)))) at = gText.replace(/[\s,.;:!?]+$/, "").length;
        else
        if (p >= tLen) at = gText.replace(/\s+$/, "").length;
        else at = Math.round((Math.max(0, p) / Math.max(1, tLen)) * gText.length);
      } else {
        // index slabiky v šabloně (nejbližší kotva)
        let k = 0, best = 1e9;
        A.forEach((a, i) => { const d = Math.abs(a - Math.max(0, p)); if (d < best) { best = d; k = i; } });
        const kk = Math.min(B.length - 1, Math.round((k * (B.length - 1)) / Math.max(1, A.length - 1)));
        at = B[kk];
      }
      at = Math.max(0, Math.min(gText.length, at)) + gOff;
      (ins[at] = ins[at] || []).push(ch);
    }
    let o = "";
    const full = target;
    const maxAt = Math.max(...Object.keys(ins).map(Number));
    const padded = maxAt > full.length ? full + " ".repeat(maxAt - full.length) : full;
    for (let i = 0; i <= padded.length; i++) {
      if (ins[i]) o += ins[i].map((c) => `[~${c.replace(/^~/, "")}]`).join("");
      if (i < padded.length) o += padded[i];
    }
    return o.replace(/\s+$/, "");
  }

  function blockType(lines) {
    for (const l of lines) {
      const s = strip(l).trim();
      if (!s) continue;
      if (/^(R|Ref|Rf|Refrén)\b/i.test(s)) return "chorus";
      return "verse";
    }
    return "verse";
  }

  function isLyric(l) {
    const s = strip(l).trim();
    if (!s) return false;
    if (REP.test(s)) return false;
    if (/^\|/.test(s)) return false;
    const rest = s.replace(LABEL, "").trim();
    return rest.length > 0 && /\p{L}{2,}/u.test(rest);
  }

  function fill(body) {
    const lines = body.split("\n");
    // bloky oddělené prázdným řádkem
    const blocks = [];
    let cur = [];
    lines.forEach((l, i) => {
      if (!l.trim()) { if (cur.length) blocks.push(cur); cur = []; }
      else cur.push(i);
    });
    if (cur.length) blocks.push(cur);
    const info = blocks.map((idx) => {
      const ls = idx.map((i) => lines[i]);
      const lyr = idx.filter((i) => isLyric(lines[i]));
      const withCh = lyr.filter((i) => hasCh(lines[i]));
      return { idx, type: blockType(ls), lyr, withCh };
    });
    const tpl = {};
    for (const b of info) {
      if (b.lyr.length && b.withCh.length >= Math.max(1, Math.ceil(b.lyr.length * 0.6)) && !tpl[b.type]) tpl[b.type] = b;
    }
    if (!tpl.verse && !tpl.chorus) return body;
    let changed = false;
    for (const b of info) {
      if (!b.lyr.length || b.withCh.length) continue;
      const t = tpl[b.type] || (b.type === "verse" ? null : null);
      if (!t) continue;
      const tl = t.lyr.filter((i) => hasCh(lines[i]) || true);
      const n = tl.length, m = b.lyr.length;
      if (m < Math.ceil(n / 2) && m < 2) continue;
      b.lyr.forEach((li, j) => {
        let src = tl[j % n];
        if (!hasCh(lines[src])) {
          // najdi nejbližší řádek šablony s akordy
          const alt = tl.find((x) => hasCh(lines[x]));
          if (!alt) return;
          src = alt;
        }
        lines[li] = mapLine(lines[src], lines[li]);
        changed = true;
      });
    }
    return changed ? lines.join("\n") : body;
  }

  return { fill, anchors, mapLine };
})();
