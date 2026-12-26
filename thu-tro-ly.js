/* 26/12 12h — BỘ THỬ trợ lý Zalo trước mỗi bản mới (coordinator mục 6). KHÔNG gửi gì, KHÔNG ghi gì.
   Lấy hội thoại thật: chỗ HỌ nhắn → ANH tự trả lời (bỏ tin trợ lý). Che câu anh, cho trợ lý soạn, đặt cạnh nhau, chấm:
   xưng hô (so với cách anh xưng trong câu thật), đúng ý (người chấm đọc), trùng, chỉ hứa, có chen không.
   Thêm: phát lại các tin trợ lý ĐÃ gửi → bản mới có chặn không.
   Chạy trong tab app.html (Admin): const T = await import('/thu-tro-ly.js?v=…'); await T.run(['u-aathanhvan', …]) */
import { sb } from "./supa.js?v=20261229l";
import { goiSo, anhStyle, sai, trung, chiHua } from "./xung-ho.js?v=20261229l";
import { unitsForAI, fitNeed, anhVoice, anhPairs, giongNhau } from "./zalo-nhap.js?v=20261229l";

const norm = t => String(t || "").replace(/\s+/g, " ").trim();
const hide = t => String(t || "").replace(/(?:\+?84|0)\d[\d .]{7,11}\d/g, "***");

export async function load(conv) {
  const { data } = await sb.from("zalo_chat_log").select("dir,body,at,ext").eq("conv", conv).in("dir", ["in", "out"]).order("at", { ascending: false }).limit(160);
  const L = (data || []).reverse();
  const B = L.filter(m => /^bot:/.test(m.ext || "")).map(m => norm(m.body)).filter(b => b.length > 3);
  return L.map(m => ({ dir: m.dir, text: m.body, at: m.at, bot: /^bot:/.test(m.ext || "") || (m.dir === "out" && B.some(b => { const k = norm(m.body); return k.length > 3 && (b.includes(k) || k.includes(b)); })) }));
}

export async function run(convs, { per = 3, days = 10, model } = {}) {
  const units = await unitsForAI(), voice = await anhVoice().catch(() => []), out = [], PA = await anhPairs().catch(() => []);
  for (const conv of convs) {
    const { data: zr } = await sb.from("zalo_chat").select("name,who,need").eq("conv", conv).maybeSingle();
    const known = zr ? [zr.who && "là " + zr.who, zr.need && "nhu cầu/căn: " + zr.need].filter(Boolean).join(", ") : "";
    const M = await load(conv); if (!M.length) { out.push({ conv, err: "không có lịch sử" }); continue; }
    const cut = Date.now() - days * 864e5, pts = [];
    for (let i = M.length - 2; i >= 0 && pts.length < per * 2; i--) {
      if (M[i].dir !== "in" || M[i + 1].dir !== "out") continue;
      if (new Date(M[i].at) < cut) break;
      pts.push(i);
    }
    let nAnh = 0, nBot = 0;
    for (const i of pts) {
      const isBot = M[i + 1].bot; if (isBot ? nBot >= per : nAnh >= per) continue;
      const hist = M.slice(0, i + 1), real = [];
      for (let k = i + 1; k < M.length && M[k].dir === "out"; k++) real.push(M[k]);
      const truth = real.filter(m => !m.bot).map(m => m.text).join(" / "), botSent = real.filter(m => m.bot).map(m => m.text).join(" / ");
      if (!isBot && !truth) continue;
      const burst = []; for (let k = i; k >= 0 && hist[k].dir === "in"; k--) burst.unshift(hist[k].text);
      const G = goiSo(hist.filter(m => !m.bot));
      const at0 = +new Date(M[i].at), lastAnh = hist.filter(m => m.dir === "out" && !m.bot && m.at).map(m => +new Date(m.at)).pop();
      const chen = !!(lastAnh && at0 - lastAnh < 20 * 60e3);
      const outs3 = hist.filter(m => m.dir === "out" && at0 - new Date(m.at) < 3 * 864e5).map(m => m.text);
      const mine = hist.filter(m => m.dir === "out" && !m.bot && !/^\[/.test(m.text)).map(m => String(m.text).slice(0, 280)).slice(-15);
      const row = { conv, at: new Date(at0).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }), ho: hide(burst.join(" / ")).slice(0, 220), goi: G.goi || "(không xưng)", goi_why: G.why };
      if (isBot) {   // phát lại tin trợ lý đã gửi: bản mới có chặn không
        row.loai = "tin trợ lý đã gửi"; row.da_gui = hide(botSent).slice(0, 220);
        row.chan = chen ? "anh vừa nhắn <20 phút → không chen" : (!G.goi ? "chưa chắc xưng hô" : "") || sai(botSent, G.goi) || trung(botSent, outs3) || chiHua(botSent, 0) || "(KHÔNG chặn)";
        out.push(row); nBot++; continue;
      }
      nAnh++;
      const fit = fitNeed(units, hist.filter(m => m.dir === "in").slice(-6).map(m => m.text).join(" ") + " " + (zr?.need || ""));
      const { data, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "reply", name: zr?.name || conv, msgs: hist.slice(-20).map(m => ({ dir: m.dir, text: m.text, at: m.at })), known: [known, fit.note].filter(Boolean).join(". "),
        units: fit.units.map(({ p, dl, ...u }) => u), goi: G.goi, goi_so: 1, giong: [...giongNhau(burst.join(" "), conv, PA.filter(p => p.conv !== conv)), ...mine.slice(-12), ...voice], ...(model ? { model } : {}) } });
      const ai = data || {}, rep = String(ai.reply || "").trim(), bT = burst.join(" ");
      if (ai.viec === "gui_can" && (!/(tìm|tim|cần|can|kiếm|kiem|có căn|co can|còn căn|con can|có k|co k|có không|\?|thuê|thue|mua|giá tầm|tầm giá|ngân sách)/i.test(bT) || /chưa (cần|gấp)|chua (can|gap)|pass|chìa|chia khoa|đi xem|lên xem|gọi.{0,6}chủ|goi.{0,6}chu/i.test(bT))) ai.viec = "de_anh";
      const items = (ai.ids || []).length;
      const tg = anhStyle(truth);
      Object.assign(row, { loai: "so với anh", anh: hide(truth).slice(0, 220), tro_ly: hide(rep).slice(0, 220) + (items ? ` [+${items} căn]` : "") + (ai.viec ? " {" + ai.viec + "}" : "") + (ai.escalate ? " [để anh: " + String(ai.ly_do || "").slice(0, 60) + "]" : ""),
        xung_ho: !tg ? "câu anh không xưng hô" : !G.goi ? "trợ lý không xưng (an toàn)" : tg === G.goi ? "ĐÚNG" : `SAI (anh: ${tg}, trợ lý: ${G.goi})`,
        chan: error ? "lỗi " + error.message : ai.viec === "im" ? "im (không nhắn)" : ai.viec === "de_anh" || (ai.viec === "gui_can" && !items) ? "để anh" : ai.escalate ? "để anh" : !rep && !items ? "không ra chữ (" + (ai.error || ai.viec || "rỗng") + ")" : sai(rep, G.goi) || trung(rep, outs3) || chiHua(rep, items) || "", chen: chen ? "anh vừa nhắn <20 phút: bản mới KHÔNG trả lời" : "" });
      out.push(row); globalThis.__P = out;
    }
  }
  return out;
}
