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
async function showZalo() {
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
