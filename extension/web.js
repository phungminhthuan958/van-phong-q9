// Chạy trong tab mtgroupq9.com/app.html: chuyển bài từ tiện ích vào trang (zalo-nhap.js), chờ trang báo đã nhận.
let ready = false;
addEventListener("message", e => { if (e.source === window && e.data?.type === "q9-zalo-ready") ready = true;
  // 2.0.121 (01/01 anh: nhắn từ web mà Zalo/FB nhận lâu): web thấy tin anh gõ đang chờ → báo tiện ích chạy NGAY, khỏi đợi nhịp hỏi
  if (e.source === window && e.data?.type === "q9-anh-now") chrome.runtime.sendMessage({ type: "anhNow", fb: !!e.data.fb, zalo: !!e.data.zalo }).catch(() => {}); });
postMessage({ type: "q9-zalo-hello" }, location.origin);
setInterval(() => { if (!ready) postMessage({ type: "q9-zalo-hello" }, location.origin); }, 5000);
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type === "ask") {
    if (!ready) { reply({ why: "Web chưa sẵn sàng: đăng nhập Admin ở tab app.html" }); return; }
    const id = Math.random().toString(36).slice(2);
    const on = e => { if (e.source !== window || e.data?.type !== "q9-zalo-ans" || e.data.id !== id) return; removeEventListener("message", on); clearTimeout(to); reply(e.data.res || {}); };
    const to = setTimeout(() => { removeEventListener("message", on); reply({ why: "Web trả lời quá lâu" }); }, 120000);
    addEventListener("message", on);
    postMessage({ type: "q9-zalo-ask", id, kind: msg.kind, payload: msg.payload }, location.origin);
    return true;
  }
  if (msg?.type !== "posts") return;
  if (!ready) { reply({ ok: false, why: "Web chưa sẵn sàng: đăng nhập tài khoản Admin ở tab app.html" }); return; }
  const want = new Set(msg.posts.map(p => p.ext));
  const on = e => {
    if (e.source !== window || e.data?.type !== "q9-zalo-ack") return;
    const ids = (e.data.ids || []).filter(i => want.has(i)); if (!ids.length) return;
    removeEventListener("message", on); clearTimeout(to); reply({ ok: true, ids });
  };
  const to = setTimeout(() => { removeEventListener("message", on); reply({ ok: false, why: "Web không nhận (tải lại tab app.html)" }); }, 8000);
  addEventListener("message", on);
  postMessage({ type: "q9-zalo-posts", posts: msg.posts }, location.origin);
  return true;
});
