// Nối tab Zalo Web với tab web mtgroupq9.com/app.html (Admin). Không lưu khoá hay mật khẩu nào.
const APP = "https://mtgroupq9.com/app.html";
async function appTab() {
  const L = await chrome.tabs.query({ url: "https://mtgroupq9.com/app.html*" });
  return L.find(t => t.status === "complete") || L[0] || null;
}
// Tab web mất kết nối với tiện ích (vd vừa cập nhật tiện ích) → tự tải lại tab đó, tối đa 1 lần/2 phút
let fixAt = 0;
function fixTab(t) { if (Date.now() - fixAt < 120e3) return; fixAt = Date.now(); chrome.tabs.reload(t.id).catch(() => {}); }
// Cài/cập nhật tiện ích: tải lại tab web + tab Zalo để nối lại ngay, anh khỏi F5
chrome.runtime.onInstalled.addListener(async () => {
  for (const t of await chrome.tabs.query({ url: ["https://mtgroupq9.com/app.html*", "https://chat.zalo.me/*", "https://www.facebook.com/*", "https://web.facebook.com/*"] })) chrome.tabs.reload(t.id).catch(() => {});
});
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type === "me") { reply({ tab: sender.tab?.id || 0 }); return; }   // 1.5.0 FB tự chạy: tab nào đang được giao chạy
  if (msg?.type === "idle") { chrome.idle.queryState(120, st => reply(st)); return true; }
  if (msg?.type === "sleep") { setTimeout(() => reply(true), Math.min(+msg.ms || 0, 60e3)); return true; }   // hẹn giờ cho tab Zalo đang ẩn
  if (msg?.type === "ask") {   // hỏi web (trực tin Zalo): chuyển nguyên câu hỏi, chờ web trả lời
    (async () => {
      const t = await appTab(); if (!t) { await chrome.tabs.create({ url: APP, pinned: true, active: false }); return reply({ why: "Đang mở tab web" }); }
      try { reply(await chrome.tabs.sendMessage(t.id, msg) || { why: "Web chưa trả lời" }); } catch { fixTab(t); reply({ why: "Tab web chưa sẵn sàng (đang tải lại)" }); }
    })();
    return true;
  }
  if (msg?.type !== "posts") return;
  (async () => {
    let t = await appTab();
    if (!t) { await chrome.tabs.create({ url: APP, pinned: true, active: false }); return reply({ ok: false, why: "Đang mở tab web app.html (ghim), chờ đăng nhập Admin" }); }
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
const getTurn = async () => (await chrome.storage.local.get("q9turn")).q9turn || { turn: "zalo", at: 0 };
const setTurn = t => chrome.storage.local.set({ q9turn: { turn: t, at: Date.now() } });
async function fbTab() { const { q9fbA } = await chrome.storage.local.get("q9fbA"); if (!q9fbA?.on || !q9fbA.tab) return null; return await chrome.tabs.get(q9fbA.tab).catch(() => null); }
async function raise(t) {
  if (!t) return; const w = await chrome.windows.get(t.windowId);
  if (t.active && w.state !== "minimized" && w.focused) return;
  if (!t.active && !prevTab) { const [cur] = await chrome.tabs.query({ active: true, windowId: t.windowId }); prevTab = cur ? { id: cur.id, z: t.id } : null; }
  else if (prevTab) prevTab.z = t.id;
  await chrome.tabs.update(t.id, { active: true }).catch(() => {});
  await chrome.windows.update(t.windowId, w.state === "minimized" ? { state: "normal", focused: true } : { focused: true }).catch(() => {});
}
async function switchTurn(to) {
  const fb = await fbTab(); if (to === "fb" && !fb) to = "zalo";
  await setTurn(to);
  const st = await new Promise(r => chrome.idle.queryState(120, r)); if (st === "active") return;
  if (to === "fb") raise(fb); else { const [z] = await chrome.tabs.query({ url: "https://chat.zalo.me/*" }); raise(z); }
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type === "turn") { (async () => { const T = await getTurn(); if (Date.now() - T.at > 5 * 60e3) { const to = T.turn === "fb" ? "zalo" : "fb"; await switchTurn(to); return reply(to); } reply(T.turn); })(); return true; }
  if (msg?.type === "turnDone") { (async () => { const T = await getTurn();
    if (T.turn === msg.who && Date.now() - T.at >= (msg.who === "zalo" ? 60e3 : 0)) await switchTurn(msg.who === "zalo" ? "fb" : "zalo");
    reply(true); })(); return true; }
});
async function showZalo() {
  const T = await getTurn(); if (T.turn === "fb") { const fb = await fbTab(); if (fb) return raise(fb); }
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
