// Q9 Trợ lý nhập hàng: chạy trong tab Zalo Web (chat.zalo.me). CHỈ ĐỌC tin, không gửi, không thả tim, không bấm "Kích hoạt".
// Đọc tin mới trong 3 nhóm An Tín Gia → gửi về web (tab app.html Admin) để Trợ lý web nhập hàng.
// Khi anh không dùng Zalo (≥ 90 giây không bấm/gõ), tiện ích tự mở lần lượt 3 nhóm để đọc tin mới.
(() => {
  if (window.__q9z) return; window.__q9z = 1;
  const GROUPS = ["Cho Thuê An Tín Gia", "Trực tiếp chủ chuyên viên An Tín Gia", "Liên kết An Tín Gia"];
  const DONE_MS = 90e3, IDLE_MS = 90e3, ROTATE_MS = 3 * 60e3, SCAN_MS = 20e3;
  const S = { on: false, since: 0, sent: [], n: 0, lastScan: 0, msg: "", gi: 0, lastRotate: 0 };
  let lastAct = Date.now();
  ["mousedown", "keydown", "wheel", "touchstart"].forEach(t => addEventListener(t, e => { if (e.isTrusted && !e.target.closest?.("#q9z")) lastAct = Date.now(); }, true));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const save = () => chrome.storage.local.set({ q9z: { on: S.on, since: S.since, sent: S.sent.slice(-3000), n: S.n } });

  // ---- bảng nhỏ góc trái dưới ----
  const box = document.createElement("div"); box.id = "q9z";
  box.style.cssText = "position:fixed;left:72px;bottom:10px;z-index:99999;background:#10161c;color:#eee;font:13px system-ui;padding:8px 10px;border-radius:10px;box-shadow:0 4px 16px #0006;max-width:280px;display:grid;gap:4px";
  box.innerHTML = `<div style="display:flex;gap:8px;align-items:center"><b>🤖 Nhập hàng</b><button id="q9zBtn" style="margin-left:auto;border:0;border-radius:8px;padding:4px 10px;font-weight:700;cursor:pointer"></button><span id="q9zMin" style="cursor:pointer;opacity:.6">–</span></div><div id="q9zSt" style="opacity:.85;font-size:12px"></div><a id="q9zBack" style="font-size:12px;color:#8ecbff;cursor:pointer">↺ Đọc lại tin cũ…</a>`;
  const paint = () => {
    const b = box.querySelector("#q9zBtn"); b.textContent = S.on ? "ĐANG BẬT" : "ĐANG TẮT"; b.style.background = S.on ? "#3ecf8e" : "#666"; b.style.color = S.on ? "#06231a" : "#fff";
    box.querySelector("#q9zSt").textContent = (S.on ? `Đã chuyển ${S.n} bài về web` + (S.lastScan ? ` · quét lúc ${new Date(S.lastScan).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}` : "") : "Bấm để bật: tiện ích đọc tin mới 3 nhóm An Tín Gia, chuyển về web") + (S.msg ? "\n" + S.msg : "");
    box.querySelector("#q9zSt").style.whiteSpace = "pre-line";
  };
  box.querySelector("#q9zBtn").onclick = () => { S.on = !S.on; if (S.on && !S.since) S.since = Date.now() - 2 * 3600e3; S.msg = ""; save(); paint(); if (S.on) tick(); };
  box.querySelector("#q9zBack").onclick = () => {
    const h = prompt("Đọc lại tin 3 nhóm từ bao nhiêu giờ trước? (vd 12 = 12 tiếng trước, 24 = 1 ngày). Tin đã nhập rồi web tự bỏ qua.", "12");
    const n = parseFloat(String(h || "").replace(",", ".")); if (!(n > 0 && n <= 72)) return;
    S.since = Date.now() - n * 3600e3; S.sent = []; S.lastRotate = 0; S.msg = "↺ Đọc lại " + n + " tiếng, để yên Zalo vài phút"; save(); paint(); lastAct = 0; tick(); };
  box.querySelector("#q9zMin").onclick = () => { const st = box.querySelector("#q9zSt"); st.hidden = !st.hidden; };

  // ---- đọc tin trong nhóm đang mở ----
  const key = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]/g, "");
  const curGroup = () => { const t = key((document.querySelector(".threadChat__title")?.innerText || "").split("\n")[0]); return GROUPS.find(g => key(g) === t) || ""; };
  const JUNK = /^(\/-\w+|:>|:o|:-\(\(|:-h|\d{1,2}|\d{1,2}:\d{2}|Đã nhận|Đã gửi|Đã xem|Trả lời|Chia sẻ)$/;
  const clean = s => String(s || "").split("\n").map(x => x.trim()).filter(x => x && !JUNK.test(x)).join("\n");
  function shot(img) {
    try {
      if (!img.complete || img.naturalWidth < 160) return null;
      const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.82);
    } catch { return null; }
  }
  function readMsgs() {
    const out = []; let who = "";
    for (const m of document.querySelectorAll("#chatViewContainer .chat-message[id^='bb_msg_id_']")) {
      const id = m.id.replace("bb_msg_id_", ""), ts = +id.split("_")[0];
      const sn = m.closest(".chat-item")?.querySelector(".message-sender-name-content-wrapper")?.innerText?.trim();
      if (sn) who = sn;
      const q = m.querySelector("[class*='quote']");
      const quote = q ? clean(q.innerText) : "";
      let text = clean([...m.querySelectorAll(".text-message__container, [data-component='message-text-content']")].map(e => e.innerText).filter((v, i, a) => a.indexOf(v) === i).join("\n"));
      if (quote && text.startsWith(quote)) text = text.slice(quote.length).trim();
      const imgs = [...m.querySelectorAll("img")].filter(i => /^blob:|zdn\.vn|zadn\.vn/.test(i.src) && !/res-zalo|ava|avatar|emoji|sticker/.test(i.src + " " + i.className));
      const hasPh = !!m.querySelector("[data-id*='Photo'], [data-id*='Image'], .album, .card--group-photo");
      out.push({ id, ts, who, text, quote, imgs, hasPh, el: m });
    }
    return out;
  }
  function posts(grp) {
    const L = readMsgs(), P = [];
    for (const m of L) {
      if (!m.ts || m.ts < S.since) continue;
      const p = P[P.length - 1];
      if (p && p.sender === m.who && m.ts - p.last < 3 * 60e3 && !(m.text && p.hasText && m.imgs.length === 0 && /mã căn|ma can|bán|thuê|giá/i.test(m.text) && /mã căn|ma can/i.test(p.text))) {
        p.ids.push(m.id); p.last = m.ts; if (m.text) { p.text += (p.text ? "\n" : "") + (m.quote ? "↪ " + m.quote.replace(/\n/g, " ") + "\n" : "") + m.text; p.hasText = true; } p.imgs.push(...m.imgs); if (m.hasPh) p.ph.push(m.el);
      } else P.push({ ph: m.hasPh ? [m.el] : [],  ext: m.id, ids: [m.id], grp, sender: m.who, at: new Date(m.ts).toISOString(), last: m.ts, text: (m.quote ? "↪ " + m.quote.replace(/\n/g, " ") + "\n" : "") + m.text, hasText: !!m.text, imgs: [...m.imgs] });
    }
    const sent = new Set(S.sent);
    return P.filter(p => Date.now() - p.last > DONE_MS && !sent.has(p.ext) && (p.text.trim() || p.imgs.length));
  }
  async function scan() {
    const grp = curGroup(); if (!grp) return 0;
    let P = posts(grp); if (!P.length) return 0;
    // Ảnh chỉ hiện khi tin nằm trong khung nhìn: lúc anh không dùng Zalo thì cuộn tới từng bài có ảnh cho ảnh tải
    const idle = Date.now() - lastAct > IDLE_MS;
    const needPh = P.filter(p => p.ph.length && p.imgs.filter(i => i.complete && i.naturalWidth >= 160).length < p.ph.length);
    if (needPh.length && idle) { for (const p of needPh) for (const el of p.ph) { el.scrollIntoView({ block: "center" }); await sleep(1300); }
      const again = new Map(posts(grp).map(p => [p.ext, p])); P = P.map(p => again.get(p.ext) || p);
      const sc = document.querySelector("#chatViewContainer .message-view__scroll"); if (sc) sc.scrollTop = sc.scrollHeight; }
    P = P.filter(p => !(p.ph.length && !p.imgs.some(i => i.complete && i.naturalWidth >= 160)) || Date.now() - p.last > 30 * 60e3);
    if (!P.length) return 0;
    const out = P.slice(0, 8).map(p => ({ ext: p.ext, grp: p.grp, sender: p.sender, at: p.at, text: p.text.slice(0, 6000), photos: p.imgs.slice(0, 20).map(shot).filter(Boolean) }));
    const r = await chrome.runtime.sendMessage({ type: "posts", posts: out }).catch(e => ({ ok: false, why: String(e.message || e) }));
    if (r?.ok) { S.sent.push(...(r.ids || [])); S.n += (r.ids || []).length; S.msg = ""; save(); return r.ids.length; }
    S.msg = "⚠ " + (r?.why || "Chưa gửi được về web"); return 0;
  }
  // ---- mở lần lượt 3 nhóm khi anh không dùng Zalo ----
  async function openGroup(name) {
    const inp = document.querySelector("#contact-search-input"); if (!inp) return false;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    inp.focus(); set.call(inp, name); inp.dispatchEvent(new Event("input", { bubbles: true }));
    let el = null; for (let i = 0; i < 10 && !el; i++) { await sleep(400); el = [...document.querySelectorAll(".conv-item[id^='group-item-']")].find(e => key(e.querySelector(".conv-item-title__name")?.innerText) === key(name)); }
    if (el) ["mousedown", "mouseup", "click"].forEach(t => el.dispatchEvent(new MouseEvent(t, { bubbles: true })));
    await sleep(600);
    const close = [...document.querySelectorAll("div,button,span")].find(e => e.children.length === 0 && key(e.innerText) === "dong"); close?.click();
    inp.blur();
    for (let i = 0; i < 12; i++) { await sleep(500); if (curGroup() === name) break; }
    await sleep(2500);   // chờ tin + ảnh hiện
    if (curGroup() !== name) return false;
    await loadBack();
    return true;
  }
  // Cuộn ngược lên cho Zalo tải tin cũ tới mốc "since" (tin bị bỏ lỡ lúc máy tắt / lúc anh dùng Zalo)
  async function loadBack() {
    let same = 0, prev = "";
    for (let i = 0; i < 40 && same < 3; i++) {
      const L = document.querySelectorAll("#chatViewContainer .chat-message[id^='bb_msg_id_']"); if (!L.length) break;
      const first = L[0], ts = +first.id.replace("bb_msg_id_", "").split("_")[0];
      if (ts && ts < S.since) break;
      if (first.id === prev) same++; else { same = 0; prev = first.id; }
      first.scrollIntoView({ block: "start" }); await sleep(1500);
    }
  }
  let running = false;
  async function tick() {
    if (!S.on || running) return; running = true;
    S.since = Math.max(S.since || 0, Date.now() - 36 * 3600e3);   // chỉ đọc ngược tối đa 36 tiếng
    try {
      await scan(); S.lastScan = Date.now();
      // Nhường Zalo: lịch Claude (chăm khách/chủ, khai thác) đặt localStorage q9zPause = giờ hết nhường; ô soạn tin đang có chữ cũng không chuyển nhóm
      const pause = +(localStorage.getItem("q9zPause") || 0) > Date.now();
      const draft = [...document.querySelectorAll("#richInput, [contenteditable='true']")].some(e => (e.innerText || "").trim());
      S.msg = pause ? "⏸ Đang nhường Zalo cho lịch chăm khách" : S.msg.startsWith("⏸") ? "" : S.msg;
      if (!pause && !draft && Date.now() - lastAct > IDLE_MS && Date.now() - S.lastRotate > ROTATE_MS / GROUPS.length) {
        S.lastRotate = Date.now(); S.gi = (S.gi + 1) % GROUPS.length;
        if (curGroup() !== GROUPS[S.gi]) { if (await openGroup(GROUPS[S.gi])) await scan(); }
      }
    } catch (e) { S.msg = "⚠ " + String(e.message || e).slice(0, 120); }
    running = false; paint();
  }
  chrome.storage.local.get("q9z", ({ q9z }) => { Object.assign(S, q9z || {}); document.body.appendChild(box); paint(); setInterval(tick, SCAN_MS); setTimeout(tick, 4000); });
})();
