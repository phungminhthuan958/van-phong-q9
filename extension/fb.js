// 24/12 spec mục 16: đọc bài trong nhóm Facebook, gửi về web phân loại + chọn căn → Draft.
// 1.5.0 (24/12 20h15 anh dặn "tự đăng tự duyệt như zalo"): nút "Tự chạy" → tab FB này tự dạo nhóm, tự bình luận bài khách/sales/chủ,
// tự đăng căn Giá tốt vào nhóm. KHÔNG tự nhắn riêng người lạ (tin nhắn vẫn là nháp). Chỉ chạy 8h–22h, lúc máy rảnh ≥2 phút,
// ≤12 lần đăng/bình luận mỗi giờ, cách nhau 3–6 phút. FB báo chặn/hạn chế → tự TẮT. Không lưu mật khẩu/khoá nào.
(() => {
  if (window.__q9fb) return; window.__q9fb = 1;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const box = document.createElement("div");
  box.id = "q9fb";
  box.innerHTML = `<style>
#q9fb{position:fixed;left:6px;bottom:6px;z-index:2147483000;font:13px/1.4 Roboto,Segoe UI,Arial,sans-serif;color:#1f2328}
#q9fb .bar{display:flex;gap:6px;align-items:center;background:#16325c;color:#fff;border-radius:8px;padding:6px 8px;box-shadow:0 6px 20px rgba(0,0,0,.25)}
#q9fb button{font:inherit;border:1px solid #d0d5dd;background:#fff;color:#1f2328;border-radius:6px;padding:5px 9px;cursor:pointer}
#q9fb .bar button{background:#e8692c;border-color:#e8692c;color:#fff;font-weight:600}
#q9fb .st{max-width:260px;font-size:12px;opacity:.9}
#q9fb .ls{margin-bottom:8px;width:min(420px,92vw);max-height:60vh;overflow:auto;background:#fff;border:1px solid #d0d5dd;border-radius:8px;box-shadow:0 10px 30px rgba(0,0,0,.2);padding:8px;display:grid;gap:8px}
#q9fb .it{border:1px solid #e4e7ec;border-radius:6px;padding:8px;display:grid;gap:6px}
#q9fb .it b{font-size:12px;color:#16325c}#q9fb pre{white-space:pre-wrap;margin:0;font:12.5px/1.45 inherit;max-height:140px;overflow:auto;background:#f6f7f9;padding:6px;border-radius:4px}
#q9fb .row{display:flex;gap:6px;flex-wrap:wrap}
#q9fb .pill{display:none;align-items:center;gap:5px;background:#16325c;color:#fff;border-radius:12px;padding:3px 9px 3px 7px;font-size:11.5px;font-weight:700;cursor:pointer;opacity:.75;box-shadow:0 2px 8px rgba(0,0,0,.2)}
#q9fb .pill:hover{opacity:1}#q9fb .pill i{width:7px;height:7px;border-radius:50%;background:#98a2b3}#q9fb .pill i.on{background:#3ecf8e}
#q9fb.min .bar,#q9fb.min .ls{display:none!important}#q9fb.min .pill{display:inline-flex}</style>
<div class="pill" title="Q9 trợ lý FB: bấm để mở"><i></i>Q9</div>
<div class="ls" hidden></div>
<div class="bar"><b>Q9</b><button type="button" data-go>Đọc bài nhóm này</button><button type="button" data-auto style="background:#fff;color:#16325c;border-color:#fff">Tự chạy: TẮT</button><span class="st">Mở 1 nhóm FB rồi bấm đọc.</span><button type="button" data-tg style="background:#fff;color:#16325c;border-color:#fff">▤</button><button type="button" data-min title="Thu gọn" style="background:transparent;border-color:transparent;color:#fff;padding:5px 4px">✕</button></div>`;
  // 24/12 20h50 anh dặn để chỗ hợp lý, ít đụng tới → mặc định thu gọn thành nút nhỏ "Q9" góc trái dưới
  box.classList.toggle("min", localStorage.getItem("q9fbOpen") !== "1");
  box.querySelector(".pill").onclick = () => { box.classList.remove("min"); localStorage.setItem("q9fbOpen", "1"); };
  const st = t => { box.querySelector(".st").textContent = t; };
  const ls = box.querySelector(".ls");
  const KIND = { khach_tim: "Khách tìm căn", sales_tim: "Sales tìm căn", chu_dang: "Chủ đăng căn" };
  const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function show(drafts) {
    ls.hidden = !drafts.length;
    ls.innerHTML = drafts.map((d, i) => `<div class="it" data-i="${i}"><b>${KIND[d.kind] || d.kind}</b>
      ${d.comment ? `<pre>${esc(d.comment)}</pre>` : ""}${d.inbox ? `<div style="font-size:12px;color:#475467">Tin nhắn riêng: ${esc(d.inbox)}</div>` : ""}
      <div class="row"><button type="button" data-open>Tới bài</button>${d.comment ? `<button type="button" data-cc>Chép bình luận</button>` : ""}${d.inbox ? `<button type="button" data-ci>Chép tin nhắn</button>` : ""}<button type="button" data-done>Đã đăng</button><button type="button" data-skip>Bỏ</button></div></div>`).join("");
    ls.onclick = async e => {
      const it = e.target.closest(".it"); if (!it) return; const d = drafts[+it.dataset.i];
      if (e.target.closest("[data-open]")) { const a = $$(`a[href*="${new URL(d.url).pathname.split("/").filter(Boolean).pop()}"]`)[0]; a ? a.closest('[aria-posinset],[role="article"]')?.scrollIntoView({ block: "center" }) : window.open(d.url, "_blank"); }
      if (e.target.closest("[data-cc]")) { await navigator.clipboard.writeText(d.comment); st("Đã chép bình luận: bấm ô Bình luận dưới bài rồi Ctrl+V"); }
      if (e.target.closest("[data-ci]")) { await navigator.clipboard.writeText(d.inbox); st("Đã chép tin nhắn: mở Messenger/Zalo người đăng rồi Ctrl+V"); }
      const fin = e.target.closest("[data-done]") ? "done" : e.target.closest("[data-skip]") ? "skip" : "";
      if (fin) { chrome.runtime.sendMessage({ type: "ask", kind: "fbdone", payload: { url: d.url, status: fin } }, () => void chrome.runtime.lastError); drafts.splice(+it.dataset.i, 1); show(drafts); }
    };
  }
  // 2.0.8 (25/12 16h mọi nhóm "không đọc được bài"): FB giờ để link giờ đăng dạng "?__cft__…", chỉ điền link bài khi rê chuột vào → giả rê chuột trước khi đọc
  async function warm() {
    let n = 0;
    for (const A of $$('[role="feed"] > div, div[aria-posinset]').filter(a => a.offsetHeight > 80)) for (const x of $$('a[href^="?"], a[href="#"]', A).slice(0, 2)) {
      const r = x.getBoundingClientRect(), o = { bubbles: true, clientX: r.x + 2, clientY: r.y + 2 };
      ["pointerover", "pointerenter", "mouseover", "mouseenter", "pointermove", "mousemove"].forEach(t => x.dispatchEvent(new (t.startsWith("pointer") ? PointerEvent : MouseEvent)(t, o)));
      x.dispatchEvent(new FocusEvent("focusin", { bubbles: true })); n++;
    }
    if (n) await new Promise(r => setTimeout(r, 2500));
  }
  function grab() {
    let arts = $$('[role="feed"] > div, div[aria-posinset]').filter(a => a.offsetHeight > 80);
    arts = arts.filter(a => !arts.some(b => b !== a && a.contains(b)));   // trang tìm kiếm lồng 2 lớp → lấy lớp trong
    const out = [], seen = new Set();
    for (const a of arts) {
      const ln = $$('a[href*="/posts/"], a[href*="/permalink/"], a[href*="story_fbid"]', a)[0];
      let url;
      if (ln) { try { const u = new URL(ln.href, location.href); url = u.origin + u.pathname + (u.searchParams.get("story_fbid") ? "?story_fbid=" + u.searchParams.get("story_fbid") + "&id=" + (u.searchParams.get("id") || "") : ""); } catch { continue; } }
      else {   // 2.0.28 (26/12): trang Tìm kiếm FB không có link bài (rê chuột cũng không ra) → lấy mã bài từ ảnh (set=pcb.<id>) + mã nhóm; bài chữ thì mã tạm theo nội dung
        const gid = (($$('a[href*="/groups/"]', a)[0]?.getAttribute("href") || "").match(/groups\/([^/?#]+)/) || [])[1]; if (!gid) continue;
        let pcb = ""; for (const ph of $$('a[href*="/photo"]', a)) { try { const st = new URL(ph.href, location.href).searchParams.get("set") || ""; if (/^pcb\.\d+$/.test(st)) { pcb = st.slice(4); break; } } catch {} }
        if (pcb) url = "https://www.facebook.com/groups/" + gid + "/posts/" + pcb + "/";
        else { const tx = ($('[data-ad-rendering-role="story_message"]', a)?.innerText || "").trim(); if (tx.length < 15) continue; let h = 0; for (const ch of tx.slice(0, 300)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; url = "https://www.facebook.com/groups/" + gid + "/?q9post=" + h.toString(36); }
      }
      url = url.replace("://web.", "://www.").replace("://m.", "://www."); if (seen.has(url)) continue; seen.add(url);
      const msg = $('[data-ad-rendering-role="story_message"], [data-ad-preview="message"], [data-ad-comet-preview="message"]', a);
      const text = (msg ? msg.innerText : $$('div[dir="auto"]', a).map(x => x.innerText).sort((x, y) => y.length - x.length)[0] || "").trim();
      if (text.length < 15) continue;
      const al = (!ln && $$('a[href*="/user/"]', a).find(x => (x.innerText || "").trim())) || $('h2 a, h3 a, h4 a, strong a', a), author = (al?.innerText || "").trim().slice(0, 80);   // tìm kiếm: h2 là tên nhóm, người đăng ở link /user/
      const ah = al?.href || "", aid = (ah.match(/\/user\/(\d+)/) || ah.match(/[?&]id=(\d+)/) || [])[1] || vanity(ah);   // 25/12: id người đăng để nhắn riêng
      const atT = ln ? (ln.innerText || ln.getAttribute("aria-label") || "") : ($$("span", a).map(x => x.innerText.trim()).find(x => /^(\d+\s*(phút|giờ|ngày|tuần)|Hôm qua|Vừa xong)/.test(x)) || "");
      out.push({ url, aid, text: text.slice(0, 3000), author, at: atT.trim().slice(0, 40) });
    }
    return out;
  }
  async function run() {
    if (!/\/groups\//.test(location.pathname)) return st("Hãy mở trang 1 nhóm Facebook trước");
    st("Đang đọc bài…");
    for (let k = 0; k < 6; k++) {   // mở "Xem thêm" để đọc đủ bài, cuộn xuống tải thêm bài
      $$('div[role="button"]').filter(b => /^(Xem thêm|See more)$/i.test(b.innerText.trim())).slice(0, 20).forEach(b => b.click());
      await sleep(700); scrollBy(0, innerHeight * 1.5); await sleep(1600);
    }
    $$('div[role="button"]').filter(b => /^(Xem thêm|See more)$/i.test(b.innerText.trim())).slice(0, 20).forEach(b => b.click()); await sleep(800);
    await warm(); const posts = grab(); if (!posts.length) return st("Không đọc được bài nào (FB đổi giao diện?)");
    const grp = ($("h1")?.innerText || document.title).trim().slice(0, 120);
    st(`Đã đọc ${posts.length} bài, đang chờ web phân loại…`);
    chrome.runtime.sendMessage({ type: "ask", kind: "fb", payload: { grp, posts } }, res => {
      if (chrome.runtime.lastError) return st("Mất kết nối tiện ích: tải lại trang này");
      if (!res || res.why) return st(res?.why || "Web chưa trả lời");
      st(`${res.n} bài · ${res.fresh ?? 0} bài mới · ${res.drafts.length} bản nháp`); show(res.drafts || []);
    });
  }

  /* ===================== 1.5.0 TỰ CHẠY ===================== */
  const ask = (kind, payload) => new Promise(r => chrome.runtime.sendMessage({ type: "ask", kind, payload }, res => r(chrome.runtime.lastError ? { why: "Mất kết nối tiện ích" } : (res || { why: "Web chưa trả lời" }))));
  // 2.0.114 (31/12 anh: công tắc tự nhắn trên web): mọi tin Messenger AI tự gửi phải hỏi công tắc web; hỏi không được = TẮT. Tin anh gõ trên web (fbanh) vẫn đi.
  const moFb = async () => { try { const r = await ask("congtac", {}); return r?.fb === true; } catch { return false; } };
  const bgsleep = ms => new Promise(r => chrome.runtime.sendMessage({ type: "sleep", ms }, () => { void chrome.runtime.lastError; r(); }));   // tab ẩn Chrome vẫn hẹn đúng giờ
  const wait = async (fn, ms = 10000) => { for (let t = 0; t < ms; t += 400) { const v = fn(); if (v) return v; await bgsleep(400); } return null; };
  const KEY = "q9fbA", HOUR_MAX = 18, GAP = () => (2 + Math.random() * 2) * 60e3, READ_GAP = 60e3;
  const load = () => new Promise(r => chrome.storage.local.get(KEY, o => r(Object.assign({ on: false, tab: 0, groups: [], gAt: 0, gi: 0, cq: [], acts: [], next: 0, lastRead: 0, step: null, msg: "", nC: 0, nP: 0, kind: "" }, o[KEY] || {}))));
  const store = A => new Promise(r => chrome.storage.local.set({ [KEY]: A }, r));
  let MY = 0, BUSY = false;
  chrome.runtime.sendMessage({ type: "me" }, r => { void chrome.runtime.lastError; MY = r?.tab || 0; });
  const autoBtn = box.querySelector("[data-auto]");
  async function paintAuto() { const A = await load(); autoBtn.textContent = "Tự chạy: " + (A.on ? (A.tab === MY ? "BẬT" : "BẬT (tab khác)") : "TẮT"); box.querySelector(".pill i").classList.toggle("on", !!A.on); box.querySelector(".pill").title = "Q9 trợ lý FB · " + (A.on ? "đang tự chạy" : "tắt") + (A.msg ? " · " + A.msg : ""); if (A.on && A.msg) st(A.msg); }
  autoBtn.onclick = async () => { const A = await load(); A.on = !(A.on && A.tab === MY); A.tab = MY; A.step = null; A.msg = A.on ? "Đã bật. Máy rảnh 2 phút là tab này tự chạy (8h–22h)." : "Đã tắt tự chạy"; await store(A); paintAuto(); };
  const blocked = () => /tạm thời bị chặn|bị hạn chế|đã chặn tính năng|temporarily blocked|you're restricted|we limit how often|hạn chế tần suất|có vẻ như bạn đang lạm dụng|xác nhận danh tính|checkpoint/i.test($$('[role="dialog"], [role="alert"], [role="alertdialog"]').map(e => e.innerText).join(" ").slice(0, 20000)) || /checkpoint/.test(location.pathname);
  // 2.0.61 (27/12 11h09 anh chụp màn hình): bình luận đã gửi nhưng ô còn sót chữ → chuyển trang bị kẹt hộp "Rời khỏi trang?" → xoá ô bình luận còn chữ + đóng hộp FB trước khi chuyển trang
  const clearBoxes = async () => { for (const ed of $$('[role="textbox"][contenteditable="true"]').filter(e => (e.innerText || "").trim())) { ed.focus(); document.execCommand("selectAll", false); document.execCommand("delete", false); }
    await bgsleep(300); $$('div[role="dialog"] [role="button"]').filter(b => /^(Rời khỏi Trang|Leave Page|Rời khỏi|Leave)$/i.test((b.innerText || "").trim())).forEach(b => b.click()); };
  // 2.0.117 (phiên máy soát): anh đang bấm/gõ trong chính tab FB thì không tự chuyển trang (leave xoá ô gõ → mất chữ anh đang gõ)
  let anhAt = 0; ["mousedown", "keydown", "wheel"].forEach(t => addEventListener(t, e => { if (e.isTrusted) anhAt = Date.now(); }, true));
  const anhDung = () => Date.now() - anhAt < 60e3;
  const leave = async url => { await clearBoxes(); await bgsleep(400); location.href = url; };
  // 2.0.65 (27/12 14h31 anh: bình luận bài khách/chủ rồi mà không inbox): link người đăng dạng facebook.com/ten.nguoi (không có số id) → trước bỏ trống aid nên không nhắn được; giờ lấy tên tài khoản (messages/t/<tên> vẫn mở được)
  const vanity = h => { try { const u = new URL(h, location.href); const seg = u.pathname.split("/").filter(Boolean); if (seg.length !== 1 || /^(groups|profile\.php|pages|watch|events|marketplace|hashtag|stories|reel|photo|permalink\.php|share)$/i.test(seg[0])) return ""; return /^[A-Za-z0-9.]{5,60}$/.test(seg[0]) ? seg[0] : ""; } catch { return ""; } };
  const paste = (ed, text) => { ed.focus(); document.execCommand("selectAll", false); document.execCommand("delete", false); const dt = new DataTransfer(); dt.setData("text/plain", text); ed.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); };
  const vis = e => e && e.offsetParent !== null;
  async function collectGroups(A) {
    // 1.6.1: cuộn tới khi danh sách nhóm hết dài thêm (tab bị che thì FB tải chậm → lần đầu chỉ ra 32 nhóm)
    const cnt = () => new Set($$('a[href*="/groups/"]').map(a => a.href.split("?")[0])).size;
    for (let i = 0, last = 0, same = 0; i < 40 && same < 4; i++) { scrollTo(0, document.body.scrollHeight); window.dispatchEvent(new Event("scroll")); await bgsleep(1500); const c = cnt(); same = c === last ? same + 1 : 0; last = c; }
    const m = new Map();
    for (const a of $$('a[href*="/groups/"]')) { const x = a.href.match(/\/groups\/([^/?#]+)\/?(?:[?#]|$)/); if (!x || /^(joins|feed|discover|create|notifications|search)$/.test(x[1])) continue;
      const t = (a.innerText || "").trim().split("\n")[0]; if (!m.has(x[1]) || (t && !/^Xem nhóm$/i.test(t) && !m.get(x[1]))) m.set(x[1], /^Xem nhóm$/i.test(t) ? (m.get(x[1]) || "") : t.slice(0, 120)); }
    const old = A.groups || [], got = [...m].map(([id, name]) => ({ id, name }));
    A.groups = got.length >= old.length * 0.8 ? [...got, ...old.filter(o => !m.has(o.id))] : [...old, ...got.filter(g => !old.some(o => o.id === g.id))];
    A.gAt = A.groups.length < 120 ? Date.now() - 3 * 864e5 + 3600e3 : Date.now();   // ít nhóm quá (FB tải thiếu) → 1 tiếng sau lấy lại A.msg = `Đã lấy ${A.groups.length} nhóm anh tham gia, bắt đầu đọc nhóm`;
  }
  const rnd = (a, b) => a + Math.random() * (b - a);
  // 24/12 20h50 anh dặn: FB lướt như người thật: cuộn từng đoạn, dừng đọc, gặp bài hợp thì bình luận ngay trong nhóm
  async function humanScroll(ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      window.scrollBy({ top: rnd(180, 520), behavior: "smooth" }); await bgsleep(rnd(1200, 3800));
      if (Math.random() < 0.15) await bgsleep(rnd(3000, 7000));                       // dừng đọc 1 bài
      if (Math.random() < 0.08) { window.scrollBy({ top: -rnd(150, 350), behavior: "smooth" }); await bgsleep(rnd(1000, 2500)); }   // lướt ngược lại xíu
      $$('div[role="button"]').filter(b => /^(Xem thêm|See more)$/i.test(b.innerText.trim()) && vis(b)).slice(0, 3).forEach(b => b.click());
      if (SEEN) { await warm().catch(() => {}); await bgsleep(400); for (const p of grab()) addSeen(p); }
    }
  }
  // 2.0.56 (26/12 19h45 anh: "vô FB là thấy khách/sales đang tìm, em lướt mà không thấy"): FB chỉ giữ vài bài đang hiện trong trang,
  // bài đã lướt qua bị gỡ khỏi trang → trước đây đọc SAU khi lướt xong chỉ còn 2–3 bài/lượt. Giờ gom bài TRONG LÚC lướt.
  let SEEN = null;
  const addSeen = p => { const k = p.text.replace(/\s+/g, " ").slice(0, 160), o = SEEN.get(k);   // cùng bài: giữ bản có link bài thật / chữ dài hơn
    if (!o || (/\/posts\/\d/.test(p.url) && !/\/posts\/\d/.test(o.url)) || p.text.length > o.text.length) SEEN.set(k, o && !/\/posts\/\d/.test(p.url) && /\/posts\/\d/.test(o.url) ? { ...p, url: o.url } : p); };
  const artOf = url => { const id = new URL(url).pathname.split("/").filter(Boolean).pop() || ""; const a = id && $$(`a[href*="${id}"]`)[0]; return a?.closest('div[aria-posinset], [role="article"]') || null; };
  async function cmtInFeed(art, text) {
    art.scrollIntoView({ behavior: "smooth", block: "center" }); await bgsleep(rnd(3000, 6000));   // đọc bài trước khi bình luận
    let ed = $$('[role="textbox"][contenteditable="true"]', art).find(vis);
    if (!ed) { const b = $$('[role="button"]', art).find(x => /^(Bình luận|Comment)$/i.test((x.innerText || "").trim()) || /^(Viết bình luận|Leave a comment)/i.test(x.getAttribute("aria-label") || ""));
      if (!b) return { ok: false, note: "Không thấy nút Bình luận" }; b.click();
      ed = await wait(() => $$('[role="textbox"][contenteditable="true"]', art).find(vis) || $$('div[role="dialog"] [role="textbox"][contenteditable="true"]').find(e => vis(e) && /bình luận|comment/i.test(e.getAttribute("aria-label") || "")), 8000); }
    if (!ed) return { ok: false, note: "Không mở được ô bình luận" };
    const r = await guiCmt(ed, text);
    const dlg = ed.closest('div[role="dialog"]'); if (dlg) { await bgsleep(1500); dlg.querySelector('[aria-label^="Đóng"], [aria-label^="Close"]')?.click(); }
    return r;
  }
  /* 2.0.127 (02/01/2027 11h31 anh: "xử lý cho triệt để, không muốn tình trạng nào lỗi hay hỏng"):
     - tab FB bị che thì Facebook không vẽ ô bình luận → đưa tab lên (chỉ khi máy rảnh), chưa lên được thì để bài lại hàng chờ, không tính hỏng
     - gửi xong phải THẤY bình luận của mình dưới bài mới tính là xong; đã bấm gửi mà chưa thấy thì lần sau chỉ tìm lại, không gửi lần hai
     - bài đã xoá, đã khoá bình luận → bỏ, ghi lý do riêng */
  const LACMT = /^(Bình luận|Phản hồi|Trả lời|Comment|Reply)/i, TOI = /(dưới tên|của|by)\s+(Phùng\s+)?Minh Thuận(\s|$)/i;
  const nhan = e => String(e?.getAttribute("aria-label") || "").normalize("NFC"), gonC = x => String(x || "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const oChu = () => $$('[role="textbox"][contenteditable="true"]').filter(vis);
  const khungBai = () => $$('div[role="dialog"]').filter(d => d.querySelector('[role="article"], [role="textbox"]')).pop() || $('[role="main"]') || document.body;
  const thayCmt = text => { const k = gonC(text).slice(0, 40); return k && $$('[role="article"]').find(x => LACMT.test(nhan(x)) && gonC(x.innerText).includes(k)); };
  async function hienTab() {
    if (!document.hidden) return true;
    chrome.runtime.sendMessage({ type: "hienFb" }, () => void chrome.runtime.lastError);
    const ok = !!(await wait(() => !document.hidden, 10000)); if (ok) await bgsleep(2500); return ok;
  }
  const baiDong = () => { const t = (khungBai().innerText || "").normalize("NFC");
    if (/hiện không xem được nội dung này|nội dung này hiện không|trang này không hiển thị|content isn't available|page isn't available/i.test(t) && !$('[role="article"]')) return "Bài đã xoá hoặc ẩn";
    if (/(đã tắt|đã khoá|đã khóa) (tính năng |phần )?bình luận|không thể bình luận|(turned off|disabled) comment|comments? (have been |are )?turned off/i.test(t) && !oChu().length) return "Bài đã khoá bình luận"; return ""; };
  // tìm bình luận của mình: cuộn hết bình luận của bài (bình luận mình hay nằm dưới cùng)
  async function timCmtToi(text, reply) {
    const co = () => thayCmt(text) || (!reply && $$('[role="article"]').find(x => /^(Bình luận|Comment)/i.test(nhan(x)) && TOI.test(nhan(x))));
    for (let i = 0, last = -1, same = 0; i < 14 && same < 3; i++) {
      const x = co(); if (x) return x; const box = khungBai(), n = $$('[role="article"]', box).length; same = n === last ? same + 1 : 0; last = n;
      $$('[role="button"]', box).filter(b => /^(Xem thêm bình luận|Xem bình luận trước|Xem thêm \d+ bình luận|View more comments)/i.test((b.innerText || "").trim())).slice(0, 2).forEach(b => b.click());
      const sc = [...box.querySelectorAll("div")].find(d => d.scrollHeight > d.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(d).overflowY));
      if (sc) sc.scrollBy({ top: 1400, behavior: "smooth" }); else scrollBy({ top: 1400, behavior: "smooth" }); await bgsleep(rnd(1200, 2000));
    }
    return co() || null;
  }
  async function guiCmt(ed, text) {
    ed.scrollIntoView({ block: "center" }); ed.focus(); await bgsleep(Math.min(5000, 1000 + text.length * 25));
    const k = gonC(text).slice(0, 20), co = () => gonC(ed.innerText).includes(k);
    paste(ed, text); if (!(await wait(co, 4000))) { ed.click(); ed.focus(); paste(ed, text); if (!(await wait(co, 5000))) return { ok: false, note: "Không dán được chữ vào ô bình luận" }; }
    await bgsleep(rnd(1200, 2500));
    ["keydown", "keypress", "keyup"].forEach(t => ed.dispatchEvent(new KeyboardEvent(t, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true })));
    const trong = () => !ed.isConnected || !(ed.innerText || "").trim();
    if (!(await wait(() => trong() || thayCmt(text), 7000))) { const b = ed.closest("form, div")?.parentElement?.querySelector('[aria-label="Bình luận"], [aria-label="Comment"], [aria-label="Đăng"], [aria-label="Trả lời"]'); b?.click(); await wait(() => trong() || thayCmt(text), 6000); }
    if (await wait(() => thayCmt(text), 12000)) return { ok: true };
    return { ok: false, daGui: 1, note: trong() ? "Đã bấm gửi nhưng chưa thấy bình luận hiện dưới bài" : "Bấm gửi bình luận không ăn" };
  }
  // 1.8.1 (24/12 21h15 anh dặn): bài nhiều bình luận → mở xem bình luận, khách/chủ hay xuất hiện ở đó → trợ lý đọc từng bình luận
  // FB 12/2026: số bình luận nằm ở aria-label nút "Bình luận về bài viết của X, 12 bình luận"
  const cmtBtn = a => $$('[role="button"][aria-label]', a).find(x => /[,·]\s*[\d.,]+\s*[KkN]?\s*(bình luận|comments?)$/i.test(x.getAttribute("aria-label")));
  const nCmt = a => { const t = (cmtBtn(a)?.getAttribute("aria-label") || "").match(/([\d.,]+)\s*([KkN]?)\s*(bình luận|comments?)$/i); if (!t) return 0;
    const n = parseFloat(t[1].replace(",", ".")); return t[2] ? n * 1000 : n; };
  async function openCmts(art) {
    art.scrollIntoView({ behavior: "smooth", block: "center" }); await bgsleep(rnd(2500, 5000));
    const b = cmtBtn(art); if (!b) return null;
    const before = $$('div[role="dialog"]').length, href0 = location.href; b.click(); await bgsleep(3000);
    const dlg = await wait(() => { const D = $$('div[role="dialog"]'); return D.length > before && D[D.length - 1].querySelector('[role="article"]') ? D[D.length - 1] : null; }, 6000);
    const nav = location.href !== href0;   // FB có khi mở hẳn trang bài viết
    const box = dlg || (nav ? $('[role="main"]') || document.body : art);
    for (let k = 0; k < 5; k++) {   // đọc dần như người: cuộn, mở thêm bình luận/phản hồi
      const more = $$('[role="button"]', box).filter(x => /^(Xem thêm bình luận|Xem bình luận trước|Xem thêm \d+ bình luận|Xem tất cả \d+ phản hồi|Xem \d+ phản hồi|\d+ phản hồi|View more comments|View \d+ repl)/i.test((x.innerText || "").trim())).slice(0, 3);
      more.forEach(x => x.click()); await bgsleep(rnd(1800, 3500));
      const sc = [...box.querySelectorAll("div")].find(d => d.scrollHeight > d.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(d).overflowY));
      if (sc) sc.scrollBy({ top: rnd(250, 600), behavior: "smooth" }); else scrollBy({ top: rnd(250, 500), behavior: "smooth" });
      await bgsleep(rnd(1500, 3500)); if (!more.length && k >= 2) break;
    }
    $$('div[role="button"]', box).filter(x => /^(Xem thêm|See more)$/i.test((x.innerText || "").trim())).slice(0, 20).forEach(x => x.click()); await bgsleep(800);
    const C = $$('[role="article"]', box).filter(x => /^(Bình luận|Phản hồi|Comment|Reply)/i.test(x.getAttribute("aria-label") || "")).map(x => {
      const ln = $$('a[href*="comment_id"]', x)[0]; let cid = ""; try { cid = new URL(ln.href).searchParams.get("reply_comment_id") || new URL(ln.href).searchParams.get("comment_id") || ""; } catch {}
      const text = $$('div[dir="auto"]', x).map(d => d.innerText.trim()).sort((p, q) => q.length - p.length)[0] || "";
      const author = (x.querySelector('a[role="link"] span, a span')?.innerText || (x.getAttribute("aria-label") || "").replace(/^(Bình luận|Phản hồi) của\s*/i, "")).trim().slice(0, 80);
      return { el: x, cid, text, author };
    }).filter(c => c.cid && c.text.length >= 12);
    return { dlg, box, C, nav };
  }
  async function replyCmt(c, text) {
    const b = $$('[role="button"]', c.el).find(x => /^(Phản hồi|Trả lời|Reply)$/i.test((x.innerText || "").trim())); if (!b) return { ok: false, note: "Không thấy nút Phản hồi" };
    c.el.scrollIntoView({ behavior: "smooth", block: "center" }); await bgsleep(rnd(2000, 4000));
    const ed = await timOTraLoi(c.el, b); if (!ed) return { ok: false, note: "Không mở được ô phản hồi" };
    return guiCmt(ed, text);
  }
  // 2.0.127: ô "… dưới tên …" là ô của BÀI, không phải ô trả lời → lấy ô mới mở ra, hoặc ô "với vai trò / phản hồi" gần bình luận đó nhất
  async function timOTraLoi(el, b) {
    const truoc = new Set(oChu()), gan = L => L.sort((p, q) => Math.abs(p.getBoundingClientRect().top - el.getBoundingClientRect().bottom) - Math.abs(q.getBoundingClientRect().top - el.getBoundingClientRect().bottom))[0];
    const tim = () => { const L = oChu(), M = L.filter(e => !truoc.has(e) && !/^(Bình luận|Trả lời) dưới tên|^Comment as/i.test(nhan(e))); return gan(M) || gan(L.filter(e => /với vai trò|phản hồi|reply/i.test(nhan(e)) || el.contains(e))); };
    for (let i = 0; i < 2; i++) { b.click(); const ed = await wait(tim, 8000); if (ed) return ed; }
    return null;
  }
  // 2.0.75 (28/12 anh): chỉ dạo nhóm CĂN HỘ Vinhomes Q9, bỏ nhóm chợ / phòng trọ / rao vặt (giống nhomCanHo trên web)
  const gkx = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]/g, "");
  const canHo = L => { const r = (L || []).filter(g => g && (g.id === "vinhomegrandparktpthuduc" || (/vinhome|grandpark|vhgp|masteri|lumiere|glory|beverly|origami|rainbow|opus/.test(gkx(g.name)) && !/chợ|ph[oò]ng tr[oọ]|nh[aà] nguy[eê]n c[aă]n|review|thanh l[yý]|vi[eệ]c l[aà]m|tuy[eể]n d[uụ]ng|t[iì]m vi[eệ]c|lao đ[oộ]ng/i.test(String(g.name || "").normalize("NFC"))))); return r.length ? r : (L || []); };
  const TIM = ["cần thuê căn hộ vinhomes grand park", "cần tìm căn hộ vinhomes grand park", "tìm căn 1pn vinhomes grand park", "cần thuê gấp vinhomes q9", "chủ nhà cần cho thuê căn hộ vinhomes grand park", "chính chủ cần bán căn hộ vinhomes grand park", "cần tìm khách thuê vinhomes grand park", "sale cần tìm căn vinhomes grand park", "cần mua căn hộ vinhomes grand park", "tìm thuê căn hộ vinhomes quận 9", "cần thuê studio vinhomes grand park", "cần thuê 2pn vinhomes grand park", "chính chủ cho thuê căn hộ vinhomes grand park", "chính chủ bán căn hộ vinhomes grand park"];
  async function doRead(A, canAct, sp = {}) {
    await bgsleep(rnd(2000, 4000));
    SEEN = new Map(); for (const p of grab()) addSeen(p);
    await humanScroll(sp.short ? rnd(25e3, 40e3) : rnd(40e3, 60e3));   // 1.9.1 anh dặn lướt nhanh hơn
    await warm(); for (const p of grab()) addSeen(p);
    const posts = [...SEEN.values()].slice(0, 30); SEEN = null; const gidNow = (location.pathname.match(/\/groups\/([^/]+)/) || [])[1] || "", gName = (A.groups || []).find(g => g.id === gidNow)?.name;   // 2.0.10: h1 có lúc là "Thông báo"
    const grp = (sp.home ? "Bảng tin chính FB" : sp.feed ? "Bảng tin nhóm FB" : sp.q ? "Tìm kiếm FB: " + sp.q : (gName || $('[role="main"] h1')?.innerText || document.title)).trim().slice(0, 120);
    if (!posts.length) { A.msg = "Nhóm " + grp.slice(0, 30) + ": không đọc được bài" + (document.hidden ? " (tab FB đang bị che → đưa tab FB lên)" : "");
      // 2.0.5: giờ FB mà tab FB bị che/thu nhỏ thì FB không tải bài → nhờ bg đưa tab FB lên (chỉ khi anh không dùng máy)
      if (document.hidden) chrome.runtime.sendMessage({ type: "raiseFb" }, () => void chrome.runtime.lastError);
      window.__q9beat = 0;
      // tìm kiếm FB 2 lần không đọc được bài → đổi ngay sang săn bài mới cho hết giờ này
      if (sp.q && A.strat !== "tim" && (A.timFail = (A.timFail || 0) + 1) >= 2) { A.timOff = Date.now() + 60 * 60e3; A.timFail = 0; A.msg += " → tạm bỏ tìm kiếm 1 tiếng"; } else if (sp.q && (A.timFail = (A.timFail || 0) + 1) >= 2) { A.strat = "san"; A.timFail = 0; A.san = canHo(A.groups).slice(0, 12).map(g => g.id); A.msg += " → đổi sang săn bài mới"; ask("fbstrat", { hk: A.hk, set: "san" }); }
      return; }
    const res = await ask("fb", { grp, posts });
    let add = (res.drafts || []).filter(d => d.comment && !A.cq.some(q => q.url === d.url)).map(d => ({ url: d.url, comment: d.comment, inbox: d.inbox || "", aid: d.aid || "", kind: d.kind || "" }));
    // 2.0.70 (27/12 18h27 anh: "bấm vào tên người đăng xem họ đăng mấy căn trong nhóm: nhiều căn = sales, 1–2 căn = chủ"):
    // bài web coi là CHỦ → chưa bình luận/nhắn, xếp đi xem trang người đăng trong nhóm trước (bước "chk")
    A.chk = A.chk || [];
    add = add.filter(d => { const gid = (String(d.url).match(/\/groups\/([^/?#]+)/) || [])[1];
      if (d.kind === "chu_dang" && gid && /^\d+$/.test(d.aid || "")) { if (!A.chk.some(q => q.url === d.url)) A.chk.push({ ...d, gid }); return false; } return true; });
    // 25/12 anh dặn tự xử lý: bài chỉ cần nhắn riêng (không có căn để bình luận) → đưa thẳng vào hàng nhắn riêng
    A.iq = A.iq || []; (res.drafts || []).filter(d => !d.comment && d.inbox && d.aid && !A.iq.some(q => q.url === d.url)).forEach(d => A.iq.push({ url: d.url, inbox: d.inbox, aid: d.aid }));
    let did = "";
    if (canAct && document.hidden) canAct = await hienTab();   // 2.0.127
    if (canAct) { const j = add.find(d => artOf(d.url));
      if (j) { const r = await cmtInFeed(artOf(j.url), j.comment);
        if (!r.ok) { A.cq.push(r.daGui ? { ...j, tries: 1, daGui: 1, at: Date.now() + 10 * 60e3 } : j); r.note += " → mở hẳn bài để bình luận"; } else await ask("fbcmt", { url: j.url, ok: true, note: r.note });   // 2.0.127: hỏng ngoài bảng tin thì mở trang bài làm lại, chưa tính là hỏng
        add = add.filter(d => d !== j); if (r.ok) { A.nC++; A.acts.push(Date.now()); A.next = Date.now() + GAP(); did = " · đã bình luận 1 bài"; canAct = false; if (j.inbox && j.aid) (A.iq = A.iq || []).push({ url: j.url, inbox: j.inbox, aid: j.aid }); else if (j.inbox) ask("fbib", { url: j.url, ok: false, note: "Không lấy được tài khoản người đăng (bài ẩn danh / trang) nên không nhắn riêng được" }); } else did = " · bình luận lỗi: " + r.note; } }
    // bài nhiều bình luận (≥5) chưa xem trong 3 ngày → vào xem bình luận (tối đa 2 bài/nhóm)
    A.deep = (A.deep || []).filter(x => Date.now() - x.t < 3 * 864e5);
    const hot = posts.map(p => ({ p, a: artOf(p.url) })).filter(x => x.a && !A.deep.some(d => d.u === x.p.url)).map(x => ({ ...x, n: nCmt(x.a) })).filter(x => x.n >= (/(cần|tìm|kiếm|muốn)\s.{0,12}(thuê|mua|căn|\dpn)|ch[íi]nh\s*ch[ủu]/iu.test(x.p.text) ? 2 : 5) && /(^|[^\p{L}])căn(?!\s*(tin|cước|bản))|\d\s*pn|studio|thuê|ch[íi]nh\s*ch[ủu]|nhượng/iu.test(x.p.text.normalize("NFC")) && !/tuyển dụng|việc làm|tìm việc|cần tuyển/iu.test(x.p.text.normalize("NFC"))).sort((x, y) => y.n - x.n).slice(0, 2);
    let nRead = 0, nHit = 0;
    for (const h of hot) {
      A.deep.push({ u: h.p.url, t: Date.now() });
      const o = await openCmts(artOf(h.p.url) || h.a); if (!o) continue;
      const items = o.C.slice(0, 30).map(c => ({ url: h.p.url.split("?")[0] + "?comment_id=" + c.cid, author: c.author, at: "",
        text: `[Bình luận dưới bài của ${h.p.author || "?"}: «${h.p.text.slice(0, 220)}»]\n${c.text}`.slice(0, 2000), c }));
      nRead += items.length;
      if (items.length) {
        const r2 = await ask("fb", { grp, posts: items.map(({ c, ...x }) => x) });
        const D = (r2.drafts || []).filter(d => d.comment && items.some(i => i.url === d.url)); nHit += D.length;
        for (const d of D) {
          const it = items.find(i => i.url === d.url);
          if (canAct && it) { const r = await replyCmt(it.c, d.comment); if (r.ok) await ask("fbcmt", { url: d.url, ok: true, note: r.note });
            else if (r.daGui) { add.push({ url: d.url, comment: d.comment, tries: 1, daGui: 1, at: Date.now() + 10 * 60e3 }); continue; }
            if (r.ok) { A.nC++; A.acts.push(Date.now()); A.next = Date.now() + GAP(); did += " · đã trả lời 1 bình luận"; canAct = false; continue; } }
          if (!A.cq.some(q => q.url === d.url)) add.push({ url: d.url, comment: d.comment });
        }
      }
      if (o.nav) { await bgsleep(rnd(1500, 3000)); history.back(); await bgsleep(4000); if (/permalink|\/posts\//.test(location.pathname)) break; continue; }
      if (o.dlg) { await bgsleep(rnd(1500, 3000)); o.dlg.querySelector('[aria-label^="Đóng"], [aria-label^="Close"]')?.click() || document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await bgsleep(1500); }
    }
    A.deep = A.deep.slice(-300);
    { const P = { khach_tim: 0, sales_tim: 1 }; A.cq = [...A.cq, ...add].map((q, i) => [q, i]).sort((a, b) => ((P[a[0].kind] ?? 2) - (P[b[0].kind] ?? 2)) || a[1] - b[1]).map(x => x[0]).slice(0, 40); }   // 2.0.18: bài khách tìm, sales tìm làm trước A.msg = `${{ deu: "[Dạo đều] ", san: "[Săn bài mới] ", tim: "[Tìm kiếm] " }[A.strat] || ""}Lướt ${posts.length} bài nhóm ${grp.slice(0, 30)}${nRead ? ` · xem ${nRead} bình luận ở ${hot.length} bài sôi nổi (${nHit} việc)` : ""}${did} · chờ bình luận ${A.cq.length}`;
  }
  async function timOBai() {
    const trongCmt = e => LACMT.test(nhan(e.closest('[role="article"]')));
    const tim = () => { const K = khungBai(), B = oChu().filter(e => K.contains(e) && !trongCmt(e) && !/với vai trò|phản hồi/i.test(nhan(e))); return B.find(e => /bình luận|comment/i.test(nhan(e))) || B.find(e => /trả lời dưới tên|answer as/i.test(nhan(e))); };
    let ed = await wait(() => tim() || baiDong(), 20000); if (ed) return typeof ed === "string" ? null : ed;
    const K = khungBai(), b = cmtBtn(K) || $$('[role="button"]', K).find(x => /^(Bình luận|Comment)$/i.test((x.innerText || "").trim()) || /^(Viết bình luận|Leave a comment)/i.test(nhan(x)));
    if (b) { b.click(); ed = await wait(tim, 10000); } return ed || null;
  }
  async function doCmt(A, job) {
    await bgsleep(3000);
    if (!(await hienTab())) return { hoan: 1, note: "Tab Facebook đang bị che" };
    await wait(() => baiDong() || $('[role="article"]') && oChu().length, 20000);
    { const d = baiDong(); if (d) return { bo: 1, note: d }; }
    const ct = () => ` [${document.hidden ? "tab bị che" : "tab đang hiện"}, ô: ${oChu().map(nhan).join(" / ").slice(0, 120) || "không có"}]`;
    const cid = (String(job.url).match(/comment_id=(\d+)/) || [])[1];
    if (cid) {   // 1.8.1: việc từ bình luận → trả lời ngay dưới bình luận đó
      const el = await wait(() => $$(`a[href*="${cid}"]`).map(a => a.closest('[role="article"]')).find(x => x && LACMT.test(nhan(x))), 15000);
      if (!el) return { bo: 1, note: "Bình luận của người đó không còn" };   // 2.0.127: trước đây rơi xuống bình luận thẳng vào bài → sai chỗ
      if (job.tries) { $$('[role="button"]', el.parentElement?.parentElement || el).filter(x => /^Xem (tất cả )?\d+ phản hồi|^\d+ phản hồi/i.test((x.innerText || "").trim())).slice(0, 2).forEach(x => x.click()); await bgsleep(3000); }
      if (await wait(() => thayCmt(job.comment), 1500)) return { ok: true, note: "Đã có bình luận của mình từ trước" };
      if (job.daGui) return { ok: false, note: "Đã bấm gửi nhưng không thấy bình luận hiện dưới bài" };
      const r = await replyCmt({ el }, job.comment); return r.ok ? r : { ...r, ct: ct() };
    }
    if (await timCmtToi(job.comment)) return { ok: true, note: "Đã có bình luận của mình từ trước" };
    if (job.daGui) return { ok: false, note: "Đã bấm gửi nhưng không thấy bình luận hiện dưới bài" };
    const ed = await timOBai();
    if (!ed) { const d = baiDong(); return d ? { bo: 1, note: d } : { ok: false, note: "Không thấy ô bình luận", ct: ct() }; }
    const r = await guiCmt(ed, job.comment); return r.ok ? r : { ...r, ct: ct() };
  }
  // 2.0.127: hỏng lần 1 → thử lại đúng 1 lần sau 10 phút bằng trang của bài; hỏng lần 2 mới báo web để hiện ở mục Facebook
  const layCq = A => { const i = A.cq.findIndex(q => !(q.at > Date.now())); return i < 0 ? null : A.cq.splice(i, 1)[0]; };
  async function xongCmt(A, job, r) {
    const { k: _k, at: _a, ...j } = job, cho = x => { A.cq = A.cq.filter(q => q.url !== j.url); A.cq.push({ ...j, ...x }); window.__q9beat = 0; };
    if (r.hoan) { cho({ at: Date.now() + 2 * 60e3 }); return "Chờ tab Facebook hiện ra rồi bình luận"; }
    if (r.bo) { await ask("fbcmt", { url: j.url, ok: false, bo: 1, note: r.note }); return r.note + ", bỏ qua"; }
    if (!r.ok && !j.tries) { cho({ tries: 1, at: Date.now() + 10 * 60e3, daGui: r.daGui || 0 }); return "Bình luận chưa được, 10 phút nữa thử lại: " + r.note + (r.ct || ""); }
    await ask("fbcmt", { url: j.url, ok: r.ok, note: r.note, lan: 2 }); if (!r.ok) window.__q9beat = 0;
    return r.ok ? "" : "Bình luận hỏng 2 lần: " + r.note + (r.ct || "");
  }
  // 25/12 anh dặn: tự nhắn riêng người đăng tìm căn / chủ đăng căn (Messenger), không đợi anh
  async function doInbox(job) {
    await bgsleep(job.anh ? 800 : rnd(4000, 6000));   // 2.0.121: tin anh gõ trên web → không chờ giả người
    if (/checkpoint|login/.test(location.pathname)) return { ok: false, note: "FB đòi đăng nhập/xác minh" };
    const ed = await wait(() => $$('[role="textbox"][contenteditable="true"]').find(e => vis(e) && /tin nhắn|message|aa/i.test((e.getAttribute("aria-label") || "") + (e.getAttribute("aria-placeholder") || ""))), 15000);
    if (!ed) return { ok: false, note: /m[ãa] PIN|\bPIN\b|kh[ôo]i ph[ụu]c tin nh[ắa]n|restore/i.test(document.body.innerText.slice(0, 20000)) ? "Messenger đòi mã PIN" : "Không thấy ô nhắn tin (người này chặn tin người lạ?)" };
    const P = job.anh ? (job.photos || []).slice(0, 10) : [], gan = () => $$('[aria-label^="Gỡ file đính kèm"], [aria-label^="Gỡ tệp đính kèm"], [aria-label^="Remove attachment"], [aria-label^="Remove file"]').filter(vis);
    if (P.length && ((ed.innerText || "").trim() || gan().length)) return { ok: false, note: "Ô chat này đang có tin anh gõ dở trên Messenger, chưa gửi gì" };
    ed.focus(); await bgsleep(job.anh ? 200 : rnd(800, 1500));
    // 2.0.125 (01/01/2027 23h39 anh: Messenger gửi phải kèm ảnh): gắn đủ ảnh rồi mới dán chữ; thiếu ảnh nào thì gỡ hết, không gửi, báo web
    if (P.length) { const dt = new DataTransfer();
      for (const [i, u] of P.entries()) { let b = null; try { b = await (await fetch(u)).blob(); } catch {}
        if (!b || !/^image\//.test(b.type)) { const du = await chrome.runtime.sendMessage({ type: "img", url: u }).catch(() => ""); if (du) try { b = await (await fetch(du)).blob(); } catch {} }
        if (b && /^image\//.test(b.type)) dt.items.add(new File([b], `can-${i + 1}.${b.type.split("/")[1].replace("jpeg", "jpg")}`, { type: b.type })); }
      if (dt.files.length < P.length) return { ok: false, note: `Chỉ tải được ${dt.files.length}/${P.length} ảnh, chưa gửi gì` };
      const inp = $$('input[type="file"]').find(i => i.multiple && i.closest('[role="main"]')) || $$('input[type="file"]').find(i => i.multiple);
      if (inp) { inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true })); } else ed.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
      if (!(await wait(() => gan().length >= P.length, 20000))) { const n = gan().length; for (let i = 0; i < 12 && gan()[0]; i++) { gan()[0].click(); await bgsleep(300); } return { ok: false, note: `Messenger chỉ nhận ${n}/${P.length} ảnh, chưa gửi gì` }; }
      await bgsleep(1500); }
    const ed2 = () => $$('[role="textbox"][contenteditable="true"]').find(e => vis(e) && /tin nhắn|message|aa|Viết cho/i.test((e.getAttribute("aria-label") || "") + (e.getAttribute("aria-placeholder") || ""))) || ed;
    if (P.length && !String(job.inbox || "").trim()) { const e2 = ed2(); e2.focus(); ["keydown", "keypress", "keyup"].forEach(t => e2.dispatchEvent(new KeyboardEvent(t, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true })));
      if (!(await wait(() => !gan().length, 6000))) $$('[aria-label="Nhấn Enter để gửi"], [aria-label="Press Enter to send"], [aria-label="Gửi"], [aria-label="Send"]').find(vis)?.click();
      const ok = !!(await wait(() => !gan().length, 15000)); if (ok) await bgsleep(4000 + P.length * 800); return ok ? { ok: true } : { ok: false, note: "Bấm gửi ảnh không ăn" }; }
    if (P.length && ed2() !== ed) return guiChu(ed2(), job, P.length, gan);
    return guiChu(ed, job, P.length, gan);
  }
  async function guiChu(ed, job, nAnh, gan) {
    paste(ed, job.inbox); await bgsleep(job.anh ? 400 : rnd(1200, 2000));
    if (!(ed.innerText || "").trim()) return { ok: false, note: "Không dán được chữ vào ô nhắn tin" };
    ["keydown", "keypress", "keyup"].forEach(t => ed.dispatchEvent(new KeyboardEvent(t, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true })));
    const het = () => !(ed.isConnected && (ed.innerText || "").trim()) && !(nAnh && gan().length);
    if (await wait(het, 6000)) { await bgsleep(nAnh ? 4000 + nAnh * 800 : rnd(1500, 3000)); return { ok: true }; }   // có ảnh thì chờ tải lên xong rồi mới chuyển trang
    $$('[aria-label="Nhấn Enter để gửi"], [aria-label="Press Enter to send"], [aria-label="Gửi"], [aria-label="Send"]').find(vis)?.click();
    if (!(await wait(het, nAnh ? 15000 : 6000))) return { ok: false, note: "Bấm gửi tin nhắn không ăn" }; if (nAnh) await bgsleep(4000 + nAnh * 800); return { ok: true };
  }
  // 2.0.16 (25/12 21h51 anh: Messenger có tin trong "Tin nhắn chờ" mà không ai trả lời) → giờ FB mở Hộp thư + Tin nhắn chờ, tin liên quan căn hộ thì trợ lý trả lời
  const mAge = t => { t = String(t || ""); const m = t.match(/·\s*(\d+)\s*(phút|giờ|ngày|tuần|năm)/); if (!m) return /·\s*(vừa xong|just)/i.test(t) || !/·/.test(t) ? 0 : 99999; return +m[1] * { "phút": 1, "giờ": 60, "ngày": 1440, "tuần": 10080, "năm": 525600 }[m[2]]; };
  const msgList = () => $$('[role="row"]').map(r => ({ r, a: r.querySelector('a[href*="/messages/"]') })).filter(x => x.a && /\/messages\/(requests\/)?(e2ee\/)?t\/\d+/.test(x.a.getAttribute("href")))
    .map(x => ({ ...x, href: x.a.getAttribute("href"), t: (x.r.textContent || "").replace(/\s+/g, " ").trim() }));
  // 2.0.117: chỉ đọc dòng xem trước, không bấm mở hội thoại, báo web qua peek. 2.0.123: dùng cả lúc anh tạm ngưng (chỉ khi tab đã ở sẵn trang tin nhắn)
  async function peekFb(A) { A.mseen = A.mseen || {}; let n = 0; const list = msgList;
      const kx = x => "pv|" + x.t.replace(/\s*·\s*[^·]*$/, "").slice(-80), ka = x => "aid:" + ((x.href.match(/t\/(\d+)/) || [])[1] || x.href);   // 2.0.119: khoá theo aid (href /messages/ và /requests/ khác nhau)   // 2.0.118 (phiên máy vá): bỏ mốc "· 5 phút" khỏi khoá, chỉ xét tin trong 1 ngày
      for (const x of list().filter(x => mAge(x.t) <= 1440 && A.mseen[ka(x)] !== kx(x)).slice(0, 12)) {
        const aid = (x.href.match(/t\/(\d+)/) || [])[1] || ""; if (!aid) continue;
        const sp = [...x.r.querySelectorAll('span[dir="auto"]')].map(e => (e.textContent || "").trim()).filter(Boolean), name = (sp[0] || "").slice(0, 80);
        let prev = x.t.replace(/\s*·\s*[^·]*$/, ""); if (name && prev.startsWith(name)) prev = prev.slice(name.length);
        prev = prev.replace(/^(Bạn|You)\s*:\s*/, "Bạn: ").replace(/^(Bạn đã (gửi|gọi)|You sent)/, "Bạn: $1").trim(); if (!prev) continue;
        const r = await ask("peek", { conv: "fb:" + aid, name, prev, fb: 1, phut: mAge(x.t) }); if (!r || r.why) break; A.mseen[ka(x)] = kx(x); n++; }   // 2.0.123: web chưa nhận thì lượt sau báo lại
      return `chỉ xem danh sách, báo web ${n} hội thoại có tin mới (không mở)`; }
  async function doMsgs(A) {
    await bgsleep(rnd(4000, 6000));
    if (/checkpoint|login/.test(location.pathname)) return "FB đòi đăng nhập/xác minh";
    if (!(await wait(() => $$('[role="row"] a[href*="/messages/"]').length, 15000))) return "Không đọc được danh sách tin nhắn";
    A.mseen = A.mseen || {}; let done = 0, look = 0;
    const list = msgList;
    // tin cuối không phải của mình ("Bạn: …"), trong 14 ngày, chưa xử lý đúng tin này
    const todo = list().filter(x => !/Bạn:|Bạn đã gửi|Bạn đã gọi|You:|You sent/.test(x.t) && mAge(x.t) <= 14 * 1440 && A.mseen[x.href] !== x.t.slice(-80)).slice(0, 4);
    // 2.0.117: công tắc Messenger TẮT → KHÔNG bấm mở hội thoại (khỏi hiện "đã xem" với khách khi chưa ai trả lời), chỉ báo dòng xem trước về web như Zalo
    if (!(await moFb())) return "công tắc TẮT, " + await peekFb(A);
    for (const x of todo) {
      const cur = list().find(y => y.href === x.href); if (!cur) continue; look++;
      cur.a.click(); await bgsleep(rnd(3500, 5000));
      const g = await wait(() => $$('[aria-label^="Tin nhắn trong cuộc trò chuyện"], [aria-label^="Messages in conversation"]').find(vis), 10000);
      A.mseen[x.href] = x.t.slice(-80);
      if (!g) continue;
      const name = (g.getAttribute("aria-label") || "").replace(/^(Tin nhắn trong cuộc trò chuyện với|Messages in conversation with)\s*/i, "").slice(0, 80);
      const W = g.getBoundingClientRect();
      // 2.0.60 (27/12 9h14 anh: khách gửi mấy video mà trợ lý chỉ xem, không trả lời): tin chỉ có video/ảnh trước đây bị bỏ vì không có chữ → thêm dòng "[gửi video]"/"[gửi ảnh]" đúng vị trí
      const els = [...$$('div[dir="auto"]', g).filter(d => (d.textContent || "").trim() && !d.querySelector('div[dir="auto"]')).map(d => ({ d, t: d.textContent.trim().slice(0, 1500) })),
        ...$$('video', g).filter(vis).map(d => ({ d, t: "[gửi video]" })),
        ...$$('img', g).filter(d => vis(d) && d.getBoundingClientRect().width >= 90 && d.getBoundingClientRect().height >= 90).map(d => ({ d, t: "[gửi ảnh]" }))]
        .map(e => ({ ...e, r: e.d.getBoundingClientRect() })).sort((a, b) => a.r.top - b.r.top);
      const msgs = els.filter((e, i) => !(e.t[0] === "[" && els[i - 1]?.t === e.t && Math.abs(els[i - 1].r.top - e.r.top) < 30)).map((e, i) => ({ id: x.href.replace(/\D/g, "") + "-" + i + "-" + e.t.slice(0, 20), dir: (e.r.left - W.left) > (W.right - e.r.right) ? "out" : "in", text: e.t })).slice(-20);
      if (!msgs.length || msgs.at(-1).dir === "out") continue;
      const aid = (x.href.match(/t\/(\d+)/) || [])[1] || "";
      const res = await ask("fbchat", { aid, name, msgs, req: /requests/.test(x.href), bot: !!(A.ibAids || {})[aid] });
      const text = [res.send, ...((res.items || []).map(i => i.text)), res.ask].filter(Boolean).join("\n\n").trim();
      if (!text) continue;
      if (!(await moFb())) continue;   // công tắc Messenger TẮT
      const edF = () => $$('[role="textbox"][contenteditable="true"]').find(e => vis(e) && /Viết cho|tin nhắn|message|aa/i.test((e.getAttribute("aria-label") || "") + (e.getAttribute("aria-placeholder") || "")));
      // 2.0.19 (26/12 giờ FB 8h: "Không thấy ô nhắn tin"): Tin nhắn chờ phải bấm "Chấp nhận" thì mới có ô nhắn (chỉ bấm khi web đã soạn câu trả lời)
      if (!edF()) { const acc = $$('[role="button"]').find(b => vis(b) && /^(Chấp nhận|Accept)$/i.test((b.innerText || b.getAttribute("aria-label") || "").trim())); if (acc) { acc.click(); await bgsleep(rnd(2500, 4000)); } }
      const ed = await wait(edF, 8000);
      if (!ed) { delete A.mseen[x.href]; await ask("fbchatsent", { aid, name, ok: false, err: "Không thấy ô nhắn tin", text }); continue; }   // lỗi thì lượt sau thử lại
      await bgsleep(res.wait ? Math.min(res.wait, 15000) : rnd(4000, 8000));
      paste(ed, text); await bgsleep(rnd(1200, 2000));
      ["keydown", "keypress", "keyup"].forEach(t => ed.dispatchEvent(new KeyboardEvent(t, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true })));
      let ok = !!(await wait(() => !(ed.innerText || "").trim(), 6000));
      if (!ok) { $$('[aria-label="Nhấn Enter để gửi"], [aria-label="Press Enter to send"], [aria-label="Gửi"], [aria-label="Send"]').find(vis)?.click(); ok = !!(await wait(() => !(ed.innerText || "").trim(), 6000)); }
      await ask("fbchatsent", { aid, name, ok, text, err: ok ? "" : "Bấm gửi không ăn" });
      if (ok) { done++; A.acts.push(Date.now()); await bgsleep(rnd(20000, 40000)); }
    }
    const ks = Object.keys(A.mseen); if (ks.length > 300) ks.slice(0, ks.length - 300).forEach(k => delete A.mseen[k]);
    return `Đọc ${look} cuộc trò chuyện, trả lời ${done}`;
  }
  // 2.0.23 (26/12 9h52 anh: "FB có bảng thông báo, đăng tin lên nhóm có người vô bình luận → vô tương tác, inbox ra deal"):
  // đọc bảng thông báo: bình luận bài mình đăng / phản hồi bình luận của mình / nhắc tên mình (2 ngày) → hàng chờ A.nq
  const nAge = t => { const L = [...String(t || "").matchAll(/(\d+)\s*(phút|giờ|ngày|tuần|năm)/g)].pop(); if (!L) return /vừa xong|just/i.test(t) ? 0 : 99999; return +L[1] * { "phút": 1, "giờ": 60, "ngày": 1440, "tuần": 10080, "năm": 525600 }[L[2]]; };
  async function doNotif(A) {
    await bgsleep(rnd(3000, 5000));
    if (/checkpoint|login/.test(location.pathname)) return "FB đòi đăng nhập/xác minh";
    if (!(await wait(() => $$('a[href*="notif_t"]').length, 12000))) return "Không đọc được bảng thông báo";
    window.scrollBy({ top: rnd(300, 700), behavior: "smooth" }); await bgsleep(rnd(1500, 2500));
    A.nseen = A.nseen || {}; A.nq = A.nq || []; let n = 0;
    for (const a of $$('a[href*="notif_t"]')) {
      let u; try { u = new URL(a.href); } catch { continue; }
      const q = u.searchParams.get("notif_t") || "", nid = u.searchParams.get("notif_id") || u.pathname;
      if (!/comment|mention/.test(q) || !(u.searchParams.get("comment_id") || u.searchParams.get("reply_comment_id"))) continue;
      const t = (a.innerText || "").replace(/\s+/g, " ").replace(/^Chưa đọc\s*/, "").trim();
      if (A.nseen[nid] || nAge(t) > 2 * 1440 || A.nq.some(x => x.nid === nid)) continue;
      A.nseen[nid] = Date.now(); A.nq.push({ nid, url: a.href, t: t.slice(0, 200) }); n++;
      if (A.nq.length >= 8) break;
    }
    const ks = Object.keys(A.nseen); if (ks.length > 400) ks.slice(0, ks.length - 400).forEach(k => delete A.nseen[k]);
    return `${n} bình luận mới cần trả lời (chờ ${A.nq.length})`;
  }
  async function doNcmt(A, job) {
    await bgsleep(rnd(4000, 6500));
    const cidOf = h => { try { const u = new URL(h); return u.searchParams.get("reply_comment_id") || u.searchParams.get("comment_id") || ""; } catch { return ""; } };
    const cid = cidOf(location.href) || cidOf(job.url); if (!cid) return { ok: false, note: "Thông báo không có bình luận" };
    const isC = x => /^(Bình luận|Phản hồi|Comment|Reply)/i.test(x.getAttribute("aria-label") || "");
    const el = await wait(() => $$(`a[href*="${cid}"]`).map(a => a.closest('[role="article"]')).find(x => x && isC(x)), 12000);
    if (!el) return { ok: false, note: "Không thấy bình luận (đã xoá?)" };
    el.scrollIntoView({ behavior: "smooth", block: "center" }); await bgsleep(rnd(2500, 4500));   // đọc như người
    $$('div[role="button"]', el).filter(x => /^(Xem thêm|See more)$/i.test((x.innerText || "").trim())).forEach(x => x.click());
    const lab = el.getAttribute("aria-label") || "";
    const author = ((lab.match(/(?:dưới tên|của)\s+(.+?)\s+vào\s/i) || [])[1] || el.querySelector('a[role="link"] span')?.innerText || "").trim().slice(0, 80);
    const text = $$('div[dir="auto"]', el).map(d => d.innerText.trim()).sort((p, q) => q.length - p.length)[0] || "";
    const prof = $$('a[href]', el).map(a => a.getAttribute("href") || "").find(h => /\/user\/\d+|profile\.php\?id=\d+/.test(h)) || "";
    // 2.0.68: người phản hồi có link dạng facebook.com/ten.nguoi → lấy tên tài khoản (link đầu tiên trong bình luận là tên người viết)
    const aid = (prof.match(/\/user\/(\d+)/) || prof.match(/id=(\d+)/) || [])[1] || vanity($$('a[href]', el).map(a => a.href).find(h => vanity(h)) || "");
    const D = $$('div[role="dialog"]').filter(d => d.contains(el)).pop() || $('[role="main"]') || document.body, arts = $$('[role="article"]', D);
    const post = $$('div[dir="auto"], span[dir="auto"]', D).filter(d => !arts.some(x => x.contains(d))).map(d => d.innerText.trim()).filter(t => t.length > 40).sort((p, q) => q.length - p.length)[0] || document.title;
    // anh đã tự trả lời bình luận này rồi → thôi
    if (author && arts.some(x => x !== el && /Minh Thu[aậ]n/i.test(x.getAttribute("aria-label") || "") && (x.getAttribute("aria-label") || "").includes(author))) return { ok: true, note: "Anh đã trả lời bình luận này" };
    const kind = /bài viết của bạn|thước phim của bạn|video của bạn|ảnh của bạn/i.test(job.t) ? "bai" : /phản hồi|trả lời/i.test(job.t) ? "rep" : "tag";
    const gName = (A.groups || []).find(g => g.id === ((location.pathname.match(/\/groups\/([^/]+)/) || [])[1] || ""))?.name || "";
    const url = location.origin + location.pathname + "?comment_id=" + cid;
    const r = await ask("fbnotif", { kind, author, aid, text: text.slice(0, 1500), post: post.slice(0, 1500), url, grp: gName });
    if (!r?.reply) return { ok: true, note: r?.why || "Không cần trả lời" };
    const x = await replyCmt({ el }, r.reply); if (x.ok) await ask("fbcmt", { url, ok: true, note: x.note }); else await xongCmt(A, { url, comment: r.reply }, x);
    if (r.inbox && (r.aid || aid)) (A.iq = A.iq || []).unshift({ url, inbox: r.inbox, aid: r.aid || aid });
    return x.ok ? { ok: true, note: `trả lời ${author || "bình luận"}${r.inbox ? " + sẽ inbox" : ""}` } : x;
  }
  async function closeComposer(d) {
    d?.querySelector('[aria-label^="Đóng"], [aria-label^="Close"]')?.click(); await bgsleep(1200);
    $$('div[role="dialog"] [role="button"]').find(b => /^(Bỏ|Bỏ qua|Thoát|Discard|Leave)$/i.test(b.innerText.trim()))?.click(); await bgsleep(800);
  }
  async function doPost(A, st0) {
    await bgsleep(3000);
    const job = await ask("fbjob", { unit_id: st0.unit_id }); if (!job.text) return { ok: false, note: job.why || "Web không soạn được bài" };
    const opener = await wait(() => $$('div[role="button"]').find(b => /^(Bạn viết gì đi|Write something)/i.test(b.innerText.trim()) && vis(b)), 12000);
    if (!opener) return { ok: false, note: "Nhóm không có ô đăng bài (chưa được phép đăng?)" };
    opener.click();
    const findD = () => $$('div[role="dialog"]').find(x => x.querySelector('[contenteditable="true"]') && x.querySelector('[aria-label="Đăng"], [aria-label="Post"]'));
    let d = await wait(findD, 12000);
    if (!d) return { ok: false, note: "Không mở được khung đăng bài" };
    // 2.0.19 (26/12 giờ FB 8h: 2 bài "thêm 0 nhóm"): FB ẨN nút "Thêm nhóm" ngay khi khung đăng có chữ (kể cả bản nháp FB tự giữ từ lần trước)
    // → khung còn chữ cũ thì xoá, đóng, mở lại; chọn nhóm TRƯỚC, dán chữ SAU
    if ((d.querySelector('[contenteditable="true"]').innerText || "").trim()) {
      const ed0 = d.querySelector('[contenteditable="true"]'); ed0.focus(); const rg = document.createRange(); rg.selectNodeContents(ed0); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(rg);
      document.execCommand("delete"); await bgsleep(1200); await closeComposer(d); await bgsleep(1500);
      const op2 = await wait(() => $$('div[role="button"]').find(b => /^(Bạn viết gì đi|Write something)/i.test(b.innerText.trim()) && vis(b)), 8000); op2?.click();
      d = await wait(findD, 12000); if (!d) return { ok: false, note: "Không mở lại được khung đăng bài (bản nháp cũ)" }; }
    // 24/12 21h anh dặn: dùng "Thêm nhóm" của FB để 1 bài lên nhiều nhóm (FB cho tối đa 9)
    const added = []; let addWhy = "", miss = [];
    if ((st0.extra || []).length) {
      // 2.0.15 (25/12 giờ FB 20h: bài thứ 2 cùng nhóm "không thấy nút Thêm nhóm"): chờ nút hiện tới 10s, tìm cả trong mọi khung đăng đang mở
      const findAdd = () => [d, ...$$('div[role="dialog"]')].flatMap(x => $$('[role="button"]', x)).find(e => /Thêm nhóm|Add group|Đăng lên nhóm khác|Share to more groups/i.test(e.getAttribute("aria-label") || e.innerText || ""));
      const addB = await wait(findAdd, 10000);
      if (addB) { addB.click();
        const q = await wait(() => $$("input").find(i => /Tìm kiếm nhóm|Search groups/i.test(i.placeholder || "")), 8000);
        if (q) { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
          // 2.0.14 (25/12 giờ FB 18h: 0 nhóm thêm được): so tên bỏ dấu, chấp nhận tên FB cắt "…" / khác khoảng trắng
          const norm = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
          const same = (a, b) => { a = norm(a); b = norm(b); return !!a && !!b && (a === b || (a.length >= 18 && b.startsWith(a.slice(0, 30))) || (b.length >= 18 && a.startsWith(b.slice(0, 30)))); };
          let seenRows = 0;
          const want = Math.max(5, st0.extra.length); miss = [];
          for (const g of [...st0.extra, ...(st0.spare || [])]) {
            if (added.length >= want) break;
            q.focus(); set.call(q, g.name.slice(0, 60)); q.dispatchEvent(new Event("input", { bubbles: true })); await bgsleep(rnd(1800, 2800));
            const rows = $$("input[type=checkbox]").filter(c => c.getClientRects().length).map(c => { let r = c; for (let i = 0; i < 10 && r && !/Lần truy cập|Last visited/i.test(r.innerText || ""); i++) r = r.parentElement; return { c, name: (r?.innerText || "").split("\n")[0] }; });
            seenRows += rows.length;
            const hit = rows.find(x => !x.c.checked && same(x.name, g.name));
            if (hit) { hit.c.click(); added.push(g); await bgsleep(rnd(600, 1200)); } else miss.push(g.name);
            if (added.length >= 9) break;
          }
          set.call(q, ""); q.dispatchEvent(new Event("input", { bubbles: true })); await bgsleep(800);
          if (!added.length) addWhy = seenRows ? "tìm ra nhóm nhưng tên không khớp" : "ô tìm nhóm không ra kết quả"; }
        else addWhy = "không thấy ô Tìm kiếm nhóm";
        $$('[aria-label="Quay lại"], [aria-label="Back"]').at(-1)?.click(); await bgsleep(1500); }
      else addWhy = "không thấy nút Thêm nhóm";
    }
    d = findD() || d;
    paste(d.querySelector('[contenteditable="true"]'), job.text); await bgsleep(1200);
    let inp = null;
    let noPhoto = "";
    if ((job.photos || []).length) {   // 2.0.4: căn thiếu ảnh vẫn đăng bài chữ (luật anh đổi 28/11, nạp bộ não 25/12)
    // 2.0.5 (25/12 14h lỗi "Không gắn được ảnh" 2 lần): ô chọn ảnh FB nằm NGOÀI khung đăng (portal) → tìm cả trang, thử mọi nút Ảnh/video
    const files0 = new Set($$('input[type=file]'));
    const fileIn = () => d.querySelector('input[type=file][accept*="image"]') || $$('input[type=file]').find(i => !files0.has(i) && /image|video|\*/.test(i.accept || "*")) || $$('input[type=file][accept*="image"]').find(i => d.contains(i) || i.closest('[role="dialog"]') === d);
    inp = fileIn();
    if (!inp) for (const b of $$('[role="button"], [aria-label]', d).filter(x => vis(x) && /^(Ảnh\/video|Photo\/video|Ảnh|Photo|Thêm ảnh|Add photos)/i.test(x.getAttribute("aria-label") || x.innerText || "")).slice(0, 3)) {
      b.click(); inp = await wait(fileIn, 5000); if (inp) break; }
    // 2.0.7 (25/12 16h vẫn đăng bài chữ dù căn có 12 ảnh): tải ảnh qua nền tiện ích (khỏi bị trang FB chặn), không có ô chọn ảnh thì DÁN ảnh vào ô chữ
    const dt = new DataTransfer();
    for (const [i, u] of job.photos.slice(0, 10).entries()) { let b = null;
      try { b = await (await fetch(u)).blob(); } catch {}
      if (!b || !b.size) { const du = await chrome.runtime.sendMessage({ type: "img", url: u }).catch(() => ""); if (du) b = await (await fetch(du)).blob(); }
      if (b && b.size) dt.items.add(new File([b], `can-${i + 1}.jpg`, { type: b.type || "image/jpeg" })); }
    const shown = () => $$('img', d).filter(i => /^blob:/.test(i.src) && i.getBoundingClientRect().width > 50).length;
    if (!dt.files.length) noPhoto = " (không tải được ảnh căn, đã đăng bài chữ)";
    else {
      if (inp) { inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true })); await bgsleep(4000 + dt.files.length * 1200); }
      if (!shown()) { const ed = d.querySelector('[contenteditable="true"]'); ed?.focus();
        try { const pe = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt }); ed?.dispatchEvent(pe); } catch {}
        await bgsleep(4000 + dt.files.length * 1200); }
      if (!shown()) noPhoto = ` (chưa gắn được ảnh: ô ảnh ${inp ? "có" : "không"}, tải ${dt.files.length} ảnh; đã đăng bài chữ)`;
    } }
    const btn = await wait(() => { const b = d.querySelector('[aria-label="Đăng"], [aria-label="Post"]'); return b && b.getAttribute("aria-disabled") !== "true" ? b : null; }, 30000);
    if (!btn) { await closeComposer(d); return { ok: false, note: "Nút Đăng không bấm được (ảnh tải chưa xong?)" }; }
    btn.click();
    // 2.0.5: đăng kèm nhiều nhóm FB chạy lâu hơn, đôi khi hiện thêm khung xác nhận → chờ 90 giây, gặp nút Đăng/Tiếp tục mới thì bấm
    let gone = false;
    // 2.0.11 (25/12 lỗi "Đăng không xong sau 90 giây" 2 lần): bài kèm ảnh + 8 nhóm FB tải lâu, nhất là khi tab bị che → chờ tới 3 phút, tab bị che thì nhờ đưa tab FB lên
    if (document.hidden) chrome.runtime.sendMessage({ type: "raiseFb" }, () => void chrome.runtime.lastError);
    for (let t = 0; t < 180000 && !gone; t += 3000) { await bgsleep(3000);
      gone = !d.isConnected || !d.querySelector('[aria-label="Đăng"], [aria-label="Post"]');
      const c2 = $$('div[role="dialog"] [role="button"]').find(b => vis(b) && b !== btn && /^(Đăng|Post|Tiếp tục|Continue|Đăng ngay|Post anyway)$/i.test((b.getAttribute("aria-label") || b.innerText || "").trim()) && !d.contains(b));
      if (c2) { c2.click(); await bgsleep(2000); } }
    if (!gone) { const bs = $$('[role="button"]', d).filter(vis).map(b => (b.getAttribute("aria-label") || b.innerText || "").trim()).filter(Boolean).slice(0, 8).join(", ");
      const dis = btn.getAttribute("aria-disabled") === "true";
      await closeComposer(d); return { ok: false, note: `Đăng không xong sau 3 phút (${dis ? "nút Đăng đang mờ, FB vẫn tải" : "nút Đăng còn bấm được"}${document.hidden ? ", tab FB bị che" : ""}; khung có: ${bs.slice(0, 160)})` }; }
    const addNote = (st0.extra || []).length ? `thêm ${added.length}/${st0.extra.length} nhóm${addWhy ? " (" + addWhy + ")" : ""}${miss.length ? " · không thấy: " + miss.map(x => String(x).slice(0, 40)).join("; ") : ""}` : "";
    return { ok: true, extra: added, note: [noPhoto.trim(), addNote, (job.photos || []).length && !noPhoto ? "có ảnh" : ""].filter(Boolean).join(" · ") };
  }
  async function autoTick() {
    if (BUSY) return; const A = await load(); paintAuto();
    // 1.9.9 (25/12): báo tình trạng tab FB về web mỗi 5 phút (trang Báo cáo vận hành hiện lý do FB không chạy)
    if (!window.__q9beat || Date.now() - window.__q9beat > 5 * 60e3) { window.__q9beat = Date.now(); ask("fbbeat", { on: !!A.on, mine: A.tab === MY, par: !!A.par, msg: String(A.msg || "").slice(0, 200), url: location.pathname.slice(0, 80), v: chrome.runtime.getManifest().version }); }
    if (A.on && MY && A.tab !== MY) { const t = await new Promise(r => chrome.runtime.sendMessage({ type: "fbtab" }, v => { void chrome.runtime.lastError; r(v || 0); })); if (t === MY) return; }   // 2.0.0: tab cũ mất → bg tự nhận tab này, lượt sau chạy
    if (!A.on || !MY || A.tab !== MY) return;
    // 2.0.120 (31/12 20h32 anh: tạm ngưng tất cả tới khi anh duyệt lại): web bật cờ ngưng → FB đứng yên (không đăng, dạo, bình luận, đọc tin). Tin anh gõ trên web vẫn gửi.
    if (!window.__q9dg || Date.now() - window.__q9dg.t > 60e3) { const c = await ask("congtac", {}); window.__q9dg = { t: Date.now(), d: c?.dung !== false }; }
    if (window.__q9dg.d) { const f = !A.step && !anhDung() ? await ask("fbanh", {}) : null; if (f?.aid && (f.text || f.photos?.length)) { A.step = { k: "ib", anh: 1, url: "fit:" + f.id, inbox: f.text, photos: f.photos || [], aid: f.aid, fit: f.id }; await store(A); await leave("https://www.facebook.com/messages/t/" + encodeURIComponent(f.aid)); return; }
      if (!(A.step && A.step.k === "ib" && A.step.anh)) { if (A.step) { A.step = null; } A.msg = "⏸ Anh tạm ngưng tất cả (chờ anh duyệt lại web)";
        // 2.0.123 (01/01: ngưng mà tin Messenger không về web): lúc ngưng, CHỈ KHI tab FB đang ở sẵn trang tin nhắn thì mỗi phút đọc DÒNG XEM TRƯỚC (không bấm mở, không trả lời), báo web.
        // KHÔNG tự chuyển trang sang Messenger lúc ngưng (chờ anh đồng ý; trang /messages/ có thể tự mở cuộc mới nhất → khách thấy "đã xem", chưa kiểm)
        if (!anhDung() && !A.step && /^\/messages\//.test(location.pathname) && Date.now() - (A.pkAt || 0) > 60e3 && await wait(() => msgList().length, 8000)) { A.pkAt = Date.now(); A.msg += ". Messenger: " + await peekFb(A); }
        await store(A); return; } }
    // 2.0.45 (anh chọn 26/12 đăng mỗi tiếng): lần đầu FB báo hạn chế → NGƯNG ĐĂNG + bình luận dạo 24h, vẫn đọc/trả lời thông báo, tin nhắn; báo lần 2 (sau ≥10 phút) → tắt hẳn
    if (blocked()) { if (A.noPost > Date.now() && Date.now() - (A.blkAt || 0) > 10 * 60e3) { A.on = false; A.msg = "⚠ FB báo hạn chế lần 2 → đã TẮT tự chạy. Anh kiểm tra nick rồi bật lại sau."; await store(A); paintAuto(); ask("fbposted", { ok: false, gid: "-", note: A.msg }); return; }
      if (!(A.noPost > Date.now())) { A.noPost = Date.now() + 864e5; A.blkAt = Date.now(); A.step = null; A.msg = "⚠ FB báo hạn chế → NGƯNG đăng căn + bình luận dạo 24h, vẫn trả lời thông báo/tin nhắn"; await store(A); ask("fbposted", { ok: false, gid: "-", note: A.msg }); leave("https://www.facebook.com/notifications"); return; } }
    BUSY = true;
    try {
      // 2.0.3 (25/12 13h08 anh: "việc của thằng nào thằng đó chạy"): hết giờ FB thì bỏ luôn bước đang dở, không làm lấn sang giờ Zalo
      if (A.step) { const ti = await new Promise(r => chrome.runtime.sendMessage({ type: "turnInfo" }, v => { void chrome.runtime.lastError; r(v || {}); })), tn = ti.turn || "zalo";
        if (anhDung()) { A.msg = "Anh đang dùng tab FB, chờ anh xong"; await store(A); return; }   // 2.0.117
        const nhanh = A.step.k === "msgs" || (A.step.k === "ib" && A.step.anh);   // 2.0.116: đọc tin nhắn / gửi tin anh gõ trên web làm luôn, giờ nào cũng được
        if (ti.ovr && !nhanh) { A.msg = "Đang nhường Zalo trả lời tin tới, xong quay lại làm tiếp"; await store(A); return; }   // 2.0.21: giữ bước đang dở
        if (ti.fovr && !/^(notif|ncmt|ib|msgs)$/.test(A.step.k)) { A.step = null; await store(A); return; }
        if (tn !== "fb" && tn !== "both" && !nhanh) { A.step = null; A.msg = "Hết giờ FB: dừng việc đang dở, giờ chẵn làm tiếp"; await store(A); return; } }
      // 1. Đang dở 1 bước (vừa chuyển trang) → làm nốt
      if (A.step) {
        const sp = A.step; A.step = null; await store(A);
        if (sp.k === "groups") await collectGroups(A);
        if (sp.k === "read") { A.acts = A.acts.filter(t => Date.now() - t < 3600e3); await doRead(A, Date.now() >= A.next && A.acts.length < HOUR_MAX, sp); A.lastRead = Date.now(); }
        // 2.0.66 (27/12): bài đã bình luận mà chưa inbox vì thiếu tài khoản người đăng → mở lại bài, lấy tài khoản, xếp nhắn bù
        if (sp.k === "ibbu") { await bgsleep(rnd(3000, 5000)); const art = $$('[role="main"] div[aria-posinset], [role="main"] [role="article"], [role="dialog"] [role="article"]').find(x => !/^(Bình luận|Phản hồi|Comment|Reply)/i.test(x.getAttribute("aria-label") || "")) || null;   // không lấy nhầm người bình luận
          const al = art && ($$('a[href*="/user/"]', art).find(x => (x.innerText || "").trim()) || $('h2 a, h3 a, h4 a, strong a', art)); const ah = al?.href || "";
          const aid = (ah.match(/\/user\/(\d+)/) || ah.match(/[?&]id=(\d+)/) || [])[1] || vanity(ah);
          if (aid) { (A.iq = A.iq || []).unshift({ url: sp.url, inbox: sp.inbox, aid }); A.msg = "Lấy được tài khoản người đăng, xếp nhắn bù"; }
          else { await ask("fbib", { url: sp.url, ok: false, note: "Mở lại bài vẫn không lấy được tài khoản người đăng (ẩn danh / trang)" }); A.msg = "Bài ẩn danh: không nhắn bù được"; } }
        if (sp.k === "cmt") { const r = await doCmt(A, sp), cau = await xongCmt(A, sp, r); if (r.ok) { A.nC++; A.acts.push(Date.now()); A.next = Date.now() + GAP(); if (sp.inbox && sp.aid) (A.iq = A.iq || []).push({ url: sp.url, inbox: sp.inbox, aid: sp.aid }); else if (sp.inbox) ask("fbib", { url: sp.url, ok: false, note: "Không lấy được tài khoản người đăng (bài ẩn danh / trang) nên không nhắn riêng được" }); } A.kind = "cmt"; A.msg = r.ok ? `Đã bình luận (${A.nC} lượt)` : cau; }
        if (sp.k === "ib" && sp.anh) { const r = await doInbox(sp); await ask("fbib", { url: sp.url, ok: r.ok, note: r.note, fit: sp.fit, aid: sp.aid }); A.msg = r.ok ? "Đã gửi tin anh gõ trên web" : "Chưa gửi được tin anh: " + (r.note || ""); await store(A); return; }   // 2.0.50: tin anh gõ trên web, không tính giãn cách
        if (sp.k === "ib" && !(await moFb())) { A.msg = "Công tắc tự nhắn Messenger TẮT: không nhắn riêng"; if (sp.fit) await ask("fbib", { url: sp.url, ok: false, note: "Công tắc TẮT", fit: sp.fit, aid: sp.aid }); await store(A); return; }
        if (sp.k === "ib") { const r = await doInbox(sp); if (!r.ok && !sp.retry && !sp.fit) { A.iq = A.iq || []; { const { k: _k, ...j } = sp; A.iq.push({ ...j, retry: 1 }); } r.note += " · sẽ thử lại 1 lần"; }   /* 2.0.37: lỗi thì thử lại 1 lần cuối hàng */ if (r.ok && sp.aid) { A.ibAids = A.ibAids || {}; A.ibAids[sp.aid] = Date.now(); } await ask("fbib", { url: sp.url, ok: r.ok, note: r.note, fit: sp.fit || 0, aid: sp.aid }); A.acts.push(Date.now()); A.next = Date.now() + GAP(); A.kind = "ib"; A.nI = (A.nI || 0) + (r.ok ? 1 : 0); A.msg = r.ok ? `Đã nhắn riêng người đăng (${A.nI} tin)` : "Nhắn riêng lỗi: " + r.note; }
        if (sp.k === "chk") { await bgsleep(rnd(4000, 6000)); const seen = new Set();
          const cnt = () => $$('[role="main"] [role="article"], [role="main"] div[aria-posinset]').filter(x => !/^(Bình luận|Phản hồi|Comment|Reply)/i.test(x.getAttribute("aria-label") || "") && !x.parentElement?.closest('[role="article"]'))
            .forEach(x => { const k = ($('a[href*="/posts/"], a[href*="/permalink/"]', x)?.href || "").replace(/[?#].*/, "") || (x.innerText || "").slice(0, 80); if (k) seen.add(k); });
          for (let i = 0; i < 4; i++) { cnt(); window.scrollBy(0, rnd(700, 1100)); await bgsleep(rnd(1500, 2500)); } cnt();
          const r = await ask("fbchk", { url: sp.url, n: seen.size, aid: sp.aid });
          if (!r || r.why || r.ok == null) { if ((sp.tries || 0) < 2) { const { k: _k, ...j } = sp; (A.chk = A.chk || []).push({ ...j, tries: (sp.tries || 0) + 1, at: Date.now() + 5 * 60e3 }); } A.msg = "Web chưa trả lời bước xem người đăng, thử lại sau"; await store(A); return; }   // 2.0.71: web lỗi/mất kết nối ≠ sales
          if (r?.ok) { const { k: _k, gid: _g, tries: _t, at: _a, ...j } = sp; A.cq.unshift(j); A.msg = `Người đăng có ${seen.size} bài trong nhóm → chủ, bình luận + nhắn`; }
          else A.msg = `Người đăng có ${seen.size} bài trong nhóm → sales, bỏ qua`; await store(A); return; }
        if (sp.k === "msgs") { const m = await doMsgs(A); A.msg = "Tin nhắn FB: " + m; A.mAt = Date.now(); }
        if (sp.k === "notif") { const m = await doNotif(A); A.msg = "Thông báo FB: " + m; A.nAt = Date.now(); }
        if (sp.k === "ncmt") { const r = await doNcmt(A, sp); if (r.ok && !/^(Anh đã|Không cần)/.test(r.note || "")) { A.nC++; A.acts.push(Date.now()); A.next = Date.now() + rnd(60e3, 120e3); } A.kind = "ncmt"; A.msg = "Thông báo FB: " + (r.ok ? "đã " : "lỗi ") + (r.note || ""); }
        if (sp.k === "post") { A.hp = A.hp || {}; A.hp[sp.deal || "thue"] = 1; (A.pAt = A.pAt || {})[sp.deal || "thue"] = Date.now(); const r = await doPost(A, sp); await ask("fbposted", { unit_id: sp.unit_id, gid: sp.gid, gname: sp.gname, ok: r.ok, note: r.note, extra: r.extra || [] }); if (!r.ok) { A.hpTry = A.hpTry || {}; const dk = sp.deal || "thue"; A.hpTry[dk] = (A.hpTry[dk] || 0) + 1; if (A.hpTry[dk] < 3) A.hp[dk] = 0; }   /* 2.0.9: đăng lỗi thì thử căn khác (tối đa 3 lần/giờ) cho đủ 1 thuê + 1 bán */ A.acts.push(Date.now()); A.next = Date.now() + GAP(); if (r.ok) A.nP++; A.kind = "post"; A.msg = r.ok ? `Đã đăng căn vào ${String(sp.gname || sp.gid).slice(0, 30)}${(r.extra || []).length ? " + " + r.extra.length + " nhóm" : ""} (${A.nP} bài)` : "Đăng lỗi: " + r.note; }
        await store(A); chrome.runtime.sendMessage({ type: "turnDone", who: "fb" }, () => void chrome.runtime.lastError); return;
      }
      // 2.0.116 (31/12 19h03 anh: tin Messenger lên web chậm; tin anh gõ trên web phải đi NGAY): làm TRƯỚC mọi kiểm giờ Zalo/FB và "chờ anh rời máy"
      // (cửa sổ FB riêng, không giành chuột của anh). Tin anh gõ trên web gửi ngay; đọc tin nhắn Messenger mỗi 1 phút khi tab có số chưa đọc, không thì mỗi 5 phút (8h–22h).
      if (!anhDung()) { const go0 = async (step, url) => { A.step = step; await store(A); await leave(url); };
        const f = await ask("fbanh", {}); if (f?.aid && (f.text || f.photos?.length)) return go0({ k: "ib", anh: 1, url: "fit:" + f.id, inbox: f.text, photos: f.photos || [], aid: f.aid, fit: f.id }, "https://www.facebook.com/messages/t/" + encodeURIComponent(f.aid));
        const hv = new Date(Date.now() + 7 * 3600e3).getUTCHours(), unread = +((document.title.match(/^\((\d+)\)/) || [])[1] || 0);
        // 2.0.117: cứ 3 lần thì 1 lần vào Tin nhắn chờ (người lạ nhắn lần đầu nằm ở đó). Dùng mốc riêng fmAt để không chặn lượt thông báo phía dưới
        if (hv >= 8 && hv < 22 && Date.now() - (A.fmAt || 0) > (unread > 0 ? 60e3 : 5 * 60e3)) { A.fmAt = Date.now(); A.fmi = ((A.fmi || 0) + 1) % 3;
          return go0({ k: "msgs" }, A.fmi === 0 ? "https://www.facebook.com/messages/requests/" : "https://www.facebook.com/messages/"); } }
      // 1.8.0 (anh chốt 24/12 21h): 8h–22h Zalo/FB đổi phiên MỖI 1 TIẾNG theo đồng hồ (ngày sau đảo giờ bắt đầu)
      const turn = await new Promise(r => chrome.runtime.sendMessage({ type: "turn" }, v => { void chrome.runtime.lastError; r(v || "zalo"); }));
      if (turn === "off") { A.msg = "Ngoài giờ 8h–22h, tự chạy nghỉ"; await store(A); return; }
      if (turn !== "fb" && turn !== "both") { A.msg = "Giờ này là giờ Zalo (hoặc đang nhường Zalo trả lời tin tới)";
        // 2.0.23: giờ Zalo mà FB có thông báo/tin mới (số trên tiêu đề tab) hoặc 40 phút chưa xem → xin vào xử lý ≤6 phút
        const unread = +((document.title.match(/^\((\d+)\)/) || [])[1] || 0), since = Date.now() - Math.max(A.nAt || 0, A.fovAt || 0);
        if (turn === "zalo" && ((unread > 0 && since > 15 * 60e3) || since > 40 * 60e3) && Date.now() - (A.wantAt || 0) > 5 * 60e3) { A.wantAt = Date.now(); chrome.runtime.sendMessage({ type: "fbWant" }, ok => { void chrome.runtime.lastError; if (ok) { A.fovAt = Date.now(); A.fv = 0; store(A); } }); }
        await store(A); return; }
      const ti0 = await new Promise(r => chrome.runtime.sendMessage({ type: "turnInfo" }, v => { void chrome.runtime.lastError; r(v || {}); }));
      A.par = ti0.turn === "both" || ti0.base === "both";
      const idle = await new Promise(r => chrome.runtime.sendMessage({ type: "idle" }, v => { void chrome.runtime.lastError; r(v); }));
      if (idle === "active") { A.msg = "Giờ FB: chờ anh rời máy 2 phút…"; await store(A); return; }
      const go = async (step, url) => { A.step = step; await store(A); await leave(url); };
      // 2.0.50 (26/12 19h03 anh: nhắn trên web chờ lâu): tin anh gõ trên web cho người Messenger → gửi NGAY, trước mọi việc, không chờ giãn cách
      { const f = await ask("fbanh", {}); if (f?.aid && (f.text || f.photos?.length)) return go({ k: "ib", anh: 1, url: "fit:" + f.id, inbox: f.text, photos: f.photos || [], aid: f.aid, fit: f.id }, "https://www.facebook.com/messages/t/" + encodeURIComponent(f.aid)); }
      // 2.0.23: được Zalo cho mượn giờ (≤6 phút): CHỈ thông báo bình luận + inbox người bình luận + tin nhắn, xong trả lại Zalo
      if (ti0.fovr) { A.nq = A.nq || []; A.iq = A.iq || []; if (!A.fv) ask("nhuong", { ben: "fb", ev: "bat" });
        if (!A.fv) { A.fv = 1; return go({ k: "notif" }, "https://www.facebook.com/notifications"); }
        if (A.nq.length && A.fv < 5) { A.fv++; const j = A.nq.shift(); return go({ k: "ncmt", ...j }, j.url); }
        const ni = A.iq.findIndex(q => /comment_id=/.test(q.url)); if (ni >= 0 && A.fv < 7) { A.fv++; const [j] = A.iq.splice(ni, 1); return go({ k: "ib", ...j }, "https://www.facebook.com/messages/t/" + encodeURIComponent(j.aid)); }
        if (Date.now() - (A.mAt || 0) > 10 * 60e3) { A.mAt = Date.now(); return go({ k: "msgs" }, "https://www.facebook.com/messages/"); }
        ask("nhuong", { ben: "fb", ev: "het", buoc: A.fv }); A.fv = 0; A.msg = "Xử lý xong thông báo FB, trả lại Zalo"; await store(A); chrome.runtime.sendMessage({ type: "fbDone" }, () => void chrome.runtime.lastError); return; }
      if (!A.groups.length || Date.now() - A.gAt > 3 * 864e5) return go({ k: "groups" }, "https://www.facebook.com/groups/joins/?nav_source=tab");
      // đầu mỗi giờ FB: 1 căn thuê + 1 căn bán chưa đăng, danh sách nhóm dạo trước (nhóm anh chỉ định + nhóm tương tác mạnh)
      const hk = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 13);
      if (A.hk !== hk) { A.hk = hk; A.hp = {}; A.hpTry = {};
        // 1.9.0 vị trí đo kết quả: mỗi giờ FB web chọn 1 cách dạo (cách giờ trước kém thì đổi)
        const st = await ask("fbstrat", { hk }); A.strat = st?.strat || "deu";
        const t = await ask("fbtop", { groups: A.groups, n: A.strat === "san" ? 12 : 5 }); A.pri = (t?.ids || []).slice();
        A.san = A.strat === "san" ? [...A.pri, ...canHo(A.groups).map(g => g.id).filter(id => !A.pri.includes(id))].slice(0, 12) : []; A.si = 0; }
      A.acts = A.acts.filter(t => Date.now() - t < 3600e3);
      const canAct = Date.now() >= A.next && A.acts.length < HOUR_MAX;
      A.iq = (A.iq || []).slice(-30);
      // 2.0.16: mỗi 10 phút trong giờ FB xem Hộp thư rồi Tin nhắn chờ (xen kẽ), trả lời tin căn hộ trước việc khác
      // 2.0.44 (26/12 18h07 anh: ưu tiên thông báo, tin nhắn trước): tab FB có số chưa đọc "(N)" → vào xem ngay (cách nhau ≥3 phút), thông báo rồi tin nhắn xen kẽ
      { const un = +((document.title.match(/^\((\d+)\)/) || [])[1] || 0), last = Math.max(A.nAt || 0, A.mAt || 0);
        if (un > 0 && Date.now() - (A.nAt || 0) > 3 * 60e3) { A.nAt = Date.now(); return go({ k: "notif" }, "https://www.facebook.com/notifications"); }   // 2.0.117: thông báo xét riêng theo nAt (tin nhắn giờ đọc 1 phút/lần ở khối trên)
        if (un > 0 && Date.now() - last > 3 * 60e3) { if ((A.nAt || 0) <= (A.mAt || 0)) { A.nAt = Date.now(); return go({ k: "notif" }, "https://www.facebook.com/notifications"); }
          A.mAt = Date.now(); A.mi = ((A.mi || 0) + 1) % 2; return go({ k: "msgs" }, A.mi ? "https://www.facebook.com/messages/requests/" : "https://www.facebook.com/messages/"); } }
      if (Date.now() - (A.mAt || 0) > 10 * 60e3) { A.mAt = Date.now(); A.mi = ((A.mi || 0) + 1) % 2; return go({ k: "msgs" }, A.mi ? "https://www.facebook.com/messages/requests/" : "https://www.facebook.com/messages/"); }
      // 2.0.23: giờ FB cứ 10 phút xem bảng thông báo; bình luận mới dưới bài mình / phản hồi mình → trả lời + inbox TRƯỚC việc khác
      if (Date.now() - (A.nAt || 0) > 10 * 60e3) { A.nAt = Date.now(); return go({ k: "notif" }, "https://www.facebook.com/notifications"); }
      if ((A.nq || []).length && Date.now() >= (A.next || 0) - 60e3) { const j = A.nq.shift(); return go({ k: "ncmt", ...j }, j.url); }
      { const ni = (A.iq || []).findIndex(q => /comment_id=/.test(q.url)); if (canAct && ni >= 0) { const [j] = A.iq.splice(ni, 1); return go({ k: "ib", ...j }, "https://www.facebook.com/messages/t/" + encodeURIComponent(j.aid)); } }
      // 2.0.2 (25/12 anh: "việc chờ anh, e cài đặt cho xử lý thay anh"): căn mới hợp khách chỉ có FB → tự nhắn Messenger
      if (canAct && A.kind !== "ib" && Date.now() - (A.fitAt || 0) > 5 * 60e3 && await moFb()) { A.fitAt = Date.now(); const f = await ask("fbfit", {});
        if (f?.aid && f.text) return go({ k: "ib", url: "fit:" + f.id, inbox: f.text, aid: f.aid, fit: f.id }, "https://www.facebook.com/messages/t/" + encodeURIComponent(f.aid)); }
      if (canAct && !A.iq.length && Date.now() - (A.buAt || 0) > 6 * 60e3 && await moFb()) { A.buAt = Date.now(); const b = await ask("fbibbu", {}); if (b?.url && b.inbox) return go({ k: "ibbu", url: b.url, inbox: b.inbox }, b.url); }
      if (canAct && A.iq.length && A.kind !== "ib") { const j = A.iq.shift(); return go({ k: "ib", ...j }, "https://www.facebook.com/messages/t/" + encodeURIComponent(j.aid)); }
      // 2.0.13 (25/12 anh: "sales đăng căn mà vào xin căn sales làm gì"): trước khi bình luận/nhắn bài trong hàng chờ, hỏi web bài đó còn được làm không
      if (A.cq.length) { const ok = await ask("fbok", { urls: A.cq.map(q => q.url) }); if (ok && Array.isArray(ok.bad)) A.cq = A.cq.filter(q => !ok.bad.includes(q.url)); }
      if (A.iq.length) { const ok = await ask("fbok", { urls: A.iq.map(q => q.url), ib: 1 }); if (ok && Array.isArray(ok.bad)) A.iq = A.iq.filter(q => !ok.bad.includes(q.url)); }
      { const ci = (A.chk || []).findIndex(q => !(q.at > Date.now())); if (ci >= 0) { const [j] = A.chk.splice(ci, 1); await store(A); return go({ k: "chk", ...j }, `https://www.facebook.com/groups/${j.gid}/user/${j.aid}/`); } }   // 2.0.73: chờ 5 phút giữa các lần thử; 2.0.70: xem trang người đăng trước
      if (canAct && !(A.noPost > Date.now()) && A.cq.length && A.kind !== "cmt") { const j = layCq(A); if (j) return go({ k: "cmt", ...j }, j.url); }
      // 2.0.45 (anh chọn thẻ 26/12 18h08): mỗi tiếng 1 thuê + 1 bán, 8h–22h, thử 1 ngày
      A.pAt = A.pAt || {};
      for (const deal of ["thue", "ban"]) {
        if (!canAct || A.hp[deal] || A.noPost > Date.now() || Date.now() - (A.pAt[deal] || 0) < 40 * 60e3) continue;   // 2.0.45 anh chọn: mỗi tiếng 1 thuê + 1 bán (A.hp reset mỗi giờ), cách ≥40 phút
        const p = await ask("fbplan", { groups: A.groups, deal });
        if (p.gid) return go({ k: "post", deal, unit_id: p.unit_id, gid: p.gid, gname: p.gname, extra: p.extra || [], spare: p.spare || [] }, "https://www.facebook.com/groups/" + encodeURIComponent(p.gid) + "/");
        A.hp[deal] = 1; A.msg = p.why || "Giờ này không có căn để đăng";
      }
      if (canAct && !(A.noPost > Date.now()) && A.cq.length) { const j = layCq(A); if (j) return go({ k: "cmt", ...j }, j.url); }
      // 2.0.49 (26/12 18h44 anh): lướt thấy bài tìm căn / chủ gửi căn thì DỪNG LẠI bình luận + nhắn tin xong mới lướt tiếp → còn bài chờ xử lý thì không mở nhóm mới
      // (chỉ chờ giãn cách giữa 2 lần bình luận; kẹt quá 8 phút thì cho lướt tiếp để khỏi đứng im)
      if (!(A.noPost > Date.now()) && ((A.cq || []).some(q => !(q.at > Date.now())) || (A.iq || []).length) && Date.now() - (A.lastRead || 0) < 8 * 60e3) { A.msg = `Đang xử lý bài vừa thấy (${A.cq.length} bình luận, ${A.iq.length} tin nhắn chờ) rồi mới lướt tiếp`; await store(A); return; }
      // 2.0.54 (26/12 19h31 anh: lướt mà không thấy bình luận cái nào): bài trong nhóm ~95% là sales đăng căn (bỏ qua theo luật),
      // tìm kiếm FB "cần thuê/cần mua/chính chủ" ra bài khách gấp ~3 lần → lượt đọc xen kẽ: 1 lượt tìm kiếm, 1 lượt nhóm
      // 2.0.57 (26/12 20h40): BẢNG TIN NHÓM (facebook.com/groups/feed, FB tự đẩy bài mới của mọi nhóm) — thử thật: 3/10 bài là khách tìm căn,
      // còn tìm kiếm FB toàn bài sales/quảng cáo → thứ tự: bảng tin nhóm, tìm kiếm, bảng tin nhóm, từng nhóm
      const mxi = (A.mx = ((A.mx || 0) + 1)) % 6;   // 2.0.58 anh duyệt: 2 lượt Bảng tin nhóm : 1 lượt khác (xen tìm kiếm / từng nhóm)
      // 2.0.70 (27/12 18h53 anh: "lướt BẢNG TIN CHÍNH trước, ở đó bài tìm căn rất nhiều") → bảng tin chính, bảng tin nhóm, rồi tìm kiếm/từng nhóm
      // 2.0.126 (02/01/2027 11h17 anh: "lướt những bài chợ, bài không liên quan căn hộ thì làm cái gì?"): BỎ bảng tin chính (từ 28/12: 7.942 bài chỉ 18 bài đúng việc; bảng tin nhóm 2.723 bài được 158)
      if ((mxi === 1 || mxi === 2 || mxi === 4) && Date.now() - A.lastRead >= 60e3) return go({ k: "read", feed: 1 }, "https://www.facebook.com/groups/feed/");
      const mixTim = A.strat !== "tim" && !(A.timOff > Date.now()) && mxi === 3;
      if ((A.strat === "tim" || mixTim) && Date.now() - A.lastRead >= 60e3) {   // tìm bằng ô tìm kiếm FB, lọc bài mới nhất
        let q = TIM[(A.ti = ((A.ti || 0) + 1) % TIM.length)];
        if (A.ti % 2 === 0) { const r = await ask("fbtimq", {}); if (r?.q) q = r.q; }   // 2.0.38: xen kẽ tìm bài chính chủ đúng nhu cầu khách đang chờ căn
        const f = btoa(JSON.stringify({ "recent_posts:0": JSON.stringify({ name: "recent_posts", args: "" }) }));
        return go({ k: "read", q, short: 1 }, "https://www.facebook.com/search/posts/?q=" + encodeURIComponent(q) + "&filters=" + encodeURIComponent(f));
      }
      if (A.strat === "san" && (A.san || []).length && Date.now() - A.lastRead >= 60e3) {   // săn bài mới: quay vòng 12 nhóm ra khách nhiều nhất
        const gid = A.san[(A.si = ((A.si || 0) + 1)) % A.san.length];
        return go({ k: "read", gid, short: 1 }, "https://www.facebook.com/groups/" + encodeURIComponent(gid) + "/?sorting_setting=CHRONOLOGICAL");
      }
      if (Date.now() - A.lastRead >= READ_GAP) {
        // dạo đều: nhóm ưu tiên trước, sau đó lần lượt hết các nhóm (nối tiếp qua các giờ FB, phủ đủ)
        const GH = canHo(A.groups), gid = (A.pri || []).length ? A.pri.shift() : GH[A.gi++ % GH.length].id;
        return go({ k: "read", gid }, "https://www.facebook.com/groups/" + encodeURIComponent(gid) + "/?sorting_setting=CHRONOLOGICAL");
      }
      await store(A);
    } catch (e) { A.msg = "Lỗi tự chạy: " + String(e.message || e).slice(0, 80); await store(A); }
    finally { BUSY = false; }
  }
  setInterval(autoTick, 15000); setTimeout(autoTick, 2000);
  // 2.0.121 (01/01 anh: nhắn Messenger từ web nhận lâu): web báo có tin anh gõ → chạy ngay, không đợi nhịp 15 giây
  chrome.runtime.onMessage.addListener(m => { if (m?.type === "anhNow") setTimeout(() => autoTick().catch(() => {}), 50); });
  box.addEventListener("click", e => { if (e.target.closest("[data-min]")) { box.classList.add("min"); localStorage.setItem("q9fbOpen", "0"); return; } if (e.target.closest("[data-go]")) run(); if (e.target.closest("[data-tg]")) ls.hidden = !ls.hidden || !ls.children.length; });
  // FB chuyển trang không tải lại → thanh Q9 hiện trong nhóm, hoặc mọi trang khi tab này đang tự chạy
  const tick = async () => { const A = await load(); const g = top === window && !!document.body; /* 1.5.1: hiện ở MỌI trang FB để anh bấm "Tự chạy" được */ if (g && !box.isConnected && document.body) document.body.appendChild(box); box.style.display = g ? "" : "none"; };
  setInterval(tick, 2000); tick();
})();
