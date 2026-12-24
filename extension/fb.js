// 24/12 spec mục 16: đọc bài trong nhóm Facebook anh ĐANG MỞ (anh bấm nút), gửi về web phân loại + chọn căn → Draft.
// KHÔNG tự bình luận, KHÔNG tự nhắn, KHÔNG tự vào nhóm: anh bấm "Chép" rồi tự dán + đăng. Không lưu mật khẩu/khoá nào.
(() => {
  if (window.__q9fb) return; window.__q9fb = 1;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const box = document.createElement("div");
  box.id = "q9fb";
  box.innerHTML = `<style>
#q9fb{position:fixed;left:12px;bottom:12px;z-index:2147483000;font:13px/1.4 Roboto,Segoe UI,Arial,sans-serif;color:#1f2328}
#q9fb .bar{display:flex;gap:6px;align-items:center;background:#16325c;color:#fff;border-radius:8px;padding:6px 8px;box-shadow:0 6px 20px rgba(0,0,0,.25)}
#q9fb button{font:inherit;border:1px solid #d0d5dd;background:#fff;color:#1f2328;border-radius:6px;padding:5px 9px;cursor:pointer}
#q9fb .bar button{background:#e8692c;border-color:#e8692c;color:#fff;font-weight:600}
#q9fb .st{max-width:260px;font-size:12px;opacity:.9}
#q9fb .ls{margin-bottom:8px;width:min(420px,92vw);max-height:60vh;overflow:auto;background:#fff;border:1px solid #d0d5dd;border-radius:8px;box-shadow:0 10px 30px rgba(0,0,0,.2);padding:8px;display:grid;gap:8px}
#q9fb .it{border:1px solid #e4e7ec;border-radius:6px;padding:8px;display:grid;gap:6px}
#q9fb .it b{font-size:12px;color:#16325c}#q9fb pre{white-space:pre-wrap;margin:0;font:12.5px/1.45 inherit;max-height:140px;overflow:auto;background:#f6f7f9;padding:6px;border-radius:4px}
#q9fb .row{display:flex;gap:6px;flex-wrap:wrap}</style>
<div class="ls" hidden></div>
<div class="bar"><b>Q9</b><button type="button" data-go>Đọc bài nhóm này</button><span class="st">Mở 1 nhóm FB rồi bấm đọc. Không tự đăng gì.</span><button type="button" data-tg style="background:#fff;color:#16325c;border-color:#fff">▤</button></div>`;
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
  function grab() {
    const arts = $$('[role="feed"] > div, div[aria-posinset]').filter(a => a.offsetHeight > 80);
    const out = [], seen = new Set();
    for (const a of arts) {
      const ln = $$('a[href*="/posts/"], a[href*="/permalink/"], a[href*="story_fbid"]', a)[0]; if (!ln) continue;
      let url; try { const u = new URL(ln.href, location.href); url = u.origin + u.pathname + (u.searchParams.get("story_fbid") ? "?story_fbid=" + u.searchParams.get("story_fbid") + "&id=" + (u.searchParams.get("id") || "") : ""); } catch { continue; }
      url = url.replace("://web.", "://www.").replace("://m.", "://www."); if (seen.has(url)) continue; seen.add(url);
      const msg = $('[data-ad-rendering-role="story_message"], [data-ad-preview="message"], [data-ad-comet-preview="message"]', a);
      const text = (msg ? msg.innerText : $$('div[dir="auto"]', a).map(x => x.innerText).sort((x, y) => y.length - x.length)[0] || "").trim();
      if (text.length < 15) continue;
      const author = ($('h2 a, h3 a, h4 a, strong a', a)?.innerText || "").trim().slice(0, 80);
      out.push({ url, text: text.slice(0, 3000), author, at: (ln.innerText || ln.getAttribute("aria-label") || "").trim().slice(0, 40) });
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
    const posts = grab(); if (!posts.length) return st("Không đọc được bài nào (FB đổi giao diện?)");
    const grp = ($("h1")?.innerText || document.title).trim().slice(0, 120);
    st(`Đã đọc ${posts.length} bài, đang chờ web phân loại…`);
    chrome.runtime.sendMessage({ type: "ask", kind: "fb", payload: { grp, posts } }, res => {
      if (chrome.runtime.lastError) return st("Mất kết nối tiện ích: tải lại trang này");
      if (!res || res.why) return st(res?.why || "Web chưa trả lời");
      st(`${res.n} bài · ${res.fresh ?? 0} bài mới · ${res.drafts.length} bản nháp`); show(res.drafts || []);
    });
  }
  box.addEventListener("click", e => { if (e.target.closest("[data-go]")) run(); if (e.target.closest("[data-tg]")) ls.hidden = !ls.hidden || !ls.children.length; });
  // FB chuyển trang không tải lại → chỉ hiện thanh Q9 khi đang ở trong 1 nhóm
  const tick = () => { const g = /^\/groups\/[^/]+/.test(location.pathname); if (g && !box.isConnected && document.body) document.body.appendChild(box); box.style.display = g ? "" : "none"; };
  setInterval(tick, 2000); tick();
})();
