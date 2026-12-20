/* ===== Zpěvník – aplikace ===== */
(() => {
  const $ = (s) => document.querySelector(s);
  const LS = "zpevnik.v1";
  const coll = new Intl.Collator("cs", { sensitivity: "base" });

  const defaults = {
    prefs: { theme: "dark", notation: "cz", minor: "m", font: 24, wake: true, diag: false, cols: false, speed: 3 },
    fav: [], setlist: [], user: {}, hidden: [], per: {}, filter: "Vše", q: "",
  };
  let S = load();
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(LS) || "{}");
      return { ...defaults, ...d, prefs: { ...defaults.prefs, ...(d.prefs || {}) } };
    } catch { return structuredClone(defaults); }
  }
  function save() { localStorage.setItem(LS, JSON.stringify(S)); }

  /* ---------- data ---------- */
  const norm = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const stripChords = (b) => b.replace(/\[[^\]]*\]/g, "");
  let songs = [], byId = {}, LIB = [], LIBINFO = null;
  /* knihovna písní v IndexedDB (velká data mimo localStorage) */
  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open("zpevnik", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error("blocked"));
    });
  }
  async function idbGet(k) {
    return Promise.race([idbGet0(k), new Promise((r) => setTimeout(() => r(null), 2500))]);
  }
  async function idbGet0(k) {
    try {
      const db = await idb();
      return await new Promise((res) => { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(null); });
    } catch { return null; }
  }
  async function idbSet(k, v) {
    const db = await idb();
    return new Promise((res, rej) => { const t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); });
  }
  function buildSongs() {
    const map = {};
    for (const s of (window.SONGS || []).concat(LIB)) if (!S.hidden.includes(s.id)) map[s.id] = { ...s, builtin: true };
    for (const [id, s] of Object.entries(S.user)) map[id] = { ...s, id, user: true, builtin: !!(map[id] && map[id].builtin) || s.builtin };
    songs = Object.values(map);
    for (const s of songs) {
      s.tags = s.tags || [];
      s._t = norm(s.title); s._a = norm(s.artist);
      const m = /\[([A-H][^\]]*)\]/.exec(s.body);
      s._key = m ? m[1] : "";
    }
    songs.sort((a, b) => coll.compare(a.title, b.title));
    byId = Object.fromEntries(songs.map((s) => [s.id, s]));
  }

  const X = (s) => s._x ?? (s._x = norm(stripChords(s.body)));
  const LINES = (s) => s._lines ?? (s._lines = stripChords(s.body).split("\n"));

  /* ---------- theme ---------- */
  function applyPrefs() {
    document.body.className = S.prefs.theme === "dark" ? "" : S.prefs.theme;
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).getPropertyValue("--bg2").trim() || "#1f2229";
  }

  /* ---------- seznam ---------- */
  let current = [];
  function tagsCount() {
    const c = {};
    for (const s of songs) for (const t of s.tags) c[t] = (c[t] || 0) + 1;
    return c;
  }
  function renderChips() {
    const c = tagsCount();
    const fixed = [["Vše", songs.length], ["★ Oblíbené", S.fav.filter((i) => byId[i]).length],
      ["🍺 Večer", S.setlist.filter((i) => byId[i]).length], ["🎤 Interpreti", Object.keys(artistsCount()).length],
      ["Moje", songs.filter((s) => s.user).length]];
    if (S.filter.startsWith("@")) fixed.splice(1, 0, [S.filter, songs.filter((s) => s.artist === S.filter.slice(1)).length]);
    const tags = Object.keys(c).sort(coll.compare).map((t) => [t, c[t]]);
    $("#chips").innerHTML = [...fixed, ...tags].map(([t, n]) =>
      `<button class="chip ${S.filter === t ? "on" : ""}" data-f="${esc(t)}">${esc(t)}<span class="n">${n}</span></button>`).join("");
  }
  function search(list, q) {
    const toks = norm(q).split(/\s+/).filter(Boolean);
    if (!toks.length) return list.map((s) => ({ s, score: 0 }));
    const out = [];
    for (const s of list) {
      let score = 0, ok = true;
      for (const t of toks) {
        const inT = s._t.includes(t), inA = s._a.includes(t), inX = inT || inA ? X(s).includes(t) : X(s).includes(t);
        if (!inT && !inA && !inX) { ok = false; break; }
        score += (s._t.startsWith(t) ? 100 : inT ? 50 : 0) + (inA ? 30 : 0) + (inX ? 5 : 0);
      }
      if (ok) {
        const phrase = toks.join(" ");
        if (X(s).includes(phrase)) score += 20;
        out.push({ s, score });
      }
    }
    out.sort((a, b) => b.score - a.score || coll.compare(a.s.title, b.s.title));
    return out;
  }
  function snippet(s, q) {
    const toks = norm(q).split(/\s+/).filter(Boolean);
    if (toks.length && !toks.every((t) => s._t.includes(t) || s._a.includes(t))) {
      const ln = LINES(s).find((l) => toks.some((t) => norm(l).includes(t)));
      if (ln) {
        let h = esc(ln.trim());
        const nl = norm(ln.trim());
        const t = toks.find((t) => nl.includes(t));
        const i = nl.indexOf(t);
        if (i >= 0) {
          const raw = ln.trim();
          h = esc(raw.slice(0, i)) + "<mark>" + esc(raw.slice(i, i + t.length)) + "</mark>" + esc(raw.slice(i + t.length));
        }
        return h;
      }
    }
    return esc((LINES(s).find((l) => l.trim() && !/^(\||\s*$)/.test(l)) || "").trim());
  }
  function artistsCount() {
    const c = {};
    for (const s of songs) if (s.artist) c[s.artist] = (c[s.artist] || 0) + 1;
    return c;
  }
  let res = [], shown = 0, listMode = "songs";
  const PAGE = 150;
  function renderList() {
    const f = S.filter, q = $("#q").value;
    if (f === "🎤 Interpreti") return renderArtists(q);
    listMode = "songs";
    let base;
    if (f === "Vše") base = songs;
    else if (f === "★ Oblíbené") base = songs.filter((s) => S.fav.includes(s.id));
    else if (f === "🍺 Večer") base = S.setlist.map((i) => byId[i]).filter(Boolean);
    else if (f === "Moje") base = songs.filter((s) => s.user);
    else if (f.startsWith("@")) base = songs.filter((s) => s.artist === f.slice(1));
    else base = songs.filter((s) => s.tags.includes(f));
    const isSet = f === "🍺 Večer";
    res = q.trim() ? search(base, q) : base.map((s) => ({ s }));
    current = res.map((r) => r.s.id);
    $("#count").textContent = `${res.length} ${plural(res.length, "píseň", "písně", "písní")}` + (q.trim() ? ` pro „${q.trim()}“` : "");
    if (!res.length) {
      if (!songs.length) {
        $("#list").innerHTML = `<div class="empty">Knihovna písní je zatím prázdná.<br><br>Nahraj do tabletu soubor <b>zpevnik-knihovna.json</b> a importuj ho:<br><br><label class="btn primary">📂 Importovat knihovnu<input type="file" accept=".json,application/json" hidden onchange="document.getElementById('fileImport').onchange(event)"></label></div>`;
        return;
      }
      $("#list").innerHTML = `<div class="empty">${isSet ? "Večer je zatím prázdný – v písni klepni na 🍺." : f === "★ Oblíbené" ? "Zatím žádné oblíbené – v písni klepni na ♡." : "Nic nenalezeno."}</div>`;
      return;
    }
    $("#list").innerHTML = "";
    shown = 0; lastLetter = "";
    moreRows();
  }
  let lastLetter = "";
  function moreRows() {
    const f = S.filter, q = $("#q").value, isSet = f === "🍺 Večer";
    let html = "";
    const end = Math.min(res.length, shown + PAGE);
    for (let idx = shown; idx < end; idx++) {
      const s = res[idx].s;
      if (!q.trim() && !isSet) {
        const L = firstLetter(s.title);
        if (L !== lastLetter) { html += `<li class="letter">${L}</li>`; lastLetter = L; }
      }
      const key = s._key ? Chords.transpose(s._key, (S.per[s.id] || {}).tr || 0, S.prefs) : "";
      html += `<li data-id="${esc(s.id)}">
        ${isSet ? `<span class="handle">${idx + 1}.</span>` : ""}
        <div class="main"><div class="t">${esc(s.title)}${s.artist ? `<span class="a">${esc(s.artist)}</span>` : ""}</div>
        <div class="snip">${snippet(s, q)}</div></div>
        <span class="key">${esc(key)}</span>
        <span class="badges">${S.fav.includes(s.id) ? "★" : ""}${s.user ? "✎" : ""}</span>
        ${isSet ? `<button class="tb" data-up="${esc(s.id)}">↑</button><button class="tb" data-rm="${esc(s.id)}">✕</button>` : ""}
      </li>`;
    }
    shown = end;
    const old = $("#list .more");
    if (old) old.remove();
    if (shown < res.length) html += `<li class="more">Načítám další…</li>`;
    $("#list").insertAdjacentHTML("beforeend", html);
    const m = $("#list .more");
    if (m) moreObs.observe(m);
  }
  const moreObs = new IntersectionObserver((ents) => {
    for (const e of ents) if (e.isIntersecting) { moreObs.unobserve(e.target); listMode === "songs" ? moreRows() : null; }
  }, { root: null, rootMargin: "600px" });
  function renderArtists(q) {
    listMode = "artists";
    const c = artistsCount();
    let names = Object.keys(c).sort(coll.compare);
    const nq = norm(q.trim());
    if (nq) names = names.filter((n) => norm(n).includes(nq));
    current = [];
    $("#count").textContent = `${names.length} interpretů`;
    let html = "", last = "";
    for (const n of names) {
      const L = firstLetter(n);
      if (L !== last && !nq) { html += `<li class="letter">${L}</li>`; last = L; }
      html += `<li data-artist="${esc(n)}"><div class="main"><div class="t">${esc(n)}</div></div><span class="key">${c[n]}</span></li>`;
    }
    $("#list").innerHTML = html || `<div class="empty">Nic nenalezeno.</div>`;
  }
  function firstLetter(t) {
    const c = t.trim().charAt(0).toUpperCase();
    if (/[0-9]/.test(c)) return "#";
    if (t.toUpperCase().startsWith("CH")) return "Ch";
    return c;
  }

  /* ---------- render písně ---------- */
  const LABEL_RE = /^\s*((?:R|Ref|Refrén|Rf)\s*\d?\s*[.:]+|Refrén\s*\d?:?|Sloka\s*\d+\s*:|\d+\s*\.|Rec\s*:|Bridge\s*:|Mezihra\s*:|Předehra\s*:|Dohra\s*:|\[:)\s*/i;
  const REP_RE = /^\s*(?:\d+x\s*)?(R|Ref|Refrén)\s*\d?\s*[.:…]*\s*(\.{2,}|…+)?\s*(\d+x)?\s*$/i;

  function renderBody(body, tr, prefs) {
    const out = [];
    let chorus = false;
    const lines = body.split("\n");
    for (let li = 0; li < lines.length; li++) {
      let raw = lines[li];
      if (!raw.trim()) { out.push(`<div class="blank"></div>`); chorus = false; continue; }
      const nextBlank = li + 1 >= lines.length || !lines[li + 1].trim();
      if (REP_RE.test(raw) && !/\[/.test(raw)) {
        const hasDots = /[.…]{1,}\s*(\d+x)?\s*$/.test(raw.replace(/^\s*R\.:/, "R:")) && !/^\s*R\.:?\s*$/.test(raw);
        if (nextBlank || hasDots || !/:\s*$/.test(raw)) {
          out.push(`<div class="ln rep">↻ ${esc(raw.trim().replace(/^R\b\.?:?/, "Refrén").replace(/^Ref\b\.?:?/, "Refrén"))}</div>`);
          continue;
        }
        chorus = true;
        out.push(`<div class="ln chorus"><span class="label">${esc(raw.trim())}</span></div>`);
        continue;
      }
      let label = "";
      const plain = raw.replace(/\[[^\]]*\]/g, "");
      const lm = LABEL_RE.exec(plain);
      if (lm && !/^\s*\[:/.test(plain)) {
        const lab = lm[1];
        if (/^(R|Ref|Rf|Refrén)/i.test(lab)) chorus = true;
        else if (/^(\d|Sloka)/i.test(lab)) chorus = false;
        // vyjmout label z raw (respektuje akordy uvnitř)
        let need = lm[0].length, i = 0, cut = "";
        while (i < raw.length && need > 0) {
          if (raw[i] === "[") { const j = raw.indexOf("]", i); cut += raw.slice(i, j + 1); i = j + 1; continue; }
          i++; need--;
        }
        label = lab.trim();
        raw = cut + raw.slice(i);
      }
      const parts = raw.split(/\[([^\]]*)\]/);
      const segs = [];
      if (parts[0]) segs.push({ c: "", x: parts[0] });
      for (let k = 1; k < parts.length; k += 2) segs.push({ c: parts[k], x: parts[k + 1] || "" });
      const hasCh = segs.some((s) => s.c);
      const textOnly = segs.map((s) => s.x).join("");
      const cls = ["ln"];
      if (chorus) cls.push("chorus");
      if (!hasCh) {
        out.push(`<div class="${cls.join(" ")}">${label ? `<span class="label">${esc(label)}&nbsp;</span>` : ""}<span class="x">${esc(textOnly)}</span></div>`);
        continue;
      }
      const chOnly = !textOnly.replace(/[|\s:.…-]/g, "");
      cls.push("hasch");
      if (chOnly) {
        // řádek jen s akordy (předehra, takty) – vše v jedné řadě
        let h2 = label ? `<span class="label">${esc(label)}&nbsp;</span>` : "";
        for (const s of segs) {
          const c = s.c ? Chords.transpose(s.c, tr, prefs) : "";
          if (c) h2 += `<span class="cc" data-ch="${esc(c)}">${esc(c)}</span>`;
          const x = s.x.trim();
          if (x) h2 += `<span class="bar">${esc(x)}</span>`;
        }
        out.push(`<div class="ln chonly">${h2}</div>`);
        continue;
      }
      let h = label ? `<span class="seg"><span class="c"></span><span class="x label">${esc(label)}&nbsp;</span></span>` : "";
      for (const s of segs) {
        const auto = s.c && s.c.startsWith("~");
        const c = s.c ? Chords.transpose(auto ? s.c.slice(1) : s.c, tr, prefs) : "";
        if (chOnly) {
          h += `<span class="seg"><span class="c" data-ch="${esc(c)}">${esc(c)}</span><span class="x bar">${esc(s.x.replace(/\s+/g, " "))}</span></span>`;
          continue;
        }
        // rozdělit na slova kvůli zalamování
        const words = s.x.match(/\S+\s*|\s+/g) || [""];
        words.forEach((w, wi) => {
          const cc = wi === 0 ? c : "";
          h += `<span class="seg"><span class="c${cc && auto ? " auto" : ""}"${cc ? ` data-ch="${esc(cc)}"` : ""}>${esc(cc)}</span><span class="x">${esc(w) || (cc ? "&nbsp;" : "")}</span></span>`;
        });
      }
      out.push(`<div class="${cls.join(" ")}">${h}</div>`);
    }
    return out.join("");
  }

  function usedChords(body, tr) {
    const seen = new Set(), out = [];
    for (const m of body.matchAll(/\[([^\]]+)\]/g)) {
      let c = m[1].replace(/[()]/g, "");
      if (!Chords.parse(c)) continue;
      c = Chords.transpose(c, tr, S.prefs);
      if (!seen.has(c)) { seen.add(c); out.push(c); }
    }
    return out;
  }

  /* ---------- zobrazení písně ---------- */
  let cur = null;
  function per(id) { return (S.per[id] = S.per[id] || {}); }
  function openSong(id) {
    const s = byId[id];
    if (!s) { go(""); return; }
    cur = s;
    show("songView");
    $("#sTitle").textContent = s.title;
    $("#sArtist").textContent = s.artist || "";
    $("#songScroll").scrollTop = 0;
    stopScroll();
    drawSong();
    wake(true);
  }
  function drawSong() {
    const s = cur, p = per(s.id);
    const baseCapo = s.capo || 0;
    const capo = p.capo ?? baseCapo;
    const tr = (p.tr || 0) - (capo - baseCapo);
    const fs = p.fs || S.prefs.font;
    $("#sBody").style.setProperty("--fs", fs + "px");
    $("#sBody").classList.toggle("cols2", !!S.prefs.cols);
    $("#sBody").classList.toggle("hidech", !!S.prefs.hide);
    const body = S.prefs.autofill !== false && typeof AutoFill !== "undefined" ? AutoFill.fill(s.body) : s.body;
    $("#sBody").innerHTML = renderBody(body, tr, S.prefs);
    $("#trVal").textContent = (p.tr > 0 ? "+" : "") + (p.tr || 0);
    $("#capoVal").textContent = capo;
    $("#spVal").textContent = S.prefs.speed;
    $("#btnFav").textContent = S.fav.includes(s.id) ? "♥" : "♡";
    $("#btnFav").classList.toggle("on", S.fav.includes(s.id));
    $("#btnSet").classList.toggle("on", S.setlist.includes(s.id));
    $("#btnCols").classList.toggle("on", !!S.prefs.cols);
    $("#btnHide").classList.toggle("on", !!S.prefs.hide);
    $("#btnDiag").classList.toggle("on", !!S.prefs.diag);
    $("#btnAuto").classList.toggle("on", S.prefs.autofill !== false);
    const meta = [];
    if (s._key) {
      const shape = Chords.transpose(s._key, tr, S.prefs);
      const sound = Chords.transpose(s._key, tr + capo, S.prefs);
      meta.push(`Tónina: <b>${esc(shape)}</b>` + (capo ? ` · Kapo <b>${capo}</b> (zní ${esc(sound)})` : ""));
    } else if (capo) meta.push(`Kapo <b>${capo}</b>`);
    if (s.tags.length) meta.push(esc(s.tags.join(" · ")));
    $("#sMeta").innerHTML = meta.join("<span>·</span>");
    $("#sSource").innerHTML = (s.source ? `Zdroj: ${esc(s.source)}` : "") + (s.url ? ` · <a href="${esc(s.url)}" target="_blank" rel="noopener">originál</a>` : "");
    const db = $("#diagBar");
    db.classList.toggle("show", !!S.prefs.diag);
    if (S.prefs.diag) {
      db.innerHTML = usedChords(s.body, tr).map((c) => `<div class="dcell" data-ch="${esc(c)}"><div class="dn">${esc(c)}</div>${Chords.svg(c, 0.9)}</div>`).join("");
    }
  }

  /* auto-scroll */
  let scrollRaf = null, lastT = 0, acc = 0;
  function stepScroll(t) {
    const el = $("#songScroll");
    if (lastT) {
      acc += ((t - lastT) / 1000) * (S.prefs.speed * 7);
      if (acc >= 1) { el.scrollTop += Math.floor(acc); acc -= Math.floor(acc); }
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) { stopScroll(); return; }
    }
    lastT = t;
    scrollRaf = requestAnimationFrame(stepScroll);
  }
  function startScroll() { lastT = 0; acc = 0; scrollRaf = requestAnimationFrame(stepScroll); $("#btnScroll").textContent = "❚❚"; $("#btnScroll").classList.add("on"); }
  function stopScroll() { if (scrollRaf) cancelAnimationFrame(scrollRaf); scrollRaf = null; $("#btnScroll").textContent = "▶"; $("#btnScroll").classList.remove("on"); }

  /* wake lock */
  let wl = null;
  async function wake(on) {
    try {
      if (on && S.prefs.wake && "wakeLock" in navigator && !wl) {
        wl = await navigator.wakeLock.request("screen");
        wl.addEventListener("release", () => (wl = null));
      } else if (!on && wl) { await wl.release(); wl = null; }
    } catch { /* nepodporováno */ }
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && cur && $("#songView").classList.contains("active")) wake(true); });

  /* diagram popup */
  function popChord(ch, el) {
    const pop = $("#chordPop");
    pop.innerHTML = `<div class="dn">${esc(ch)}</div>${Chords.svg(ch, 1.6)}`;
    pop.hidden = false;
    const r = el.getBoundingClientRect();
    const w = pop.offsetWidth, h = pop.offsetHeight;
    let x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8);
    let y = r.top - h - 8;
    if (y < 8) y = r.bottom + 8;
    pop.style.left = x + "px"; pop.style.top = y + "px";
  }
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#chordPop") && !e.target.closest("[data-ch]")) $("#chordPop").hidden = true; });

  /* ---------- editor ---------- */
  let editing = null;
  function openEditor(id) {
    show("editView");
    const s = id && id !== "new" ? byId[id] : null;
    editing = s ? s.id : null;
    $("#edHead").textContent = s ? "Upravit píseň" : "Nová píseň";
    $("#edTitle").value = s ? s.title : "";
    $("#edArtist").value = s ? s.artist || "" : "";
    $("#edTags").value = s ? s.tags.join(", ") : "";
    $("#edCapo").value = s && s.capo ? s.capo : "";
    $("#edBody").value = s ? s.body : "";
    $("#edDelete").style.display = s ? "" : "none";
    $("#edDelete").textContent = s && s.user && s.builtin ? "Vrátit původní" : s && s.builtin ? "Skrýt" : "Smazat";
    preview();
  }
  function preview() {
    const body = Converter.convert($("#edBody").value);
    $("#edPreview").innerHTML = renderBody(body, 0, S.prefs);
    if (!$("#edTitle").value.trim()) {
      const first = $("#edBody").value.split("\n").find((l) => l.trim() && !Converter.isChordLine(l));
    }
  }
  function saveEditor() {
    const title = $("#edTitle").value.trim();
    if (!title) { toast("Vyplň název"); return; }
    const id = editing || "u-" + Date.now().toString(36);
    const orig = editing ? byId[editing] : null;
    S.user[id] = {
      title, artist: $("#edArtist").value.trim(),
      tags: $("#edTags").value.split(",").map((t) => t.trim()).filter(Boolean),
      capo: parseInt($("#edCapo").value) || null,
      body: Converter.convert($("#edBody").value),
      source: orig ? orig.source : "Vlastní",
      builtin: orig ? !!orig.builtin : false,
    };
    if (!S.user[id].tags.length) S.user[id].tags = ["Moje"];
    save(); buildSongs(); renderChips();
    toast("Uloženo");
    go("#s/" + encodeURIComponent(id), true);
  }
  function deleteEditor() {
    const s = byId[editing];
    if (!s) return;
    const msg = s.user && s.builtin ? "Vrátit původní verzi?" : s.builtin ? "Skrýt píseň ze seznamu?" : "Opravdu smazat?";
    if (!confirm(msg)) return;
    if (s.user) delete S.user[s.id];
    else if (s.builtin) S.hidden.push(s.id);
    save(); buildSongs(); renderChips();
    go("", true);
  }

  /* ---------- import / export ---------- */
  function exportData() {
    const data = { app: "zpevnik", version: 1, date: new Date().toISOString(), user: S.user, fav: S.fav, setlist: S.setlist, hidden: S.hidden, per: S.per, prefs: S.prefs };
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `zpevnik-zaloha-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function parseChordPro(txt, fname) {
    const meta = {};
    const body = txt.split(/\r?\n/).filter((l) => {
      const m = /^\s*\{\s*(\w+)\s*[:\s]\s*(.*?)\s*\}\s*$/.exec(l);
      if (m) { meta[m[1].toLowerCase()] = m[2]; return false; }
      return !/^\s*\{.*\}\s*$/.test(l);
    }).join("\n");
    return {
      title: meta.title || meta.t || fname.replace(/\.[^.]+$/, ""), artist: meta.artist || meta.subtitle || meta.st || "",
      capo: parseInt(meta.capo) || null, tags: ["Moje"], body: Converter.convert(body), source: "Import",
    };
  }
  async function importFiles(files) {
    let n = 0;
    for (const f of files) {
      const txt = await f.text();
      if (/\.json$/i.test(f.name)) {
        try {
          const d = JSON.parse(txt);
          if (d && d.app === "zpevnik-knihovna" && Array.isArray(d.songs)) {
            LIB = d.songs; LIBINFO = { date: d.date, count: d.songs.length };
            await idbSet("library", LIB); await idbSet("libinfo", LIBINFO);
            try { await navigator.storage?.persist?.(); } catch {}
            n += d.songs.length;
            continue;
          }
          if (Array.isArray(d)) { for (const s of d) { S.user["u-" + Math.random().toString(36).slice(2, 9)] = { tags: ["Moje"], ...s }; n++; } }
          else {
            Object.assign(S.user, d.user || {}); n += Object.keys(d.user || {}).length;
            S.fav = [...new Set([...S.fav, ...(d.fav || [])])];
            S.setlist = [...new Set([...S.setlist, ...(d.setlist || [])])];
            S.hidden = [...new Set([...S.hidden, ...(d.hidden || [])])];
            Object.assign(S.per, d.per || {});
          }
        } catch { toast("Chybný soubor " + f.name); }
      } else {
        S.user["u-" + Math.random().toString(36).slice(2, 9)] = parseChordPro(txt, f.name); n++;
      }
    }
    save(); buildSongs(); renderChips(); renderList();
    toast(`Importováno: ${n}`);
  }

  /* ---------- router ---------- */
  function show(v) { document.querySelectorAll(".view").forEach((e) => e.classList.toggle("active", e.id === v)); }
  function go(h, replace) { if (replace) location.replace(h || "#"); else location.hash = h; }
  function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    $("#chordPop").hidden = true;
    $("#playPop").hidden = true;
    if (h.startsWith("s/")) openSong(h.slice(2));
    else if (h.startsWith("e/")) openEditor(h.slice(2));
    else { show("listView"); stopScroll(); wake(false); renderChips(); renderList(); }
  }
  window.addEventListener("hashchange", route);

  /* ---------- události ---------- */
  let qTimer;
  $("#q").addEventListener("input", () => { clearTimeout(qTimer); qTimer = setTimeout(() => { S.q = $("#q").value; save(); renderList(); $("#list").scrollTop = 0; }, 120); });
  $("#qClear").onclick = () => { $("#q").value = ""; S.q = ""; save(); renderList(); $("#q").focus(); };
  $("#chips").onclick = (e) => { const b = e.target.closest(".chip"); if (!b) return; S.filter = b.dataset.f; save(); renderChips(); renderList(); $("#list").scrollTop = 0; };
  $("#list").onclick = (e) => {
    const up = e.target.closest("[data-up]"), rm = e.target.closest("[data-rm]");
    if (up) { const i = S.setlist.indexOf(up.dataset.up); if (i > 0) { S.setlist.splice(i - 1, 0, S.setlist.splice(i, 1)[0]); save(); renderList(); } return; }
    if (rm) { S.setlist = S.setlist.filter((x) => x !== rm.dataset.rm); save(); renderChips(); renderList(); return; }
    const ar = e.target.closest("li[data-artist]");
    if (ar) { S.filter = "@" + ar.dataset.artist; $("#q").value = ""; S.q = ""; save(); renderChips(); renderList(); $("#list").scrollTop = 0; return; }
    const li = e.target.closest("li[data-id]");
    if (li) go("#s/" + encodeURIComponent(li.dataset.id));
  };
  $("#btnRandom").onclick = () => { const pool = current.length ? current : songs.map((s) => s.id); go("#s/" + encodeURIComponent(pool[Math.floor(Math.random() * pool.length)])); };
  $("#btnAdd").onclick = () => go("#e/new");
  $("#btnBack").onclick = () => (history.length > 1 ? history.back() : go(""));
  /* přehrání na YouTube Music / YouTube */
  function playQuery(s) {
    const t = s.title.replace(/\(.*?\)/g, "").replace(/\s+/g, " ").trim();
    return (s.artist ? s.artist + " " : "") + t;
  }
  function openPlay(kind) {
    const q = playQuery(cur);
    if (!navigator.onLine) { toast("Pro přehrání je potřeba internet"); return; }
    const host = kind === "ytm" ? "music.youtube.com" : "www.youtube.com";
    const path = kind === "ytm" ? "/search?q=" : "/results?search_query=";
    const web = `https://${host}${path}${encodeURIComponent(q)}`;
    const pkg = kind === "ytm" ? "com.google.android.apps.youtube.music" : "com.google.android.youtube";
    if (/Android/i.test(navigator.userAgent)) {
      location.href = `intent://${host}${path}${encodeURIComponent(q)}#Intent;scheme=https;package=${pkg};S.browser_fallback_url=${encodeURIComponent(web)};end`;
    } else window.open(web, "_blank", "noopener");
    $("#playPop").hidden = true;
  }
  $("#btnPlay").onclick = (e) => {
    e.stopPropagation();
    const pp = $("#playPop");
    $("#playQ").textContent = "Hledat: " + playQuery(cur);
    pp.hidden = !pp.hidden;
  };
  $("#playPop").onclick = (e) => { const b = e.target.closest("[data-play]"); if (b) openPlay(b.dataset.play); };
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#playPop") && !e.target.closest("#btnPlay")) $("#playPop").hidden = true; });
  $("#btnEdit").onclick = () => go("#e/" + encodeURIComponent(cur.id));
  $("#btnFav").onclick = () => { S.fav = S.fav.includes(cur.id) ? S.fav.filter((x) => x !== cur.id) : [...S.fav, cur.id]; save(); drawSong(); };
  $("#btnSet").onclick = () => {
    const inSet = S.setlist.includes(cur.id);
    S.setlist = inSet ? S.setlist.filter((x) => x !== cur.id) : [...S.setlist, cur.id];
    save(); drawSong(); toast(inSet ? "Odebráno z večera" : "Přidáno do večera 🍺");
  };
  document.querySelector(".toolbar").onclick = (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const p = per(cur.id), a = b.dataset.act;
    const baseCapo = cur.capo || 0;
    if (a === "tr+") { p.tr = (p.tr || 0) + 1; if (p.tr > 11) p.tr = 0; }
    if (a === "tr-") { p.tr = (p.tr || 0) - 1; if (p.tr < -11) p.tr = 0; }
    if (a === "capo+") p.capo = Math.min(12, (p.capo ?? baseCapo) + 1);
    if (a === "capo-") p.capo = Math.max(0, (p.capo ?? baseCapo) - 1);
    if (a === "fs+") p.fs = Math.min(48, (p.fs || S.prefs.font) + 2);
    if (a === "fs-") p.fs = Math.max(12, (p.fs || S.prefs.font) - 2);
    if (a === "sp+") S.prefs.speed = Math.min(15, S.prefs.speed + 1);
    if (a === "sp-") S.prefs.speed = Math.max(1, S.prefs.speed - 1);
    if (a === "cols") S.prefs.cols = !S.prefs.cols;
    if (a === "chordsOnly") S.prefs.hide = !S.prefs.hide;
    if (a === "diag") S.prefs.diag = !S.prefs.diag;
    if (a === "auto") { S.prefs.autofill = S.prefs.autofill === false; toast(S.prefs.autofill ? "Akordy doplněny do dalších slok" : "Jen původní akordy"); }
    if (a === "scroll") { scrollRaf ? stopScroll() : startScroll(); return; }
    save();
    const st = $("#songScroll").scrollTop;
    drawSong();
    $("#songScroll").scrollTop = st;
  };
  $("#songView").addEventListener("click", (e) => {
    const c = e.target.closest("[data-ch]");
    if (c && c.dataset.ch) popChord(c.dataset.ch, c);
  });
  function neighbour(d) {
    const list = current.length ? current : songs.map((s) => s.id);
    let i = list.indexOf(cur.id);
    if (i < 0) i = 0;
    const n = list[(i + d + list.length) % list.length];
    go("#s/" + encodeURIComponent(n), true);
  }
  $("#prevSong").onclick = () => neighbour(-1);
  $("#nextSong").onclick = () => neighbour(1);
  let tx = 0, ty = 0;
  $("#songScroll").addEventListener("touchstart", (e) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  $("#songScroll").addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) > 140 && Math.abs(dy) < 50) neighbour(dx < 0 ? 1 : -1);
  }, { passive: true });

  $("#edBody").addEventListener("input", preview);
  $("#edCancel").onclick = () => history.back();
  $("#edSave").onclick = saveEditor;
  $("#edDelete").onclick = deleteEditor;

  /* nastavení */
  $("#btnSettings").onclick = () => {
    $("#setTheme").value = S.prefs.theme; $("#setNotation").value = S.prefs.notation; $("#setMinor").value = S.prefs.minor;
    $("#setFont").value = S.prefs.font; $("#setWake").checked = S.prefs.wake; $("#setDiag").checked = S.prefs.diag;
    $("#about").textContent = `${songs.length} písní · knihovna: ${(window.SONGS || []).length + LIB.length}${LIBINFO && LIBINFO.date ? ` (${new Date(LIBINFO.date).toLocaleDateString("cs")})` : ""} · vlastní: ${Object.keys(S.user).length}. Data jsou uložena jen v tomto zařízení – občas si udělej zálohu.`;
    $("#settings").showModal();
  };
  $("#setTheme").onchange = (e) => { S.prefs.theme = e.target.value; save(); applyPrefs(); };
  $("#setNotation").onchange = (e) => { S.prefs.notation = e.target.value; save(); renderList(); };
  $("#setMinor").onchange = (e) => { S.prefs.minor = e.target.value; save(); renderList(); };
  $("#setFont").oninput = (e) => { S.prefs.font = +e.target.value; save(); };
  $("#setWake").onchange = (e) => { S.prefs.wake = e.target.checked; save(); };
  $("#setDiag").onchange = (e) => { S.prefs.diag = e.target.checked; save(); };
  $("#btnExport").onclick = exportData;
  $("#fileImport").onchange = (e) => { importFiles([...e.target.files]); e.target.value = ""; };
  $("#btnClearSet").onclick = () => { if (confirm("Vyprázdnit večer?")) { S.setlist = []; save(); renderChips(); renderList(); } };

  /* ---------- util ---------- */
  function esc(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  function plural(n, a, b, c) { return n === 1 ? a : n >= 2 && n <= 4 ? b : c; }
  let tt;
  function toast(m) { const t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => (t.hidden = true), 1800); }

  /* ---------- start ---------- */
  applyPrefs();
  $("#q").value = S.q || "";
  (async () => {
    LIB = (await idbGet("library")) || [];
    LIBINFO = await idbGet("libinfo");
    buildSongs();
    route();
  })();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
