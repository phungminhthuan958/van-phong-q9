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
