/* ===== Zpěvník – akordy, transpozice, diagramy ===== */
const Chords = (() => {
  const NOTE_IDX = {
    C: 0, "C#": 1, Cis: 1, Db: 1, Des: 1, D: 2, "D#": 3, Dis: 3, Eb: 3, Es: 3,
    E: 4, Fb: 4, F: 5, "E#": 5, "F#": 6, Fis: 6, Gb: 6, Ges: 6, G: 7, "G#": 8,
    Gis: 8, Ab: 8, As: 8, A: 9, "A#": 10, Ais: 10, B: 10, Bb: 10, Hb: 10,
    H: 11, "H#": 0, Cb: 11, His: 0,
  };
  const NAMES = {
    cz: ["C", "C#", "D", "Es", "E", "F", "F#", "G", "As", "A", "B", "H"],
    intl: ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"],
    czm: ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "B", "H"],
    intlm: ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "Bb", "B"],
  };
  const RE = /^([A-H])(is|es|#|b|s(?!us))?(.*?)(?:\/([A-H])(is|es|#|b|s)?)?$/;

  function noteIdx(root, acc) {
    let key = root + (acc || "");
    if (acc === "s") key = root === "A" ? "As" : root === "E" ? "Es" : root + "es";
    if (key in NOTE_IDX) return NOTE_IDX[key];
    return NOTE_IDX[root];
  }

  function parse(ch) {
    const paren = /^\(.*\)$/.test(ch);
    const c = paren ? ch.slice(1, -1) : ch;
    const m = RE.exec(c);
    if (!m) return null;
    if (m[2] === "s" && m[1] !== "A" && m[1] !== "E") { m[3] = "s" + (m[3] || ""); m[2] = undefined; }
    let q = m[3] || "";
    // u "b" bez znaménka: "Hb" = B, ale "Ab" = As; "B" samotné = česky B (Bb)
    return {
      paren,
      root: noteIdx(m[1], m[2]),
      q,
      bass: m[4] ? noteIdx(m[4], m[5]) : null,
    };
  }

  function normQ(q, minor) {
    q = q.replace(/^mi(?=$|[0-9/(a-z+])/i, "m");
    if (minor === "mi") q = q.replace(/^m(?!aj)/, "mi");
    return q;
  }

  function name(idx, notation, minorish) {
    return NAMES[notation + (minorish ? "m" : "")][((idx % 12) + 12) % 12];
  }

  function transpose(ch, semis, prefs) {
    const p = parse(ch);
    if (!p) return ch;
    const n = prefs.notation || "cz";
    const isMin = /^m(?!aj)|^mi/.test(p.q);
    let s = name(p.root + semis, n, isMin) + normQ(p.q, prefs.minor);
    if (p.bass !== null) s += "/" + name(p.bass + semis, n);
    return p.paren ? `(${s})` : s;
  }

  /* --- diagramy: [E A D G H e], -1 = nehraje --- */
  const OPEN = {
    "0:": [-1, 3, 2, 0, 1, 0], "0:7": [-1, 3, 2, 3, 1, 0], "0:maj7": [-1, 3, 2, 0, 0, 0],
    "0:add9": [-1, 3, 2, 0, 3, 0], "0:sus4": [-1, 3, 3, 0, 1, 1], "0:sus2": [-1, 3, 0, 0, 1, 3],
    "0:6": [-1, 3, 2, 2, 1, 0],
    "2:": [-1, -1, 0, 2, 3, 2], "2:m": [-1, -1, 0, 2, 3, 1], "2:7": [-1, -1, 0, 2, 1, 2],
    "2:m7": [-1, -1, 0, 2, 1, 1], "2:maj7": [-1, -1, 0, 2, 2, 2], "2:sus4": [-1, -1, 0, 2, 3, 3],
    "2:sus2": [-1, -1, 0, 2, 3, 0], "2:6": [-1, -1, 0, 2, 0, 2], "2:9": [-1, -1, 0, 2, 1, 0],
    "4:": [0, 2, 2, 1, 0, 0], "4:m": [0, 2, 2, 0, 0, 0], "4:7": [0, 2, 0, 1, 0, 0],
    "4:m7": [0, 2, 0, 0, 0, 0], "4:maj7": [0, 2, 1, 1, 0, 0], "4:sus4": [0, 2, 2, 2, 0, 0],
    "4:6": [0, 2, 2, 1, 2, 0], "4:m6": [0, 2, 2, 0, 2, 0], "4:9": [0, 2, 0, 1, 0, 2],
    "5:maj7": [-1, -1, 3, 2, 1, 0],
    "7:": [3, 2, 0, 0, 0, 3], "7:7": [3, 2, 0, 0, 0, 1], "7:maj7": [3, 2, 0, 0, 0, 2],
    "7:6": [3, 2, 0, 0, 0, 0], "7:sus4": [3, -1, 0, 0, 1, 3], "7:add9": [3, 0, 0, 2, 0, 3],
    "7:sus2": [3, 0, 0, 2, 3, 3], "4:sus2": [0, 2, 4, 4, 0, 0],
    "9:": [-1, 0, 2, 2, 2, 0], "9:m": [-1, 0, 2, 2, 1, 0], "9:7": [-1, 0, 2, 0, 2, 0],
    "9:m7": [-1, 0, 2, 0, 1, 0], "9:maj7": [-1, 0, 2, 1, 2, 0], "9:sus4": [-1, 0, 2, 2, 3, 0],
    "9:sus2": [-1, 0, 2, 2, 0, 0], "9:6": [-1, 0, 2, 2, 2, 2], "9:m6": [-1, 0, 2, 2, 1, 2],
    "9:7sus4": [-1, 0, 2, 0, 3, 0], "9:dim": [-1, 0, 1, 2, 1, -1], "9:dim7": [-1, 0, 1, 2, 1, 2],
    "11:7": [-1, 2, 1, 2, 0, 2], "11:m7": [-1, 2, 0, 2, 0, 2],
  };
  const E_SHAPE = {
    "": [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], "7": [0, 2, 0, 1, 0, 0],
    m7: [0, 2, 0, 0, 0, 0], maj7: [0, -1, 1, 1, 0, -1], sus4: [0, 2, 2, 2, 0, 0],
    "6": [0, -1, 2, 1, 2, -1], m6: [0, -1, 1, 0, 2, -1], "7sus4": [0, 2, 0, 2, 0, 0],
    "9": [0, 2, 0, 1, 0, 2],
  };
  const A_SHAPE = {
    "": [-1, 0, 2, 2, 2, 0], m: [-1, 0, 2, 2, 1, 0], "7": [-1, 0, 2, 0, 2, 0],
    m7: [-1, 0, 2, 0, 1, 0], maj7: [-1, 0, 2, 1, 2, 0], sus4: [-1, 0, 2, 2, 3, 0],
    sus2: [-1, 0, 2, 2, 0, 0], "6": [-1, 0, 2, 2, 2, 2], m6: [-1, 0, 2, 2, 1, 2],
    "7sus4": [-1, 0, 2, 0, 3, 0], dim: [-1, 0, 1, 2, 1, -1], dim7: [-1, 0, 1, 2, 1, 2],
    aug: [-1, 0, 3, 2, 2, 1], add9: [-1, 0, 2, 4, 2, 0], "9": [-1, 0, -1, 0, 0, 0],
  };

  function quality(q) {
    q = q.replace(/^mi(?!n)/, "m").replace(/\(.*\)/, "");
    const map = [
      [/^m7b5|^ø/, "dim"], [/^(dim7|°7)/, "dim7"], [/^(dim|°)/, "dim"], [/^(aug|\+)/, "aug"],
      [/^(maj7|maj|Maj7|M7|7maj|j7)/, "maj7"], [/^m6/, "m6"], [/^m(7|9|11)/, "m7"],
      [/^m/, "m"], [/^7sus/, "7sus4"], [/^sus2/, "sus2"], [/^sus/, "sus4"], [/^6/, "6"],
      [/^add9|^add2|^2$/, "add9"], [/^9/, "9"], [/^(7|11|13)/, "7"],
    ];
    for (const [re, v] of map) if (re.test(q)) return v;
    return "";
  }

  const FALLBACK = { m6: "m", "9": "7", add9: "", "7sus4": "sus4", sus2: "", dim7: "dim", aug: "" };

  function shapeFor(ch) {
    const p = parse(ch);
    if (!p) return null;
    let q = quality(p.q);
    const r = ((p.root % 12) + 12) % 12;
    for (let tries = 0; tries < 3; tries++) {
      const key = `${r}:${q}`;
      if (OPEN[key]) return mk(OPEN[key], false);
      const cand = [];
      const fe = (r - 4 + 12) % 12, fa = (r - 9 + 12) % 12;
      if (E_SHAPE[q]) cand.push([fe === 0 ? 12 : fe, E_SHAPE[q]]);
      if (A_SHAPE[q]) cand.push([fa === 0 ? 12 : fa, A_SHAPE[q]]);
      const ok = cand.filter(([f, s]) => s.every((o) => o < 0 && o !== -1 ? f + o >= 1 : true));
      if (ok.length) {
        ok.sort((a, b) => a[0] - b[0]);
        const [f, s] = ok[0];
        const frets = s.map((o) => (o === -1 && s.indexOf(o) >= 0 && o === -1 ? -1 : f + o));
        // u "9" A-shape má offset -1 jako hraný tón
        const fixed = s.map((o, i) => (o === -1 ? (q === "9" && i === 2 ? f - 1 : -1) : f + o));
        return mk(fixed, true, f);
      }
      if (!(q in FALLBACK)) break;
      q = FALLBACK[q];
    }
    return null;
  }

  function mk(frets, barre, barreFret) {
    return { frets, barre: barre ? barreFret : 0 };
  }

  function svg(ch, size = 1) {
    const sh = shapeFor(ch);
    const W = 92 * size, H = 112 * size;
    if (!sh) return `<div class="nodiag">?</div>`;
    const played = sh.frets.filter((f) => f > 0);
    const maxF = Math.max(...played, 0);
    let start = 1;
    if (maxF > 4) start = Math.min(...played);
    const x0 = 16 * size, y0 = 22 * size, sw = 12 * size, fh = 17 * size;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="diag">`;
    // pražce
    for (let i = 0; i <= 5; i++) {
      const y = y0 + i * fh;
      s += `<line x1="${x0}" y1="${y}" x2="${x0 + 5 * sw}" y2="${y}" class="${i === 0 && start === 1 ? "nut" : "fr"}"/>`;
    }
    for (let i = 0; i < 6; i++) {
      const x = x0 + i * sw;
      s += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y0 + 5 * fh}" class="st"/>`;
    }
    if (start > 1) s += `<text x="${x0 + 5 * sw + 4 * size}" y="${y0 + fh * 0.7}" class="frn" font-size="${10 * size}">${start}</text>`;
    if (sh.barre) {
      const bf = sh.barre - start + 1;
      const strs = sh.frets.map((f, i) => (f === sh.barre ? i : -1)).filter((i) => i >= 0);
      if (strs.length >= 2) {
        const a = Math.min(...strs), b = Math.max(...strs);
        const y = y0 + (bf - 0.5) * fh;
        s += `<rect x="${x0 + a * sw - 4 * size}" y="${y - 4.5 * size}" width="${(b - a) * sw + 8 * size}" height="${9 * size}" rx="${4.5 * size}" class="dot"/>`;
      }
    }
    sh.frets.forEach((f, i) => {
      const x = x0 + i * sw;
      if (f === -1) s += `<text x="${x}" y="${y0 - 6 * size}" class="mx" font-size="${10 * size}" text-anchor="middle">×</text>`;
      else if (f === 0) s += `<circle cx="${x}" cy="${y0 - 9 * size}" r="${3.5 * size}" class="op"/>`;
      else if (!(sh.barre && f === sh.barre)) {
        const y = y0 + (f - start + 0.5) * fh;
        s += `<circle cx="${x}" cy="${y}" r="${5 * size}" class="dot"/>`;
      }
    });
    s += `</svg>`;
    return s;
  }

  return { parse, transpose, svg, shapeFor, name, quality };
})();

/* ===== Převod "akordy nad textem" -> ChordPro (pro import) ===== */
const Converter = (() => {
  const CH = /^\(?[A-H](is|es|s|#|b)?(mi|m|maj7|maj|dim7?|aug|sus[24]?|add9|\+|°)?[0-9]{0,2}(sus[24]?|maj7|add9)?(\/[A-H](is|es|#|b)?)?\)?$/;
  const NOISE = /^(\||\[:|:\]|[.…]+|-|–|\d+x|x)$/;
  function isChordTok(t) {
    t = t.replace(/^,|,$/g, "");
    if (!t) return false;
    if (NOISE.test(t)) return true;
    if (t.includes(",")) return t.split(",").filter(Boolean).every(isChordTok);
    return CH.test(t);
  }
  function isChordLine(l) {
    const toks = l.trim().split(/\s+/).filter(Boolean);
    return toks.length > 0 && toks.every(isChordTok) && toks.some((t) => CH.test(t.replace(/,/g, "")));
  }
  function chords(l) {
    const out = [];
    const re = /\S+/g;
    let m;
    while ((m = re.exec(l))) {
      let off = m.index;
      for (const p of m[0].split(",")) {
        if (p && CH.test(p)) out.push([off, p.replace(/mi(?=$|[0-9/])/, "m")]);
        off += p.length + 1;
      }
    }
    return out;
  }
  function merge(cl, ll) {
    const cs = chords(cl);
    if (ll == null) return cs.map(([, c]) => `[${c}]`).join(" ");
    let text = ll.replace(/\s+$/, "");
    const ins = {};
    for (const [col, c] of cs) (ins[col] = ins[col] || []).push(c);
    const mx = Math.max(...Object.keys(ins).map(Number), 0);
    if (mx > text.length) text = text.padEnd(mx, " ");
    let o = "";
    for (let i = 0; i <= text.length; i++) {
      if (ins[i]) o += ins[i].map((c) => `[${c}]`).join("");
      if (i < text.length) o += text[i];
    }
    return o.replace(/\s+$/, "");
  }
  function convert(txt) {
    if (/\[[A-H][^\]]*\]/.test(txt) && !txt.split("\n").some(isChordLine)) return txt.trim();
    const L = txt.replace(/\t/g, "    ").split(/\r?\n/);
    const out = [];
    for (let i = 0; i < L.length; i++) {
      const l = L[i];
      if (isChordLine(l)) {
        const n = L[i + 1];
        if (n != null && n.trim() && !isChordLine(n)) {
          out.push(merge(l, n));
          i++;
        } else out.push(merge(l, null));
      } else out.push(l.replace(/\s+$/, ""));
    }
    return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  return { convert, isChordLine };
})();
