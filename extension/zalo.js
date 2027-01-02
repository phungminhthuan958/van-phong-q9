// Q9 Trợ lý nhập hàng: chạy trong tab Zalo Web (chat.zalo.me). Nhóm An Tín Gia: CHỈ ĐỌC. Tin riêng: trợ lý trả lời tin về căn hộ (anh dặn 17/12). Không bấm "Kích hoạt".
// Đọc tin mới trong 3 nhóm An Tín Gia → gửi về web (tab app.html Admin) để Trợ lý web nhập hàng.
// Khi anh không dùng Zalo (≥ 90 giây không bấm/gõ), tiện ích tự mở lần lượt 3 nhóm để đọc tin mới.
(() => {
  if (window.__q9z) return; window.__q9z = 1;
  const GROUPS = ["Cho Thuê An Tín Gia", "Trực tiếp chủ chuyên viên An Tín Gia", "Liên kết An Tín Gia", "MTGroup TTM Cty"];   // 1.8.0: + nhóm MTGroup để khai thác chủ
  const DONE_MS = 90e3, CHO_CHU = 12 * 60e3, IDLE_MS = 90e3, ROTATE_MS = 3 * 60e3, SCAN_MS = 20e3;
  const S = { on: false, since: 0, sent: [], n: 0, lastScan: 0, msg: "", gi: 0, lastRotate: 0, rep: true, hs: {}, hsInit: 0, rn: 0, out: true, on2: 0 };
  let lastAct = Date.now();
  ["mousedown", "keydown", "wheel", "touchstart"].forEach(t => addEventListener(t, e => { if (e.isTrusted && !e.target.closest?.("#q9z")) lastAct = Date.now(); }, true));
  // Tab Zalo bị ẩn (anh xem tab khác) thì Chrome hãm đồng hồ trang còn 1 lần/phút → đọc nhóm rất chậm.
  // Lúc ẩn: nhờ phần nền của tiện ích hẹn giờ giùm (không bị hãm).
  // (1.1.5) chạy đua: phần nền trả lời trước thì đi tiếp, không thì đồng hồ trang (chậm nhưng chắc chắn tới) — không bao giờ treo
  const sleep = ms => {
    const local = new Promise(r => setTimeout(r, ms));
    if (!document.hidden) return local;
    let bg; try { bg = chrome.runtime.sendMessage({ type: "sleep", ms }).catch(() => local); } catch { bg = local; }
    return Promise.race([local, bg]);
  };
  const save = () => chrome.storage.local.set({ q9z: { on: S.on, since: S.since, sent: S.sent.slice(-3000), n: S.n, gOpen: S.gOpen, gRead: S.gRead, cu2612: S.cu2612, tach: S.tach, rep: S.rep, hs: S.hs, hsInit: S.hsInit, rn: S.rn, out: S.out, on2: S.on2, srch: S.srch } });

  // ---- bảng nhỏ góc trái dưới ----
  const box = document.createElement("div"); box.id = "q9z";
  box.style.cssText = "position:fixed;right:16px;bottom:96px;z-index:99999;background:#10161c;color:#eee;font:13px system-ui;padding:8px 10px;border-radius:10px;box-shadow:0 4px 16px #0006;max-width:280px;display:grid;gap:4px";
  box.innerHTML = `<div style="display:flex;gap:8px;align-items:center"><b>🤖 Nhập hàng</b><button id="q9zBtn" style="margin-left:auto;border:0;border-radius:8px;padding:4px 10px;font-weight:700;cursor:pointer"></button><span id="q9zMin" style="cursor:pointer;opacity:.6">–</span></div><div id="q9zSt" style="opacity:.85;font-size:12px"></div><div style="display:flex;gap:8px;align-items:center"><b>💬 Trả lời tin</b><button id="q9zRep" style="margin-left:auto;border:0;border-radius:8px;padding:4px 10px;font-weight:700;cursor:pointer"></button></div><div style="display:flex;gap:8px;align-items:center"><b>📤 Nhắn chủ động</b><button id="q9zOut" style="margin-left:auto;border:0;border-radius:8px;padding:4px 10px;font-weight:700;cursor:pointer"></button></div><a id="q9zBack" style="font-size:12px;color:#8ecbff;cursor:pointer">↺ Đọc lại tin cũ…</a>`;
  const paint = () => {
    const b = box.querySelector("#q9zBtn"); b.textContent = S.on ? "ĐANG BẬT" : "ĐANG TẮT"; b.style.background = S.on ? "#3ecf8e" : "#666"; b.style.color = S.on ? "#06231a" : "#fff";
    box.querySelector("#q9zSt").textContent = (S.on ? `Đã chuyển ${S.n} bài về web` + (S.lastScan ? ` · quét lúc ${new Date(S.lastScan).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}` : "") : "Bấm để bật: tiện ích đọc tin mới 3 nhóm An Tín Gia, chuyển về web") + (S.msg ? "\n" + S.msg : "");
    box.querySelector("#q9zSt").style.whiteSpace = "pre-line";
    const r = box.querySelector("#q9zRep"); const ron = S.on && S.rep; r.textContent = ron ? `BẬT · ${S.rn || 0} tin` : "TẮT"; r.style.background = ron ? "#3ecf8e" : "#666"; r.style.color = ron ? "#06231a" : "#fff";
  { const o = box.querySelector("#q9zOut"), oon = S.on && S.out; o.textContent = oon ? `BẬT · ${S.on2 || 0} tin` : "TẮT"; o.style.background = oon ? "#3ecf8e" : "#666"; o.style.color = oon ? "#06231a" : "#fff"; }
  };
  box.querySelector("#q9zOut").onclick = () => { S.out = !S.out; save(); paint(); };
  box.querySelector("#q9zBtn").onclick = () => { S.on = !S.on; if (S.on && !S.since) S.since = Date.now() - 2 * 3600e3; S.msg = ""; save(); paint(); if (S.on) tick(); };
  box.querySelector("#q9zRep").onclick = () => { S.rep = !S.rep; S.hsInit = 0; save(); paint(); };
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
  // 1.3.2: ghi mẫu ảnh nhỏ (album Zalo thu nhỏ ~300px → ảnh mờ trên web) để tìm cách lấy ảnh gốc
  const IMGS = [];
  function noteImg(img) {
    try {
      if (Math.max(img.naturalWidth, img.naturalHeight) >= 700 || IMGS.length >= 4) return;
      const at = el => el ? [...el.attributes].filter(a => a.name !== "style").map(a => a.name + "=" + String(a.value).replace(/^blob:.*/, "blob").replace(/[?#].*/, "").slice(-70)).join(" ").slice(0, 300) : "";
      IMGS.push({ w: img.naturalWidth, h: img.naturalHeight, img: at(img), p1: at(img.parentElement), p2: at(img.parentElement?.parentElement), p3: String(img.parentElement?.parentElement?.parentElement?.className || "").slice(0, 80) });
    } catch {}
  }
  function shot(img) {
    try {
      if (!img.complete || img.naturalWidth < 160) return null;
      noteImg(img);
      const k = Math.min(1, 4096 / Math.max(img.naturalWidth, img.naturalHeight));   // 25/12 anh dặn: giữ chất lượng ảnh tốt nhất
      const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.95);
    } catch { return null; }
  }
  // 2.0.74 (27/12 19h51 anh: "ảnh phải rõ nét, chi tiết, không được làm ảnh mờ"): đo 357 căn: 34 căn chỉ có ảnh thu nhỏ 225x300 của Zalo.
  // Gốc: không mở được khung xem ảnh gốc (anh đang dùng máy / tắt 3 tiếng) thì chụp ảnh thu nhỏ gửi lên. Giờ: ảnh nhỏ hơn 700px KHÔNG gửi lên web;
  // căn vẫn nhập (không ảnh), lần sau nhóm đăng lại có ảnh gốc thì web tự thêm/thay ảnh rõ.
  const shotHd = img => img && Math.max(img.naturalWidth, img.naturalHeight) >= 700 ? shot(img) : null;
  // 1.4.1 (24/12 anh chê ảnh nhập vào mờ): album Zalo chỉ hiện ảnh thu nhỏ ~225x300 → lúc anh không dùng Zalo, bấm mở từng ảnh
  // trong khung xem ảnh của Zalo, chụp ảnh gốc (to) rồi đóng khung. Không mở được thì dùng ảnh nhỏ như cũ.
  const bigImgs = () => [...document.querySelectorAll("img")].filter(i => i.complete && Math.max(i.naturalWidth, i.naturalHeight) >= 700 && !i.closest("#chatViewContainer .chat-message"));
  async function closeViewer(big) {
    for (let k = 0; k < 3; k++) {
      if (!bigImgs().length) return true;
      if (k === 0) ["keydown", "keyup"].forEach(t => document.dispatchEvent(new KeyboardEvent(t, { key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true })));
      else { let box = big; for (let i = 0; i < 8 && box; i++) { const c = box.querySelector?.("[class*='close' i], [aria-label*='Đóng'], [aria-label*='Close' i], [title*='Đóng'], [data-translate-title*='CLOSE' i]"); if (c) { c.click(); break; } box = box.parentElement; } }
      await sleep(600);
    }
    return !bigImgs().length;
  }
  async function hiShot(img) {
    try {
      if (S.hd === false && Date.now() - (S.hdOff || 0) > 3 * 3600e3) { delete S.hd; }   // 2.0.61: tắt lấy ảnh gốc 1 lần thì 3 tiếng sau thử lại (trước đây tắt luôn → ảnh mờ mãi)
      if (S.hd === false || Math.max(img.naturalWidth, img.naturalHeight) >= 700 || Date.now() - lastAct < IDLE_MS || bigImgs().length) return shotHd(img);
      ["mousedown", "mouseup", "click"].forEach(t => img.dispatchEvent(new MouseEvent(t, { bubbles: true })));
      let big = null; for (let i = 0; i < 20 && !big; i++) { await sleep(200); big = bigImgs().sort((a, b) => b.naturalWidth - a.naturalWidth)[0] || null; }
      if (!big) { S.hdDbg = "không thấy khung xem ảnh"; return shotHd(img); }
      await sleep(400); big = bigImgs().sort((a, b) => b.naturalWidth - a.naturalWidth)[0] || big;
      const r = shot(big);
      let anc = [], e = big; for (let i = 0; i < 5 && e; i++) { anc.push(String(e.className || e.tagName).slice(0, 40)); e = e.parentElement; }
      const closed = await closeViewer(big);
      S.hdDbg = `ok ${big.naturalWidth}x${big.naturalHeight} closed:${closed} ${anc.join(" < ")}`.slice(0, 300);
      if (!closed) { S.hd = false; S.hdOff = Date.now(); }   // không đóng được khung xem ảnh → tắt cách này, khỏi kẹt Zalo
      return r || shotHd(img);
    } catch (e) { S.hdDbg = "lỗi " + String(e.message || e).slice(0, 80); return shotHd(img); }
  }
  function readMsgs() {
    const out = []; let who = "";
    for (const m of document.querySelectorAll("#chatViewContainer .chat-message[id^='bb_msg_id_']")) {
      const id = m.id.replace("bb_msg_id_", ""), ts = +id.split("_")[0];
      // 27/12 8h23 anh: tin CỦA CHÍNH ANH (bên phải, Zalo không hiện tên) trước đây lấy nhầm tên người nhắn ngay trước đó
      // (D1.26.10 ghi Lê Phương/Vương Phạm, S7.05.03.09) → đánh dấu "ANH": hàng anh nắm chủ, web tìm chủ chứ không ghi sales
      const ci = m.closest(".chat-item"), me = !!(ci && (ci.classList.contains("me") || ci.querySelector(".card.me, .me.card, [class*='--me']")) || m.classList.contains("me"));
      const sn = me ? "" : ci?.querySelector(".message-sender-name-content-wrapper")?.innerText?.trim();
      if (me) who = "ANH"; else if (sn) who = sn; else if (who === "ANH") who = "";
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
    // 2.0.128 (02/01/2027 12h40 anh): người gửi ẢNH TRƯỚC CHỮ SAU (ảnh căn A, chữ A, ảnh căn B, chữ B) thì bộ ảnh tới sau chữ A là của căn B.
    // Trước đây gộp hết vào căn A nên S1.02.18.12 không có ảnh. Giờ tách ra bài riêng, giữ chờ chữ căn B tối đa 12 phút. Chỉ áp dụng cho tin từ lúc cài bản này.
    if (!S.tach) { S.tach = Date.now(); save(); }
    const coAnh = m => m.hasPh || m.imgs.length;
    for (const m of L) {
      if (!m.ts || m.ts < S.since) continue;
      let p = P[P.length - 1];
      // người khác chen tin vào giữa bộ ảnh và chữ: tìm lại bộ ảnh đang chờ chữ của đúng người này
      if (p && p.sender !== m.who && m.text && m.ts > S.tach) p = P.slice(-15).reverse().find(x => x.sender === m.who && !x.hasText && m.ts - x.last < CHO_CHU) || p;
      const boMoi = p && p.anhTruoc && p.hasText && !m.text && coAnh(m) && m.ts > S.tach;
      if (p && p.sender === m.who && !boMoi && m.ts - p.last < (p.tach && !p.hasText ? CHO_CHU : 3 * 60e3) && !(m.text && p.hasText && m.imgs.length === 0 && /mã căn|ma can|bán|thuê|giá/i.test(m.text) && /mã căn|ma can/i.test(p.text))) {
        p.ids.push(m.id); p.last = m.ts; if (m.text) { p.text += (p.text ? "\n" : "") + (m.quote ? "↪ " + m.quote.replace(/\n/g, " ") + "\n" : "") + m.text; p.hasText = true; } p.imgs.push(...m.imgs); if (m.hasPh) p.ph.push(m.el);
      } else P.push({ anhTruoc: !m.text && !!coAnh(m), tach: !!boMoi, ph: m.hasPh ? [m.el] : [],  ext: m.id, ids: [m.id], grp, sender: m.who, at: new Date(m.ts).toISOString(), last: m.ts, text: (m.quote ? "↪ " + m.quote.replace(/\n/g, " ") + "\n" : "") + m.text, hasText: !!m.text, imgs: [...m.imgs] });
    }
    const sent = new Set(S.sent);
    return P.filter(p => Date.now() - p.last > (p.tach && !p.hasText ? CHO_CHU : DONE_MS) && !sent.has(p.ext) && (p.text.trim() || p.imgs.length));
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
    // 2.0.6 (25/12 anh chê ảnh mờ): anh đang dùng máy thì không mở được khung xem ảnh gốc → chỉ có ảnh nhỏ ~225x300.
    // Bài có ảnh nhỏ thì GIỮ LẠI chờ máy rảnh để chụp ảnh gốc (tối đa 45 phút — 26/12 đổi từ 3 tiếng vì giờ Zalo anh dùng máy, 9h–10h không nhập được căn nào), không gửi ảnh mờ lên web.
    if (!idle && S.hd !== false) P = P.filter(p => !p.imgs.some(i => i.complete && i.naturalWidth > 0 && Math.max(i.naturalWidth, i.naturalHeight) < 700) || Date.now() - p.last > 45 * 60e3);
    if (!P.length) return 0;
    const out = [];
    for (const p of P.slice(0, 8)) { const photos = [];
      for (const im of p.imgs.slice(0, 20)) { if (!im.isConnected) continue; const d = idle ? await hiShot(im) : shotHd(im); if (d) photos.push(d); else S.lowPh = (S.lowPh || 0) + 1; }
      out.push({ ext: p.ext, grp: p.grp, sender: p.sender, at: p.at, text: p.text.slice(0, 6000), photos }); }
    const r = await chrome.runtime.sendMessage({ type: "posts", posts: out }).catch(e => ({ ok: false, why: String(e.message || e) }));
    if (r?.ok) { S.sent.push(...(r.ids || [])); S.n += (r.ids || []).length; S.msg = ""; save(); return r.ids.length; }
    S.msg = "⚠ " + (r?.why || "Chưa gửi được về web"); return 0;
  }
  // ---- mở lần lượt 3 nhóm khi anh không dùng Zalo ----
  // Ô tìm của Zalo còn mở (kẹt kết quả tìm) thì danh sách hội thoại bị thay bằng kết quả → đóng hẳn
  async function clearSearch() {
    const inp = document.querySelector("#contact-search-input"); if (!inp) return;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    if (inp.value) { set.call(inp, ""); inp.dispatchEvent(new Event("input", { bubbles: true })); }
    const close = [...document.querySelectorAll("div,button,span")].find(e => e.children.length === 0 && e.offsetParent && key(e.innerText) === "dong"); close?.click();
    ["keydown", "keyup"].forEach(t => inp.dispatchEvent(new KeyboardEvent(t, { key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true })));
    inp.blur(); await sleep(400);
  }
  const searchOpen = () => { const inp = document.querySelector("#contact-search-input"); return !!(inp && (inp.value || document.activeElement === inp)) || [...document.querySelectorAll("div,button,span")].some(e => e.children.length === 0 && e.offsetParent && key(e.innerText) === "dong"); };
  async function openGroup(name) {
    // Nhóm đang có sẵn trong danh sách hội thoại thì bấm thẳng, khỏi dùng ô tìm
    const inList = [...document.querySelectorAll(".conv-item[id^='group-item-']")].find(e => key(e.querySelector(".conv-item-title__name")?.innerText) === key(name));
    if (inList) { ["mousedown", "mouseup", "click"].forEach(t => inList.dispatchEvent(new MouseEvent(t, { bubbles: true })));
      for (let i = 0; i < 12; i++) { await sleep(500); if (curGroup() === name) break; }
      if (curGroup() === name) { await sleep(2500); await loadBack(); return true; } }
    const inp = document.querySelector("#contact-search-input"); if (!inp) return false;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    inp.focus(); set.call(inp, name); inp.dispatchEvent(new Event("input", { bubbles: true }));
    let el = null; for (let i = 0; i < 10 && !el; i++) { await sleep(400); el = [...document.querySelectorAll(".conv-item[id^='group-item-']")].find(e => key(e.querySelector(".conv-item-title__name")?.innerText) === key(name)); }
    if (el) ["mousedown", "mouseup", "click"].forEach(t => el.dispatchEvent(new MouseEvent(t, { bubbles: true })));
    await sleep(600);
    // 1.1.6: chỉ bấm "Đóng" (Escape / xoá chữ có thể làm Zalo bỏ chọn nhóm vừa mở)
    const close = [...document.querySelectorAll("div,button,span")].find(e => e.children.length === 0 && e.offsetParent && key(e.innerText) === "dong"); close?.click();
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

  // ===== TRỰC TIN 24/24 (anh dặn 17/12 20h46): tin riêng có tin mới → web soạn trả lời → gõ + gửi =====
  const ask = (kind, payload) => chrome.runtime.sendMessage({ type: "ask", kind, payload }).catch(e => ({ why: String(e.message || e) }));
  // 2.0.114 (31/12 anh: công tắc tự nhắn trên web): mọi tin AI tự gửi phải hỏi công tắc web; hỏi không được = TẮT. Tin anh gõ trên web (kind duyet) vẫn đi.
  const moZalo = async () => { try { const r = await ask("congtac", {}); return r?.zalo === true; } catch { return false; } };
  const SKIPNAME = /^(cloud của tôi|my cloud|zalo|zalopay|zalo official|media box|tin nhắn từ người lạ|thông báo)/i;
  const preview = e => { const L = (e.innerText || "").split("\n").map(x => x.trim()).filter(Boolean); return L.slice(2).join(" ").slice(0, 200); };
  const gioX = e => ((e.innerText || "").split("\n").map(x => x.trim()).filter(Boolean).slice(1).find(x => /^(\d+\s*(giây|phút|giờ|ngày|tuần|tháng)|vài giây|vừa xong|hôm qua|\d{1,2}\/\d{1,2}(\/\d{2,4})?)$/i.test(x)) || "");   // 2.0.129: giờ của dòng xem trước
  // 2.0.129 (02/01/2027 14h03 anh: "tài khoản nào anh chưa duyệt thì em chưa được xem"): chỉ mở, đọc đoạn chat của người trong danh sách web gửi kèm
  const daD = id => (S.dz || []).includes(id);
  function convs() {
    // Zalo Web: hội thoại riêng KHÔNG có id (nhóm có id "group-item-…") → nhận diện theo tên
    // 2.0.122 (01/01 máy soát: 10 nhóm không có id group-item bị ghi như chat riêng, xem trước "Tên: …"): tên trong GROUPS hoặc đã biết là nhóm (S.grpConv) → grp
    return [...document.querySelectorAll(".conv-item")].filter(e => !/^group-item-/.test(e.id || "")).map(e => {
      const name = (e.querySelector(".conv-item-title__name")?.innerText || "").trim(), id = e.id || "u-" + key(name);
      return { el: e, id, name, prev: preview(e), ...(GROUPS.some(g => key(g) === key(name)) || (S.grpConv || {})[id] ? { grp: 1 } : {}) }; })
      .filter(c => c.name && !SKIPNAME.test(c.name));
  }
  const isOut = m => !!m.querySelector("[data-id^='div_Sent'], [data-id^='div_LastSent']") || /\bme\b/.test(m.closest(".chat-item")?.className || "");
  // 1.2.4 (18/12 anh báo trợ lý trả lời trong nhóm "Thuê S1.0304.13"): nhóm KHÔNG có id group-item → nhận nhóm bằng dòng "N thành viên" ở đầu khung chat, hoặc tin có tên người gửi
  function isGroupChat() {
    if (curGroup() || document.querySelector(".conv-item.selected[id^='group-item-']")) return true;
    const t = document.querySelector(".threadChat__title"); let h = t; for (let i = 0; i < 4 && h?.parentElement; i++) h = h.parentElement;
    if (/\d+\s*(thành viên|members?)\b/i.test(h?.innerText || "")) return true;
    if (document.querySelector("#chatViewContainer .message-sender-name, #chatViewContainer [class*='sender-name'], #chatViewContainer [class*='senderName']")) return true;
    return false;
  }
  function readChat() {
    return [...document.querySelectorAll("#chatViewContainer .chat-message[id^='bb_msg_id_']")].slice(-20).map(m => {
      const id = m.id.replace("bb_msg_id_", ""), ts = +id.split("_")[0];
      let text = clean([...m.querySelectorAll(".text-message__container, [data-component='message-text-content']")].map(e => e.innerText).filter((v, i, a) => a.indexOf(v) === i).join("\n"));
      if (!text && m.querySelector("img[src^='blob:'], [data-id*='Photo']")) text = "[gửi ảnh]";
      if (!text && m.querySelector("[data-id*='Sticker'], .sticker")) text = "[sticker]";
      // 2.0.52 (26/12 19h08 anh: web không biết đó là cuộc gọi): cuộc gọi thoại/video ghi rõ
      if (!text) { const cl = (m.innerText || "").split("\n").map(x => x.trim()).find(x => /cuộc gọi|gọi thoại|gọi video|gọi nhỡ|bị nhỡ|missed call|voice call|video call/i.test(x)); if (cl) text = "[cuộc gọi: " + cl.slice(0, 60) + "]"; }
      // 2.0.29 (26/12 Thanh Van: tin THOẠI anh gửi bị bỏ sót → trợ lý tưởng anh chưa nhắn, chen vào): tin thoại / file / tin không chữ cũng ghi lại
      if (!text && m.querySelector("audio, [class*='voice'], [class*='Voice'], [class*='audio'], [data-id*='Voice'], [data-id*='Audio']")) text = "[tin thoại]";
      const out = isOut(m);
      if (!text && out) text = "[tin khác]";
      return { id, dir: out ? "out" : "in", text, at: ts ? new Date(ts).toISOString() : null };
    }).filter(m => m.text);
  }
  const composer = () => document.querySelector("#richInput") || [...document.querySelectorAll("[contenteditable='true']")].find(e => e.offsetParent && !e.closest("#q9z"));
  function sendBtn() {
    const c = composer(); let root = c?.closest("footer, #chatInput, [id^='chatInput']") || c?.closest("[class*='chat-input']")?.parentElement?.parentElement?.parentElement || document;
    return [...root.querySelectorAll("[data-id*='Send'], [data-id*='send'], [icon*='Sent-msg'], [icon*='send'], [data-translate-inner='STR_SEND'], [title='Gửi'], [aria-label*='Gửi'], [class*='send-btn'], [class*='btn-send'], [class*='send-msg']")]
      .map(e => e.closest("button, [role='button'], div[class*='btn'], div[class*='send']") || e).find(e => e.offsetParent && !/sticker|file|photo|image|like/i.test((e.getAttribute("data-id") || "") + (e.getAttribute("icon") || "")));
  }
  const clickEl = el => ["mousedown", "mouseup", "click"].forEach(t => el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window })));
  async function typeSend(text) {
    const c = composer(); if (!c) throw new Error("không thấy ô soạn tin");
    c.focus(); document.execCommand("selectAll", false); document.execCommand("delete", false);
    // 1.2.0: dán cả đoạn (giữ xuống dòng — Zalo bỏ xuống dòng khi gõ insertLineBreak); không ăn thì gõ từng dòng như cũ
    try { const dt = new DataTransfer(); dt.setData("text/plain", text); c.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); } catch {}
    // 1.2.2: Zalo nhận dán hơi chậm → chờ tới 2,5s mới gõ tay (1.2.1 gõ tay luôn nên tin bị lặp 2 lần)
    for (let i = 0; i < 10 && !(c.innerText || "").trim(); i++) await sleep(250);
    if (!(c.innerText || "").trim()) {
      const L = text.split("\n");
      for (let i = 0; i < L.length; i++) {
        if (i) { c.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, shiftKey: true, bubbles: true, cancelable: true })); document.execCommand("insertLineBreak", false); }
        if (L[i]) document.execCommand("insertText", false, L[i]);
        await sleep(80);
      }
    }
    await sleep(900);
    // 2.0.20 (26/12 anh chụp: căn gửi khách chỉ hiện dòng đầu, mất dòng mô tả): dán nhiều dòng mà ô soạn thiếu chữ → xoá, gõ lại từng dòng (Shift+Enter)
    { const k = t => String(t || "").replace(/\s+/g, ""), have = k(composer()?.innerText), want = k(text);
      if (want && have.length < want.length * 0.85) { const cc = composer(); cc.focus(); document.execCommand("selectAll", false); document.execCommand("delete", false); await sleep(200);
        const L = text.split("\n"); for (let i = 0; i < L.length; i++) { if (i) { cc.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, shiftKey: true, bubbles: true, cancelable: true })); document.execCommand("insertLineBreak", false); } if (L[i]) document.execCommand("insertText", false, L[i]); await sleep(80); }
        await sleep(600); } }
    { const k = t => String(t || "").replace(/\s+/g, ""), have = k(composer()?.innerText), want = k(text);
      if (want && have.length > want.length * 1.4 && have.indexOf(want) !== have.lastIndexOf(want)) {   // lỡ dán + gõ cả 2 → xoá, dán lại 1 lần
        const cc = composer(); cc.focus(); document.execCommand("selectAll", false); document.execCommand("delete", false); await sleep(200);
        const L = text.split("\n"); for (let i = 0; i < L.length; i++) { if (i) document.execCommand("insertLineBreak", false); if (L[i]) document.execCommand("insertText", false, L[i]); }
        await sleep(500); } }
    const before = document.querySelectorAll("#chatViewContainer .chat-message[id^='bb_msg_id_']").length;
    const b = sendBtn();
    if (b) clickEl(b); else ["keydown", "keypress", "keyup"].forEach(t => c.dispatchEvent(new KeyboardEvent(t, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true })));
    // 1.9.9 (25/12): báo lỗi oan "bấm gửi chưa ăn" dù tin ĐÃ đi (Zalo giữ số tin trên màn cố định) → ô soạn đã trống = Zalo đã gửi
    const lastId = [...document.querySelectorAll("#chatViewContainer .chat-message[id^='bb_msg_id_']")].pop()?.id || "";
    let emptyN = 0;
    for (let i = 0; i < 14; i++) { await sleep(500);
      const empty = !(composer()?.innerText || "").trim(), L = [...document.querySelectorAll("#chatViewContainer .chat-message[id^='bb_msg_id_']")];
      if (empty && (L.length > before || (L.pop()?.id || "") !== lastId)) return b ? "nút gửi" : "Enter";
      if (empty && ++emptyN >= 6) return (b ? "nút gửi" : "Enter") + " (ô soạn đã trống)"; }
    const cc = composer(); if (cc && (cc.innerText || "").trim()) { cc.focus(); document.execCommand("selectAll", false); document.execCommand("delete", false); }   // gửi không được thì xoá chữ, khỏi kẹt ô soạn
    throw new Error("bấm gửi chưa ăn (" + (b ? "có nút gửi" : "không thấy nút gửi, thử Enter") + ")");
  }
  async function scrollFind(id) {
    let sc = document.querySelector(".conv-item")?.parentElement; while (sc && !(sc.scrollHeight > sc.clientHeight + 20)) sc = sc.parentElement;
    if (!sc) return null; const top0 = sc.scrollTop; sc.scrollTop = 0; await sleep(600);
    for (let i = 0; i < 30; i++) { const c = convs().find(x => x.id === id); if (c) { c.el.scrollIntoView({ block: "center" }); return c; }
      if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 5) break; sc.scrollTop += Math.round(sc.clientHeight * 0.8); await sleep(500); }
    sc.scrollTop = top0; return null;
  }
  // 2.0.87 (28/12): người chờ lâu bị trôi khỏi danh sách, cuộn không thấy → tìm bằng Ô TÌM KIẾM theo tên.
  // An toàn: chữ chỉ đặt vào #contact-search-input (không gõ phím, không chạm ô soạn tin); kết quả phải có ĐÚNG 1 người trùng khít tên
  // (trùng tên 2 người thì bỏ, không đoán); mở xong tiêu đề phải đúng tên, không phải nhóm, và tin cuối của họ phải khớp tin web đang giữ.
  async function openBySearch(name, lastIn, q) {
    const k = key(name); if (!k || k.length < 2) return { err: "tên trống" };
    if ((composer()?.innerText || "").trim()) return { err: "ô soạn đang có chữ, không tìm" };
    const inp = document.querySelector("#contact-search-input"); if (!inp || inp === composer()) return { err: "không thấy ô tìm" };
    const ttl = () => (document.querySelector(".threadChat__title")?.innerText || "").split("\n")[0].trim();
    const before = ttl(), set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    inp.focus(); set.call(inp, String(q || name).slice(0, 60)); inp.dispatchEvent(new Event("input", { bubbles: true }));
    let ex = [], last = "", same = 0, dbg = "";
    for (let i = 0; i < 16; i++) { await sleep(500);
      const P = [...document.querySelectorAll(".conv-item, [id^='friend-item'], [id^='contact-item'], .contact-item, .search-item, .friend-item")]
        .filter(e => vis(e) && !/^group-item-/.test(e.id || "") && !e.closest("#q9z") && (e.innerText || "").trim());
      const top = P.filter(e => !P.some(o => o !== e && o.contains(e)));
      ex = top.filter(e => key(candName(e)) === k);
      // 2.0.92: lúc mới đặt chữ, danh sách CŨ còn đứng yên → trước đây thoát sớm khi chưa có kết quả. Giờ chỉ thoát sớm khi đã thấy người trùng tên; không thì chờ đủ 8 giây.
      const sig = top.map(e => key(candName(e))).join("|"); if (ex.length && sig === last) { if (++same >= 2) break; } else { same = 0; last = sig; }
      dbg = top.length + " dòng: " + top.slice(0, 3).map(e => (e.id || String(e.className).slice(0, 25)) + "=" + candName(e).replace(/\d{6,}/g, "#").slice(0, 25)).join(" ; "); }
    // 2.0.96: 0 dòng → chỉ ĐỌC (không bấm) mọi chữ đang hiện trùng khít tên, ghi class 4 cấp cha để sửa đúng chỗ kết quả tìm của Zalo
    if (!ex.length) { const hit = [...document.querySelectorAll("div,span,p,a")].filter(e => e.children.length <= 2 && vis(e) && key(e.innerText) === k && !e.closest("#chatViewContainer, .threadChat__title, #q9z")).slice(0, 2);
      if (hit.length) dbg += " | chữ trùng tên ở: " + hit.map(e => { const ch = []; let x = e; for (let i = 0; i < 5 && x; i++, x = x.parentElement) ch.push((x.id ? "#" + x.id.slice(0, 20) : "") + "." + String(x.className || "").split(" ")[0].slice(0, 25)); return ch.join("<"); }).join(" ; "); }
    if (ex.length !== 1) { await clearSearch(); return { err: (ex.length ? "tìm tên ra " + ex.length + " người trùng tên, bỏ" : "tìm tên không ra đúng người") + " (" + dbg + ")" }; }
    if (Date.now() - lastAct < 15e3 || inp.value !== String(q || name).slice(0, 60)) { await clearSearch(); return { err: "anh vừa dùng Zalo, dừng tìm" }; }   // 2.0.97
    clickEl(ex[0]);
    for (let i = 0; i < 12; i++) { await sleep(500); const t = ttl(); if (t && t !== before) break; }
    const close = [...document.querySelectorAll("div,button,span")].find(e => e.children.length === 0 && vis(e) && key(e.innerText) === "dong"); close?.click(); inp.blur();
    await sleep(2000);
    if (key(ttl()) !== k || isGroupChat()) return { err: "mở ra \"" + ttl().slice(0, 30) + "\" không đúng tên" };
    if (q && /^0\d{9}$/.test(q) && String(name).includes(q)) return { ok: 1, sdt: 1 };   // 2.0.96: tìm bằng SĐT nằm trong tên + tiêu đề trùng khít = chắc đúng người → dùng tin thật trong khung chat (tin cuối của mình thì không trả lời)
    const li = [...readChat()].reverse().find(m => m.dir === "in"), a = key(li?.text).slice(0, 30), b = key(lastIn).slice(0, 30);
    if (!a || !b || !(a.includes(b.slice(0, 20)) || b.includes(a.slice(0, 20)))) return { err: "tin cuối không khớp web, không trả lời" };
    return { ok: 1 };
  }
  async function openConv(c) {
    clickEl(c.el);
    for (let i = 0; i < 12; i++) { await sleep(400); if (key((document.querySelector(".threadChat__title")?.innerText || "").split("\n")[0]) === key(c.name)) break; }
    await sleep(1800);
    return key((document.querySelector(".threadChat__title")?.innerText || "").split("\n")[0]) === key(c.name);
  }
  // 2.0.38: đổi tên gợi nhớ người đang mở (bấm tên trên đầu khung chat → nút bút chì / "Đổi tên gợi nhớ" → nhập → Xác nhận). Chỉ bấm đúng các nút có chữ này.
  const findTxt = re => [...document.querySelectorAll("div,span,button,a,li")].filter(e => vis(e) && re.test((e.innerText || e.getAttribute("title") || e.getAttribute("aria-label") || "").trim()) && (e.children.length === 0 || /BUTTON|A|LI/.test(e.tagName))).pop();
  const dlgOf = () => [...document.querySelectorAll("[role='dialog'], .zl-modal, [class*='modal' i], [class*='popup' i]")].filter(vis).pop();
  // 2.0.47 (26/12 18h31 anh: "tên zalo có cây viết đó bấm vào là đổi dc"): tìm theo VỊ TRÍ trên màn hình, không đoán tên class.
  // Bảng "Thông tin tài khoản" → cây viết ngay bên phải tên → ô nhập → Xác nhận → bấm X đóng bảng. Lỗi 1 lần → nghỉ đổi tên hết ngày, đóng bảng.
  const DOITEN_ON = true;
  const R = e => e.getBoundingClientRect();
  const profDlg = () => [...document.querySelectorAll("div")].filter(e => vis(e) && /^\s*Thông tin tài khoản/i.test(e.innerText || "") && R(e).width > 280 && R(e).height > 250)
    .sort((a, b) => R(a).width * R(a).height - R(b).width * R(b).height)[0];
  const icons = (box, f) => [...box.querySelectorAll("*")].filter(e => { if (!vis(e)) return false; const r = R(e); return r.width >= 8 && r.width <= 44 && r.height >= 8 && r.height <= 44 && f(r); });
  async function closeDlg() {
    for (let i = 0; i < 3; i++) { const d = profDlg() || dlgOf(); if (!d) return true; const b = R(d);
      const x = icons(d, r => r.right <= b.right + 2 && r.left >= b.right - 70 && r.top >= b.top - 2 && r.bottom <= b.top + 75).pop()
        || d.querySelector("[aria-label*='đóng' i], [title*='đóng' i], [aria-label*='close' i], [class*='close' i], [icon*='close' i]");
      if (x) clickEl(x); else (document.activeElement || document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true }));
      await sleep(700); }
    return !profDlg();
  }
  async function doRename(moi) {
    const dbg = [], old = (document.querySelector(".threadChat__title")?.innerText || "").split("\n")[0].trim();
    const fail = async err => { await closeDlg(); S.dtOff = new Date().toDateString(); save(); return { ok: false, err, dbg: dbg.join(" ; ") }; };
    let d = profDlg();
    if (!d) { const head = document.querySelector(".threadChat__avatar, .header-avatar, #header [class*='avatar' i]") || document.querySelector(".threadChat__title"); if (head) clickEl(head); await sleep(1800); d = profDlg(); }
    if (!d) return fail("không mở được bảng Thông tin tài khoản");
    const nm = [...d.querySelectorAll("*")].filter(e => vis(e) && e.children.length === 0 && key(e.innerText || "") === key(old)).sort((a, b) => R(b).height - R(a).height)[0];
    if (!nm) { dbg.push("noname:" + (d.innerText || "").replace(/\s+/g, " ").slice(0, 120)); return fail("không thấy tên trong bảng"); }
    const n = R(nm), pen = icons(d, r => r.left >= n.right - 6 && r.left <= n.right + 70 && r.top + r.height / 2 >= n.top - 10 && r.top + r.height / 2 <= n.bottom + 10).sort((a, b) => R(a).left - R(b).left)[0];
    if (!pen) return fail("không thấy cây viết cạnh tên");
    clickEl(pen); pen.click?.(); await sleep(1500);
    const inp = [...document.querySelectorAll("input")].filter(i => vis(i) && /^(text|search|)$/.test(i.type || "")).find(i => i === document.activeElement || /gợi nhớ/i.test(i.closest("div:not(:empty)")?.parentElement?.innerText || "") || /tên/i.test(i.placeholder || ""));
    if (!inp) { dbg.push("noinput"); return fail("bấm cây viết mà không thấy ô nhập tên"); }
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; inp.focus(); set.call(inp, moi); inp.dispatchEvent(new Event("input", { bubbles: true })); await sleep(700);
    const ok = findTxt(/^(xác nhận|lưu|đồng ý|ok)$/i); if (!ok) return fail("không thấy nút Xác nhận");
    clickEl(ok); await sleep(2000);
    await closeDlg(); await sleep(800);
    const now = (document.querySelector(".threadChat__title")?.innerText || "").split("\n")[0].trim();
    if (key(now) === key(moi)) return { ok: true };
    return fail("bấm xong mà tên chưa đổi (" + now.slice(0, 30) + ")");
  }

  // 18/12 (anh dặn): gửi khách TỪNG CĂN + ẢNH, rồi câu hỏi khơi gợi. Ảnh: chọn tệp qua ô chọn ảnh ẩn của Zalo, không được thì dán.
  const nMsgs = () => document.querySelectorAll("#chatViewContainer .chat-message[id^='bb_msg_id_']").length;
  async function sendPhotos(urls) {
    const files = [];
    for (const [i, u] of (urls || []).slice(0, 10).entries()) { try { const b = await (await fetch(u)).blob(); if (/^image\//.test(b.type)) files.push(new File([b], `can-${i + 1}.${b.type.split("/")[1] || "jpg"}`, { type: b.type })); } catch {} }
    if (!files.length) return "không tải được ảnh";
    const before = nMsgs(), dt = new DataTransfer(); files.forEach(f => dt.items.add(f));
    const inp = [...document.querySelectorAll("input[type='file']")].find(e => /image/.test(e.accept || "") && !e.closest("#q9z"));
    if (inp) { inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true })); }
    else { const c = composer(); c?.focus(); c?.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); }
    for (let i = 0; i < 16; i++) { await sleep(500); if (nMsgs() > before) return files.length + " ảnh"; }
    const b = sendBtn(); if (b) { clickEl(b); for (let i = 0; i < 10; i++) { await sleep(500); if (nMsgs() > before) return files.length + " ảnh (bấm gửi)"; } }
    return "ảnh chưa gửi được";
  }
  // 1.2.2 (anh dặn giống người): chờ như đang gõ phím — tin dài chờ lâu hơn (~12 chữ/giây, 1,5–10 giây)
  const typing = t => sleep(Math.min(10000, 1500 + String(t || "").length * 80) * (0.8 + Math.random() * 0.5));
  async function sendSeq(r) {
    const how = [];
    const ty = t => r.nhanh ? sleep(300) : typing(t);   // 2.0.121: tin ANH tự gõ trên web thì gửi ngay, không giả gõ chậm
    if ((r.send || r.text || "").trim()) { await ty(r.send || r.text); how.push(await typeSend(r.send || r.text)); }
    for (const it of r.items || []) {
      await sleep(r.nhanh ? 600 : 2500 + Math.random() * 2500);
      if (it.photos?.length) how.push(await sendPhotos(it.photos)), await sleep(1500);
      if ((it.text || "").trim()) { await ty(it.text); how.push(await typeSend(it.text)); }
    }
    if ((r.ask || "").trim()) { await sleep(r.nhanh ? 600 : 2000 + Math.random() * 3000); await ty(r.ask); how.push(await typeSend(r.ask)); }
    return how.join(", ");
  }
  // ===== NHẮN CHỦ ĐỘNG (18/12, anh chọn): web lập danh sách + soạn tin, tiện ích mở người đó bằng SĐT rồi gửi =====
  // An toàn: chỉ bấm khi kết quả tìm SĐT ra ĐÚNG 1 người; mở xong kiểm tiêu đề hội thoại không phải nhóm; lỗi thì bỏ, báo web.
  const vis = e => !!(e && e.offsetParent && e.getBoundingClientRect().width > 0);
  // 1.9.9 (25/12): dòng đầu của kết quả tìm có khi là CHỮ TẮT trên ảnh đại diện ("MV") → lấy đúng ô tên, bỏ dòng chữ tắt
  function candName(e) {
    const n = e.querySelector(".conv-item-title__name, [class*='title__name'], [class*='truncate-name'], .name");
    const t = (n?.innerText || "").trim(); if (t && !/^[A-ZĐ0-9]{1,3}$/.test(t)) return t;
    return (e.innerText || "").split("\n").map(x => x.trim()).find(x => x && !/^[A-ZĐ0-9]{1,3}$/.test(x) && !/^\d+\s*(phút|giờ|ngày)/.test(x)) || "";
  }
  async function openByPhone(phone, want) {
    const inp = document.querySelector("#contact-search-input"); if (!inp) return { err: "không thấy ô tìm" };
    const before = (document.querySelector(".threadChat__title")?.innerText || "").split("\n")[0];
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    inp.focus(); set.call(inp, phone); inp.dispatchEvent(new Event("input", { bubbles: true }));
    let cand = [];
    for (let i = 0; i < 15; i++) { await sleep(500);
      // 1.3.1: trước đây bắt nhầm cả ô tên bên trong (.conv-item-title__name) → 1 người thành "2 kết quả". Nay chỉ lấy khung từng người, gộp trùng theo tên.
      const P = [...document.querySelectorAll(".conv-item, [id^='friend-item'], [id^='contact-item'], .contact-item, .search-item, .friend-item")]
        .filter(e => vis(e) && !/^group-item-/.test(e.id || "") && !e.closest("#q9z") && (e.innerText || "").trim());
      const top = P.filter(e => !P.some(o => o !== e && o.contains(e)));   // lấy khung ngoài cùng
      const seen = new Set(); cand = top.filter(e => { const k = key(candName(e)); if (!k || seen.has(k)) return false; seen.add(k); return true; });
      if (cand.length) break; }
    const dbg = cand.slice(0, 4).map(e => (e.id || "") + "." + String(e.className).slice(0, 60) + ":" + (e.innerText || "").split("\n")[0].slice(0, 30));
    if (cand.length > 1 && want) { const k = key(want), m = cand.filter(e => key(candName(e)) === k); if (m.length === 1) cand = m; }   // 2.0.53: tìm theo tên → chọn đúng tên
    if (cand.length !== 1) { await clearSearch(); return { err: cand.length ? `tìm SĐT ra ${cand.length} kết quả` : "tìm SĐT không ra ai", dbg }; }
    const nm = candName(cand[0]);
    clickEl(cand[0]);
    for (let i = 0; i < 12; i++) { await sleep(500);
      const t = (document.querySelector(".threadChat__title")?.innerText || "").split("\n")[0];
      if (t && t !== before) break;
      const msgBtn = [...document.querySelectorAll("button, [role='button'], div")].find(e => e.children.length <= 1 && vis(e) && /^nhắn tin$/i.test((e.innerText || "").trim()));
      if (msgBtn) clickEl(msgBtn); }   // Zalo hiện thẻ thông tin người lạ → bấm "Nhắn tin"
    const close = [...document.querySelectorAll("div,button,span")].find(e => e.children.length === 0 && vis(e) && key(e.innerText) === "dong"); close?.click(); inp.blur();
    await sleep(2000);
    const title = (document.querySelector(".threadChat__title")?.innerText || "").split("\n")[0].trim();
    if (!title || isGroupChat() || document.querySelector(".conv-item.selected[id^='group-item-']")) return { err: "mở không đúng hội thoại (" + title.slice(0, 30) + ")", dbg };
    const kt = key(title), kn = key(nm);
    if (kn && kt !== kn && !kt.includes(kn) && !kn.includes(kt)) return { err: `mở ra "${title.slice(0, 30)}" khác kết quả tìm "${nm.slice(0, 30)}"`, dbg };
    return { title };
  }
  // 1.3.4 (24/12): tin người lạ anh đã duyệt trên web → mở lại hội thoại theo tên trong danh sách (người lạ có thể chưa có SĐT)
  async function openByName(name) {
    const c = convs().find(x => key(x.name) === key(name));
    if (!c) return { err: "không thấy hội thoại \"" + String(name || "").slice(0, 30) + "\" trong danh sách" };
    if (!(await openConv(c))) return { err: "mở chưa đúng hội thoại" };
    if (isGroupChat()) return { err: "đây là nhóm, không gửi" };
    return { title: c.name };
  }
  let outBusy = false, outAt = 0;
  async function outTick(idle) {
    if (!S.out || outBusy || !idle || Date.now() - outAt < 60e3) return; outBusy = true; outAt = Date.now();
    try {
      const r = await ask("out", {});
      if (!r?.id) { if (r?.why && !/Ngoài giờ|Chờ giãn|hết việc/.test(r.why)) S.msg = "📤 " + r.why; return; }
      if (r.kind !== "duyet" && !(await moZalo())) { await ask("outdone", { id: r.id, ok: false, err: "Công tắc tự nhắn Zalo TẮT" }); S.msg = "📤 Công tắc tự nhắn Zalo đang TẮT"; return; }
      S.msg = "📤 Đang nhắn " + (r.name || r.phone); paint();
      // 2.0.39 (26/12 15h13 anh): hỏi còn/hết ngay trong nhóm An Tín Gia khi người đăng chưa trả lời tin riêng → mở nhóm, gửi 1 tin chữ
      if (r.grp) { S.msg = "📤 Hỏi trong nhóm " + r.grp; paint();
        if (!(await openGroup(r.grp))) { await ask("outdone", { id: r.id, ok: false, err: "mở nhóm chưa được: " + r.grp }); return; }
        await sleep(2000 + Math.random() * 3000);
        if (Date.now() - lastAct < 15e3 || (composer()?.innerText || "").trim()) { await ask("outdone", { id: r.id, ok: false, err: "anh đang dùng Zalo, hoãn" }); return; }
        try { await typeSend(r.text); await ask("outdone", { id: r.id, ok: true, conv: "" }); S.msg = "📤 Đã hỏi trong nhóm " + r.grp; }
        catch (e) { await ask("outdone", { id: r.id, ok: false, err: String(e.message || e) }); }
        return; }
      const o = r.phone ? await openByPhone(r.phone) : await openByName(r.name);
      if (o.err) { S.outDbg = o.dbg; await ask("outdone", { id: r.id, ok: false, err: o.err + (o.dbg ? " | " + o.dbg.join(" ; ") : "") }); S.msg = "📤 " + (r.name || r.phone) + ": " + o.err; return; }
      await sleep(3000 + Math.random() * 5000);
      if (Date.now() - lastAct < 15e3 || (composer()?.innerText || "").trim()) { await ask("outdone", { id: r.id, ok: false, err: "anh đang dùng Zalo, hoãn" }); return; }
      // 1.9.8 (25/12 anh báo gọi nữ là "anh", khách đã "tìm được rồi" vẫn hỏi): đọc TIN THẬT trong hội thoại rồi để web soạn lại / bỏ
      if (r.kind !== "duyet") { await sleep(1500); const ck = await ask("outcheck", { id: r.id, title: o.title, msgs: readChat() });
        if (ck?.skip) { S.msg = "📤 Bỏ " + o.title + ": " + String(ck.why || "").slice(0, 80); const me0 = convs().find(c => key(c.name) === key(o.title)); if (me0) { S.hs[me0.id] = me0.prev; save(); } return; }
        if (ck?.text) { r.text = ck.text; r.send = ""; r.items = ck.items || []; r.ask = ck.ask || ""; } }
      try { await sendSeq(r); S.on2 = (S.on2 || 0) + 1; save(); await ask("outdone", { id: r.id, ok: true, conv: "u-" + key(o.title) }); S.msg = "📤 Đã nhắn " + o.title; }
      catch (e) { await ask("outdone", { id: r.id, ok: false, err: String(e.message || e) }); S.msg = "⚠ Chưa nhắn được " + o.title; }
      // đánh dấu đã xem để trực tin không trả lời lại chính tin mình vừa gửi
      const me = convs().find(c => key(c.name) === key(o.title)); if (me) { S.hs[me.id] = me.prev; save(); }
    } catch (e) { S.msg = "⚠ " + String(e.message || e).slice(0, 120); }
    finally { outBusy = false; if (searchOpen()) await clearSearch().catch(() => {}); paint(); }   // 2.0.21: xong việc chủ động → về danh sách tin để thấy tin mới tới
  }
  // 1.9.3 (24/12 23h46 anh dặn): căn chưa rõ nguồn (chủ hay sales) → tìm trong Zalo bằng "[toà].[mã căn]" (vd S103.0413),
  // tên Zalo người anh làm việc có dạng "Sales Tên 09…" hoặc "CN S103.0413 1PN+ 09…" → gửi về web điền ô tương ứng. Không ra thì thôi, không đoán.
  let srcBusy = false, srcAt = 0;
  async function srcTick(idle) {
    if (srcBusy || !idle || Date.now() - srcAt < 4 * 60e3) return; srcBusy = true; srcAt = Date.now();
    try {
      const r = await ask("srcnext", {}); if (!r?.id || !r.q) return;
      S.msg = "🔎 Tìm nguồn căn " + r.q; paint();
      const inp = document.querySelector("#contact-search-input"); if (!inp) return;
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      inp.focus(); set.call(inp, r.q); inp.dispatchEvent(new Event("input", { bubbles: true }));
      // 2.0.12 (25/12 anh: 28 căn "chưa rõ người nắm" → web phải tự biết xử lý): chờ kết quả tới 8 giây, có tab "Tin nhắn" thì bấm để ra tin trong nhóm (tên người đăng + SĐT)
      // 2.0.129: không mở tab "Tin nhắn", không lấy nội dung tin; chỉ lấy TÊN người có mã căn trong tên ("CN S103.0413 …")
      await sleep(4000);
      const P = [...document.querySelectorAll(".conv-item, [id^='friend-item'], [id^='contact-item'], .contact-item, .search-item, .friend-item")]
        .filter(e => vis(e) && !e.closest("#q9z") && (e.innerText || "").trim());
      const top = P.filter(e => !P.some(o => o !== e && o.contains(e)));
      const ma = key(r.q).replace(/[^a-z0-9]/g, ""), items = top.slice(0, 30).filter(e => !/^group-item-/.test(e.id || "")).map(e => candName(e).slice(0, 80)).filter(t => ma && key(t).replace(/[^a-z0-9]/g, "").includes(ma)).map(t => ({ name: t, text: t }));
      await clearSearch();
      await ask("srcdone", { id: r.id, q: r.q, items });
      S.msg = "🔎 Nguồn " + r.q + ": " + items.length + " kết quả";
    } catch (e) { S.msg = "⚠ " + String(e.message || e).slice(0, 120); }
    finally { srcBusy = false; if (searchOpen()) await clearSearch().catch(() => {}); paint(); }
  }
  let chatBusy = false;
  // 1.3.0 (18/12 7h anh dặn): tin tới → CHỜ ~2 phút (anh đổi 26/12 9h51, trước 7–10 phút), anh chưa trả lời thì trợ lý mới trả lời; anh trả lời rồi thì trợ lý HỌC cách anh trả lời.
  // Nhóm: chỉ trả lời khi có người NHẮC TỚI anh (@Minh Thuận / @Thuận).
  const MENTION = /@\s*(minh\s*)?thu[aậ]n\b|nhắc (đến|tới) bạn|@bạn/i;
  function groupItems() { return [...document.querySelectorAll(".conv-item[id^='group-item-']")].map(e => { const name = (e.querySelector(".conv-item-title__name")?.innerText || "").trim(); return { el: e, id: e.id, name, prev: preview(e), grp: 1, mention: MENTION.test(e.innerText || "") || !!e.querySelector("[class*='mention'], [class*='Mention']") }; }).filter(c => c.name && !GROUPS.some(g => key(g) === key(c.name))); }
  const mentionedInChat = () => { const M = [...document.querySelectorAll("#chatViewContainer .chat-message[id^='bb_msg_id_']")].slice(-15); let k = M.length; for (let i = M.length - 1; i >= 0; i--) if (isOut(M[i])) { k = i; break; } return M.slice(k === M.length ? 0 : k + 1).some(m => !isOut(m) && (MENTION.test(m.innerText || "") || m.querySelector("[class*='mention']") && /thu[aậ]n/i.test(m.querySelector("[class*='mention']").innerText || ""))); };
  async function learnConv(c) {
    if (!c || !daD(c.id) || !(await openConv(c))) return;
    const msgs = readChat(); if (msgs.length < 2 || msgs[msgs.length - 1].dir !== "out") return;
    await ask("learn", { conv: c.id, name: c.name, msgs, group: c.grp ? 1 : 0 }); S.msg = "🧠 Học cách anh trả lời " + c.name; paint();
  }
  // 2.0.123 (01/01: 13h56 ngưng thì tin Zalo không về web nữa, vì chatTick nằm sau chỗ ngưng): lúc ngưng chỉ đọc DÒNG XEM TRƯỚC danh sách hội thoại riêng,
  // KHÔNG bấm mở (khách không thấy "đã xem"), không đưa vào hàng chờ trả lời (bật lại không trả lời dồn tin lúc ngưng), báo web qua peek
  // chỉ ghi "đã báo" khi web nhận (kết quả không có why): tab quản lý đóng/đang tải thì lượt sau báo lại, không mất tin
  async function peekOnly(bo) { S.hs = S.hs || {}; let n = 0;
    if (S.hsInit !== 2) { convs().forEach(c => { S.hs[c.id] = c.prev; }); S.hsInit = 2; save(); return 0; }
    for (const c of convs()) { if (c.grp || S.hs[c.id] === c.prev || bo?.(c.id)) continue; const r = await ask("peek", { conv: c.id, name: c.name, prev: c.prev, gio: gioX(c.el) }); if (!r || r.why) break; S.hs[c.id] = c.prev; n++; }   // web chưa nhận → dừng lượt này (bg có thể đang mở tab quản lý, hỏi dồn sẽ mở nhiều tab)
    if (n) save(); return n; }
  async function chatTick(idle) {
    if (!S.rep || chatBusy) return; chatBusy = true;
    try {
      S.hs = S.hs || {}; S.pend = S.pend || {}; S.learnQ = S.learnQ || [];
      if (S.hsInit !== 2) { S.hs = {}; convs().forEach(c => S.hs[c.id] = c.prev); S.hsInit = 2; save(); return; }   // lần đầu: chỉ trả lời tin MỚI từ giờ
      // 2.0.129: người chưa duyệt chỉ báo dòng xem trước, không mở; nhóm khác ngoài 4 nhóm của anh thì không đụng
      await peekOnly(daD);
      for (const id of Object.keys(S.pend)) if (!daD(id)) delete S.pend[id];
      S.learnQ = S.learnQ.filter(x => daD(x.id));
      const L = convs().filter(c => !c.grp && daD(c.id)), now = Date.now();
      for (const c of L) {
        if (/^Bạn\s*:/i.test(c.prev)) {   // tin cuối là của mình
          if (S.hs[c.id] !== c.prev && !c.grp) ask("peek", { conv: c.id, name: c.name, prev: c.prev });   // 2.0.72 (27/12 anh: anh nhắn rồi mà web chưa hiện): báo web ngay, không chờ mở hội thoại
          if (S.pend[c.id] && !S.learnQ.some(x => x.id === c.id)) S.learnQ.push({ id: c.id, name: c.name, grp: c.grp });   // anh tự trả lời trong lúc trợ lý chờ → học
          if (S.pend[c.id]?.told) ask("waitdone", { conv: c.id });   // 2.0.24: anh đã trả lời → gỡ khỏi Việc chờ anh
          delete S.pend[c.id]; S.hs[c.id] = c.prev; continue;
        }
        if (S.hs[c.id] === c.prev) continue;
        S.hs[c.id] = c.prev; if (!c.grp) ask("peek", { conv: c.id, name: c.name, prev: c.prev });   // 2.0.72: tin tới hiện lên web ngay
        if (c.grp && !c.mention) continue;   // nhóm không nhắc tới anh → bỏ
        if (!S.pend[c.id]) S.pend[c.id] = { t: now, w: (100 + Math.random() * 40) * 1e3, grp: c.grp ? 1 : 0, n: String(c.name || "").slice(0, 60), p: String(c.prev || "").slice(0, 200) };
      }
      S.learnQ = S.learnQ.slice(-10); save();
      // 2.0.24 (26/12: tin Hoàng Thiên 9h20 không ai biết vì anh đang dùng Zalo nên trợ lý không vào được): tin riêng chờ quá 5 phút
      // mà trợ lý chưa vào được → báo web ngay (Việc chờ anh) bằng dòng xem trước, không mở hội thoại
      for (const c of L) { const P = S.pend[c.id]; if (P && !P.grp && !P.told && now - P.t > 5 * 60e3 && !idle) { P.told = 1; save(); ask("wait", { conv: c.id, name: c.name, prev: c.prev }); } }
      if (!idle) return;
      // 2.0.26 (26/12 10h19 anh: "sao k xử lý mà đợi a"): mỗi 5 phút hỏi web hội thoại nào đang treo chờ anh mà trợ lý xử lý được → mở lại trả lời
      let sf = null;
      if (now - (S.redoAt || 0) > (S.redoMiss ? 90e3 : 5 * 60e3)) { S.redoAt = now; const r = await ask("redo", {}); const miss = []; S.redoMiss = 0;
        (r?.convs || []).filter(daD).forEach(id => { if (L.some(x => x.id === id)) { if (!S.pend[id]) S.pend[id] = { t: 0, w: 0, grp: 0 }; } else miss.push(id); });
        // 2.0.63 (27/12 12h45): danh sách hội thoại Zalo chỉ vẽ ~15 dòng trên màn → người nhắn 1–3 tiếng trước bị trôi xuống, trợ lý không thấy để trả lời bù.
        // Cuộn danh sách tìm từng người còn thiếu (tối đa 3 người/lượt), thấy thì đưa vào hàng chờ; lượt sau danh sách đang cuộn tới đó sẽ mở được.
        for (const id of miss.slice(0, 3)) { const f = await scrollFind(id); if (f) { if (!S.pend[id]) S.pend[id] = { t: 0, w: 0, grp: 0 }; S.msg = "↻ Tìm lại " + f.name + " để trả lời bù"; S.redoMiss = 1; }   /* 2.0.76 (28/12): bỏ break — tìm đủ cả 3 người web trả, không bỏ người thứ 2, 3 */ }   // 2.0.64: còn người cần trả lời bù thì 90 giây hỏi lại 1 lần (trước 5 phút)
        // 2.0.87: cuộn không thấy → tìm bằng ô tìm kiếm, mỗi lượt 1 người, chỉ khi web gửi kèm tên + tin cuối
        const nf = miss.slice(0, 3).find(id => !S.pend[id] && r?.info?.[id]?.name && r.info[id].last_in && Date.now() - ((S.srch || {})[id] || 0) > 30 * 60e3);
        if (nf && Date.now() - lastAct > 15e3) { const I = r.info[nf]; S.srch = Object.fromEntries(Object.entries({ ...(S.srch || {}), [nf]: Date.now() }).filter(([, t]) => Date.now() - t < 3 * 3600e3));
          S.msg = "🔎 Tìm " + I.name + " bằng ô tìm kiếm"; paint(); let o = await openBySearch(I.name, I.last_in);
          // tên lưu có SĐT ở đuôi mà tìm không ra → thử lần 2 bằng SĐT đó (vẫn phải khớp khít tên + tin cuối)
          if (!o.ok && /không ra đúng người/.test(o.err || "") && Date.now() - lastAct > 15e3) { const sh = I.name.split(/\s+/).slice(0, 2).join(" "); if (sh.length >= 4 && sh !== I.name) { const o3 = await openBySearch(I.name, I.last_in, sh); if (o3.ok) o = o3; else o.err += " | tìm '" + sh.replace(/\d{6,}/g, "#") + "': " + o3.err; } }
          if (!o.ok && /không ra đúng người/.test(o.err || "") && Date.now() - lastAct > 15e3) { const ph = (I.name.match(/(0\d{9})\s*$/) || [])[1]; if (ph) { const o2 = await openBySearch(I.name, I.last_in, ph); if (o2.ok) o = o2; else o.err += " | lần 2 SĐT: " + o2.err; } }
          ask("redofind", { conv: nf, name: I.name, ok: !!o.ok, err: o.err || "" }).catch(() => {});
          if (o.ok) { sf = { el: null, id: nf, name: I.name, prev: I.last_in, opened: 1 }; S.pend[nf] = { t: 0, w: 0, grp: 0 }; S.msg = "🔎 Đã mở " + I.name; }
          else { S.msg = "🔎 " + I.name + ": " + o.err; await clearSearch(); } }
        save(); if (miss.length && !sf) return; }
      if (!Object.keys(S.pend).length) { let sc = document.querySelector(".conv-item")?.parentElement; while (sc && !(sc.scrollHeight > sc.clientHeight + 20)) sc = sc.parentElement; if (sc && sc.scrollTop > 0) sc.scrollTop = 0; }   // 2.0.63: trả lời bù xong thì cuộn danh sách về đầu để thấy tin mới
      // 2.0.69 (27/12 19h: Lê Nguyễn, Cn E2.1710… trả về để trả lời bù mà 8 tiếng không ai mở): cuộn tìm thấy rồi nhưng lượt sau danh sách đã bị cuộn/vẽ lại
      // → người đó không còn trong L, việc chờ bị xoá sau 10 phút. Giờ: việc trả lời bù (t = 0) mà không có trên màn thì cuộn tìm lại NGAY trước khi chọn người để mở.
      { const pr = Object.keys(S.pend).find(id => !S.pend[id].t && !S.pend[id].grp && !L.some(x => x.id === id));
        if (pr && !sf && !L.some(x => S.pend[x.id] && !S.pend[x.id].t)) { const f = await scrollFind(pr); if (f) L.push(f); else { S.pend[pr].miss = (S.pend[pr].miss || 0) + 1; if (S.pend[pr].miss >= 3) delete S.pend[pr]; save(); } } }
      const c = sf || L.find(x => S.pend[x.id] && now - S.pend[x.id].t >= Math.min(S.pend[x.id].w, 140e3));
      if (!c) { const lq = S.learnQ.shift(); save(); if (lq) return await learnConv(L.find(x => x.id === lq.id));
        // 2.0.38 (26/12 anh chốt): đổi tên gợi nhớ theo tiền tố anh dặn (Sale / CN / KM / KT) — mỗi 3 phút 1 người, chỉ khi máy rảnh
        // 2.0.46 (26/12 18h29 anh: "mở zalo ng ta ra làm gì rồi để đó"): đổi tên gợi nhớ mở bảng Thông tin tài khoản rồi kẹt → TẠM TẮT tới khi thử đúng trên Zalo thật
        if (DOITEN_ON && S.dtOff !== new Date().toDateString() && now - (S.dtAt || 0) > 3 * 60e3) { S.dtAt = now; const j = await ask("doiten", {});
          if (j?.id) { const cv = L.find(x => x.id === j.conv) || L.find(x => key(x.name) === key(j.cu));
            if (!cv) await ask("doitenxong", { id: j.id, ok: false, err: "không thấy hội thoại trong danh sách" });
            else if (await openConv(cv)) { const r = await doRename(j.moi); await ask("doitenxong", { id: j.id, ok: r.ok, err: r.err, dbg: r.dbg, newConv: r.ok && /^u-/.test(j.conv) ? "u-" + key(j.moi) : "" }); S.msg = r.ok ? "✏️ Đổi tên gợi nhớ: " + j.moi : "✏️ Chưa đổi được tên: " + r.err; }
            else await ask("doitenxong", { id: j.id, ok: false, err: "không mở được hội thoại" }); } }
        return; }
      const P = S.pend[c.id]; delete S.pend[c.id]; save();
      // 2.0.31 (26/12 12h28 anh): tin HẸN XEM / CHỐT / CỌC → KHÔNG mở (để nguyên CHƯA ĐỌC cho anh thấy), chỉ báo web lên Việc chờ anh
      if (!P.grp && /hẹn|xem nhà|đi xem|qua xem|coi nhà|xem căn|dẫn khách|chốt|cọc|ký h[đd]|hợp đồng|giá cuối|bớt|thương lượng/i.test(c.prev || "")) { await ask("henpeek", { conv: c.id, name: c.name, prev: c.prev }); S.msg = "📅 " + c.name + ": hẹn/chốt → Việc của anh, trợ lý trả lời phần thông tin"; paint(); }   // 2.0.40 (26/12 16h06 anh "để a làm là sao"): vẫn báo anh, nhưng mở ra trả lời phần thông tin (ảnh, toà, WC, cọc)
      if (!daD(c.id) || (!c.opened && !(await openConv(c)))) return;
      const grp = P.grp || (S.grpConv || {})[c.id] || isGroupChat(); if (grp && !P.grp) { S.grpConv = { ...(S.grpConv || {}), [c.id]: 1 }; save(); }
      if (grp && !mentionedInChat()) { S.msg = "💬 Nhóm " + c.name + ": không ai nhắc tới anh"; return; }   // KHÔNG trả lời nhóm khi không nhắc tới anh
      const msgs = readChat();
      if (!msgs.length) return;
      if (msgs[msgs.length - 1].dir === "out" && c.opened) { await ask("learn", { conv: c.id, name: c.name, msgs, group: 0 }); S.msg = "🔎 " + c.name + ": tin cuối là của mình, đã ghi về web"; return; }   // 2.0.97: mở bằng ô tìm → không có trong L, learnQ không chạy được
      if (msgs[msgs.length - 1].dir === "out") { S.learnQ.push({ id: c.id, name: c.name }); S.anhBusy = { ...(S.anhBusy || {}), [c.id]: Date.now() }; save(); return; }   // anh đã trả lời

      S.msg = "💬 Đang soạn trả lời " + c.name; paint();
      const r = await ask("chat", { conv: c.id, name: c.name, msgs, group: grp ? 1 : 0 });
      if (!r?.send) { if (/Anh vừa nhắn|không chen|Anh đang nói/i.test(r?.why || "")) { S.anhBusy = Object.fromEntries(Object.entries({ ...(S.anhBusy || {}), [c.id]: Date.now() }).filter(([, t]) => Date.now() - t < 3600e3)); save(); }
        S.msg = r?.why ? "💬 " + c.name + ": " + r.why : ""; return; }
      if (!(await moZalo())) { S.msg = "💬 Công tắc tự nhắn Zalo TẮT: không trả lời " + c.name; return; }
      await sleep(r.wait || 8000);
      // kiểm lại: vẫn đúng người, không có tin mới chen, anh không đang gõ
      const now2 = readChat();
      if ((!grp && isGroupChat()) || (grp && !mentionedInChat()) || key((document.querySelector(".threadChat__title")?.innerText || "").split("\n")[0]) !== key(c.name) || now2[now2.length - 1]?.id !== msgs[msgs.length - 1].id || Date.now() - lastAct < 15e3 || (composer()?.innerText || "").trim()) {
        S.pend[c.id] = { t: Date.now(), w: 60e3, grp: grp ? 1 : 0 };   // lượt sau đọc lại
        S.msg = "💬 Hoãn trả lời " + c.name + " (có thay đổi)"; return;
      }
      try { const how = await sendSeq(r); await ask("sent", { conv: c.id, name: c.name, ok: true, text: [r.send, ...(r.items || []).map(x => x.text), r.ask].filter(Boolean).join("\n\n"), how }); S.rn = (S.rn || 0) + 1; S.msg = "💬 Đã trả lời " + c.name; }
      catch (e) { await ask("sent", { conv: c.id, name: c.name, ok: false, text: r.send, err: String(e.message || e) }); S.msg = "⚠ Chưa gửi được cho " + c.name + ": " + String(e.message || e).slice(0, 80); }
      if (c.el) S.hs[c.id] = preview(c.el); delete S.pend[c.id]; save();
    } catch (e) { S.msg = "⚠ " + String(e.message || e).slice(0, 120); }
    finally { chatBusy = false; paint(); }
  }
  // Chẩn đoán cấu trúc Zalo Web (chỉ đọc) gửi về web 1 lần mỗi giờ: để sửa tiện ích khi Zalo đổi giao diện
  let diagAt = 0, beatAt = 0;
  function diag() {
    if (Date.now() - diagAt < 5 * 60e3) return; diagAt = Date.now();
    const c = composer(), root = c?.closest("footer, [class*='chat-input'], [class*='chatInput'], #chatInput");
    const d = { v: chrome.runtime.getManifest().version, hd: S.hd, hdDbg: S.hdDbg, kept: S.kept || [], pend: Object.entries(S.pend || {}).map(([k, p]) => k.slice(0, 20) + ":" + (p.t ? Math.round((Date.now() - p.t) / 6e4) + "p" : "redo") + (p.grp ? "g" : "")).slice(0, 8), gOpen: Object.fromEntries(Object.entries(S.gOpen || {}).map(([g, t]) => [g.slice(0, 14), Math.round((Date.now() - t) / 6e4) + "p trước, " + ((S.gRead || {})[g] || 0) + " bài"])), since: new Date(S.since).toISOString(), hd: S.hd, hdDbg: S.hdDbg, lastOpen: S.lastOpen, out: S.out, rep: S.rep, outDbg: S.outDbg, search: searchOpen(), hidden: document.hidden, idleS: Math.round((Date.now() - lastAct) / 1000), grp: curGroup(), title: (document.querySelector(".threadChat__title")?.innerText || "").split("\n")[0].slice(0, 30), msg: S.msg, n: S.n, since: new Date(S.since).toISOString(), lastRotate: S.lastRotate ? new Date(S.lastRotate).toISOString() : null, convs: [...document.querySelectorAll(".conv-item")].slice(0, 6).map(e => ({ id: (e.id || "").replace(/\d{6,}/g, "#"), cls: String(e.className).slice(0, 120),
        badges: [...e.querySelectorAll("*")].filter(x => /unread|badge|noti|count/i.test(String(x.className))).map(x => String(x.className).slice(0, 60)).slice(0, 4), prevStart: preview(e).slice(0, 6) })),
      composer: c ? { id: c.id, cls: String(c.className).slice(0, 80), dataId: c.getAttribute("data-id") } : null,
      rootCls: root ? String(root.className).slice(0, 80) + "#" + root.id : null,
      btns: root ? [...root.querySelectorAll("[data-id], [title], [aria-label], button")].slice(0, 40).map(e => [e.tagName, e.getAttribute("data-id"), e.getAttribute("title"), e.getAttribute("aria-label"), String(e.className).slice(0, 40)].filter(Boolean).join("|")) : [],
      around: (() => { const r = c?.closest("[class*='chat-input']")?.parentElement?.parentElement?.parentElement; return r ? [...r.querySelectorAll("[icon], [data-translate-inner], [data-id], button")].slice(0, 40).map(e => [e.tagName, e.getAttribute("icon"), e.getAttribute("data-translate-inner"), e.getAttribute("data-id"), String(e.className).slice(0, 40)].filter(Boolean).join("|")) : []; })(),
      sendBtn: (() => { const b = sendBtn(); return b ? [b.tagName, b.getAttribute("data-id"), String(b.className).slice(0, 60)].join("|") : null; })(),
      chatItemCls: [...new Set([...document.querySelectorAll(".chat-item")].map(e => String(e.className).replace(/\s+/g, " ").slice(0, 90)))].slice(0, 6),
      // 1.9.5 (25/12 anh muốn hỏi lại bằng cách bấm "Trả lời" tin gốc trong nhóm): dò cấu trúc nút Trả lời / khung tin (chỉ đọc)
      reply: [...document.querySelectorAll("[icon*='reply' i], [icon*='quote' i], [title*='Trả lời'], [aria-label*='Trả lời'], [data-translate-inner*='REPLY' i], [data-translate-inner*='QUOTE' i], [class*='reply' i], [class*='quote' i]")].slice(0, 12)
        .map(e => [e.tagName, e.getAttribute("icon"), e.getAttribute("title"), e.getAttribute("data-translate-inner"), String(e.className).slice(0, 60), String(e.parentElement?.className || "").slice(0, 50), String(e.closest("[id]")?.id || "").slice(0, 40)].filter(Boolean).join("|")),
      msgCls: [...new Set([...document.querySelectorAll("[class*='chat-message' i], [class*='message-frame' i], [class*='msg-item' i], [data-component='message-content-view'], [class*='card--text' i]")].slice(-30).map(e => e.tagName + "." + String(e.className).replace(/\s+/g, ".").slice(0, 70) + (e.id ? "#" + e.id.slice(0, 30) : "")))].slice(0, 10),
      imgs: IMGS.splice(0), sentIds: [...new Set([...document.querySelectorAll("[data-id^='div_Sent'], [data-id^='div_LastSent']")].map(e => e.getAttribute("data-id")))].slice(0, 8) };
    ask("diag", { d });
  }
  let running = false;
  // 2.0.50 (26/12 19h03 anh: nhắn trên web chờ máy gửi lâu quá): tin ANH gõ trên web gửi NGAY, hỏi web mỗi 5 giây,
  // không chờ máy rảnh 90 giây / giãn cách / tin tới khác. Chỉ hoãn khi anh đang gõ trên chính Zalo máy tính.
  // 2.0.124 (01/01 18h30: tin anh gõ cho "Cn S305.3310 2pn+" không gửi được: người này không nằm trong danh sách đang hiện, web chưa có số,
  // gõ nguyên tên vào ô tìm của Zalo không ra vì dấu chấm, dấu cộng). Tìm lần lượt: danh sách đang hiện → cuộn danh sách → SĐT (web đưa: sổ chat,
  // số trong tên, sổ chủ nhà khớp đúng 1 căn) → ô tìm với: nguyên tên, tên bỏ ký tự đặc biệt, mã căn trong tên.
  // AN TOÀN: 2 người trở lên cùng tên (so theo chữ và số, bỏ dấu) thì KHÔNG gửi; mở ra rồi tên trên đầu khung chat phải KHỚP NGUYÊN VĂN tên cần gửi, không phải nhóm.
  const nguyen = s => String(s || "").normalize("NFC").replace(/\s+/g, " ").trim();
  const zTitle = () => (document.querySelector(".threadChat__title")?.innerText || "").split("\n")[0];
  const TRUNG = n => "có từ 2 người tên giống \"" + n.slice(0, 40) + "\" trên Zalo, không gửi để khỏi nhầm người. Anh mở đúng người trên Zalo máy tính rồi bấm Gửi lại";
  function timQ(name) {   // các chữ thử trong ô tìm, bỏ trùng
    const Q = [name, name.replace(/[^\p{L}\p{N}\s]+/gu, " ").replace(/\s+/g, " ").trim()];
    for (const m of name.matchAll(/\b[A-Za-z]{1,3}\d{2,4}(?:[.\-]\d{2,4})+\b/g)) Q.push(m[0], m[0].replace(/[.\-]/g, ""));
    const seen = new Set(); return Q.filter(q => { const k = key(q); if (!q || k.length < 3 || seen.has(q)) return false; seen.add(q); return true; });
  }
  async function cuonTim(k) {   // cuộn danh sách tìm người trùng tên; trả { c } hoặc { trung: 1 } hoặc {}
    let sc = document.querySelector(".conv-item")?.parentElement; while (sc && !(sc.scrollHeight > sc.clientHeight + 20)) sc = sc.parentElement;
    if (!sc) return {}; const top0 = sc.scrollTop, raw = new Set(); let hit = null, max = 0;
    sc.scrollTop = 0; await sleep(600);
    for (let i = 0; i < 40; i++) {
      const L = convs().filter(x => !x.grp && key(x.name) === k); L.forEach(x => raw.add(nguyen(x.name))); max = Math.max(max, L.length); if (L.length && !hit) hit = L[0];
      if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 5) break; sc.scrollTop += Math.round(sc.clientHeight * 0.8); await sleep(500);
      if (Date.now() - lastAct < 10e3) break; }
    if (max > 1 || raw.size > 1) { sc.scrollTop = top0; return { trung: 1 }; }
    if (!hit) { sc.scrollTop = top0; return {}; }
    const c = convs().find(x => !x.grp && key(x.name) === k); if (c) c.el.scrollIntoView({ block: "center" }); else sc.scrollTop = top0;
    return c ? { c } : {};
  }
  async function timChon(q, k) {   // gõ q vào ô tìm (không chạm ô soạn tin), chọn khi ĐÚNG 1 người trùng tên; trả { ok } | { trung } | {}
    const inp = document.querySelector("#contact-search-input"); if (!inp || inp === composer()) return {};
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    inp.focus(); set.call(inp, q.slice(0, 60)); inp.dispatchEvent(new Event("input", { bubbles: true }));
    let ex = [], last = "", same = 0;
    for (let i = 0; i < 16; i++) { await sleep(500);
      const P = [...document.querySelectorAll(".conv-item, [id^='friend-item'], [id^='contact-item'], .contact-item, .search-item, .friend-item")]
        .filter(e => vis(e) && !/^group-item-/.test(e.id || "") && !e.closest("#q9z") && (e.innerText || "").trim());
      const top = P.filter(e => !P.some(o => o !== e && o.contains(e)));
      ex = top.filter(e => key(candName(e)) === k && !laNhom(candName(e)));
      const sig = top.map(e => key(candName(e))).join("|"); if (ex.length && sig === last) { if (++same >= 2) break; } else { same = 0; last = sig; } }
    // cùng 1 người có thể hiện ở cả mục "Liên hệ" và "Tin nhắn" (2 loại dòng khác nhau) → tính 1; cùng loại dòng mà 2 dòng trùng tên, hoặc 2 tên nguyên văn khác nhau = 2 người → không gửi
    const raw = new Set(ex.map(e => nguyen(candName(e))));
    const loai = e => (e.id || "").replace(/[-_]?[0-9a-f]{4,}.*$/i, "") || String(e.className || "").split(" ")[0], demL = {};
    ex.forEach(e => demL[loai(e)] = (demL[loai(e)] || 0) + 1);
    if (raw.size > 1 || Object.values(demL).some(n => n > 1)) { await clearSearch(); return { trung: 1 }; }
    if (!ex.length) { await clearSearch(); return {}; }
    if (Date.now() - lastAct < 10e3 || inp.value !== q.slice(0, 60)) { await clearSearch(); return { dung: 1 }; }
    const before = zTitle(); clickEl(ex[0]);
    for (let i = 0; i < 12; i++) { await sleep(500); const t = zTitle(); if (t && t !== before) break;
      const mb = [...document.querySelectorAll("button, [role='button'], div")].find(e => e.children.length <= 1 && vis(e) && /^nhắn tin$/i.test((e.innerText || "").trim())); if (mb) clickEl(mb); }
    const close = [...document.querySelectorAll("div,button,span")].find(e => e.children.length === 0 && vis(e) && key(e.innerText) === "dong"); close?.click(); inp.blur();
    await sleep(1500); return { ok: 1 };
  }
  const laNhom = n => GROUPS.some(g => key(g) === key(n)) || !!(S.grpConv || {})["u-" + key(n)];
  async function openAnh(r) {
    const name = nguyen(r.name), k = key(name);
    if (k.length < 2) return { err: "tin không có tên người nhận" };
    if (laNhom(name)) return { err: "đây là nhóm, không gửi" };
    const dung = () => nguyen(zTitle()) === name && !laNhom(name) && !isGroupChat() && !document.querySelector(".conv-item.selected[id^='group-item-']");
    const sai = () => "mở ra \"" + nguyen(zTitle()).slice(0, 40) + "\" không khớp đúng tên \"" + name.slice(0, 40) + "\", không gửi";
    const xong = () => dung() ? { title: name } : { err: sai() };
    if ((composer()?.innerText || "").trim()) return { err: "ô soạn trên Zalo máy tính đang có chữ, thử lại sau" };
    // 1) danh sách đang hiện
    let L = convs().filter(x => !x.grp && key(x.name) === k);
    if (L.length > 1 || new Set(L.map(x => nguyen(x.name))).size > 1) return { err: TRUNG(name) };
    if (L.length === 1) { await openConv(L[0]); return xong(); }
    // 2) cuộn danh sách
    const cu = await cuonTim(k);
    if (cu.trung) return { err: TRUNG(name) };
    if (cu.c) { await openConv(cu.c); return xong(); }
    // 3) SĐT web đưa (sổ chat / số trong tên / sổ chủ nhà khớp đúng 1 căn): kết quả tìm số phải ra đúng người đó, mở xong tên phải khớp nguyên văn
    for (const ph of [...new Set([r.phone2, ...(name.match(/0\d{9}/g) || [])].filter(Boolean))]) {
      const o = await openByPhone(ph, name); if (!o.err) { if (dung()) return { title: name }; await clearSearch(); } }
    // 4) ô tìm: nguyên tên, tên bỏ ký tự đặc biệt, mã căn
    for (const q of timQ(name)) {
      const t = await timChon(q, k);
      if (t.trung) return { err: TRUNG(name) };
      if (t.dung) return { err: "anh đang dùng Zalo máy tính, thử lại sau" };
      if (t.ok) return xong(); }
    return { err: "không tìm ra \"" + name.slice(0, 40) + "\" trên Zalo (đã tìm danh sách, cuộn, số, tên bỏ dấu đặc biệt, mã căn). Anh mở người này trên Zalo máy tính một lần rồi bấm Gửi lại" };
  }
  let anhAt = 0;
  chrome.runtime.onMessage.addListener(m => { if (m?.type === "anhNow") { anhAt = 0; anhTick().catch(() => {}); } });   // 2.0.121: web báo có tin anh gõ → gửi ngay
  async function anhTick() {
    if (!S.on || running || outBusy || chatBusy || document.hidden || Date.now() - anhAt < 5e3) return; anhAt = Date.now();
    const r = await ask("anhout", {}); if (!r?.id) return;
    running = true; outBusy = true;
    try {
      S.msg = "✉️ Gửi tin anh gõ trên web cho " + r.name; paint();
      if (Date.now() - lastAct < 10e3 || (composer()?.innerText || "").trim()) { await ask("outdone", { id: r.id, ok: false, err: "anh đang gõ trên Zalo máy tính, thử lại sau", retry: 1 }); return; }
      // 2.0.124: tìm người theo nhiều cách (danh sách, cuộn, SĐT, ô tìm với tên bỏ ký tự đặc biệt, mã căn); chỉ gửi khi tên mở ra khớp nguyên văn
      const o = await openAnh(r);
      if (o.err) { await ask("outdone", { id: r.id, ok: false, err: o.err }); S.msg = "⚠ " + r.name + ": " + o.err; return; }
      await sleep(400);
      await sendSeq({ ...r, nhanh: 1 }); await ask("outdone", { id: r.id, ok: true, conv: "u-" + key(o.title) }); S.msg = "✉️ Đã gửi tin anh cho " + o.title;
      const me = convs().find(c => key(c.name) === key(o.title)); if (me) { S.hs[me.id] = me.prev; save(); }
    } catch (e) { await ask("outdone", { id: r.id, ok: false, err: String(e.message || e) }); }
    finally { running = false; outBusy = false; paint(); }
  }
  async function tick() {
    // 2.0.122 (01/01: 14h10–17h39 không tin Zalo nào về web mà không ai biết): báo web "tab Zalo còn sống" mỗi 3 phút, kể cả lúc ngưng / tắt
    if (Date.now() - beatAt > 3 * 60e3) { beatAt = Date.now(); ask("zbeat", { on: !!S.on, dg: !!S.dg, hid: document.hidden, v: chrome.runtime.getManifest().version }); }
    if (!S.on || running) return; running = true;
    S.since = Math.max(S.since || 0, Date.now() - 36 * 3600e3);   // chỉ đọc ngược tối đa 36 tiếng
    try {
      // 2.0.46: bảng "Thông tin tài khoản" do máy mở rồi kẹt → anh không đụng Zalo 1 phút thì tự đóng
      if (Date.now() - lastAct > 60e3) { if (profDlg()) await closeDlg(); }
      if (Date.now() - lastAct > IDLE_MS && searchOpen()) await clearSearch();
      // 2.0.120 (31/12 20h32 anh: tạm ngưng tất cả): web bật cờ ngưng → Zalo không đọc nhóm, không chuyển nhóm, không gửi. Tin anh gõ trên web vẫn đi (anhTick riêng).
      if (!S.dgT || Date.now() - S.dgT > 60e3) { const c = await ask("congtac", {}); S.dgT = Date.now(); S.dg = c?.dung !== false; S.aiZ = c?.zalo === true; if (Array.isArray(c?.duyet)) S.dz = c.duyet; }
      await scan(); S.lastScan = Date.now();
      if (S.dg) { const n = await peekOnly(); S.msg = "⏸ Anh tạm ngưng tất cả: chỉ đọc dòng xem trước tin riêng (không mở, không trả lời), không chuyển nhóm" + (n ? `, vừa báo web ${n} tin` : ""); running = false; paint(); return; }
      // Nhường Zalo: lịch Claude (chăm khách/chủ, khai thác) đặt localStorage q9zPause = giờ hết nhường; ô soạn tin đang có chữ cũng không chuyển nhóm
      // 1.6.0: tới phiên FB (máy rảnh, Zalo/FB thay phiên) thì Zalo chỉ đọc, không chuyển nhóm / gửi tin
      const ti = await new Promise(r => chrome.runtime.sendMessage({ type: "turnInfo" }, v => { void chrome.runtime.lastError; r(v || {}); })), turn = ti.turn || "zalo";
      // 1.8.0 (anh chốt 24/12 21h): phiên đổi MỖI 1 TIẾNG theo giờ; giờ FB hoặc ngoài 8h–22h thì Zalo nghỉ (chỉ đọc nhóm đang mở)
      const pause = +(localStorage.getItem("q9zPause") || 0) > Date.now() || (turn !== "zalo" && turn !== "both");   // 2.0.43 song song
      const draft = [...document.querySelectorAll("#richInput, [contenteditable='true']")].some(e => (e.innerText || "").trim());
      S.msg = pause ? (turn === "fb" ? (ti.fovr ? "⏸ FB đang vào trả lời thông báo/tin nhắn (≤6 phút), xong quay lại Zalo" : "⏸ Giờ này là giờ Facebook, đầu giờ sau quay lại Zalo") : turn === "off" ? "⏸ Ngoài giờ 8h–22h, Zalo nghỉ" : "⏸ Đang nhường Zalo cho lịch chăm khách") : S.msg.startsWith("⏸") ? "" : S.msg;
      if (!pause && !ti.ovr && !draft && Date.now() - lastAct > IDLE_MS && Date.now() - S.lastRotate > ROTATE_MS / GROUPS.length) {
        S.lastRotate = Date.now(); S.gi = (S.gi + 1) % GROUPS.length;
        // 2.0.35: nhóm An Tín Gia nào lâu nhất chưa mở (>15 phút) thì mở nhóm đó trước, để giờ Zalo nào cũng đọc đủ 3 nhóm
        { const old = GROUPS.slice(0, 3).filter(g => Date.now() - ((S.gOpen || {})[g] || 0) > 15 * 60e3).sort((a, b) => ((S.gOpen || {})[a] || 0) - ((S.gOpen || {})[b] || 0))[0]; if (old) S.gi = GROUPS.indexOf(old); }
        if (curGroup() !== GROUPS[S.gi] || Date.now() - ((S.gOpen || {})[GROUPS[S.gi]] || 0) > 15 * 60e3) { const ok = await openGroup(GROUPS[S.gi]); if (ok) { S.gOpen = { ...(S.gOpen || {}), [GROUPS[S.gi]]: Date.now() }; S.gRead = { ...(S.gRead || {}), [GROUPS[S.gi]]: ((S.gRead || {})[GROUPS[S.gi]] || 0) }; } S.lastOpen = GROUPS[S.gi] + (ok ? " ✓" : " ✗ " + (document.querySelector(".threadChat__title")?.innerText || "").split("\n")[0].slice(0, 30)); if (ok) { const k = await scan(); S.gRead[GROUPS[S.gi]] += k || 0; save(); } }
      }
      // 2.0.124 (01/01 19h06 anh bật máy chạy chung cho FB + nhập hàng, chưa cho nhắn riêng): công tắc AI Zalo TẮT → tin riêng chỉ đọc DÒNG XEM TRƯỚC
      // như lúc ngưng (không bấm mở → khách không thấy "đã xem" mà không ai trả lời), không học/đổi tên/trả lời bù. Nhóm An Tín Gia vẫn đọc ở trên, tin anh gõ vẫn đi (anhTick).
      if (!S.aiZ) { const n = await peekOnly(); if (!pause) S.msg = "💬 AI Zalo TẮT: tin riêng chỉ đọc dòng xem trước (không mở)" + (n ? `, vừa báo web ${n} tin` : ""); }
      else await chatTick(!pause && !draft && Date.now() - lastAct > 45e3);
      // 2.0.21 (26/12 anh: "sao tin nhắn tới k ưu tiên trả lời"): còn người nhắn riêng đang chờ trả lời thì KHÔNG làm việc chủ động (nhắn chủ động, tìm nguồn căn)
      // 2.0.41 (26/12 17h34 anh: khai thác chủ không chạy): tin chờ của hội thoại đã trôi khỏi danh sách đang hiện (không mở được nữa) bị kẹt mãi
      // → waitIn luôn đúng → chặn hết nhắn chủ động từ 15h52. Dọn tin chờ kẹt >10 phút không còn trong danh sách; hội thoại "mở lại" (t=0) không chặn việc chủ động.
      { const ids = new Set([...convs(), ...groupItems()].map(c => c.id)), nw = Date.now(); let ch = 0;
        for (const id of Object.keys(S.pend || {})) { const p = S.pend[id]; if (!ids.has(id) && (!p.t ? (p.miss || 0) >= 3 || nw - (p.at0 || (p.at0 = nw)) > 30 * 60e3 : nw - p.t > 10 * 60e3)) {   // 2.0.69: việc trả lời bù (t=0) không xoá ngay khi trôi khỏi màn, chatTick sẽ cuộn tìm
          // không để ai mất hút: tin riêng kẹt → đưa lên Việc của anh (web "wait"), web onRedo sẽ mở lại khi hội thoại hiện lại trong danh sách
          if (p.t && !p.grp && !p.told) ask("wait", { conv: id, name: p.n || "", prev: p.p || "(tin chưa đọc được)" });
          S.kept = [...(S.kept || []), (p.n || id).slice(0, 30) + " " + new Date().toTimeString().slice(0, 5)].slice(-10); delete S.pend[id]; ch = 1; } }
        if (ch) save(); S.pendN = Object.keys(S.pend || {}).length; }
      // 2.0.48 (26/12 18h39 anh: "Zalo rảnh quá… việc chưa làm thì cho nó làm"): anh đang tự nói chuyện với 2 người → tin tới liên tục → waitIn luôn đúng, 25 phút không nhắn chủ động.
      // Giờ chỉ chặn việc chủ động khi có tin TỚI HẠN trả lời (đã chờ đủ ~2 phút cho anh) và hội thoại đó anh KHÔNG đang tự nói chuyện (20 phút).
      const anhB = S.anhBusy || {}, waitIn = Object.entries(S.pend || {}).some(([id, p]) => !p.grp && p.t > 0 && Date.now() - p.t >= Math.min(p.w || 0, 140e3) && !(Date.now() - (anhB[id] || 0) < 20 * 60e3));
      // 2.0.21: giờ FB mà có tin riêng tới hạn trả lời → xin nhường Zalo (máy rảnh); đang được nhường mà hết tin chờ → trả lại FB
      const ready = Object.values(S.pend || {}).some(p => !p.grp && p.t > 0 && Date.now() - p.t >= p.w);   // 2.0.36: hội thoại "mở lại" (t=0) không đủ lý do để FB nhường
      chrome.runtime.sendMessage({ type: "zstate", wait: waitIn }, () => void chrome.runtime.lastError);
      // 2.0.28: ghi nhật ký mỗi lần FB nhường Zalo (để kiểm được)
      if (ti.ovr && !S.ovrAt) { S.ovrAt = Date.now(); S.ovrRn = S.rn || 0; save(); ask("nhuong", { ben: "zalo", ev: "bat" }); }
      if (!ti.ovr && S.ovrAt) { ask("nhuong", { ben: "zalo", ev: "het", phut: Math.round((Date.now() - S.ovrAt) / 6e4), tl: (S.rn || 0) - (S.ovrRn || 0) }); S.ovrAt = 0; save(); }
      if (((ti.base === "fb" && !ti.ovr) || ti.fovr) && ready && Date.now() - (S.wantAt || 0) > (ti.fovr ? 20e3 : 120e3)) { S.wantAt = Date.now(); chrome.runtime.sendMessage({ type: "zaloWant" }, () => void chrome.runtime.lastError); }
      if (ti.ovr && !waitIn && !chatBusy) chrome.runtime.sendMessage({ type: "zaloDone" }, () => void chrome.runtime.lastError);
      if (waitIn && !pause) S.msg = "💬 Có tin tới đang chờ trả lời: làm trước, việc chủ động đợi";
      if (!chatBusy && !waitIn && !ti.ovr) await outTick(!pause && !draft && !document.hidden && Date.now() - lastAct > IDLE_MS);
      if (!chatBusy && !outBusy && !waitIn && !ti.ovr) await srcTick(!pause && !draft && !document.hidden && Date.now() - lastAct > IDLE_MS);
      diag();
    } catch (e) { S.msg = "⚠ " + String(e.message || e).slice(0, 120); }
    running = false; paint();
  }
  chrome.storage.local.get("q9z", ({ q9z }) => { Object.assign(S, q9z || {}); document.body.appendChild(box); paint();
    // 2.0.35 (26/12 13h: hôm nay 3 nhóm chỉ đọc được 3 bài) → đọc bù 1 lần từ 21h48 tối 25/12 (giữ danh sách bài đã gửi nên không nhập trùng)
    if (!S.cu2612) { S.cu2612 = 1; S.since = Math.min(S.since || Date.now(), Date.parse("2026-12-25T14:48:00Z")); S.gOpen = {}; S.lastRotate = 0; save(); }
    (async () => { await sleep(4000); for (;;) { await tick(); await sleep(SCAN_MS); } })();
    (async () => { await sleep(6000); for (;;) { await anhTick().catch(() => {}); await sleep(5000); } })(); });
})();
