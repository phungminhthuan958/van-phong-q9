// 25/12 18h37 anh duyệt "trợ lý tổng" bước 1: MỘT CHỐT CHẶN cho mọi thứ gửi ra ngoài (tin Zalo, bình luận FB, Messenger).
// Mọi luật "cấm" nằm ở đây; anh dặn luật mới thì thêm vào đây (hoặc dạy trợ lý "nhớ: CẤM CÂU: …"), cả Zalo lẫn FB cùng theo.
import { sb } from "./supa.js?v=20270106w";
// 31/12: Supabase trả TỐI ĐA 1.000 dòng mỗi lần dù limit lớn hơn → đọc theo trang (trả { data, error } như truy vấn thường)
async function allRows(mk, max = 10000) { const out = []; for (let i = 0; i < max; i += 1000) { const { data, error } = await mk().range(i, Math.min(i + 999, max - 1)); if (error) return out.length ? { data: out } : { data: null, error }; out.push(...(data || [])); if ((data || []).length < 1000) break; } return { data: out }; }
export const ANH = "0933114527";
const PHONE = /(?:\+?84|0)[35789](?:[\s.]?\d){8}\b/g;
const CODE = /\b[A-Z]{1,3}\d{0,2}(?:\.\d{1,4}){2,3}\b|\b[A-Z]{1,3}\d{5,8}\b/g;
const norm = p => { const d = String(p || "").replace(/\D/g, "").replace(/^84/, "0"); return d.length === 9 ? "0" + d : d; };
const LUAT = [   // [tên luật, áp dụng cho, kiểm tra(text, ctx) → true = vi phạm]
  ["Không nhắn số anh Thuận", "all", (t, c) => norm(c.phone) === ANH],
  ["Không nhắn Thảo Vương", "all", (t, c) => /th[ảa]o\s*v[ưu][ơo]ng/i.test(c.name || "")],
  ["Không nhắn người MTG (nhân viên công ty)", "zalo", (t, c) => /\bMTG\b/i.test(c.name || "")],
  ["Không hỏi thẳng \"còn không\"", "hoi_lai", t => /\bc[òo]n\s*(kh[ôo]ng|k|ko|hk|hong|h[ôo]ng)\b\s*(?:[aạ]\b|\?|$)/im.test(t)],
  ["Không nhắc tới khách khi không có khách thật", "hoi_lai", (t, c) => !c.khach && /\bkh[áa]ch\b/i.test(t)],
  ["Không xưng hô kiểu AI", "all", t => /d[ạa] em ch[àa]o [ạa]|anh\s*\/\s*ch[ịi]|\bb[ạa]n [ơo]i\b|qu[ýy] kh[áa]ch/i.test(t)],
];
let BAN = null, BAN_AT = 0;
async function camCau() {   // câu cấm anh dạy thêm: ô Trợ lý gõ "nhớ: CẤM CÂU: …"
  if (BAN && Date.now() - BAN_AT < 10 * 60e3) return BAN;
  const { data } = await sb.from("ai_memory").select("body").ilike("body", "%CẤM CÂU:%").limit(50);
  BAN = (data || []).map(r => String(r.body).split(/CẤM CÂU:/i)[1]?.trim().replace(/^["“]|["”.]$/g, "").toLowerCase()).filter(x => x && x.length >= 3); BAN_AT = Date.now(); return BAN;
}
// sửa được thì sửa (SĐT lạ, mã căn trên FB, icon), không sửa được thì chặn
function sua(t, ch) {
  t = String(t || "").normalize("NFC").replace(/🍀|☘️|☘/g, "").replace(/^[ \t]+/gm, "");
  // 25/12 22h anh: "suốt ngày chị ơi anh ơi" → bỏ lời gọi đầu tin ("Chị ơi,", "Anh Hùng ơi,", "Dạ anh ơi")
  t = t.replace(/^\s*(dạ\s+)?(anh|chị|em|a|c|e)(\s+[\p{Lu}][\p{L}]*){0,2}\s+ơi\s*[,!.]?\s*/iu, "").replace(/^\p{Ll}/u, c => c.toUpperCase());
  // 26/12 20h45: FB bình luận cho bài khách tìm căn bị chặn cả bài vì "anh/chị" trong tin nhắn riêng → sửa tại chỗ thay vì chặn
  t = t.replace(/(^|\s)(?:anh|a)\s*\/\s*(?:chị|chi|c)(?=[\s,.?!]|$)/giu, "$1").replace(/\bb[ạa]n [ơo]i[,!.]?\s*/giu, "").replace(/qu[ýy] kh[áa]ch/giu, "khách").replace(/d[ạa] em ch[àa]o [ạa][,!.]?\s*/giu, "").replace(/[ \t]{2,}/g, " ");
  // 27/12 soát 14h: tin "…giờ nào xem nhà tiện vậy bạn" (cấm "bạn") và chữ gõ sai bắt chước "vạy", "tróng" → sửa tại chỗ
  t = t.replace(/\s+(vậy|nha|nhé|ạ|à)?\s*b[ạa]n(?=\s*[,.?!]|\s*$)/giu, (m, w) => w ? " " + w : "").replace(/(^|[\s,])(nha|nhé|ạ|thì|nếu)[,]?\s+b[ạa]n\s+(?=\p{Ll})/giu, "$1$2 ").replace(/\bvạy\b/gu, "vậy").replace(/\btróng\b/gu, "trống").replace(/\bhở\b/gu, "hả");
  t = t.replace(PHONE, m => norm(m) === ANH ? m : "");   // không lộ SĐT chủ/sales/người khác
  if (ch === "fb") t = t.replace(CODE, "").replace(/\bt[ầa]ng\s*\d{1,2}\b/gi, "").replace(/[ \t]{2,}/g, " ");   // FB công khai: không mã căn, không tầng (anh chốt 27/11)
  return t.trim();
}
async function xet(t, ctx) {
  const ban = await camCau(), lo = String(t || "").toLowerCase();
  for (const [ten, ap, f] of LUAT) if ((ap === "all" || ap === ctx.ch || ap === ctx.kind) && f(String(t || ""), ctx)) return ten;
  const b = ban.find(x => lo.includes(x)); if (b) return "Câu anh cấm: " + b;
  if (ctx.ch === "zalo" && ctx.phone && t) {   // lặp y tin đã gửi cho người này trong 2 ngày
    const { data } = await sb.from("zalo_out").select("body").eq("phone", ctx.phone).eq("status", "sent").gte("sent_at", new Date(Date.now() - 2 * 864e5).toISOString()).limit(10);
    if ((data || []).some(r => String(r.body || "").slice(0, 120) === String(t).slice(0, 120))) return "Lặp lại tin đã gửi trong 2 ngày";
  }
  return "";
}
const ghi = (why, ctx, t) => sb.from("assist_log").insert({ kind: "chan", body: `Chốt chặn giữ lại tin ${ctx.ch === "fb" ? "FB" : "Zalo"} tới ${ctx.name || ctx.phone || ctx.url || "?"}: ${why}`, ref: { ...ctx, text: String(t || "").slice(0, 300) }, done: true }).then(() => {}, () => {});

// 26/12 10h15 (trợ lý web bịa GH2.28.04 từ căn GH1.15.05): tin gửi RA NGOÀI mà ghi mã căn không có thật, hoặc giá ghi ngay sau mã
// lệch giá căn đó trong giỏ → KHÔNG gửi, đưa lên Việc chờ anh.
let UC = null, UC_AT = 0;
const cp = x => String(x || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
async function giỏ() {
  if (UC && Date.now() - UC_AT < 10 * 60e3) return UC;
  const { data } = await allRows(() => sb.from("units").select("code,price,deal").order("id", { ascending: false }), 5000);
  UC = new Map(); (data || []).forEach(u => { if (u.code) UC.set(cp(u.code), u); }); UC_AT = Date.now(); return UC;
}
const giaOf = t => { t = String(t || "").toLowerCase();
  let m = t.match(/(\d+)\s*t[ỷy]\s*(\d{1,3})(?![\d.,]|\s*(?:tr|triệu|m²|m2|%))/); if (m) return { v: +m[1] + +m[2] / Math.pow(10, m[2].length), u: "ty" };
  m = t.match(/(\d+(?:[.,]\d+)?)\s*(t[ỷy]|tr\b|triệu|tr\/)/); if (!m) return null; return { v: parseFloat(m[1].replace(",", ".")), u: /t[ỷy]/.test(m[2]) ? "ty" : "tr" }; };
export async function saiCan(t, allow = "") {   // allow: chữ người kia đã nhắn / tin gốc → mã họ tự nêu thì không tính
  const txt = String(t || ""); if (!txt) return "";
  const ok = new Set((String(allow).toUpperCase().match(/[A-Z]{1,3}\d{0,2}(?:[.\s]?\d{1,4}){2,3}/g) || []).map(cp));
  const U = await giỏ(); if (!U.size) return "";
  const re = /\b([A-Z]{1,3}\d{0,2}(?:\.\d{1,4}){2,3})\b/g; let m;
  while ((m = re.exec(txt))) {
    if (ok.has(cp(m[1]))) continue;
    const u = U.get(cp(m[1])); if (!u) return `Mã căn ${m[1]} không có trong giỏ`;
    const g = giaOf(txt.slice(m.index + m[1].length, m.index + m[1].length + 40).split("\n")[0]); if (!g || !+u.price) continue;
    const want = +u.price, got = g.u === "ty" ? (u.deal === "ban" ? g.v : g.v * 1000) : (u.deal === "ban" ? g.v / 1000 : g.v);
    if (Math.abs(got - want) / want > 0.02) return `Giá căn ${m[1]} ghi ${g.v} ${g.u === "ty" ? "tỷ" : "tr"} nhưng giỏ là ${want}`;
  }
  return "";
}
const leoAnh = (conv, why) => conv && sb.from("zalo_chat").update({ escalate: true, why: ("Chốt chặn giữ tin: " + why).slice(0, 300), updated_at: new Date().toISOString() }).eq("conv", conv).then(() => {}, () => {});
const coAnh = it => !it || !("photos" in it) || (it.photos || []).length > 0;   // căn gửi khách phải có ảnh

/* Gọi cho MỌI câu trả lời web gửi về tiện ích (zalo-nhap.js startZaloInbox). Trả về câu trả lời đã sửa/chặn. */
export async function chotChan(kind, pay, res) {
  try {
    if (!res || typeof res !== "object") return res;
    if ((kind === "chat" || kind === "fbchat") && res.send !== undefined) {
      const ctx = { ch: kind === "fbchat" ? "fb_ib" : "zalo", kind: "reply", name: pay.name, phone: "" };
      res.send = sua(res.send, ctx.ch); res.ask = sua(res.ask, ctx.ch); res.items = (res.items || []).filter(coAnh).map(x => ({ ...x, text: sua(x.text, ctx.ch) }));
      const why = await xet([res.send, res.ask].join("\n"), ctx) || await saiCan([res.send, ...(res.items || []).map(x => x.text), res.ask].filter(Boolean).join("\n"), (pay.msgs || []).map(m => m.text).join(" "));
      if (why) { ghi(why, ctx, res.send); if (/Mã căn|Giá căn/.test(why)) leoAnh(kind === "fbchat" ? "fb:" + String(pay.aid || "").replace(/\D/g, "") : pay.conv, why); return { why: "Chốt chặn: " + why }; }
      return res;
    }
    if ((kind === "out" || kind === "outcheck" || kind === "fbfit") && (res.text !== undefined) && (res.id || pay.id)) {
      const id = +(res.id || pay.id);
      const { data: it } = await sb.from("zalo_out").select("kind,phone,name,ref").eq("id", id).maybeSingle();
      if (!it || it.kind === "duyet") return res;   // tin anh đã tự duyệt thì để nguyên
      const ctx = { ch: kind === "fbfit" ? "fb_ib" : "zalo", kind: it.kind, name: it.name, phone: /^0\d{9}$/.test(it.phone || "") ? it.phone : "", khach: !!(it.ref?.khach || it.ref?.lead_id && it.kind !== "hoi_lai"), id };
      res.text = sua(res.text, "zalo"); if (res.ask) res.ask = sua(res.ask, "zalo"); if (res.items) res.items = res.items.filter(coAnh).map(x => ({ ...x, text: sua(x.text, "zalo") }));
      if (it.kind === "hoi_lai" && !ctx.khach) { const bo = s => String(s || "").split(/(?<=[.!?\n])\s*/).filter(c => !/\bkh[áa]ch\b/i.test(c)).join(" ").trim(); res.text = bo(res.text); if (res.ask) res.ask = bo(res.ask); }   // 27/12 22h: không có khách thật → bỏ câu nhắc khách, không bỏ cả tin
      const why = await xet([res.text, res.ask].filter(Boolean).join("\n"), ctx) || (it.kind === "khai_thac" ? "" : await saiCan([res.text, ...(res.items || []).map(x => x.text), res.ask].filter(Boolean).join("\n"), JSON.stringify(it.ref || {}) + " " + (pay.msgs || []).map(m => m.text).join(" ")));
      if (why) { ghi(why, ctx, res.text); if (/Mã căn|Giá căn/.test(why)) sb.from("assist_log").insert({ kind: "anh", body: `Tin Zalo tới ${it.name || it.phone || "?"} bị giữ lại: ${why}. Anh xem lại căn trước khi gửi.` }).then(() => {}, () => {});
        await sb.from("zalo_out").update({ status: "skip", err: "Chốt chặn: " + why }).eq("id", id);
        return kind === "outcheck" ? { skip: 1, why: "Chốt chặn: " + why } : kind === "fbfit" ? {} : { why: "Chốt chặn: " + why }; }
      return res;
    }
    if (kind === "fb" && Array.isArray(res.drafts)) {
      const kept = [];
      for (const d of res.drafts) {
        const ctx = { ch: "fb", kind: d.kind || "", name: d.author || "", url: d.url };
        if (d.kind === "sales_dang") { ghi("Bài sales đăng căn: không bình luận/nhắn", ctx, d.comment); continue; }
        d.comment = sua(d.comment, "fb"); if (d.inbox) d.inbox = sua(d.inbox, "fb");
        const why = await xet([d.comment, d.inbox].filter(Boolean).join("\n"), ctx);
        if (why) { ghi(why, ctx, d.comment); await sb.from("fb_posts").update({ status: "skip", note: "Chốt chặn: " + why }).eq("url", d.url); continue; }
        kept.push(d);
      }
      res.drafts = kept; return res;
    }
  } catch (e) { console.warn("chotChan", e); }
  return res;
}
