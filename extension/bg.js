// Nối tab Zalo Web với tab web mtgroupq9.com/app.html (Admin). Không lưu khoá hay mật khẩu nào.
const APP = "https://mtgroupq9.com/app.html";
async function appTab() {
  const L = await chrome.tabs.query({ url: "https://mtgroupq9.com/app.html*" });
  return L.find(t => t.status === "complete") || L[0] || null;
}
// 2.0.124 (01/01 19h18 anh: "Sao mở nhiều tab trên Google vậy? Tắt đi"): web trên máy bị thoát → app.html chuyển sang login.html → tiện ích không thấy app.html
// nên lần hỏi nào cũng mở thêm 1 tab, tab nào cũng thành trang đăng nhập. Giờ:
//  - có tab trang đăng nhập mtgroupq9.com = web đang thoát → KHÔNG mở thêm, chỉ báo "Cần đăng nhập lại web" (chữ trên khung trợ lý + dấu ! trên biểu tượng tiện ích)
//  - chỉ mở tối đa 1 tab, 2 phút mới thử mở lại 1 lần
//  - tab do TIỆN ÍCH mở mà bị dư (cùng loại app.html / đăng nhập đã có tab khác) thì tự đóng; tab anh tự mở không bao giờ đóng
const LOGIN = /^https:\/\/mtgroupq9\.com\/login\.html/;
const kind = t => /^https:\/\/mtgroupq9\.com\/app\.html/.test(t.url || t.pendingUrl || "") ? "app" : LOGIN.test(t.url || t.pendingUrl || "") ? "login" : "";
const mine = async () => (await chrome.storage.session.get("q9tabs")).q9tabs || [];
let openAt = 0, loggedOut = false;
async function donTab() {   // đóng tab dư do tiện ích mở; trả danh sách tab web theo loại
  const all = (await chrome.tabs.query({ url: "https://mtgroupq9.com/*" })).filter(t => kind(t)), M = new Set(await mine()), keep = [];
  for (const k of ["app", "login"]) { const L = all.filter(t => kind(t) === k);
    const user = L.filter(t => !M.has(t.id)), own = L.filter(t => M.has(t.id)), giu = user.length ? [] : own.slice(0, 1);
    // có tab app.html thì tab đăng nhập do tiện ích mở cũng là dư
    const du = own.filter(t => !giu.includes(t) || (k === "login" && all.some(x => kind(x) === "app")));
    for (const t of du) chrome.tabs.remove(t.id).catch(() => {});
    keep.push(...L.filter(t => !du.includes(t))); }
  const ids = new Set(keep.map(t => t.id)); await chrome.storage.session.set({ q9tabs: [...M].filter(id => ids.has(id)) });
  return keep;
}
async function baoThoat(on) {
  if (on === loggedOut) return; loggedOut = on;
  chrome.action.setBadgeText({ text: on ? "!" : "" }).catch(() => {});
  chrome.action.setTitle({ title: on ? "Cần đăng nhập lại web mtgroupq9.com (tab Admin)" : "Q9 Trợ lý nhập hàng" }).catch(() => {});
}
// Không có tab app.html: đang thoát → báo; chưa có tab nào → mở 1 tab (ghim, không nhảy lên), nhớ là tab tiện ích mở
async function moApp() {
  const keep = await donTab();
  if (keep.some(t => kind(t) === "login")) { await baoThoat(true); return "Cần đăng nhập lại web"; }
  if (Date.now() - openAt < 120e3) return loggedOut ? "Cần đăng nhập lại web" : "Đang mở tab web";
  openAt = Date.now();
  const t = await chrome.tabs.create({ url: APP, pinned: true, active: false }).catch(() => null);
  if (t) await chrome.storage.session.set({ q9tabs: [...(await mine()), t.id] });
  return "Đang mở tab web";
}
// tab web chuyển trang (đăng nhập xong vào app.html, hoặc bị thoát ra trang đăng nhập) → cập nhật báo + dọn tab dư
chrome.tabs.onUpdated.addListener((id, ch, t) => { if (ch.status !== "complete" || !/^https:\/\/mtgroupq9\.com\//.test(t.url || "")) return;
  chrome.tabs.query({ url: "https://mtgroupq9.com/app.html*" }).then(L => { if (L.length) baoThoat(false); donTab(); }).catch(() => {}); });
// Tab web mất kết nối với tiện ích (vd vừa cập nhật tiện ích) → tự tải lại tab đó, tối đa 1 lần/2 phút
let fixAt = 0;
function fixTab(t) { if (Date.now() - fixAt < 120e3) return; fixAt = Date.now(); chrome.tabs.reload(t.id).catch(() => {}); }
// Cài/cập nhật tiện ích: tải lại tab web + tab Zalo để nối lại ngay, anh khỏi F5
chrome.runtime.onInstalled.addListener(async () => {
  for (const t of await chrome.tabs.query({ url: ["https://mtgroupq9.com/*", "https://chat.zalo.me/*", "https://www.facebook.com/*", "https://web.facebook.com/*"] })) chrome.tabs.reload(t.id).catch(() => {});
});
// 1.9.7 (25/12 anh không ngồi máy, nhờ em cập nhật thay): thư mục tiện ích trên Desktop có bản mới (manifest khác số bản)
// → tiện ích tự nạp lại, rồi onInstalled tải lại tab web/Zalo/FB. Từ bản này trở đi anh không cần bấm ↻ nữa.
setInterval(async () => {
  try { const m = await (await fetch(chrome.runtime.getURL("manifest.json") + "?t=" + Date.now(), { cache: "no-store" })).json();
    if (m?.version && m.version !== chrome.runtime.getManifest().version) chrome.runtime.reload(); } catch {}
}, 5 * 60e3);
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type === "me") { reply({ tab: sender.tab?.id || 0 }); return; }
  if (msg?.type === "anhNow") { (async () => {   // 2.0.121: đẩy ngay tới tab Zalo / tab FB tự chạy
    if (msg.zalo) for (const t of await chrome.tabs.query({ url: "https://chat.zalo.me/*" })) chrome.tabs.sendMessage(t.id, { type: "anhNow" }).catch(() => {});
    if (msg.fb) { const t = await fbTab(); if (t) chrome.tabs.sendMessage(t.id, { type: "anhNow" }).catch(() => {}); } })(); reply(true); return; }   // 1.5.0 FB tự chạy: tab nào đang được giao chạy
  if (msg?.type === "hienFb") { (async () => { if (clockTurn() === "off") return; const st = await new Promise(r => chrome.idle.queryState(120, r)); if (st === "active") return; raise(await fbTab()); })(); reply(true); return; }   // 2.0.127: sắp bình luận mà tab FB bị che → đưa lên, anh đang dùng máy thì thôi
  if (msg?.type === "raiseFb") { (async () => { if (clockTurn() !== "fb") return; const st = await new Promise(r => chrome.idle.queryState(120, r)); if (st === "active") return; raise(await fbTab()); })(); reply(true); return; }
  // 2.0.7: tải ảnh căn ở nền (trang FB chặn tải từ ngoài) → trả dataURL cho fb.js gắn vào bài
  if (msg?.type === "img") { (async () => { try { const b = await (await fetch(msg.url)).blob(); const fr = new FileReader(); fr.onload = () => reply(fr.result); fr.onerror = () => reply(""); fr.readAsDataURL(b); } catch { reply(""); } })(); return true; }
  if (msg?.type === "fbtab") { fbTab().then(t => reply(t?.id || 0)); return true; }   // 2.0.0: tab FB tự chạy thật (đã tự nhận lại nếu tab cũ mất)   // 1.5.0 FB tự chạy: tab nào đang được giao chạy
  if (msg?.type === "idle") { chrome.idle.queryState(120, st => reply(st)); return true; }
  if (msg?.type === "sleep") { setTimeout(() => reply(true), Math.min(+msg.ms || 0, 60e3)); return true; }   // hẹn giờ cho tab Zalo đang ẩn
  if (msg?.type === "ask") {   // hỏi web (trực tin Zalo): chuyển nguyên câu hỏi, chờ web trả lời
    (async () => {
      const t = await appTab(); if (!t) return reply({ why: await moApp() }); baoThoat(false);
      try { reply(await chrome.tabs.sendMessage(t.id, msg) || { why: "Web chưa trả lời" }); } catch { fixTab(t); reply({ why: "Tab web chưa sẵn sàng (đang tải lại)" }); }
    })();
    return true;
  }
  if (msg?.type !== "posts") return;
  (async () => {
    let t = await appTab();
    if (!t) return reply({ ok: false, why: await moApp() });
    try {
      const r = await chrome.tabs.sendMessage(t.id, { type: "posts", posts: msg.posts });
      reply(r || { ok: false, why: "Web chưa trả lời" });
    } catch (e) { fixTab(t); reply({ ok: false, why: "Tab web chưa sẵn sàng, đang tự tải lại tab app.html" }); }
  })();
  return true;
});
chrome.action.onClicked.addListener(async () => {
  const L = await chrome.tabs.query({ url: "https://chat.zalo.me/*" });
  if (L[0]) chrome.tabs.update(L[0].id, { active: true }); else chrome.tabs.create({ url: "https://chat.zalo.me/" });
});

// 1.1.7: máy anh không ai đụng ≥2 phút (chrome.idle) mà tab Zalo đang khuất → tự đưa tab Zalo lên màn hình cho tiện ích chạy.
// Anh quay lại dùng máy thì trả về đúng tab anh đang xem trước đó (nếu Zalo vẫn là tab đang mở).
let prevTab = null;
// 1.6.0 (24/12 20h27 anh dặn): máy rảnh thì Zalo và FB THAY PHIÊN: Zalo xong 1 việc → đưa tab FB lên làm 1 việc → về Zalo…
// đỡ bị 2 bên để ý. Phiên Zalo tối thiểu 60 giây; phiên nào quá 5 phút chưa báo xong thì tự chuyển.
// 1.8.0 (24/12 21h06 ANH CHỐT): 8h–22h Zalo và FB thay phiên MỖI 1 TIẾNG theo đồng hồ; hôm nay (24/12) 8h Zalo, 9h FB…;
// ngày sau đảo lại (8h FB). Ngoài 8h–22h: "off", cả hai nghỉ (sáng Zalo đọc bù tin đêm).
const D0 = Math.floor((Date.UTC(2026, 11, 24) + 0) / 864e5);
function clockTurn(t = Date.now()) {
  const v = new Date(t + 7 * 3600e3), h = v.getUTCHours(), d = Math.floor(v.getTime() / 864e5);
  if (h < 8 || h >= 22) return "off";
  // 2.0.1 (25/12 12h49 ANH DUYỆT): giờ CỐ ĐỊNH, không đảo mỗi ngày: FB giờ chẵn 8h–20h, Zalo giờ lẻ 9h–21h
  void d; return h % 2 === 0 ? "fb" : "zalo";
}
// 2.0.21 (26/12 anh: "sao tin nhắn tới k ưu tiên trả lời", "xếp lịch linh hoạt"): giờ FB mà Zalo có tin riêng chờ trả lời
// → FB làm xong thao tác đang dở, nhường Zalo trả lời (tối đa 10 phút/lần), xong quay lại FB làm tiếp bước còn dở
let ZOVR = 0;
// 2.0.23 (26/12 9h52 anh: "em tự sắp xếp linh hoạt… Zalo có tin tới vô xử lý liền, FB có thông báo bình luận thì vô tương tác, inbox ra deal"):
// giờ Zalo mà FB có thông báo/tin nhắn mới (Zalo không ai đang đợi, máy rảnh) → FB vào xử lý thông báo + tin nhắn tối đa 6 phút rồi trả lại Zalo
let FOVR = 0, ZWAIT = 0;
// 2.0.43 (26/12 18h03 anh: "cho nó làm việc song song luôn"): Zalo và FB ở 2 cửa sổ riêng, cả 2 đều đang hiện (không thu nhỏ,
// tab Zalo/FB là tab đang mở của cửa sổ mình) → chạy SONG SONG cả giờ (turn "both"). Thiếu điều kiện thì quay về thay phiên theo giờ.
let PAR = false;
async function checkPar() {
  try { const [z] = await chrome.tabs.query({ url: "https://chat.zalo.me/*" }), fb = await fbTab();
    if (!z || !fb || z.windowId === fb.windowId || !z.active || !fb.active) return (PAR = false);
    const wz = await chrome.windows.get(z.windowId), wf = await chrome.windows.get(fb.windowId);
    PAR = wz.state !== "minimized" && wf.state !== "minimized";
  } catch { PAR = false; }
  return PAR;
}
setInterval(() => checkPar(), 20e3); checkPar();
const turnNow = () => { const t = clockTurn(), n = Date.now(); if (t !== "off" && PAR) return "both"; return t === "fb" && ZOVR > n ? "zalo" : t === "zalo" && FOVR > n ? "fb" : t; };
const getTurn = async () => ({ turn: turnNow(), at: 0 });
const setTurn = async () => {};
// 2.0.0 (25/12 12h32 anh: "giờ FB mà nó cứ nhảy qua Zalo"): Chrome mở lại/tab FB mở lại thì số tab đổi → trước đây coi như
// không có tab FB → đưa Zalo lên và FB đứng im cả ngày. Giờ tự nhận tab facebook.com đang mở làm tab tự chạy.
async function fbTab() {
  const { q9fbA } = await chrome.storage.local.get("q9fbA"); if (!q9fbA?.on) return null;
  const t = q9fbA.tab && await chrome.tabs.get(q9fbA.tab).catch(() => null); if (t && /facebook\.com/.test(t.url || "")) return t;
  const L = await chrome.tabs.query({ url: "https://*.facebook.com/*" }); const n = L.find(x => /\/groups\//.test(x.url || "")) || L[0]; if (!n) return null;
  q9fbA.tab = n.id; q9fbA.step = null; q9fbA.msg = "Tab FB mở lại → đã tự nhận tab này chạy tiếp"; await chrome.storage.local.set({ q9fbA }); return n;
}
async function raise(t) {
  if (!t) return; const w = await chrome.windows.get(t.windowId);
  if (t.active && w.state !== "minimized" && w.focused) return;
  if (!t.active && !prevTab) { const [cur] = await chrome.tabs.query({ active: true, windowId: t.windowId }); prevTab = cur ? { id: cur.id, z: t.id } : null; }
  else if (prevTab) prevTab.z = t.id;
  await chrome.tabs.update(t.id, { active: true }).catch(() => {});
  await chrome.windows.update(t.windowId, w.state === "minimized" ? { state: "normal", focused: true } : { focused: true }).catch(() => {});
}
async function switchTurn(to) {
  if (await checkPar()) return;   // 2.0.43 song song: không giành màn hình
  const fb = await fbTab(); if (to === "fb" && !fb) return;   // giờ FB mà chưa có tab FB: KHÔNG đưa Zalo lên
  await setTurn(to);
  const st = await new Promise(r => chrome.idle.queryState(120, r)); if (st === "active") return;
  if (to === "fb") raise(fb); else { const [z] = await chrome.tabs.query({ url: "https://chat.zalo.me/*" }); raise(z); }
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type === "turn") { reply(turnNow()); return; }
  if (msg?.type === "turnInfo") { reply({ turn: turnNow(), base: PAR && clockTurn() !== "off" ? "both" : clockTurn(), ovr: !PAR && ZOVR > Date.now(), fovr: !PAR && FOVR > Date.now(), par: PAR }); return; }
  if (msg?.type === "zstate") { ZWAIT = msg.wait ? Date.now() : 0; reply(true); return; }
  if (msg?.type === "fbWant") { (async () => { if (PAR || clockTurn() !== "zalo" || FOVR > Date.now() || (ZWAIT && Date.now() - ZWAIT < 60e3)) return reply(false);
      const st = await new Promise(r => chrome.idle.queryState(120, r)); if (st === "active") return reply(false);
      const fb = await fbTab(); if (!fb) return reply(false);
      FOVR = Date.now() + 6 * 60e3; await raise(fb); reply(true); })(); return true; }
  if (msg?.type === "fbDone") { if (FOVR) { FOVR = 0; if (clockTurn() === "zalo") chrome.tabs.query({ url: "https://chat.zalo.me/*" }).then(([z]) => raise(z)); } reply(true); return; }
  if (msg?.type === "zaloWant" && FOVR > Date.now()) { (async () => { FOVR = 0; const [z] = await chrome.tabs.query({ url: "https://chat.zalo.me/*" }); await raise(z); reply(true); })(); return true; }   // Zalo có tin tới hạn → FB nhường ngay
  if (msg?.type === "zaloWant") { (async () => { if (PAR || clockTurn() !== "fb" || ZOVR > Date.now()) return reply(false);
      const st = await new Promise(r => chrome.idle.queryState(120, r)); if (st === "active") return reply(false);   // anh đang dùng máy: không giành màn hình
      ZOVR = Date.now() + 10 * 60e3; const [z] = await chrome.tabs.query({ url: "https://chat.zalo.me/*" }); await raise(z); reply(true); })(); return true; }
  if (msg?.type === "zaloDone") { if (ZOVR) { ZOVR = 0; if (clockTurn() === "fb") fbTab().then(raise); } reply(true); return; }
  if (msg?.type === "turnDone") { reply(true); return; }   // phiên đổi theo giờ, không đổi theo việc nữa
});
// đầu mỗi giờ: máy đang rảnh thì đưa đúng tab của phiên lên màn hình
let lastTurn = clockTurn();
setInterval(async () => { const t = clockTurn(); if (t === lastTurn) return; lastTurn = t; if (t !== "off") await switchTurn(t); }, 30e3);
async function showZalo() {
  if (await checkPar()) return;   // 2.0.43
  const T = await getTurn(); if (T.turn === "off") return; if (T.turn === "fb") { const fb = await fbTab(); return fb ? raise(fb) : undefined; }   // giờ FB thì không bao giờ đưa Zalo lên
  const [z] = await chrome.tabs.query({ url: "https://chat.zalo.me/*" }); if (!z) return;
  const w = await chrome.windows.get(z.windowId);
  if (z.active && w.state !== "minimized" && w.focused) return;
  if (!z.active) { const [cur] = await chrome.tabs.query({ active: true, windowId: z.windowId }); prevTab = cur ? { id: cur.id, z: z.id } : null; }
  await chrome.tabs.update(z.id, { active: true }).catch(() => {});
  await chrome.windows.update(z.windowId, w.state === "minimized" ? { state: "normal", focused: true } : { focused: true }).catch(() => {});
}
async function backToPrev() {
  if (!prevTab) return; const p = prevTab; prevTab = null;
  const z = await chrome.tabs.get(p.z).catch(() => null); if (!z?.active) return;
  chrome.tabs.update(p.id, { active: true }).catch(() => {});
}
chrome.idle.setDetectionInterval(120);
chrome.idle.onStateChanged.addListener(st => { if (st === "idle") showZalo(); else if (st === "active") backToPrev(); });

// 2.0.35 (26/12): Zalo và FB chung 1 cửa sổ → tab bên kia bị ẩn, Zalo không vẽ tin nhóm. Lúc máy rảnh (anh không dùng ≥2 phút):
// tách Zalo ra cửa sổ riêng, 2 cửa sổ chồng lệch nhau 180px (cửa sổ nào ở dưới vẫn lộ 1 dải → Chrome không coi là ẩn). Anh đang dùng máy thì không đụng.
async function splitWins() {
  if (clockTurn() === "off") return;
  const st = await new Promise(r => chrome.idle.queryState(120, r)); if (st === "active") return;
  const [z] = await chrome.tabs.query({ url: "https://chat.zalo.me/*" }), fb = await fbTab(); if (!z || !fb) return;
  const wf = await chrome.windows.get(fb.windowId), wz = await chrome.windows.get(z.windowId);
  const base = wf.state === "normal" ? wf : null, SH = 180;
  if (wf.state !== "normal") await chrome.windows.update(wf.id, { state: "normal" }).catch(() => {});
  const b = base || await chrome.windows.get(fb.windowId), L = b.left || 0, T = b.top || 0, W = Math.max(1100, (b.width || 1366) + (base ? 0 : 0)), H = b.height || 760;
  if (z.windowId === fb.windowId) {
    const { q9split } = await chrome.storage.local.get("q9split"); const bw = q9split || { L, T, W, H };
    await chrome.windows.update(wf.id, { left: bw.L, top: bw.T, width: bw.W - SH, height: bw.H, focused: false }).catch(() => {});
    await chrome.windows.create({ tabId: z.id, left: bw.L + SH, top: bw.T, width: bw.W - SH, height: bw.H, focused: clockTurn() === "zalo" }).catch(() => {});
    await chrome.storage.local.set({ q9split: bw });
  } else if (wz.state === "minimized") await chrome.windows.update(wz.id, { state: "normal", focused: false }).catch(() => {});
}
setInterval(() => splitWins().catch(() => {}), 60e3);
// 2.0.51 (26/12 19h): web sửa xong mà tab Admin (bộ não) vẫn chạy bản cũ tới khi có người bấm F5 → mỗi 3 phút xem số bản web,
// đổi bản thì tự tải lại tab Admin (zalo-nhap ghi bài vào DB trước khi báo nhận nên tải lại không mất việc)
async function webVer() {
  try { const t = await (await fetch(APP + "?t=" + Date.now(), { cache: "no-store" })).text(); const v = (t.match(/he-thong\.js\?v=(\w+)/) || [])[1]; if (!v) return;
    const { q9webV } = await chrome.storage.local.get("q9webV");
    if (q9webV !== v) { const tab = await appTab(); if (tab) await chrome.tabs.reload(tab.id).catch(() => {}); await chrome.storage.local.set({ q9webV: v }); }
  } catch {}
}
setInterval(webVer, 3 * 60e3); setTimeout(webVer, 20e3);
