// Mục 15 (24/12/2026): trợ lý tư vấn căn hộ ngay trang đầu, cho khách không cần đăng nhập.
// Máy chủ (ai-hoi mode "advisor") chỉ đọc căn đã che mã/tầng/SĐT/phí, kiểm giá trong câu trả lời phải khớp giỏ hàng.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const SID = (() => { try { let s = sessionStorage.getItem("q9adv"); if (!s) { s = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem("q9adv", s); } return s; } catch { return "x" + Date.now(); } })();
const CSS = `
.adv{background:#fff;border:1px solid var(--line,#e4e7ec);border-radius:8px;padding:16px;display:grid;gap:10px}
.adv h2{margin:0;font-size:20px}.adv .sub{margin:0;color:var(--muted,#667085);font-size:14px}
.adv .log{display:grid;gap:8px;max-height:420px;overflow:auto;padding:2px}
.adv .m{max-width:88%;padding:9px 12px;border-radius:8px;font-size:14.5px;line-height:1.5;white-space:pre-line}
.adv .me{justify-self:end;background:#16325c;color:#fff}.adv .bot{justify-self:start;background:#f2f4f7;color:#1d2939}
.adv .us{display:grid;gap:6px;margin-top:6px}.adv .us a{display:flex;gap:10px;align-items:center;background:#fff;border:1px solid #e4e7ec;border-radius:6px;padding:6px;color:inherit;text-decoration:none}
.adv .us img{width:56px;height:56px;object-fit:cover;border-radius:4px;flex:none}.adv .us b{display:block;font-size:13px;color:#16325c}.adv .us small{font-size:12.5px;color:#667085}
.adv .fb{display:flex;gap:6px;margin-top:4px}.adv .fb button{border:1px solid #d0d5dd;background:#fff;border-radius:4px;padding:2px 8px;font-size:12px;cursor:pointer;color:#475467}
.adv form.ask{display:flex;gap:8px}.adv form.ask input{flex:1;min-width:0;border:1px solid #d0d5dd;border-radius:6px;padding:10px 12px;font:inherit;font-size:15px}
.adv button.go{background:#e8692c;color:#fff;border:0;border-radius:6px;padding:0 16px;font:600 15px var(--f,inherit);cursor:pointer}
.adv .qs{display:flex;gap:6px;flex-wrap:wrap}.adv .qs button{border:1px solid #d0d5dd;background:#fff;border-radius:4px;padding:5px 10px;font-size:13px;cursor:pointer;color:#344054}
.adv form.ld{display:grid;gap:6px;background:#fff7f2;border:1px solid #f6c7ad;border-radius:6px;padding:10px}
.adv form.ld input[type=text],.adv form.ld input[type=tel]{border:1px solid #d0d5dd;border-radius:6px;padding:8px 10px;font:inherit}
.adv form.ld label{font-size:12.5px;display:flex;gap:6px;align-items:flex-start;color:#475467}`;

export function mountAdvisor(host) {
  if (!host) return;
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  host.innerHTML = `<div class="adv"><div><h2>Hỏi nhanh về căn hộ Grand Park</h2><p class="sub">Trợ lý trả lời theo giỏ hàng thật đang có. Giá chưa xác nhận thì sẽ báo rõ, không đoán.</p></div>
    <div class="log" id="advLog"></div>
    <div class="qs" id="advQs"><button type="button">Thuê 2PN tầm 12 triệu</button><button type="button">Mua 1PN+ dưới 2,5 tỷ</button><button type="button">Phân khu nào hợp gia đình có con nhỏ?</button><button type="button">Tôi là chủ nhà, muốn cho thuê căn</button></div>
    <form class="ask" id="advF"><input id="advQ" maxlength="600" placeholder="Ví dụ: cần thuê studio full nội thất Origami" autocomplete="off"><button class="go" type="submit">Gửi</button></form></div>`;
  const log = host.querySelector("#advLog"), inp = host.querySelector("#advQ"), H = [];
  const add = (who, html) => { const d = document.createElement("div"); d.className = "m " + (who === "me" ? "me" : "bot"); d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; };
  async function ask(q) {
    q = String(q || "").trim(); if (!q) return; inp.value = ""; add("me", esc(q));
    const wait = add("bot", "Em đang xem giỏ hàng…");
    let r;
    try {
      const res = await fetch(SUPABASE_URL + "/functions/v1/ai-hoi", { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY },
        body: JSON.stringify({ mode: "advisor", q, hist: H.slice(-6), session: SID }) });
      r = await res.json();
    } catch { r = { tra_loi: "Mạng đang chậm, anh/chị nhắn Zalo 0933 114 527 giúp em nhé.", xin_sdt: true }; }
    const ans = String(r?.tra_loi || "Anh/chị nhắn Zalo 0933 114 527 giúp em nhé.");
    H.push({ who: "me", text: q }, { who: "bot", text: ans });
    wait.innerHTML = esc(ans) +
      ((r?.units || []).length ? `<div class="us">${r.units.map(u => `<a href="can.html?id=${esc(u.id)}_h" target="_blank" rel="noopener">${u.photo ? `<img src="${esc(u.photo)}" alt="" loading="lazy">` : ""}<span><b>${esc(u.head)}</b><small>${esc(u.title)}</small></span></a>`).join("")}</div>` : "") +
      `<div class="fb"><button type="button" data-v="up">Đúng ý</button><button type="button" data-v="down">Chưa đúng</button></div>`;
    wait.querySelector(".fb").addEventListener("click", e => { const v = e.target.dataset?.v; if (!v) return;
      const fix = v === "down" ? prompt("Trợ lý trả lời chưa đúng ở đâu? (không bắt buộc)", "") : "";
      fetch(SUPABASE_URL + "/rest/v1/rpc/advisor_feedback_add", { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY },
        body: JSON.stringify({ p: { session: SID, question: q, answer: ans, verdict: v, fix: fix || "" } }) }).catch(() => {});
      e.currentTarget.textContent = "Cảm ơn anh/chị đã góp ý."; });
    if (r?.xin_sdt && !log.querySelector("form.ld")) leadForm(q);
  }
  function leadForm(q) {
    const d = add("bot", `<form class="ld"><b style="font-size:13.5px">Để lại Zalo, anh Thuận gửi ảnh thật và giá mới nhất</b>
      <input type="text" name="name" placeholder="Tên anh/chị" maxlength="60"><input type="tel" name="phone" placeholder="SĐT Zalo" maxlength="13" required>
      <label><input type="checkbox" name="consent"> Tôi đồng ý cho Minh Thuận Group lưu tên, SĐT để liên hệ về căn hộ (<a href="gioi-thieu.html#bao-mat" target="_blank" rel="noopener">chính sách bảo mật</a>).</label>
      <button class="go" type="submit" style="padding:9px">Gửi</button><span class="sub" hidden></span></form>`);
    const f = d.querySelector("form"), m = f.querySelector(".sub");
    f.addEventListener("submit", async e => { e.preventDefault();
      if (String(f.phone.value).replace(/\D/g, "").length < 9) { m.textContent = "SĐT Zalo chưa đúng."; m.hidden = false; return; }
      if (!f.consent.checked) { m.textContent = "Anh/chị tick ô đồng ý giúp em nhé."; m.hidden = false; return; }
      const p = { who: /chủ nhà|cho thuê căn|bán căn|ký gửi/i.test(q) ? "chu" : "khach", name: f.name.value, phone: f.phone.value, note: "Hỏi trợ lý trang đầu: " + H.filter(h => h.who === "me").map(h => h.text).slice(-3).join(" | ").slice(0, 400) };
      const ref = new URLSearchParams(location.search).get("s"); if (ref) p.ref = ref;
      try { const res = await fetch(SUPABASE_URL + "/rest/v1/rpc/public_lead", { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY }, body: JSON.stringify({ p }) });
        const j = await res.json(); if (!j?.ok) throw new Error(j?.err || "Chưa gửi được");
        f.innerHTML = `<b style="font-size:13.5px">Đã nhận. Anh Thuận sẽ nhắn Zalo cho anh/chị sớm.</b>`; }
      catch (err) { m.textContent = (err.message || "Chưa gửi được") + ". Anh/chị nhắn Zalo 0933 114 527 giúp em."; m.hidden = false; } });
  }
  host.querySelector("#advF").addEventListener("submit", e => { e.preventDefault(); ask(inp.value); });
  host.querySelector("#advQs").addEventListener("click", e => { if (e.target.tagName === "BUTTON") ask(e.target.textContent); });
  add("bot", "Anh/chị cần thuê hay mua căn, mấy phòng ngủ, tầm giá bao nhiêu? Em gợi ý căn đang có ngay.");
}

/* 24/12 19h36 anh dặn: gọn lại như thanh chat "Cần tư vấn" góc phải dưới, bấm mới mở khung hỏi đáp. */
export function mountAdvisorFloat() {
  const st = document.createElement("style");
  st.textContent = `.advfab{position:fixed;right:16px;bottom:80px;z-index:40;display:flex;align-items:center;gap:8px;background:#e8692c;color:#fff;border:0;border-radius:24px;padding:11px 16px 11px 13px;font:600 15px Roboto,system-ui,sans-serif;box-shadow:0 6px 18px rgba(232,105,44,.38);cursor:pointer}
.advfab:hover{background:#d65c22}.advfab[aria-expanded=true]{display:none}
.advbox{position:fixed;right:16px;bottom:16px;z-index:41;width:min(380px,calc(100vw - 24px));height:min(560px,calc(100vh - 32px));display:flex;flex-direction:column;background:#fff;border:1px solid #e4e7ec;border-radius:10px;box-shadow:0 16px 44px rgba(15,36,68,.22);overflow:hidden}
.advbox[hidden]{display:none}.advbox .hd{display:flex;align-items:center;gap:8px;background:#16325c;color:#fff;padding:10px 12px}.advbox .hd b{font-size:15px;flex:1}.advbox .hd small{display:block;font-weight:400;font-size:12px;opacity:.85}
.advbox .hd button{background:none;border:0;color:#fff;font-size:20px;line-height:1;cursor:pointer;padding:2px 6px}
.advbox .bd{flex:1;min-height:0;overflow:auto}.advbox .adv{border:0;border-radius:0;padding:12px;height:100%;box-sizing:border-box;grid-template-rows:1fr auto auto}.advbox .adv>div:first-child{display:none}
.advbox .adv .log{max-height:none;min-height:0;align-content:start}.advbox .adv .qs button{font-size:12.5px;padding:4px 8px}
@media (max-width:760px){.advfab{bottom:calc(72px + env(safe-area-inset-bottom));padding:9px 14px 9px 11px;font-size:14px}.totop{bottom:calc(124px + env(safe-area-inset-bottom))!important}.advbox{right:0;bottom:0;width:100vw;height:100dvh;border-radius:0}}`;
  document.head.appendChild(st);
  const fab = document.createElement("button"); fab.type = "button"; fab.className = "advfab"; fab.setAttribute("aria-expanded", "false");
  fab.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>Cần tư vấn?`;
  const box = document.createElement("div"); box.className = "advbox"; box.hidden = true; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Tư vấn căn hộ");
  box.innerHTML = `<div class="hd"><b>Tư vấn căn hộ Grand Park<small>Trả lời theo giỏ hàng thật, không đoán giá</small></b><button type="button" aria-label="Đóng">×</button></div><div class="bd"></div>`;
  document.body.append(fab, box);
  let ready = false;
  const open = v => { box.hidden = !v; fab.setAttribute("aria-expanded", String(v)); if (v && !ready) { ready = true; mountAdvisor(box.querySelector(".bd")); } if (v) setTimeout(() => box.querySelector("#advQ")?.focus(), 50); };
  fab.addEventListener("click", () => open(true)); box.querySelector(".hd button").addEventListener("click", () => open(false));
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !box.hidden) open(false); });
  return { open };
}
