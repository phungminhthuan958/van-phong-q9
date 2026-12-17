// Nối tab Zalo Web với tab web mtgroupq9.com/app.html (Admin). Không lưu khoá hay mật khẩu nào.
const APP = "https://mtgroupq9.com/app.html";
async function appTab() {
  const L = await chrome.tabs.query({ url: "https://mtgroupq9.com/app.html*" });
  return L.find(t => t.status === "complete") || L[0] || null;
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type === "ask") {   // hỏi web (trực tin Zalo): chuyển nguyên câu hỏi, chờ web trả lời
    (async () => {
      const t = await appTab(); if (!t) { await chrome.tabs.create({ url: APP, pinned: true, active: false }); return reply({ why: "Đang mở tab web" }); }
      try { reply(await chrome.tabs.sendMessage(t.id, msg) || { why: "Web chưa trả lời" }); } catch { reply({ why: "Tab web chưa sẵn sàng" }); }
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
    } catch (e) { reply({ ok: false, why: "Tab web chưa sẵn sàng, tải lại tab app.html" }); }
  })();
  return true;
});
chrome.action.onClicked.addListener(async () => {
  const L = await chrome.tabs.query({ url: "https://chat.zalo.me/*" });
  if (L[0]) chrome.tabs.update(L[0].id, { active: true }); else chrome.tabs.create({ url: "https://chat.zalo.me/" });
});
