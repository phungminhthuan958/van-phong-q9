// 17/12/2026 (bước 2 trợ lý web, anh duyệt 15/12): web tự nhập hàng từ 3 nhóm Zalo An Tín Gia.
// Tiện ích Chrome "Q9 Trợ lý nhập hàng" (thư mục extension/) đọc tin mới trong tab Zalo Web, gửi qua tab app.html này
// bằng window.postMessage({type:"q9-zalo-posts", posts:[{ext, grp, sender, text, at, photos:[dataURL]}]}).
// Mỗi bài: ghi hộp tin zalo_inbox (SQL 69) → Trợ lý (ai-hoi mode "parse") đọc + lọc ảnh nhạy cảm → so với bộ đọc sẵn (parseOne)
//   → chắc chắn thì tự nhập căn mới / cập nhật giá, ảnh / gỡ căn hết; chưa chắc thì "📥 Chờ xem" cho anh.
// Trợ lý KHÔNG: xoá căn, đổi phí/hoa hồng, nhắn ai. Chỉ chạy với tài khoản Admin.
import { vaiBai, raoCan, tenNhom, timCan, loiHo } from "./fb-vai.js?v=20270107e";
import { chotChan } from "./chot-chan.js?v=20270107e";
import { laAi, luu as luuAi, tenMoi, nhan as nhanAi } from "./nhan-dien.js?v=20270107e";
import { goiSo, sai as saiGoi, trung, chiHua, anhStyle } from "./xung-ho.js?v=20270107e";
import { sb } from "./supa.js?v=20270107e";
import { xet as naoXet } from "./nao.js?v=20270107e";
import { checkPrice, checkVay, codeInText } from "./gia-check.js?v=20270107e";
import { parseOne, parseCode, codeParts, khaiPub, khaiFee, khaiParse, FEE_DEFAULT, normCode, unitLink, refOf, zoneOf, fmtPrice, unitHead, postText, hashTags, needFits, suggestUnits, parseNeed } from "./data.js?v=20270107e";

const BUCKET = "unit-photos";
const TYPES = ["Studio", "1PN", "1PN+", "2PN", "2PN+", "3PN"];
const DIRS = ["Đông Nam", "Tây Bắc", "Đông Bắc", "Tây Nam", "Nam", "Bắc", "Đông", "Tây"];
const Q = [];
let busy = false, onChange = () => {};
export const ZIN = { seen: 0, done: 0, wait: 0, last: null, ext: false };

const b64 = d => String(d || "").replace(/^data:[^,]+,/, "");
const num = v => { const n = parseFloat(String(v ?? "").replace(",", ".").replace(/[^\d.]/g, "")); return isFinite(n) && n > 0 ? n : null; };
const nPhone = p => { const d = String(p || "").replace(/\D/g, "").replace(/^84/, "0"); return /^0\d{9}$/.test(d) ? d : ""; };
const typeOf = t => { const s = String(t || "").toUpperCase().replace(/\s/g, "").replace("PLUS", "+"); return TYPES.find(x => x.toUpperCase() === s) || (/STU/.test(s) ? "Studio" : ""); };
const dirOf = d => DIRS.find(x => x.toLowerCase() === String(d || "").trim().toLowerCase()) || "";

// Cạnh dài của ảnh (px). Zalo gửi ảnh album dạng ảnh thu nhỏ ~300px → mờ khi xem lớn.
const SIDE = {}, ZOB = { at: 0, L: [] };   // cạnh dài ảnh (px) theo URL
const side = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(Math.max(i.naturalWidth, i.naturalHeight)); i.onerror = () => ok(0); i.src = src; setTimeout(() => ok(0), 8000); });
async function upPhotos(list) {
  const out = [];
  for (const d of list) {
    try {
      const blob = await (await fetch(d)).blob();
      const path = `u/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
      const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
      if (!error) out.push(sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
    } catch {}
  }
  return out;
}

// 18/12 tự học: căn có đủ loại + DT + hướng mà trục chưa có trong sổ mặt bằng → ghi vào sổ để căn sau cùng trục tự điền
export async function learn(u, source = "tro_ly") {
  try { const cp = codeParts(u.code || ""); if (!cp || !u.type || !(+u.area > 0) || !u.dir) return;
    const { data: s } = await sb.rpc("stack_info", { p_tower: cp.tower, p_no: cp.no });
    if (s?.src === "mat_bang") return;
    await sb.rpc("layout_set", { p_tower: cp.tower, p_no: cp.no, p_type: u.type, p_area: +u.area, p_dir: u.dir, p_view: u.view || null, p_source: source }); } catch {}
}
// Điền ý còn thiếu theo sổ tra căn (mặt bằng) hoặc căn cùng trục: ghi "🤖 tự điền" cho anh biết
async function fillStack(row) {
  const cp = codeParts(row.code); if (!cp) return [];
  const { data: s } = await sb.rpc("stack_info", { p_tower: cp.tower, p_no: cp.no }); if (!s) return [];
  const got = [];
  if (!row.type && typeOf(s.type)) { row.type = typeOf(s.type); got.push("loại " + row.type); }
  if (!row.area && num(s.area)) { row.area = num(s.area); got.push(row.area + "m²"); }
  if (!row.dir && s.dir) { row.dir = s.dir; got.push("hướng " + s.dir); }
  if (!row.view && s.view) { row.view = s.view; got.push("view " + s.view); }
  return got.length ? ["🤖 tự điền " + (s.src === "mat_bang" ? "theo mặt bằng" : "theo căn cùng trục") + ": " + got.join(", ")] : [];
}

// 31/12: Supabase trả TỐI ĐA 1.000 dòng mỗi lần dù limit lớn hơn → đọc theo trang 1.000 dòng (trả { data, error } như truy vấn thường)
export async function allRows(mk, max = 10000) { const out = []; for (let i = 0; i < max; i += 1000) { const { data, error } = await mk().range(i, Math.min(i + 999, max - 1)); if (error) return out.length ? { data: out } : { data: null, error }; out.push(...(data || [])); if ((data || []).length < 1000) break; } return { data: out }; }
// 31/12 (soát bước 1): che thông tin riêng trước khi gửi AI (mật khẩu nhà/cửa, số tài khoản, CCCD) — áp cho trả lời thật + viết thử + chấm thử
// soát lần 3: có chữ mật khẩu/pw/pass/mk/mã cửa trong dòng → che mọi dãy ≥4 số ở dòng đó và dòng kế (giữ chữ, giữ giá "8tr", giữ mã căn có dấu chấm);
// tin có tên ngân hàng → che dãy 9–16 số không phải SĐT; dãy 12 số (CCCD) luôn che. Áp chung cho MỌI lần gọi ai-hoi (vá sb.functions.invoke bên dưới).
const BANK = /(^|[^\p{L}])(stk|số\s*tk|số tài khoản|tài khoản|chuyển khoản|ck|vietcombank|vcb|techcombank|tcb|mb\s*bank|mbbank|acb|bidv|vietinbank|agribank|tpbank|sacombank|vpbank|shb|ocb|momo|ngân hàng|bank)(?=[^\p{L}]|$)/iu;
// "pass lại / pass căn / pass hđ / pass 8500000" là sang nhượng, không phải mật khẩu
const PW = /(^|[^\p{L}])(pw|pass(?:word)?(?!\s*(?:lại|lai|căn|can|hđ|hd|hợp đồng|cọc|coc|\d+000(?![\d#*])))|mk|mật\s*khẩu|mat\s*khau|mã\s*(?:cửa|khoá|khóa|két|nhà|wifi|số|thang(?:\s*máy)?)|thang\s*máy|cửa\s*bấm|bấm\s*số|khoá\s*số|khóa\s*số|pin)(?=[^\p{L}]|$)/iu;
const ID = /(^|[^\p{L}])(cccd|cmnd|căn\s*cước|can\s*cuoc)(?=[^\p{L}]|$)/iu;
const SO3 = /(?<![\p{L}\d.,])\d(?:[ ]?\d){2,}(?![\d.,]*\s*(?:tr|triệu|trieu|tỷ|ty|k|đ|m2|m²|%|pn)(?![\p{L}]))(?![.,]\d)/giu;
const LAPHONE = d => /^(0|84)\d{9}$/.test(d);
const GIA = /(giá|gia|bán|ban|thuê|thue|vay)\s*[:]?\s*$/i;
const URLS = /https?:\/\/\S+|\b[\w.-]+\.(?:html|com|vn)\S*/gi;   // giữ nguyên link (mã căn trong link)
export const cheRieng = t => { const U = []; t = String(t ?? "").replace(URLS, x => "\u0000" + (U.push(x) - 1) + "\u0000"); return cheRieng0(t).replace(/\u0000(\d+)\u0000/g, (x, i) => U[+i]); };
const cheRieng0 = t => { const L = String(t ?? "").split("\n"), bank = BANK.test(String(t ?? "")); let prev = false;
  return L.map(l => { const m = l.match(PW), pw = !!m, hit = pw || prev; prev = pw;
    if (pw) l = l.replace(new RegExp("(" + m[2].replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?:\\s*(?:cửa|nhà|wifi|vô|vào|là|của|cua|nha))*\\s*[:：=\\-]?\\s*)([\\p{L}\\d@#._-]*\\d[\\p{L}\\d@#._-]*)", "iu"), "$1***");   // chữ + số ngay sau từ khoá (minhthuan68, 1a2b3c)
    if (hit) l = l.replace(SO3, "***");
    if (ID.test(l)) l = l.replace(/\d(?:[ .-]?\d){8,}/g, "***");
    if (bank) l = l.replace(/(?<![\d])\d[\d .-]{7,20}\d(?![\d])/g, (x, o, str) => { const d = x.replace(/\D/g, "");
      if (d.length < 9 || d.length > 16 || LAPHONE(d)) return x; if (GIA.test(str.slice(Math.max(0, o - 12), o)) || /^\s*(đ|vnd|tr|tỷ|ty)/i.test(str.slice(o + x.length))) return x; return "***"; });
    return l.replace(/(?<!\d)\d{12}(?!\d)/g, "***"); }).join("\n"); };
// che một bản sao body trước khi gửi ai-hoi (bỏ qua danh sách căn: units/u; bỏ qua ảnh: 31/12–01/01 che nhầm vào mã hoá ảnh làm AI không đọc được tin có ảnh)
const ANHK = new Set(["images", "image"]);
const cheBody = (v, k = "") => k === "units" || k === "u" || ANHK.has(k) ? v : typeof v === "string" ? cheRieng(v) : Array.isArray(v) ? v.map(x => cheBody(x)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, cheBody(b, a)])) : v;
if (sb) sb.__che = b => b.mode === "ntfy" ? b : cheBody(b);   // supa.js gọi trước mọi lần gửi ai-hoi
const cheMsgs = M => (M || []).map(m => ({ ...m, text: cheRieng(m.text) }));
async function findUnit(code, deal) {
  const { data } = await sb.from("units").select("id,code,deal,status,price,photos,type,area,dir,view,furnish,floor,details,tower").eq("code", code);
  // 27/12 8h21 anh: D1.26.10 nhóm thuê đăng THUÊ 14tr, nhóm khác đăng BÁN 4ty3 → là 2 căn hàng khác nhau, KHÔNG gộp (trước lấy L[0] nên tin bán ghi đè căn thuê)
  const L = data || []; return L.find(u => u.deal === deal && !["sold", "rented"].includes(u.status)) || L.find(u => !deal || u.deal === deal) || (deal ? null : L[0]) || null;
}

// Tìm CHỦ NHÀ của 1 mã căn: (1) tin có ghi "SĐT chủ nhà: 09…", (2) tin anh gửi vào nhóm MTGroup TTM Cty có mã căn đó (zalo_out khai_thac src TTM).
// Mã so theo chữ + số liền (S705.0309 = S7.05.03.09). Tên chủ: tên Zalo đã lưu của SĐT đó (nếu có).
let TTMC = null, TTMC_AT = 0;
const ccode = x => String(x || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export async function chuCan(code, text) {
  const k = ccode(code); if (k.length < 5) return null;
  let phone = nPhone((String(text || "").match(/(?:s[đd]t|sđt|zalo)\s*(?:c[hu]{1}[ủu]?|ch[ủu])\s*(?:nh[àa])?\s*[:：.\-]?\s*((?:\+?84|0)\d[\d .]{7,12}\d)/i) || [])[1]), src = phone ? "tin trong nhóm" : "";
  if (!phone) {
    if (!TTMC || Date.now() - TTMC_AT > 5 * 60e3) {
      const { data } = await allRows(() => sb.from("zalo_out").select("phone,ref").eq("kind", "khai_thac").gte("day", vnDay(new Date(Date.now() - 90 * 864e5))).order("id", { ascending: false }), 1000);
      TTMC = (data || []).filter(r => /TTM/.test(r.ref?.src || "") && /^0\d{9}$/.test(r.phone || "")).map(r => ({ phone: r.phone, codes: (String(r.ref?.need || "").toUpperCase().match(/[A-Z]{1,3}\d{0,2}(?:[.\s]?\d{1,4}){2,3}/g) || []).map(ccode) })); TTMC_AT = Date.now();
    }
    const hit = TTMC.find(r => r.codes.includes(k)); if (hit) { phone = hit.phone; src = "tin nhóm MTGroup TTM Cty"; }
  }
  if (!phone || phone === "0933114527") return null;
  const { data: z } = await sb.from("zalo_chat").select("name").eq("phone", phone).limit(1);
  const name = String(z?.[0]?.name || "").replace(/(?:\+?84|0)\d[\d .]{7,12}\d/g, "").trim() || null;
  return { phone, name, src };
}
/* 18/12 anh dặn: anh lưu danh bạ Zalo dạng "Tên 09xxxxxxxx" → tên Zalo + SĐT người đăng lấy từ tên người gửi trước, tin không có mới lấy trong bài */
export function posterOf(x, post) {
  // 27/12: tiện ích 2.0.59 ghi sender "ANH" cho tin anh tự đăng → không có người đăng (sales), web tìm chủ nhà
  // 01/01/2027: tin TRẢ LỜI có trích bài của người khác ("↪ Kim Điệp 09…: bài gốc") → căn chỉ nằm trong phần trích thì người gửi là người được trích, không phải người trả lời
  const gon = v => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), ma = gon(x?.code), dong = String(post?.text || "").split("\n"), rieng = gon(dong.filter(l => !/^\s*↪/.test(l)).join("\n")), tr = ma.length > 4 && !rieng.includes(ma) ? dong.find(l => /^\s*↪/.test(l) && gon(l).includes(ma)) : "";
  if (String(post?.sender || "") === "ANH" && !tr) return { pname: null, pphone: null, anh: true };
  const snd = tr ? (tr.replace(/^\s*↪\s*/, "").match(/^.{2,40}?\s*(?:\+?84|0)\d{9}(?!\d)/) || [""])[0] : String(post?.sender || ""), re = /(?:\+?84|0)\d[\d .-]{7,12}\d/;
  const pname = snd.replace(new RegExp(re.source, "g"), "").replace(/[\s·|,-]+$/, "").trim() || (tr ? "" : String(x?.poster_name || "").trim()) || null;
  // 01/01/2027 anh: bấm Zalo phải ra ĐÚNG người gửi căn → số chỉ lấy từ tên Zalo người gửi, KHÔNG lấy số AI nhặt trong bài (số đó có thể của người khác)
  const pphone = nPhone((snd.match(re) || [])[0]) || (snd.trim() || tr ? null : nPhone(x?.poster_phone)) || null;
  return { pname, pphone };
}
// Tên Zalo lần này không kèm SĐT (vd "Mai Bắc") → tìm SĐT ở tin trước cùng người ("Mai Bắc 0983…") hoặc căn khác cùng người đăng
// 26/12 22h36 anh: anh đã gắn SĐT vào tên Zalo (vd "Lê Phương 092…") → căn chỉ có tên người đăng thì tự điền SĐT.
// So tên KHÔNG dấu, không phân biệt hoa thường (dữ liệu cũ lẫn kiểu gõ dấu khác nhau nên ilike không khớp).
const khongDau = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
let NAMEBOOK = null, nameBookAt = 0;
async function nameBook() {
  if (NAMEBOOK && Date.now() - nameBookAt < 20 * 60e3) return NAMEBOOK;
  const re = /(?:\+?84|0)\d[\d .-]{7,12}\d/, M = new Map();
  const add = (nm, ph) => { ph = nPhone(ph); const k = khongDau(String(nm || "").replace(new RegExp(re.source, "g"), " ")); if (!ph || k.length < 3) return; if (!M.has(k)) M.set(k, new Set()); M.get(k).add(ph); };
  const { data: C } = await allRows(() => sb.from("zalo_chat").select("name").order("conv"), 5000);
  (C || []).forEach(r => { const m = String(r.name || "").match(re); if (m) add(r.name, m[0]); });
  const { data: A } = await allRows(() => sb.from("zalo_inbox").select("sender").neq("grp", "diag").order("id", { ascending: false }), 5000);
  (A || []).forEach(r => { const m = String(r.sender || "").match(re); if (m) add(r.sender, m[0]); });
  // 01/01/2027: KHÔNG lấy số trong sổ căn làm căn cứ nữa (một số sai đã tự lan ra 24 căn cùng tên) → chỉ tin tên Zalo có kèm số
  NAMEBOOK = M; nameBookAt = Date.now(); return M;
}
async function phoneByName(name) {
  const bo = s => s.replace(/^(sales?|sl) /, ""), k = bo(khongDau(name)); if (k.length < 4) return null;
  const M = await nameBook(), ph = new Set();
  const cat = /(\.{2,}|…)\s*$/.test(String(name || ""));   // Zalo cắt bớt tên ("Sales Hoàng Kim...") thì so phần đầu
  for (const [nk, set] of M) if (bo(nk) === k || cat && bo(nk).startsWith(k + " ")) set.forEach(x => ph.add(x));   // trùng nguyên tên mới nhận; hai số cùng tên thì để trống chờ anh
  return ph.size === 1 ? [...ph][0] : null;
}
// Điền SĐT cho mọi căn chỉ có tên người đăng (SĐT trống/"0"), chạy cùng buildOut
async function fillPhones() {
  const { data: P } = await allRows(() => sb.from("unit_private").select("unit_id,poster_name,poster_phone,owner_phone").not("poster_name", "is", null).order("unit_id"), 3000);
  let n = 0;
  for (const r of P || []) { if (nPhone(r.poster_phone) || nPhone(r.owner_phone)) continue;
    const ph = await phoneByName(r.poster_name); if (!ph) continue;
    const { error } = await sb.from("unit_private").update({ poster_phone: ph }).eq("unit_id", r.unit_id); if (!error) n++; }
  if (n) await sb.from("assist_log").insert({ kind: "sua", body: `Tự điền SĐT người đăng theo tên Zalo cho ${n} căn`, done: true });
  return n;
}
async function fillPoster(id, x, post) {   // căn đã có trên giỏ: thiếu tên Zalo / SĐT người đăng thì điền (không ghi đè)
  let { pname, pphone } = posterOf(x, post); if (!pphone && pname) pphone = await phoneByName(pname).catch(() => null); if (!pname && !pphone) return "";
  const { data: pv } = await sb.from("unit_private").select("unit_id,poster_name,poster_phone").eq("unit_id", id).maybeSingle();
  const patch = {}; if (!pv?.poster_name && pname) patch.poster_name = pname; if (!nPhone(pv?.poster_phone) && pphone) patch.poster_phone = pphone;
  if (!Object.keys(patch).length) return "";
  const { error } = pv ? await sb.from("unit_private").update({ ...patch, updated_at: new Date().toISOString() }).eq("unit_id", id) : await sb.from("unit_private").insert({ unit_id: id, ...patch, updated_at: new Date().toISOString() });
  return error ? "" : (patch.poster_phone ? "thêm SĐT người đăng" : "thêm tên Zalo");
}
// 27/12 18h30–18h32 anh: chủ BÁN thu NET → giá chào = net + 2% thuế TNCN + 2% phí sale + ~5 triệu công chứng/chạy thuế;
// CHƯA có sổ thì cộng thêm 5% tính trên GIÁ BAN ĐẦU mua với chủ đầu tư (chưa biết giá gốc thì phải hỏi chủ, chưa cộng được). Đơn vị tỷ.
const TY_RE = /(\d+(?:[.,]\d+)?)\s*(?:t[ỷy]|ty|t(?=\d))\s*(\d{1,3})?(?![\d.,]*\s*(?:tr|triệu))/i;
const tyVal = m => m ? +m[1].replace(",", ".") + (m[2] && !/[.,]/.test(m[1]) ? +m[2] / 10 ** m[2].length : 0) : 0;
const GOC_RE = /gi[áa]\s*(?:g[ốo]c|ban\s*[đd][ầa]u|mua\s*(?:v[ớo]i\s*)?(?:c[đd]t|ch[ủu]\s*[đd][ầa]u\s*t[ưu])|h[đd]|h[ợo]p\s*[đd][ồo]ng)\D{0,12}/i;
function giaNet(text, price, deal) {
  // 27/12 19h45 anh: thường giá đã bao thuế phí → KHÔNG cộng gì. Chỉ khi giá là THU NET mới cộng, và THIẾU KHOẢN NÀO CỘNG KHOẢN ĐÓ.
  const t = String(text || "").normalize("NFC"); if (deal !== "ban" || !(price > 0) || !/\bnet\b|(thu|nh[ậa]n)\s*v[ềe](?!\s*([ởo]|nh[àa])(\s|$))/i.test(t)) return null;
  const co = re => [...t.matchAll(new RegExp(re, "gi"))].some(m => !/(ch[ưu]a|kh[ôo]ng|\bko|\bk|\bch)\s*(đ[ãa]\s*|c[óo]\s*|đ[ưu][ợo]c\s*)?$/i.test(t.slice(Math.max(0, m.index - 16), m.index)));   // khoản chủ ĐÃ bao (bỏ "chưa bao", "không gồm")
  const B = "(?:bao(?:\\s*g[ồo]m)?|g[ồo]m|ch[ịi]u|đ[óo]ng)\\s*(?:(?:c[ảa]|h[ếe]t|lu[ôo]n|to[àa]n b[ộo])\\s*)*", P = "ph[íi](?!\\s*(?:ra\\s*)?s[ổo]|\\s*c[ôo]ng\\s*ch[ứu]ng)";
  const het = co(B + "thu[ếe]\\s*(?:,|\\+|&|v[àa])?\\s*" + P);
  const baoThue = het || co(B + "thu[ếe]"), baoPhi = het || co(B + "(?:" + P + "|hh|hoa\\s*h[ồo]ng)");
  const baoCc = het || co(B + "(?:ph[íi]\\s*)?c[ôo]ng\\s*ch[ứu]ng"), baoSo = co(B + "(?:5\\s*%|(?:ph[íi]\\s*|ti[ềe]n\\s*|đ[ợo]t\\s*)?(?:ra\\s*)?s[ổo])");
  const coSo = co("(?:đ[ãa]\\s*(?:c[óo]\\s*)?|c[óo]\\s*(?:s[ẵa]n\\s*)?)s[ổo]");
  const chuaSo = !coSo && /h[đd]mb|ch[ưu]a\s*(ra\s*|c[óo]\s*)?s[ổo]|h[ợo]p\s*[đd][ồo]ng\s*mua\s*b[áa]n|ch[ờo]\s*(ra\s*)?s[ổo]/i.test(t);
  const gi = t.search(GOC_RE), goc = gi >= 0 ? tyVal(t.slice(gi).replace(GOC_RE, "").match(TY_RE)) : 0;
  let gia = price, cach = `net ${price} tỷ`, thieu = "";
  if (!baoThue) { gia += price * 0.02; cach += " + 2% thuế TNCN"; }
  if (!baoPhi) { gia += price * 0.02; cach += " + 2% phí"; }
  if (!baoCc) { gia += 0.005; cach += " + 5 triệu công chứng"; }
  if (gia === price && !(chuaSo && !baoSo)) return null;   // net nhưng chủ đã bao hết
  if (chuaSo && !baoSo) { if (goc > 0) { gia += goc * 0.05; cach += ` + 5% sổ trên giá gốc ${goc} tỷ`; } else thieu = "chưa có sổ mà chưa biết giá ban đầu mua với chủ đầu tư → hỏi chủ để cộng 5% sổ"; }
  return { gia: Math.round(gia * 100) / 100, cach, thieu };
}
// 02/01/2027 12h40 anh: "cập nhật cho nó đúng chứ" → tin ghi theo mẫu (Nội thất:, Vay:, Hướng:…) thì lấy đúng chữ trong tin để bù ý trợ lý đọc sót. Tin không ghi thì để trống, không tự điền.
const NHAN = { "nội thất": "furnish", "view": "view", "hướng": "dir", "hướng ban công": "dir", "diện tích": "area", "pháp lý": "phaply", "vay": "vay", "hiện trạng": "hientrang", "pass thẻ": "pass", "cọc": "coc" };
const NHAN_RE = /(?:^|[\n·.;|•-])[^\p{L}\n]{0,8}(mã căn|loại căn|diện tích|phân khu|t[òo][àa]|hướng ban công|hướng|view|nội thất|pass thẻ|pháp lý|vay|hiện trạng|giá bán|giá thuê|giá|phí|cọc|ghi chú|nguồn)\s*:\s*/giu;
export function theoNhan(text) {
  const t = String(text || "").normalize("NFC"), o = {}, m = [...t.matchAll(NHAN_RE)];
  m.forEach((x, i) => { const k = NHAN[x[1].toLowerCase()]; if (!k || o[k]) return;
    const v = t.slice(x.index + x[0].length, m[i + 1] ? m[i + 1].index : undefined).split("\n")[0].replace(/^[^\p{L}\d]+/u, "").replace(/[\s.·,;-]+$/, "").trim();
    if (v && v.length <= 120 && !/^(chưa (cập nhật|rõ)|đang cập nhật)$/i.test(v)) o[k] = v; });
  return o;
}
export function buTheoTin(x, text) {
  const o = theoNhan(text), bu = []; x.khai = x.khai || {};
  const nt = String(o.furnish || "").replace(/^(nội thất\s*:\s*)+/i, ""), NT = /^(cđt|cdt|chủ đầu tư|bàn giao cđt)$/i.test(nt) ? "Bàn giao cơ bản" : /^full(\s*nt)?$/i.test(nt) ? "Full nội thất" : /^như hình$/i.test(nt) ? "Nội thất như hình" : nt;
  if (!String(x.furnish || "").trim() && NT) { x.furnish = NT[0].toUpperCase() + NT.slice(1); bu.push("nội thất"); }
  if (!String(x.view || "").trim() && o.view) { x.view = o.view; bu.push("view"); }
  if (!dirOf(x.dir) && dirOf(o.dir)) { x.dir = dirOf(o.dir); bu.push("hướng"); }
  if (!num(x.area) && o.area) { const a = parseFloat(o.area.replace(",", ".")); if (a > 15 && a < 300) { x.area = a; bu.push("diện tích"); } }
  for (const [k, l] of [["phaply", "pháp lý"], ["vay", "vay"], ["hientrang", "hiện trạng"], ["coc", "cọc"]]) if (!String(x.khai[k] || "").trim() && o[k] && !/chốt/i.test(o[k])) { x.khai[k] = o[k]; bu.push(l); }
  if (!/có pass/i.test(x.khai.pass || "") && /^(có|sẵn)/i.test(o.pass || "")) { x.khai.pass = "Có pass"; bu.push("pass"); }
  return bu;
}
async function applyUnit(x, post, photoUrls, local) {
  const pc = parseCode(x.code || "");
  const code = pc?.known ? pc.code : "";
  const deal = x.deal === "thue" ? "thue" : x.deal === "ban" ? "ban" : (local?.deal || "");
  if (!code) return { wait: "Tin không ghi mã căn rõ" };
  if (local?.code && !/\?/.test(local.code) && normCode(local.code) !== code) return { wait: `Trợ lý đọc ${code}, bộ đọc sẵn đọc ${local.code}: anh xem giúp` };
  let ex = await findUnit(code, deal);
  const st = String(x.status || "ok");
  if (!ex && ["sold", "rented", "hold"].includes(st)) ex = await findUnit(code, st === "rented" ? "thue" : st === "sold" ? "ban" : "");
  // Báo hết / đã bán / đã thuê / đã cọc
  if (["sold", "rented", "hold"].includes(st)) {
    if (!ex) return { act: "khac", note: `${code} báo ${st === "hold" ? "đã cọc" : "hết"}, căn không có trên giỏ` };
    if (["sold", "rented"].includes(ex.status)) return { act: "het", id: ex.id, note: `${code} đã hết từ trước` };
    // 24/12 19h34 anh dặn tự xử lý: nhóm báo ĐÃ CỌC → coi như hết, chuyển vào Lưu trữ (khôi phục được nếu khách bùng cọc)
    const r = (ex.deal === "thue" || st === "rented") ? "thue" : "ban";
    const { error } = await sb.rpc("check_result", { p_id: ex.id, p_result: r, p_note: "🤖 Trợ lý: nhóm " + (post.grp || "Zalo") + (st === "hold" ? " báo đã cọc" : " báo hết") });
    if (error) return { err: error.message };
    return { act: "het", id: ex.id, note: st === "hold" ? `${code} đã cọc: chuyển vào Lưu trữ (khách bùng cọc thì Khôi phục)` : `Gỡ ${code}: ${r === "thue" ? "đã cho thuê" : "đã bán"}` };
  }
  if (!deal) return { wait: `${code}: không rõ bán hay cho thuê` };
  let price = num(x.price);
  if (!price) return { wait: `${code}: tin không ghi giá` };
  if (deal === "ban" && (price < 0.5 || price > 40)) return { wait: `${code}: giá bán ${price} tỷ lạ, anh xem` };
  if (deal === "thue" && (price < 2 || price > 150)) return { wait: `${code}: giá thuê ${price} triệu lạ, anh xem` };
  if ((+x.chac || 0) < 0.7) return { wait: `${code}: trợ lý đọc chưa chắc (${Math.round((+x.chac || 0) * 100)}%)` };
  // 19/12 anh dặn: nhập ĐÚNG căn, ĐÚNG giá, ĐÚNG vay. Kiểm lại bằng chữ trong tin, sai thì để anh xem chứ không tự nhập.
  if (!codeInText(post.text, code) && !codeInText(post.text, x.code)) return { wait: `${code}: mã căn không thấy trong tin, anh xem` };
  const cp = checkPrice(post.text, price, deal); if (!cp.ok) return { wait: `${code}: ${cp.why}, anh xem` };
  const cv = checkVay(x.khai?.vay, price, deal); if (!cv.ok) return { wait: `${code}: ${cv.why}, anh xem` };
  // 27/12 19h50 anh: hàng trong NHÓM hàng đa số đã là giá chào → KHÔNG cộng. Chỉ chủ trực tiếp (Zalo) mới hỏi net/bao thuế phí rồi tính (sauNhanDien).
  if (false) { const gn = giaNet(post.text, price, deal); if (gn) { sb.from("assist_log").insert({ kind: gn.thieu ? "anh" : "lam", body: `${code}: chủ thu net → giá chào ${gn.gia} tỷ (${gn.cach})${gn.thieu ? ". " + gn.thieu : ""}`, ref: { net: price, gia: gn.gia, code } }).then(() => {}, () => {}); price = gn.gia; } }   // giá net chỉ ghi nội bộ, giỏ hiện giá chào
  if (x.khai && /^\s*không\s*vay\s*$/i.test(x.khai.vay || "") && !/kh[oô]ng\s*vay|ko\s*vay|k\s*vay|chưa\s*vay/i.test(post.text || "")) x.khai.vay = "";
  // Căn đang có trên giỏ.
  // 18/12 (anh dặn "thiếu chỗ nào điền chỗ đó", Quản lý tổng báo S1.03.14.19 chủ tăng 2,55→2,58 không cập nhật):
  //  - CÙNG NGƯỜI ĐĂNG (hoặc căn chưa ghi người đăng): tin mới là thông tin mới nhất → cập nhật giá cả tăng lẫn giảm, ghi đè nội thất, ảnh, khai thác (phí, pass, cọc…).
  //  - NGƯỜI KHÁC đăng cùng căn: chỉ nhận giá thấp hơn, chỉ điền ô còn trống (giữ giá tốt nhất trên giỏ).
  if (ex && ["ok", "hold"].includes(ex.status)) {
    const patch = {}, said = [];
    const { data: pv0 } = await sb.from("unit_private").select("poster_name,poster_phone").eq("unit_id", ex.id).maybeSingle();
    const me0 = posterOf(x, post), nm = v => String(v || "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
    const same = me0.anh || (!pv0?.poster_phone && !pv0?.poster_name) || (me0.pphone && nPhone(pv0?.poster_phone) === me0.pphone) || (!!me0.pname && nm(pv0?.poster_name) === nm(me0.pname));
    if (price < +ex.price) { patch.price = price; said.push(`giá ${ex.price} → ${price}`); }
    else if (price > +ex.price && same) { patch.price = price; said.push(`chủ tăng giá ${ex.price} → ${price}`); }
    if (photoUrls.length && !(ex.photos || []).length) { patch.photos = photoUrls; said.push(`thêm ${photoUrls.length} ảnh`); }
    else if (photoUrls.length && post._sib && same) { patch.photos = [...new Set([...(ex.photos || []), ...photoUrls])].slice(0, 20); said.push(`thêm ${photoUrls.length} ảnh`); }   // 02/01/2027: bộ ảnh gửi rời là ảnh thêm, không thay ảnh đang có
    else if (photoUrls.length >= 2 && same && (photoUrls.length > (ex.photos || []).length || /(ảnh|hình)\s*(mới|cập nhật)|(cập nhật|thay)\s*(ảnh|hình)/i.test(post.text || ""))) { patch.photos = photoUrls; said.push(`thay ${photoUrls.length} ảnh mới`); }
    else if (photoUrls.length && (post._side || 0) >= 900 && (await side(ex.photos[0])) < 600) { patch.photos = photoUrls; said.push(`thay ảnh rõ nét hơn (${photoUrls.length})`); }
    if (same) {
      const fu = String(x.furnish || "").trim(); if (fu && ex.furnish && fu !== ex.furnish) { patch.furnish = fu; said.push("đổi nội thất"); }
      const k = x.khai || {}, nk = Object.fromEntries(["phaply", "vay", "hientrang", "coc", "pass", "ghichu", "phi"].map(f => [f, String(k[f] || "").trim()]).filter(([, v]) => v));
      if (ex.details && Object.keys(nk).length) {
        const { vals } = khaiParse(ex.details, ex.deal); const ch = Object.keys(nk).filter(f => nk[f] !== (vals[f] || ""));
        if (ch.length) { const d = khaiPub(ex.deal, { ...vals, ...nk }); if (d && d !== ex.details) { patch.details = d; said.push("cập nhật " + ch.map(f => ({ phaply:"pháp lý", vay:"vay", hientrang:"hiện trạng", coc:"cọc", pass:"pass", ghichu:"ghi chú", phi:"phí" }[f])).join(", ")); } }
        if (/có\s*pass/i.test(nk.pass || "")) sb.rpc("set_unit_pass", { p_unit: ex.id, p_pass: "Có pass" }).then(() => {}, () => {});
      }
    }
    // 18/12 (anh dặn): căn trên giỏ còn THIẾU mục nào mà tin mới có → bổ sung (chỉ điền chỗ trống, không ghi đè)
    const add = { dir: dirOf(x.dir), view: String(x.view || "").trim() || null, furnish: String(x.furnish || "").trim() || null, floor: pc.floor || num(x.floor), area: num(x.area) };
    if (!ex.dir && add.dir) { patch.dir = add.dir; said.push("thêm hướng " + add.dir); }
    if (!ex.view && add.view) { patch.view = add.view; said.push("thêm view " + add.view); }
    if (!ex.furnish && add.furnish) { patch.furnish = add.furnish; said.push("thêm nội thất"); }
    if (ex.floor == null && add.floor) { patch.floor = add.floor; said.push("thêm tầng"); }
    if (!(+ex.area > 0) && add.area && typeOf(x.type) === ex.type) { patch.area = add.area; said.push("thêm DT " + add.area); }
    if (!ex.details && x.khai && Object.values(x.khai).some(Boolean)) { const k = x.khai; const d = khaiPub(ex.deal, { phaply: k.phaply, vay: k.vay, hientrang: k.hientrang, coc: k.coc, pass: k.pass, ghichu: k.ghichu, nguon: ex.deal === "thue" ? "Nhóm hàng" : "", phi: k.phi || FEE_DEFAULT[ex.deal] }); if (d) { patch.details = d; said.push("thêm khai thác"); } }
    if (patch.dir || patch.area) learn({ ...ex, ...patch }, "nhom_zalo");
    // 01/01/2027: giá lấy theo bài của người khác thì người liên hệ cũng phải là người đó, không thì bấm Zalo ra sai người
    if (patch.price && !same && me0.pphone) { const { error: e1 } = await sb.from("unit_private").update({ poster_name: me0.pname, poster_phone: me0.pphone, updated_at: new Date().toISOString() }).eq("unit_id", ex.id); if (!e1) said.push("đổi người gửi: " + (me0.pname || "") + " (trước là " + (pv0?.poster_name || "chưa rõ") + ")"); }
    const fp = await fillPoster(ex.id, x, post).catch(() => ""); if (fp && !Object.keys(patch).length) return { act: "co_roi", id: ex.id, note: `${code}: ${fp}` }; if (fp) said.push(fp);
    if (!said.length) return { act: "co_roi", id: ex.id, note: `${code} đã có trên giỏ (giá ${ex.price}), không đổi` };
    const { error } = await sb.rpc("save_unit", { p_id: ex.id, p: patch, p_force: true });
    if (error) return { err: error.message };
    await sb.rpc("mark_checked", { p_ids: [ex.id] });
    return { act: patch.price ? "gia" : "anh", id: ex.id, note: `${code}: ${said.join(", ")}` };
  }
  // Căn mới (hoặc căn đã hết nay có lại)
  const row = { code, deal, zone: pc.zone, tower: pc.tower, floor: pc.floor || num(x.floor), type: typeOf(x.type), area: num(x.area), dir: dirOf(x.dir),
    view: String(x.view || "").trim() || null, price, furnish: String(x.furnish || "").trim() || null, status: "ok", photos: photoUrls,
    source: post.grp || null, posted_at: post.at || new Date().toISOString(), hot: false };
  const auto = await fillStack(row);
  // 17/12 anh hỏi căn chưa nhập: thiếu loại/diện tích (web bắt buộc) mới chờ anh; thiếu hướng vẫn nhập, ghi ⚠ để bổ sung sau
  const must = [!row.type && "loại căn", !row.area && "diện tích"].filter(Boolean);
  if (must.length) return { wait: `${code}: thiếu ${must.join(", ")}`, row };
  const miss = [!row.dir && "hướng"].filter(Boolean);
  if (miss.length) auto.push("⚠ Tin nhóm chưa ghi " + miss.join(", ") + ", sổ mặt bằng chưa có: bổ sung khi hỏi lại");
  const k = x.khai || {};
  const vals = { phaply: k.phaply, vay: k.vay, hientrang: k.hientrang, coc: k.coc, pass: k.pass, ghichu: k.ghichu, nguon: deal === "thue" ? "Nhóm hàng" : "", phi: k.phi || FEE_DEFAULT[deal] };
  row.details = khaiPub(deal, vals) || null;
  const { data: id, error } = await sb.rpc("save_unit", { p_id: null, p: row, p_force: false });
  if (error) { if (/CAN_DA_CO|GIA_KHONG_TOT_HON/.test(error.message)) return { act: "co_roi", note: `${code} đã có trên giỏ với giá bằng/thấp hơn` }; return { err: error.message, row }; }
  let { pname, pphone } = posterOf(x, post); if (!pphone && pname) pphone = await phoneByName(pname).catch(() => null);
  let note = [khaiFee(deal, vals.phi), ...auto, "🤖 Trợ lý nhập từ nhóm " + (post.grp || "Zalo") + " lúc " + new Date(post.at || Date.now()).toLocaleString("vi-VN")].filter(Boolean).join("\n");
  // 26/12 20h27 anh: căn anh gửi lên nhóm (từ tin TTM) phải ghi CHỦ NHÀ (SĐT + tên chủ), không ghi người đăng là sales
  const ch = await chuCan(code, post.text || x.raw || "").catch(() => null);
  // 29/12 anh: căn ANH đăng → chưa ghi ai, lượt tìm nguồn tìm mã căn trong Zalo (CN = chủ, Sale = sales)
  if (!ch && posterOf(x, post).anh) { pname = null; pphone = null; note += "\n" + ANH_DANG; ANHC = null; }
  if (ch) await sb.from("unit_private").upsert({ unit_id: id, owner_name: ch.name, owner_phone: ch.phone, poster_name: null, poster_phone: null, holder: null, note: note + "\n🏠 Chủ nhà lấy từ " + ch.src, updated_at: new Date().toISOString() });
  else await sb.from("unit_private").upsert({ unit_id: id, poster_name: pname, poster_phone: pphone, holder: null, note, updated_at: new Date().toISOString() });
  if (!ch && posterOf(x, post).anh) await dienNguon(id, code).catch(() => false);
  if (/có pass/i.test(k.pass || "")) await sb.rpc("set_unit_pass", { p_unit: id, p_pass: "Có pass" });
  return { act: "moi", id, note: `Nhập ${code} ${deal === "thue" ? "thuê" : "bán"} ${price}${deal === "thue" ? " tr" : " tỷ"}${miss.length ? " (thiếu " + miss.join(", ") + ")" : auto.length ? " (🤖 tự điền)" : ""}` };
}

async function handle(post) {
  ZIN.seen++;
  const { data: old } = await sb.from("zalo_inbox").select("id,status").eq("ext", post.ext).maybeSingle();
  if (old && old.status !== "new" && !(post.retry && ["err", "wait"].includes(old.status))) return;   // bài đã xử lý
  let rid = old?.id;
  if (!rid) {
    const { data, error } = await sb.from("zalo_inbox").insert({ ext: post.ext, grp: post.grp, sender: post.sender, body: post.text, at: post.at, n_photos: (post.photos || []).length }).select("id").single();
    if (error) { if (/duplicate/.test(error.message)) return; throw error; }
    rid = data.id;
  }
  const fin = async (status, action, note, extra = {}) => {
    await sb.from("zalo_inbox").update({ status, action, note, updated_at: new Date().toISOString(), ...extra }).eq("id", rid);
    if (status === "done") ZIN.done++; if (status === "wait") ZIN.wait++; ZIN.last = { status, note, at: Date.now() }; onChange();
  };
  // 24/12 21h06 anh dặn: tin mới trong nhóm "MTGroup TTM Cty" → lấy SĐT chủ nhà, trợ lý nhắn khai thác trong giờ Zalo (8h–20h)
  if (gk(post.grp) === gk("MTGroup TTM Cty")) {
    const txt = String(post.text || "");
    const phones = [...new Set((txt.match(/(?:\+?84|0)[35789](?:[.\s-]?\d){8}/g) || []).map(nPhone).filter(x => x && x !== "0933114527"))];
    if (!phones.length) return fin("skip", "khac", "Nhóm MTGroup: tin không có SĐT chủ");
    // 26/12 15h38 anh: lấy đủ số, khai thác đủ từng căn, không sót tin nào/căn nào → không giới hạn số SĐT mỗi tin;
    // SĐT đã khai thác rồi nhưng tin này có MÃ CĂN MỚI (chưa có trong lần khai thác trước) → khai thác tiếp căn đó
    const codesOf = x => new Set((String(x || "").match(/\b[A-Z]{1,3}\d{0,2}\.?\d{2,4}(?:\.\d{1,4}){0,3}\b/gi) || []).filter(c => /\d{3,}|\.\d/.test(c)).map(c => c.toUpperCase().replace(/\./g, "")));
    const { data: had } = await sb.from("zalo_out").select("phone,kind,status,ref,day").in("phone", phones);
    const now0 = codesOf(txt);
    const fresh = phones.filter(ph => { const H = (had || []).filter(h => h.phone === ph); if (!H.length) return true;
      const q = H.find(h => h.status === "queued");   // đang chờ nhắn mà tin mới có thêm căn → gộp vào cùng 1 lần khai thác
      if (q) { const oq = codesOf(q.ref?.need); if ([...now0].some(c => !oq.has(c))) sb.from("zalo_out").update({ ref: { ...(q.ref || {}), need: (String(q.ref?.need || "") + "\n---\n" + txt).slice(0, 1500) } }).eq("phone", ph).eq("kind", "khai_thac").eq("status", "queued").then(() => {}, () => {}); return false; }
      if (H.some(h => h.status === "sending")) return false;
      const old = new Set(H.flatMap(h => [...codesOf(h.ref?.need)])); return [...now0].some(c => !old.has(c)); });
    if (!fresh.length) return fin("done", "khac", "Nhóm MTGroup: SĐT đã khai thác trước đó");
    const day = vnDay(), mai = vnDay(new Date(Date.now() + 864e5));
    await sb.from("zalo_out").upsert(fresh.map(ph => { const H = (had || []).filter(h => h.phone === ph);
      return { day: H.some(h => h.day === day && h.kind === "khai_thac") ? mai : day, kind: "khai_thac", phone: ph, name: null, ref: { src: "MTGroup TTM Cty", need: txt.slice(0, 500), ...(H.length ? { moi_can: [...now0].join(", ") } : {}) } }; }), { onConflict: "day,kind,phone", ignoreDuplicates: true });
    return fin("done", "khac", `🤖 Khai thác chủ: ${fresh.length} SĐT từ nhóm MTGroup, trợ lý nhắn trong giờ Zalo`);
  }
  let text = String(post.text || "").trim();
  if (text.length < 8 && !(post.photos || []).length) return fin("skip", "khac", "Tin ngắn");
  // 24/12 19h44: tin CHỈ có ảnh, không có chữ (thường là ảnh gửi tách khỏi bài) → không biết căn nào, tự bỏ qua thay vì báo lỗi EMPTY
  // Thông minh hơn: tìm bài CHỮ cùng người đăng trong ±15 phút → đọc lại bài đó kèm ảnh này (trợ lý lọc ảnh nhạy cảm, thêm/thay ảnh cho đúng căn)
  if (!text.trim() && (post.photos || []).length && post.sender) {
    const t0 = new Date(post.at || Date.now()).getTime();
    const { data: sib } = await sb.from("zalo_inbox").select("body,at").eq("sender", post.sender).neq("grp", "diag").neq("ext", post.ext)
      .gte("at", new Date(t0 - 15 * 60e3).toISOString()).lte("at", new Date(t0 + 15 * 60e3).toISOString()).not("body", "is", null).limit(10);
    const best = (sib || []).filter(x => String(x.body || "").trim().length >= 20).sort((a, b) => Math.abs(new Date(a.at) - t0) - Math.abs(new Date(b.at) - t0))[0];
    if (best) { text = String(best.body).trim(); post.text = text; post._sib = 1; }
  }
  // 24/12 19h46 anh dặn đọc HIỂU HẾT Ý: tin ngắn không ghi mã (vd "Giá chốt 2T450", "đã cọc", "ngưng bán") → gắn ngữ cảnh bài gần nhất (≤48h) của cùng người đăng có đúng 1 căn
  if (text.trim() && text.length < 260 && post.sender && !/↪/.test(text) && !/[a-z]{1,3}\d{0,2}[.\-\s]\d{1,2}[.\-\s]?\d{2}/i.test(text)) {
    const t0 = new Date(post.at || Date.now()).getTime();
    const { data: prev } = await sb.from("zalo_inbox").select("unit_ids,at").eq("sender", post.sender).eq("status", "done").neq("ext", post.ext)
      .gte("at", new Date(t0 - 48 * 3600e3).toISOString()).lte("at", new Date(t0).toISOString()).not("unit_ids", "is", null).order("at", { ascending: false }).limit(5);
    const one = (prev || []).find(x => (x.unit_ids || []).length === 1);
    if (one) { const { data: pu } = await sb.from("units").select("code,deal,type").eq("id", one.unit_ids[0]).maybeSingle();
      if (pu?.code) { text = `[Bài trước của cùng người đăng: căn ${pu.code} (${pu.deal === "thue" ? "cho thuê" : "bán"} ${pu.type}). Tin dưới đây là cập nhật cho căn này nếu không ghi mã khác]\n` + text; post.text = text; } }
  }
  if (!text.trim()) return fin("skip", "khac", "Tin chỉ có ảnh, không có chữ: không biết căn nào nên trợ lý bỏ qua. Cần thì bấm Nhập căn.", { photos: post.retry ? post.photoUrls || [] : await upPhotos((post.photos || []).slice(0, 20)) });
  let ai;
  try {
    // 18/12: AI thỉnh thoảng trả JSON hỏng (PARSE_FAIL) hoặc quá tải → thử lại ngay tối đa 3 lần (cách 3s, 8s) trước khi để chờ
    const body = { mode: "parse", text, grp: post.grp, sender: post.sender, images: (post.photos || []).slice(0, 12).map(d => ({ mime: "image/jpeg", data: b64(d) })) };
    for (let i = 0; ; i++) {
      const { data, error } = await sb.functions.invoke("ai-hoi", { body });
      // có ảnh mà trợ lý không nhận ảnh nào (C.11.07 mất 4 ảnh vì vậy) → đọc lại một lần
      if (!error && !data?.error && i < 1 && body.images.length >= 2 && data?.loai === "hang" && !(data.photos_ok || []).length) { ai = data; continue; }
      if (!error && !data?.error) { ai = data; break; }
      if (ai) break;
      const m = data?.error || error?.message || "lỗi";
      if (i >= 2 || /NO_KEY|FORBIDDEN|401|403/.test(m)) throw new Error(m);
      await new Promise(r => setTimeout(r, i ? 8000 : 3000));
    }
  } catch (e) {   // Gemini hết lượt/quá tải: giữ ảnh lại, 10 phút sau web tự đọc lại (tối đa 4 lần)
    const ph = post.retry ? post.photoUrls || [] : await upPhotos((post.photos || []).slice(0, 20));
    return fin("err", null, "Trợ lý chưa đọc được: " + String(e.message || e).slice(0, 160), { photos: ph, result: { tries: (post.tries || 0) + 1 } });
  }
  // 27/12 8h18 anh: căn BÁN (D1.26.10 giá 4,3 tỷ, phí 2%, khách vay) bị nhập thành THUÊ 4,3 tr vì đăng ở nhóm "Cho Thuê An Tín Gia".
  // Tin có giá tỷ mà không có giá triệu/tháng → căn bán, bất kể tên nhóm. Ngược lại tin chỉ có triệu/tháng mà AI ghi bán → thuê.
  { const tx = String(text || "").normalize("NFC"), coTy = /\d\s*(t[ỷyỉi]\b|tỷ|tỉ|ty\d)|\d\s*t\d{2,3}\b/i.test(tx) || /vay|sổ hồng|shr|hđmb|ph[íi]\s*2\s*%/i.test(tx),
      coTr = /\d\s*(tr\b|tr\d|triệu|củ)|\/\s*th[áa]ng/i.test(tx);
    (ai.units || []).forEach(u => { const pr = +u.price || 0;
      if (u.deal === "thue" && coTy && !coTr) { u.deal = "ban"; u._fixDeal = "thue→ban"; }
      else if (u.deal === "ban" && coTr && !coTy && pr >= 3) { u.deal = "thue"; u._fixDeal = "ban→thue"; } }); }
  const ok = new Set((ai.photos_ok || []).map(Number));
  const goodPhotos = (post.photos || []).filter((_, i) => ok.has(i));
  if (ai.loai === "khac" || !(ai.units || []).length) return fin("skip", "khac", ai.ghichu || "Không phải tin căn", { result: { ai: ai.ghichu || "" } });
  if (goodPhotos.length) { const ss = await Promise.all(goodPhotos.slice(0, 4).map(side)); post._side = Math.max(...ss); }
  const smallNote = post._side && post._side < 600 ? ` · ⚠ ảnh Zalo nhỏ ${post._side}px (mờ), nên xin ảnh gốc` : "";
  const local = parseOne(text);
  let photoUrls = null; const res = [], waits = [], ids = [];
  for (const x of ai.units.slice(0, 6)) {
    const needPh = !["sold", "rented", "hold"].includes(String(x.status || "ok")) && goodPhotos.length;
    if (needPh && !photoUrls) photoUrls = await upPhotos(goodPhotos.slice(0, 20));
    if (ai.units.length === 1 && !/↪/.test(text)) buTheoTin(x, text);
    let r;
    try { r = await applyUnit(x, post, photoUrls || [], ai.units.length === 1 ? local : null); } catch (e) { r = { err: String(e.message || e) }; }
    if (r.id) ids.push(r.id);
    if (r.wait) waits.push(r.wait); else if (r.err) waits.push("Lỗi: " + r.err); else res.push(r);
  }
  if (ai.loai === "hang" && (post.photos || []).length && !goodPhotos.length && res.length) res[0].note += ` · ⚠ tin có ${post.photos.length} ảnh nhưng không ảnh nào dùng được, cần xem lại`;
  const result = { ai: ai.ghichu || "", units: ai.units, model: ai.model, tries: post.retry ? (post.tries || 1) + 1 : 1 };
  if (waits.length) {
    if (goodPhotos.length && !photoUrls) photoUrls = await upPhotos(goodPhotos.slice(0, 20));
    // 24/12 19h34 anh dặn trợ lý TỰ XỬ LÝ, không để chờ anh: chỉ tin thiếu hướng/diện tích còn lượt đọc lại thì chờ; còn lại tự bỏ qua
    // (KHÔNG nhập khi giá/mã/vay không khớp chữ trong tin: thà bỏ qua còn hơn nhập sai). Xem lại ở ☰ Tin nhóm Zalo > Bỏ qua.
    const retry = waits.every(w => /thiếu (hướng|diện tích)/.test(w)) && (result.tries || 1) < 4;
    if (!retry) return fin("skip", res[0]?.act || null, "🤖 Tự bỏ qua: " + [...res.map(r => r.note), ...waits].join(" · "), { result, unit_ids: ids, photos: photoUrls || [] });
    return fin("wait", res[0]?.act || null, [...res.map(r => r.note), ...waits].join(" · "), { result, unit_ids: ids, photos: photoUrls || [] });
  }
  if (res.some(r => ["moi", "gia", "het"].includes(r.act))) sb.rpc("recompute_tiers").then(() => {}, () => {});
  return fin("done", res.map(r => r.act).join(","), res.map(r => r.note).join(" · ") + smallNote, { result, unit_ids: ids });
}

// Bài lỗi (Gemini hết lượt) → đọc lại sau 10 phút, tối đa 4 lần
const toData = u => fetch(u).then(r => r.blob()).then(b => new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); }));
async function retryErr() {
  if (busy || Q.length) return;
  const { data } = await sb.from("zalo_inbox").select("id,ext,grp,sender,body,at,photos,result,updated_at,status,note").or("status.eq.new,status.eq.err,and(status.eq.wait,note.ilike.*thiếu hướng*),and(status.eq.wait,note.ilike.*thiếu diện tích*)").neq("grp", "diag")
    .lt("updated_at", new Date(Date.now() - 4 * 60e3).toISOString()).order("id").limit(4);
  for (const r of data || []) {
    const tries = +(r.result?.tries || 1);
    if (r.status === "wait" && (tries >= 4 || /thiếu loại/.test(r.note || ""))) { await sb.from("zalo_inbox").update({ status: "skip", note: "🤖 Tự bỏ qua: " + (r.note || ""), updated_at: new Date().toISOString() }).eq("id", r.id); continue; }
    if (r.status === "err" && tries >= (/PARSE_FAIL/.test(r.note || "") ? 7 : 4)) {
      await sb.from("zalo_inbox").update({ status: "skip", note: "🤖 Tự bỏ qua: " + (String(r.body || "").trim() ? "trợ lý đọc mãi không được" : "tin chỉ có ảnh, không có chữ"), updated_at: new Date().toISOString() }).eq("id", r.id); continue; }
    if (tries >= (/PARSE_FAIL/.test(r.note || "") ? 7 : 4)) continue;
    const photos = []; for (const u of (r.photos || []).slice(0, 12)) { try { photos.push(await toData(u)); } catch {} }
    Q.push({ ext: r.ext, grp: r.grp, sender: r.sender, text: r.body || "", at: r.at, photos, photoUrls: r.photos || [], retry: true, tries });
  }
  pump();
}

async function pump() {
  if (busy || DUNG) return; busy = true;   // anh tạm ngưng: không tự nhập
  try { while (Q.length) { const p = Q.shift(); try { await handle(p); } catch (e) { console.warn("zalo-nhap", e); } onChange(); } }
  finally { busy = false; }
}


/* ===== TRỰC TIN ZALO 24/24 (17/12 20h46 anh dặn, SQL 70) =====
   Tiện ích hỏi { kind:"chat", conv, name, msgs:[{id,dir,text,at}] } → trợ lý soạn trả lời → trả { send } cho tiện ích gõ + gửi.
   Tiện ích báo lại { kind:"sent", conv, ok, text, err }. */
export const ZCHAT = { n: 0, sent: 0, esc: 0, last: null };
const HOUR = [];
let UCACHE = null, UCACHE_AT = 0;
// 28/12 9h15: tin không lọc được nhu cầu thì gửi CẢ GIỎ (~360 căn ≈ 100k token/lượt; Sonnet $0,31/câu, 8h–9h15 xài $1,26) → tối đa 40 căn: Giá tốt, hạng A→D trước
// text: chữ trong hội thoại → căn được nhắc đích danh (mã căn, MT, id) luôn đứng đầu, không bị cắt
// căn mới về (new_unit) có thể bị fitNeed loại → thêm lại sau khi lọc
function keepNu(it, A, f, need) { const L = f(A, need); const nu = it.ref?.new_unit && A.find(u => u.id === it.ref.new_unit); return nu && !L.includes(nu) ? [nu, ...L] : L; }
function capU(U, n = 40, text = "") { if ((U || []).length <= n) return U || []; const hr = u => ({ A: 0, B: 1, C: 2, D: 3 }[u.hang] ?? 4);
  const T = String(text || "").toUpperCase(), T2 = T.replace(/[\s.\-]/g, ""), nhac = u => !!T && ((u.id && T.includes(String(u.id).toUpperCase())) || (u.mt && new RegExp("\\b" + u.mt + "\\b").test(T.replace(/MT\s+/g, "MT"))) || (u.ma && String(u.ma).replace(/[\s.\-]/g, "").length >= 5 && T2.includes(String(u.ma).toUpperCase().replace(/[\s.\-]/g, ""))));
  return [...U].sort((a, b) => (nhac(b) - nhac(a)) || (!a.gia_tot - !b.gia_tot) || hr(a) - hr(b)).slice(0, n); }
async function unitsForAI() {
  if (UCACHE && Date.now() - UCACHE_AT < 5 * 60e3) return UCACHE;
  const { data } = await sb.from("units").select("id,code,ref,tower,deal,zone,type,area,dir,view,furnish,price,tier,status,details,pending,photos").in("status", ["ok"]).eq("pending", false).limit(800);
  const { data: SCR } = await sb.from("unit_scores").select("unit_id,grade"); const GR = Object.fromEntries((SCR || []).map(x => [x.unit_id, x.grade]));
  UCACHE = (data || []).map(u => ({ id: u.id, hang: GR[u.id] || "", ma: u.code, mt: u.ref ? "MT" + u.ref : "", loai_gd: u.deal === "thue" ? "Cho thuê" : "Bán", phan_khu: zoneOf(u.zone).name, loai: u.type, dt: +u.area ? u.area + "m²" : "",
    huong: u.dir || "", view: u.view || "", noi_that: u.furnish || "", gia: fmtPrice(u.price, u.deal), gia_tot: u.tier === "tot" ? "Giá tốt" : "",
    p: +u.price || 0, dl: u.deal, chi_tiet: String(u.details || "").split("\n").filter(x => x && !/^(phí|phi)\s*:/i.test(x)).join("; "), link: unitLink(u), head: unitHead(u), pub: unitHead(u, { hide: true, zone: true }), plink: unitLink(u, true), anh: (u.photos || []).length }));
  PHOTOS = {}; (data || []).forEach(u => PHOTOS[u.id] = (u.photos || []).slice(0, 10));
  UCACHE_AT = Date.now(); return UCACHE;
}
// 18/12 (anh dặn): gửi khách TỪNG CĂN + ẢNH, rồi 1 câu hỏi khơi gợi nhu cầu
let PHOTOS = {};
// 18/12 7h anh dặn: tin gửi căn đừng như AI → mỗi căn 1–2 câu theo giọng anh (AI viết "mo_ta"), mở đầu ☘️, link ngắn
function unitItems(ids, mota) {
  // 25/12 17h50 anh chê gửi căn 1 ảnh mờ + link không thấy ảnh → chỉ gửi căn có ≥3 ảnh; bỏ link (Zalo biến link thành thẻ to che chữ, ảnh đã gửi thẳng)
  // 25/12 18h37 anh BỎ luật "căn phải ≥3 ảnh"; vẫn giữ có ảnh (luật cũ: gửi căn luôn kèm ảnh)
  return (Array.isArray(ids) ? ids : []).slice(0, 3).map(id => UCACHE?.find(u => u.id === id)).filter(u => u && u.anh >= 1).sort((a, b) => (b.gia_tot ? 1 : 0) - (a.gia_tot ? 1 : 0)).map(u => {
    let t = String(mota?.[u.id] || "").replace(/https?:\/\/\S+/g, "").trim();
    if (t.length < 25) t = `${u.ma} ${u.phan_khu}, ${u.loai} ${u.dt}${u.huong ? ", BC " + u.huong : ""}${u.view ? ", view " + u.view.toLowerCase() : ""}${u.noi_that ? ", " + u.noi_that.toLowerCase() : ""}, giá ${u.gia}${u.gia_tot ? " đang là giá tốt" : ""} nha`;
    // 26/12 9h22 anh: "Zalo vầy cũng ok, mà a muốn có link và nội dung bài gửi kèm cho đầy đủ và ngắn gọn"
    // → mỗi căn: album ảnh + 1 tin 3 dòng: Mã | Giá | Pháp lý · mô tả ngắn (≤140 chữ) · link xem căn
    t = t.replace(/^[\s☘️🍀]+/u, "").replace(new RegExp("^" + String(u.ma || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[\\s,·:-]*"), "");
    if (t.length > 140) t = t.slice(0, 140).replace(/[\s,·][^\s,·]*$/, "") + "…";
    t = "🏠 " + u.head + "\n" + t.replace(/^\p{Ll}/u, c => c.toUpperCase()) + "\n👉 Ảnh + thông tin: " + (u.link || "https://mtgroupq9.com/can.html?id=" + u.id);
    return { text: t, photos: PHOTOS[u.id] || [] };
  });
}
async function isStranger(conv, msgs, phone) {
  if (msgs.some(m => m.dir === "out")) return false;
  const { count } = await sb.from("zalo_chat_log").select("conv", { count: "exact", head: true }).eq("conv", conv).lt("at", new Date(Date.now() - 864e5).toISOString());
  if (count) return false;
  if (phone && /^0\d{9}$/.test(phone)) { const { count: n } = await sb.from("leads").select("id", { count: "exact", head: true }).eq("phone", phone); if (n) return false; }
  return true;
}
// tin CHÀO CĂN (người đăng bán/cho thuê) khác tin HỎI căn
function isListing(t) {
  const x = String(t || "").toLowerCase(); if (x.length < 40) return false;
  if (/cần tìm|can tim|cần mua|cần thuê|tìm căn|tim can|tìm giúp|kiếm căn|khách (em |e |mình )?(cần|tìm|muốn)|có căn nào|còn căn nào|em có khách|e có khách|bên anh có|a có căn/.test(x)) return false;
  let n = 0;
  if (/\b[a-z]{1,3}\d{0,2}[.\s]?\d{2}[.\s]?\d{2}(\.\d{2})?\b|mã căn/.test(x)) n++;
  if (/giá (bán|thuê|chốt)|giá\s*:|\d+[.,]?\d*\s*(tỷ|ty|tỉ)\b|\d+\s*(tr|triệu)\s*\/?\s*(th|tháng)?/.test(x)) n++;
  if (/s\.?o\.?s|down giá|hạ giá|ngộp|cắt lỗ|chính chủ|cần bán|cho thuê|gửi bán|phí\s*(hh|môi giới)|\bhh\b|pháp lý|sổ hồng|hđmb|nội thất|diện tích|\bdt\b|view|hướng|loại căn|ban công/.test(x)) n++;
  if ((x.match(/\n/g) || []).length >= 3) n++;
  return n >= 3;
}
// 25/12 23h anh chưa hài lòng ("zalo chạy tùm lum"), Quản lý tổng soát: Mogivi (hẹn xem 10h20), Huỳnh Thúy Nguyên (cần thuê 2PN), Thùy MTG (pass, cọc)
// đang ĐỢI mà web ghi "không có việc chờ anh". Luật: ai nhắn tới mà trợ lý không tự trả lời → lên Việc chờ anh, trừ tin xã giao (ok, dạ, sticker).
const XAGIAO = /^\s*(\[(sticker|gửi ảnh)\]|ok\w*|oke|okie|dạ|vâng|ừ|uh|ờ|cảm ơn|cám ơn|thanks?|tks|👍|❤️|😊)[\s.!a-zàáạảãâầấậẩẫăằắặẳẵ]{0,12}$/i;
// 27/12 23h30: tin TRẢ LỜI TỰ ĐỘNG của Zalo/FB bên kia ("Cảm ơn bạn đã nhắn tin. Hiện tại tôi…") không phải tin đợi trả lời → không đưa Việc chờ anh, chờ họ nhắn thật
const TU_DONG = /cảm ơn (bạn|anh|chị|quý khách)? ?đã (nhắn tin|liên hệ|nhắn)[^]{0,80}(hiện (tại|giờ)|sẽ (phản hồi|trả lời|liên hệ)|ngay khi|sớm nhất)|tin nhắn (trả lời )?tự động|auto ?reply|hiện (tại|giờ) (tôi|mình|em|chúng tôi) (đang bận|không thể|chưa thể)[^]{0,40}(trả lời|phản hồi)/i;
// 27/12 23h: câu cố định theo lời anh cho 2 việc ai-hoi chưa làm được. Trả {k, send} hoặc null. Xuất ra để thử không gửi (window.__tuXuLy).
const TRA_GIA = /\b\d+([.,]\d+)?\s*(tr|triệu|tỷ|ty|củ)(?![a-zà-ỹ])[^.?!]{0,25}(được (không|k|ko|hông)|đc (k|ko|không)|dc (k|ko|không)|ok (k|ko|không)|thì (chị|anh|em|e|a|c|mình) lấy|là lấy|lấy liền|chốt liền|chốt luôn)|bớt (được|đc|dc|chút|xíu|thêm|không|k\b)|giảm (giá|được|đc|chút|xíu|thêm)|thương lượng|fix (giá|được|đc)|còn bớt|giá (đó|này|vậy) (được|đc|dc|ok) (không|k|ko)/i;
const HET_NC = /(thuê|mua|tìm|kiếm|chốt|cọc|lấy) (được|đc|dc|xong)( căn| nhà)?( khác| bên khác)? rồi|đã (thuê|mua|chốt|cọc|lấy) (căn|nhà|rồi|bên)|(không|k|ko|hông) (cần|tìm|thuê|mua) nữa|hết nhu cầu|ngưng tìm|thôi (không|k|ko) (thuê|mua|tìm)|(đã |)(cho thuê|bán) (được |đc |dc )?rồi/i;
export function tuXuLy({ waiting, group, name, who, ww, goi, reply, items, T }) {
  T = String(T || ""); if (!waiting || group || !TU_GUI || ww === "nha" || who === "sales" || /\bMTG\b/i.test(name || "")) return null;
  const em = goi === "em", ho = em ? "e" : goi === "anh" || goi === "chị" ? goi : "";
  if (who === "khach" && TRA_GIA.test(T) && !/\bcọc\b|đặt cọc|hợp đồng|có căn|tìm|kiếm|cần (thuê|mua)/i.test(T))
    return { k: "gia", send: em ? "Để a làm việc với chủ nhà nha e, nếu a làm được giá đó thì e chốt luôn k?" : `Dạ để em làm việc với chủ nhà nha${ho ? " " + ho : ""}, nếu em làm được giá đó thì ${ho ? ho + " " : ""}có chốt luôn không ạ?` };
  if ((who === "khach" || who === "chu") && !reply && !items && HET_NC.test(T) && !/chưa|\?/.test(T))
    return { k: "het", send: em ? "Ok e, khi nào có nhu cầu nhắn lại a nha" : "Dạ ok, khi nào có nhu cầu nhắn lại em nha" };
  return null;
}
if (typeof window !== "undefined") window.__tuXuLy = tuXuLy;
function canAnh(T) {   // việc của anh: hẹn xem, giá, cọc, phí, pass, hợp đồng
  T = String(T || "");
  if (/hẹn\s*(xem|đi xem|lịch|chủ)|đặt lịch|dẫn khách|đưa khách|khách (đi |qua |muốn |cần )?xem|qua xem|xem nhà|coi nhà|xem căn|xem thực tế|qua quay|quay (cho khách|video|căn|nhà)/i.test(T) && !XIN_INFO(T)) return "Hẹn xem";
  if (/\bcọc\b|đặt cọc|\bpass\b|chuyển nhượng hđ|ký (hđ|hợp đồng)|hợp đồng/i.test(T)) return "Cọc / hợp đồng";
  if (/giá (chốt|cuối|thương lượng)|bớt|fix giá|trả giá|giảm (giá|được)|\bphí\b|hoa hồng|\bhh\b|gồm phí/i.test(T)) return "Giá / phí";
  return "";
}
// 26/12 (Sam Sam cần 2PN bếp rèm 7tr GH/BS hướng Đông mà trợ lý gửi căn nhà trống): lọc căn KHỚP nhu cầu khách nêu trước khi đưa trợ lý chọn.
// Trả { units, note } — note nói rõ đã lọc theo gì / lệch chỗ nào để trợ lý nói thật, không gửi căn lệch mà không nói.
const KHU_ALIAS = [[/\bgh\d?\b|glory/i, /glory/i], [/\bbs\d*\b|solari/i, /solari/i], [/\bbe\d*\b|beverly(?!\s*solari)/i, /^the beverly$|beverly$/i], [/rainbow|\bs[1-5]\b/i, /rainbow/i], [/origami|\bs([6-9]|10)\b/i, /origami/i], [/masteri/i, /masteri/i], [/lumi[eè]re/i, /lumi/i], [/opus/i, /opus/i]];
// 31/12: "1 phòng ngủ", "2 p ngủ", "2 phòng" → "1pn"/"2pn" để lọc đúng loại căn
const pnHoa = x => String(x || "").normalize("NFC").toLowerCase().replace(/(\d)\s*(phòng\s*ngủ|phong\s*ngu|p\.?\s*ngủ|phòng(?!\s*(khách|tắm|wc|vệ)))/g, "$1pn").replace(/(?<![\p{L}\d])stu(?![\p{L}])/gu, "studio").replace(/(\d)\s*tỉ(?!\p{L})/gu, "$1 tỷ").replace(/(\d)(tr|triệu|tỷ|ty)(\d{1,3})(?!\d|\s*(pn|p\b|wc))/g, "$1,$3 $2").replace(/lumi[eè]?re/g, "lumiere");
function fitNeed(U, raw, { tol = 1.1, gd = "" } = {}) {
  const t = pnHoa(raw); if (t.length < 6) return { units: U, note: "" };
  const crit = [], soft = [];
  let L = U;
  const deal = gd ? gd : /thuê|thue/.test(t) || /\d\s*(tr|triệu)\b/.test(t) ? "Cho thuê" : /(^|[^\p{L}])mua([^\p{L}]|$)/u.test(t) || /\d\s*(tỷ|ty)\b/.test(t) ? "Bán" : "";   // không nói thuê/mua thì đoán theo giá (tr = thuê, tỷ = mua)
  if (deal) { L = L.filter(u => u.loai_gd === deal); crit.push(deal === "Bán" ? "mua" : "thuê"); }
  const tm = t.match(/studio|\b(\d)\s*pn\s*(\+|plus)?/i);
  if (tm) { const want = /studio/.test(tm[0]) ? "studio" : tm[1] + "pn" + (tm[2] ? "+" : ""); L = L.filter(u => { const lo = String(u.loai || "").toLowerCase().replace(/\s/g, ""); return lo.startsWith(want.replace("+", "")) && (!want.endsWith("+") || lo.includes("+")); }); crit.push(want.toUpperCase()); }
  const khu = KHU_ALIAS.filter(([q]) => q.test(t)).map(([, z]) => z);
  if (khu.length) { L = L.filter(u => khu.some(z => z.test(u.phan_khu || ""))); crit.push("đúng khu"); }
  const base = L;
  let pm = deal !== "Bán" ? t.match(/(\d+(?:[.,]\d+)?)\s*(tr|triệu)/) : t.match(/(\d+(?:[.,]\d+)?)\s*(tỷ|ty)/);
  // 27/12: khoảng giá "6.5-9tr" / "7 đến 9 triệu" → lấy mức trên
  const rg = t.match(deal !== "Bán" ? /(\d+(?:[.,]\d+)?)\s*(?:-|–|đến|tới|~)\s*(\d+(?:[.,]\d+)?)\s*(tr|triệu)/ : /(\d+(?:[.,]\d+)?)\s*(?:-|–|đến|tới|~)\s*(\d+(?:[.,]\d+)?)\s*(tỷ|ty)/);
  if (rg) pm = [rg[0], rg[2]];
  if (pm) { const v = parseFloat(pm[1].replace(",", ".")), lo = /tầm|khoảng|tầm giá|cỡ/.test(t) ? v * 0.7 : 0; const L2 = L.filter(u => u.p && u.p <= v * tol && u.p >= lo); if (L2.length) { L = L2; crit.push("giá ≤ " + pm[0]); } else soft.push("giá " + pm[0]); }
  const nt = /bếp\s*(\+|,|và)?\s*rèm|bếp rèm|ntcb|nội thất cơ bản|cơ bản/.test(t) ? /bếp|rèm|cơ bản|ntcb|full|đầy đủ|cao cấp/i : /full|đầy đủ|đủ nội thất/.test(t) ? /full|đầy đủ|cao cấp/i : /nhà trống|không nội thất/.test(t) ? /trống/i : null;
  if (nt) { const L2 = L.filter(u => nt.test((u.noi_that || "") + " " + (u.chi_tiet || ""))); if (L2.length) { L = L2; crit.push("nội thất đúng ý"); } else soft.push("nội thất (" + (t.match(/bếp\s*rèm|ntcb|nội thất cơ bản|full|đầy đủ|nhà trống/) || [""])[0] + ")"); }
  const hm = t.match(/hướng\s*(đông nam|đông bắc|tây nam|tây bắc|đông|tây|nam|bắc)/);
  if (hm) { const h = hm[1]; const L2 = L.filter(u => String(u.huong || "").toLowerCase().includes(h)); if (L2.length) { L = L2; crit.push("hướng " + h); } else soft.push("hướng " + h); }
  if (!crit.length && !soft.length) return { units: U, note: "" };
  if (!base.length) return { units: [], note: `KHÔNG có căn nào đúng ${crit.join(", ")} trong giỏ. Nói thật là hiện chưa có căn đúng nhu cầu, có căn hợp em gửi liền. KHÔNG gửi căn khác loại/khác khu.` };
  return { units: L, note: `Đã lọc sẵn căn khớp nhu cầu khách (${crit.join(", ")})${soft.length ? `; CHƯA có căn khớp ${soft.join(", ")} → nếu gửi phải NÓI RÕ chỗ lệch (vd "căn này nhà trống, chưa có bếp rèm")` : ""}. Chỉ chọn trong danh sách này. KHÔNG hứa "để a check lại / tìm rồi gửi" khi đã có căn trong danh sách: gửi luôn.` };
}
// 26/12 12h: xưng hô chốt 1 lần mỗi người, lưu sổ (zalo_chat_log ext "goi"); tin trợ lý/lịch đã gửi KHÔNG tính là anh
// 28/12 17h15 anh: "Tạm thời tắt tính năng gửi tin nhắn từ Zalo đến Facebook, đợi thứ Năm anh xem xét rồi anh xử lý lại"
// → TẮT MỌI TIN TỰ GỬI (Zalo + Messenger: trả lời, trả lời bù, chăm, khai thác, hỏi còn/hết, nhắn riêng sau bình luận). Tin tới lên Việc chờ anh để anh tự trả lời.
// KHÔNG tự bật lại, chờ anh nói. Đọc tin + nhập hàng 3 nhóm vẫn chạy.
// 31/12 anh: thêm CÔNG TẮC tắt/mở cho anh tự bấm trên web (👥 Sổ người): chung Zalo, chung Messenger, và từng người (= duyệt).
// Lưu dòng ai_memory TẮT "TU_GUI_ZALO: mo <giờ mở>" / "TU_GUI_FB: …". Không có dòng / "tat" = TẮT (mặc định TẮT, chỉ anh bấm mở).
// Lúc mở KHÔNG trả lời dồn tin cũ: chỉ tin tới SAU giờ mở mới được trợ lý trả lời; tin trước đó vẫn để anh.
export let TAT_GUI = true, TAT_ZALO = true, TAT_FB = true;
// 31/12 20h32 anh: "Web này a k duyệt, tạm cho ngưng tất cả, a cần điều chỉnh lại, ok hết a mới cho chạy" → cờ NGƯNG CHUNG (ai_memory "DUNG_TAT_CA: dung <giờ>")
// Ngưng: mọi việc tự chạy (FB đăng/dạo/bình luận/nhắn, Zalo nhập hàng/hỏi/khai thác/chăm/trả lời, trợ lý của anh). Vẫn chạy: ghi tin tới vào lịch sử, tin ANH tự gõ trên web.
// Bật lại (chỉ khi anh nói): thêm dòng ai_memory "DUNG_TAT_CA: chay <giờ>" (dòng mới nhất thắng).
export let DUNG = true;   // mặc định NGƯNG tới khi đọc được cờ "chay"
const CHO_KHI_DUNG = new Set(["congtac", "peek", "chat", "fbchat", "learn", "sent", "fbchatsent", "outdone", "diag", "fbbeat", "zbeat", "anhout", "fbanh", "fbposted", "fbdone", "fbok", "fbib"]);   // 01/01: fbib = tab FB báo kết quả gửi; chặn nó lúc ngưng thì tin anh gõ bị coi là chưa gửi, 5 phút sau gửi lại
export const MO_AT = { zalo: 0, fb: 0 };
export async function docCongTac() {
  try { const { data } = await sb.from("ai_memory").select("body").or("body.like.TU_GUI_%,body.like.DUNG_TAT_CA:%").order("id", { ascending: false }).limit(20);
    const v = k => { const r = (data || []).find(x => String(x.body).startsWith(k + ":")); const m = String(r?.body || "").match(/:\s*(mo|tat)\s*(\S*)/); return m && m[1] === "mo" ? (Date.parse(m[2]) || Date.now()) : 0; };
    { const r = (data || []).find(x => String(x.body).startsWith("DUNG_TAT_CA:")); DUNG = !r || !/:\s*chay\b/.test(String(r.body)); window.__q9Dung = DUNG; }
    MO_AT.zalo = v("TU_GUI_ZALO"); MO_AT.fb = v("TU_GUI_FB"); TAT_ZALO = !MO_AT.zalo; TAT_FB = !MO_AT.fb; TAT_GUI = TAT_ZALO && TAT_FB; } catch {}
  return { zalo: !TAT_ZALO, fb: !TAT_FB, at: { ...MO_AT }, dung: DUNG };
}
docCongTac(); setInterval(docCongTac, 60e3);
// 02/01/2027 14h03 anh: Zalo chỉ được xem tài khoản anh ĐÃ DUYỆT; chưa duyệt thì không mở, không đọc đoạn chat. Trừ 3 nhóm hàng An Tín Gia + nhóm MTGroup TTM Cty.
// Tiện ích trước 2.0.129 mở mọi người khi công tắc bật → với bản cũ trả zalo = false (chỉ báo dòng xem trước ngoài danh sách). Bản mới nhận kèm danh sách đã duyệt.
const BAN_DUYET = "2.0.129";
const laZ = c => String(c || "").startsWith("u-");
async function onCongTac() { const r = await docCongTac(), D = await duyetSet().catch(() => new Set()); return { ...r, zalo: r.zalo && ZV >= soBan(BAN_DUYET), duyet: [...D].filter(laZ) }; }
const tatKenh = c => (c?.fb || String(c?.conv || "").startsWith("fb:")) ? TAT_FB : TAT_ZALO;
const moKenhAt = c => (c?.fb || String(c?.conv || "").startsWith("fb:")) ? MO_AT.fb : MO_AT.zalo;
// Đề xuất (Quản lý tổng 31/12, anh chưa trả lời): anh TỰ nhắn vào cuộc nào thì trợ lý dừng cuộc đó tới khi anh bật lại. Gỡ: đổi thành false.
const DUNG_KHI_ANH_NHAN = true;
// 30/12 anh: hội thoại MỚI anh xem + nhắn trước rồi duyệt → trợ lý KHÔNG tự mở lời với người lạ trên Messenger (nhắn riêng sau bình luận, nhắn bù) dù công tắc mở
const NGUOI_MOI_OFF = true;
const MO_LOI_ZALO = false;
const NHOM_OFF = true;   // nhóm Zalo không qua bước duyệt → AI không tự trả lời trong nhóm khi mở công tắc, tới khi anh nói   // true = cho Zalo tự khai thác chủ / hỏi còn-hết người mới như trước (chỉ đổi khi anh nói)
const TU_GUI = true;   // 26/12 12h19 anh: "phải thay anh trả lời để anh còn làm việc khác" → tự gửi, chỉ giữ chốt chặn lỗi rõ ràng
async function botTexts(conv) {
  const { data } = await sb.from("zalo_chat_log").select("body").eq("conv", conv).like("ext", "bot:%").order("at", { ascending: false }).limit(200);
  return (data || []).map(x => String(x.body || "").replace(/\s+/g, " ").trim()).filter(b => b.length > 3);
}
const GOI_DU_OK = false;   // đổi true sau khi deploy ai-hoi có GOI_DU (ba3756b) và soát xong
async function goiOfConv(conv, msgs) {
  // 28/12: câu mẫu khai thác/hỏi còn-hết do máy gửi (zalo_out, không có dấu bot:) bị tính là anh nhắn → chốt nhầm xưng "anh"
  const MAU = /^(cho em hỏi căn|em chào|chào (anh|chị|a|c)?\s*,? ?em|em thấy (anh|chị|a|c) có đăng)|nếu có cho (e|em) xin thông tin|có cho thuê hay (bán|chuyển nhượng)|còn cho thuê (không|k)|(căn .{0,60}|mấy căn này) còn (không|k|ko)/i;
  const B = await botTexts(conv), isBot = t => { const k = String(t || "").replace(/\s+/g, " ").trim(); return k.length > 3 && (MAU.test(k) || B.some(b => b.includes(k) || k.includes(b))); };
  const { data: L } = await sb.from("zalo_chat_log").select("dir,body,at,ext").eq("conv", conv).in("dir", ["in", "out"]).order("at", { ascending: false }).limit(80);
  const hist = (L || []).reverse().map(m => ({ dir: m.dir, text: m.body, at: m.at, bot: /^bot:/.test(m.ext || "") }));
  const seen = new Set(hist.map(m => m.dir + "|" + String(m.text).trim())); for (const m of msgs || []) if (!seen.has(m.dir + "|" + String(m.text).trim())) hist.push(m);
  const H = hist.map(m => ({ ...m, bot: m.bot || (m.dir === "out" && isBot(m.text)) }));
  const { data: so } = await sb.from("zalo_chat_log").select("body").eq("conv", conv).eq("ext", "goi").maybeSingle();
  let r = goiSo(H.filter(m => !m.bot), () => false);
  // 31/12: anh tự chốt xưng hô trong 👥 Sổ người ("anh":1) → luôn theo anh, không tự đổi
  // 31/12 19h16: thêm cô/dì/chú/bác/ông/bà/ba/mẹ… lưu dạng "cô/con" (gọi/xưng)
  if (/"anh":1/.test(so?.body || "") && /^\S+ · /.test(so.body)) { const [g0, x0] = so.body.split(" ")[0].split("/"), chuan = !x0 || (g0 === "em" && x0 === "anh") || (["anh", "chị"].includes(g0) && x0 === "em");
    return { ...r, goi: chuan ? g0 : g0 + "/" + x0, xung: x0 || (g0 === "em" ? "anh" : "em"), why: "", mine: H.filter(m => m.dir === "out" && !m.bot && !/^\[/.test(m.text)).map(m => String(m.text).slice(0, 280)), outs: H.filter(m => m.dir === "out" && (!m.at || +new Date(m.at) > Date.now() - 3 * 864e5)).map(m => String(m.text)) }; }
  // sổ đã chốt trước đó: chỉ dùng khi căn cứ lúc chốt đủ mạnh (≥2 dấu hiệu), không thì coi như chưa rõ (28/12: sổ "anh" chỉ dựa 1 câu mẫu máy gửi)
  if (so?.body && /^(chị|anh|em)\b/.test(so.body) && !r.goi) { let n = 2; try { const j = JSON.parse(so.body.replace(/^\S+ · /, "")); n = Object.values(j.A || {}).reduce((a, b) => a + b, 0) + Object.values(j.H || {}).reduce((a, b) => a + b, 0); } catch {}
    if (n >= 2) r = { ...r, goi: so.body.split(" ")[0], why: "" }; }
  if (r.goi && so?.body?.split(" ")[0] !== r.goi) await sb.from("zalo_chat_log").upsert({ conv, dir: "note", ext: "goi", at: new Date().toISOString(), body: r.goi + " · " + JSON.stringify({ A: r.A, H: r.H }) }, { onConflict: "conv,ext" }).then(() => {}, () => {});
  const cut = Date.now() - 3 * 864e5;
  return { ...r, mine: H.filter(m => m.dir === "out" && !m.bot && !/^\[/.test(m.text)).map(m => String(m.text).slice(0, 280)),
    outs: H.filter(m => m.dir === "out" && (!m.at || +new Date(m.at) > cut)).map(m => String(m.text)) };
}
export { goiOfConv, unitsForAI, fitNeed, anhVoice };
// 26/12 12h28 anh: tin hẹn xem / chốt → để CHƯA ĐỌC trên Zalo cho anh tự vào; web chỉ đưa lên Việc chờ anh + báo điện thoại
// 26/12 12h35: "giống anh y như đúc" → lúc soạn đưa kèm các đoạn ANH TỰ TRẢ LỜI trong tình huống giống nhất (mọi hội thoại, bỏ tin máy)
let PAIRS = null, PAIRS_AT = 0;
async function anhPairs() {
  if (PAIRS && Date.now() - PAIRS_AT < 10 * 60e3) return PAIRS;
  const since = new Date(Date.now() - 30 * 864e5).toISOString(), N = t => String(t || "").replace(/\s+/g, " ").trim();
  const [{ data: L }, { data: Z }, { data: WK }] = await Promise.all([
    allRows(() => sb.from("zalo_chat_log").select("conv,dir,body,at,ext").in("dir", ["in", "out"]).gte("at", since).not("conv", "like", "g-%").order("at", { ascending: false }), 4000),
    allRows(() => sb.from("zalo_out").select("body").eq("status", "sent").not("body", "is", null).gte("created_at", since).order("id", { ascending: false }), 1500),
    allRows(() => sb.from("zalo_chat").select("conv").in("who", ["khac", "nha"]).order("conv"), 3000)]);
  const ZB = (Z || []).map(x => N(x.body)).filter(b => b.length > 8), notWork = new Set((WK || []).map(x => x.conv));
  const isBot = r => /^bot:/.test(r.ext || "") || (() => { const k = N(r.body); return k.length > 8 && ZB.some(b => b.includes(k) || k.includes(b.slice(0, 60))); })();
  const DP = await duyetSet().catch(() => new Set());   // 02/01: chỉ học giọng anh từ đoạn Zalo của người đã duyệt
  const by = {}; for (const r of (L || []).reverse()) { if (notWork.has(r.conv) || !r.conv.startsWith("fb:") && !DP.has(r.conv)) continue; (by[r.conv] = by[r.conv] || []).push(r); }
  const out = [];
  for (const [conv, R] of Object.entries(by)) for (let i = 0; i < R.length; i++) {
    if (R[i].dir !== "out" || isBot(R[i]) || /^\[/.test(R[i].body) || (i > 0 && R[i - 1].dir === "out")) continue;
    const ho = []; for (let k = i - 1; k >= 0 && R[k].dir === "in" && ho.length < 3; k--) ho.unshift(N(R[k].body));
    const anh = []; for (let k = i; k < R.length && R[k].dir === "out" && anh.length < 4; k++) if (!isBot(R[k]) && !/^\[/.test(R[k].body)) anh.push(N(R[k].body));
    if (!ho.length || !anh.length) continue;
    const cut = t => t.replace(/(?:\+?84|0)\d[\d .]{7,11}\d/g, "***").slice(0, 160);
    out.push({ conv, ho: ho.map(cut).join(" / "), anh: anh.map(cut).join(" / ") });
  }
  // câu anh SỬA trên Trung tâm (đề xuất 1, 26/12) → ưu tiên cao nhất
  const { data: SU } = await sb.from("ai_memory").select("body").eq("kind", "mau").eq("active", true).or("body.like.Anh sửa câu trợ lý*,body.like.Mẫu câu anh*").order("id", { ascending: false }).limit(250);
  for (const r of SU || []) { const m = String(r.body).match(/HỌ nhắn "(.*?)" → ANH trả lời "(.*?)"/); if (m) out.push({ conv: "sua", ho: m[1], anh: m[2] + (/^Mẫu câu anh/.test(r.body) ? " (mẫu anh dạy: lấy ý, viết ngắn như anh nhắn)" : " (anh tự sửa câu trợ lý)") }); }
  PAIRS = out; PAIRS_AT = Date.now(); return out;
}
function giongNhau(burst, conv, P, k = 8) {
  const g = t => { const w = String(t || "").toLowerCase().normalize("NFC").replace(/[^\p{L}\p{N} ]+/gu, " ").split(/\s+/).filter(Boolean); const S = new Set(w); for (let i = 0; i < w.length - 1; i++) S.add(w[i] + " " + w[i + 1]); return S; };
  const a = g(burst); if (!a.size) return [];
  return P.map(p => { const b = g(p.ho); let n = 0; for (const x of a) if (b.has(x)) n++; return { p, sc: n / Math.sqrt(a.size * b.size + 1) + (p.conv === conv ? 0.15 : 0) + (p.conv === "sua" && n ? 0.25 : 0) }; })
    .filter(x => x.sc > 0.08).sort((x, y) => y.sc - x.sc).slice(0, k).map(x => `(tình huống giống) HỌ: ${x.p.ho} → ANH TỰ TRẢ LỜI: ${x.p.anh}`);
}
export { anhPairs, giongNhau };
async function onHenPeek(c) {
  const conv = String(c.conv || "").slice(0, 200); if (!conv) return {};
  const prev = String(c.prev || "").replace(/\s+/g, " ").slice(0, 200), why = "Xin hẹn xem/chốt (để chưa đọc, anh vào xem): " + prev;
  const { data: row } = await sb.from("zalo_chat").select("why,escalate").eq("conv", conv).maybeSingle();
  if (row?.escalate && row.why === why) return {};
  await sb.from("zalo_chat").upsert({ conv, name: c.name || null, last_in: prev, last_in_at: new Date().toISOString(), escalate: true, why, updated_at: new Date().toISOString() });
  ZCHAT.esc++; ZCHAT.last = { at: Date.now(), esc: true, name: c.name, why }; onChange();
  sb.functions.invoke("ai-hoi", { body: { mode: "ntfy", title: "📅 Hẹn/chốt (Zalo)", body: `${c.name || "?"}: ${prev}`, tags: "calendar" } }).catch(() => {});
  return { ok: 1 };
}
// 27/12 9h14 (Nguyễn Văn Hào Messenger: "Gửi e căn này / E chào bên khách xem" bị hiểu là xin hẹn xem → không ai trả lời):
// xin thông tin/video căn để CHÀO khách là việc trợ lý gửi căn, không phải hẹn xem (trừ khi có giờ/ngày cụ thể)
const XIN_INFO = T => /chào\s*(bên\s*)?khách|gửi\s*(cho\s*)?(e|em|a|anh|chị|c|mình)?\s*(xin\s*)?(căn|thông tin|info|tt|hình|ảnh|video|clip)|xin\s*(thông tin|info|hình|ảnh|video|clip)/i.test(T) && !/\b\d{1,2}\s*h\s*\d{0,2}\b|\bmai\b|hôm nay|chiều nay|sáng nay|tối nay|thứ\s*\d|chủ nhật|cn này/i.test(T);
// Chủ/sales đáp lại tin hỏi giờ xem (zalo_out hen_chu đã gửi trong 36h). Chỉ "ok/được" trơn mới tự báo khách; có giờ khác, bận, hết, cọc… → để anh.
export const HEN_OK = /^\s*(dạ\s*|vâng\s*|ừ\s*|uh\s*)?(ok\w*|oke|okie|được|đc|dc|có|xem được|qua (xem )?(đi|được)|cứ qua|mở cửa (được|cho))[\s,.!]*(nha|nhé|nhe|em|e|anh|a|chị|c|ạ|á|luôn|bạn)?[\s,.!]*$/i;
export const HEN_KO = /không|ko\b|\bk\b|chưa|bận|hết|cọc|bán rồi|thuê rồi|đổi|khác|chiều|sáng|tối|trưa|\d\s*h|giờ nào|mai|mốt|tuần/i;
async function henTraLoi(c, row, T) {
  const since = new Date(Date.now() - 36 * 3600e3).toISOString(), ph = nPhone(row?.phone);
  let q = sb.from("zalo_out").select("id,phone,name,ref").eq("kind", "hoi_lai").eq("status", "sent").eq("ref->>hen_chu", "true").gte("sent_at", since).order("sent_at", { ascending: false }).limit(5);
  const { data: H } = await q; const h = (H || []).find(x => !x.ref?.tra && (ph ? nPhone(x.phone) === ph : String(x.name || "").trim() && String(x.name).trim() === String(c.name || "").trim()));
  if (!h) return null;
  const ok = HEN_OK.test(T) && !HEN_KO.test(T), r = h.ref || {};
  await sb.from("zalo_out").update({ ref: { ...r, tra: T.slice(0, 200), tra_ok: ok } }).eq("id", h.id);
  const base = { conv: String(c.conv), name: c.name || row?.name || null, updated_at: new Date().toISOString() };
  if (!ok) {
    await sb.from("zalo_chat").upsert({ ...base, escalate: true, why: `Xin hẹn xem · người nắm căn ${r.code} trả lời giờ xem cho khách ${r.khach || "?"}: ${T.slice(0, 160)} (anh chốt giờ)` });
    await sb.from("assist_log").insert({ kind: "anh", body: `📅 Căn ${r.code}: người nắm căn trả lời giờ xem cho ${r.khach || "khách"}: «${T.slice(0, 160)}» · khách hỏi: «${String(r.gio || "").slice(0, 120)}» · anh chốt giờ`, ref: { hen: 1, conv: r.conv } }).then(() => {}, () => {});
    ZCHAT.esc++; ZCHAT.last = { at: Date.now(), esc: true, name: c.name, why: "Chủ trả lời giờ xem" }; onChange();
    return { why: "Chủ trả lời giờ xem: để anh chốt" };
  }
  // hẹn được: báo lại khách (tin cố định, không qua AI) + báo anh dẫn đi
  const { data: kc } = r.conv ? await sb.from("zalo_chat").select("phone,name").eq("conv", r.conv).maybeSingle() : { data: null };
  const kph = String(r.conv || "").startsWith("fb:") ? r.conv : nPhone(kc?.phone);
  const txt = `Dạ em hẹn được rồi, căn ${r.code} giờ đó qua xem được nha`;
  if (kph) await sb.from("zalo_out").upsert({ day: vnDay(), kind: "cham", phone: kph, name: kc?.name || r.khach || "", status: "queued", ref: { hen_bao: true, text: txt, code: r.code, conv: r.conv, ...(String(r.conv).startsWith("fb:") ? { fb: true } : {}) } }, { onConflict: "day,kind,phone" });
  await sb.from("zalo_chat").upsert({ ...base, escalate: false, why: `Đã hẹn được căn ${r.code} cho khách ${r.khach || "?"}` });
  const nd = `📅 HẸN ĐƯỢC căn ${r.code} cho ${r.khach || "khách"}: khách hỏi «${String(r.gio || "").slice(0, 120)}», người nắm căn trả lời «${T.slice(0, 80)}»${kph ? " · trợ lý đã báo khách" : " · chưa có số khách, anh báo khách giúp"} · anh dẫn đi`;
  await sb.from("assist_log").insert({ kind: "anh", body: nd, ref: { hen: 1, conv: r.conv } }).then(() => {}, () => {});
  sb.functions.invoke("ai-hoi", { body: { mode: "ntfy", title: "📅 Hẹn được giờ xem", body: nd.slice(2, 300), tags: "calendar" } }).catch(() => {});
  return { send: "Dạ ok, em cảm ơn nha", items: [], ask: "", wait: 3000 };
}
async function onChat(c) {
  ZCHAT.n++;
  const conv = String(c.conv || "").slice(0, 200); if (!conv) return {};
  let msgs = (c.msgs || []).filter(m => m && (m.text || "").trim()).slice(-20);
  if (!msgs.length) return {};
  // 26/12 (Mai Bắc trả lời trích tin mình "Căn BS8.04.08 … giờ nào xem nhà" → bị hiểu là xin hẹn xem): bỏ phần TRÍCH DẪN tin của mình khỏi tin họ
  { const outs = msgs.filter(m => m.dir === "out").map(m => String(m.text).replace(/\s+/g, " ").trim().toLowerCase()).filter(Boolean);
    msgs = msgs.map(m => { if (m.dir !== "in") return m; const L = String(m.text).split("\n"); if (L.length < 2 || !/^(phùng\s*)?minh\s*thu[aậ]n$/i.test(L[0].trim())) return m;
      let k = 1; while (k < L.length - 1 && (outs.some(o => o.includes(L[k].trim().toLowerCase()) && L[k].trim().length > 3) || /xem nhà|còn k|bên (anh|chị|em)/i.test(L[k]) && k === 1)) k++;
      return { ...m, text: L.slice(k).join("\n").trim() || m.text }; }); }
  const { data: row } = await sb.from("zalo_chat").select("*").eq("conv", conv).maybeSingle();
  const lastIn = [...msgs].reverse().find(m => m.dir === "in");
  // ghi lịch sử (chống trùng theo mã tin)
  await sb.from("zalo_chat_log").upsert(msgs.map(m => ({ conv, at: m.at || new Date().toISOString(), dir: m.dir === "out" ? "out" : "in", body: String(m.text).slice(0, 2000), ext: String(m.id || "") || null })), { onConflict: "conv,ext", ignoreDuplicates: true }).then(r => pvXoa(conv, msgs, r?.error)).catch(e => console.warn("ghi tin", e));
  const base = { conv, name: c.name || row?.name || null, last_in: lastIn?.text?.slice(0, 500) || row?.last_in || null, last_in_at: lastIn?.at || row?.last_in_at || null, updated_at: new Date().toISOString() };
  // 18/12: tên hội thoại kiểu nhóm làm việc ("Thuê S1.0304.13", "Nhóm…") → không bao giờ tự trả lời
  // 18/12 8h anh dặn: việc trợ lý không xử lý được thì ĐỂ ANH. Người nhà MTG (nhân viên/sales của anh) → không tự trả lời
  const lastMsg = msgs[msgs.length - 1], waiting = lastMsg.dir === "in" && !XAGIAO.test(String(lastMsg.text || "")) && !TU_DONG.test(String(lastMsg.text || ""));
  const burstT = (() => { const b = []; for (let k = msgs.length - 1; k >= 0 && msgs[k].dir === "in"; k--) b.unshift(msgs[k].text); return b.join(" ").replace(/\s+/g, " "); })();
  // 26/12 22h24 anh: loại "Trắng" = tài khoản không liên quan công việc → trợ lý không trả lời, không nhắn, không đổi tên, không báo anh
  // 01/01/2027 22h52 anh: người đã bỏ mà có tin mới thì đưa về lại để xem tin cũ và làm tiếp (vẫn chưa duyệt AI nên máy không tự trả lời)
  if (!c.group && row?.who === "khac" && lastMsg.dir === "in" && lastIn?.at) { const { data: B } = await sb.from("assist_log").select("ref,at").eq("kind", "bohoi").eq("ref->>conv", conv).order("id", { ascending: false }).limit(1), b = B?.[0];
    if (b?.ref?.ok && new Date(lastIn.at) > new Date(b.at)) { row.who = b.ref.cu || null; await sb.from("zalo_chat").update({ who: row.who }).eq("conv", conv);
      await sb.from("assist_log").insert({ kind: "bohoi", body: "Có tin mới nên tự đưa về: " + (c.name || row.name || conv), done: true, ref: { conv, ok: false, tu: 1 } });
      if (conv.startsWith("fb:")) await sb.from("assist_log").insert({ kind: "fbsales", body: tenFb(row.name || c.name || conv), done: true, ref: { bo: true } }); } }
  if (!c.group && row?.who === "khac") { await sb.from("zalo_chat").upsert({ ...base, escalate: false }); return { why: "Anh gắn Trắng (không liên quan công việc)" }; }
  if (!c.group && /\bMTG\b/i.test(String(c.name || ""))) {   // người nhà MTG: trợ lý không bao giờ tự trả lời/nhắn; họ đang đợi thì lên Việc chờ anh
    const about = waiting && (canAnh(burstT) || /căn|thuê|bán|giá|khách|chủ|\dpn|\bpn\b|studio|\b[a-z]{1,3}\d{0,2}\.\d{2}/i.test(burstT));
    await sb.from("zalo_chat").upsert({ ...base, who: "nha", escalate: !!about, why: about ? `Người nhà MTG đang đợi anh${canAnh(burstT) ? " (" + canAnh(burstT) + ")" : ""}: ${burstT.slice(0, 200)}` : "Người của MTG: để anh trả lời" });
    return { why: "Người MTG, để anh" }; }
  if (!c.group && /^(thuê|bán|nhóm|group|hđ|hợp đồng|bàn giao|cọc)\b/i.test(String(c.name || "").normalize("NFC").trim())) { await sb.from("zalo_chat").upsert({ ...base, status: "stop", why: "Nhóm/hội thoại làm việc: trợ lý không trả lời" }); return { why: "Nhóm, không trả lời" }; }
  // 18/12 13h anh dặn: trợ lý trả lời trong nhóm thuê (có cả chủ + khách) gọi chủ như khách, hứa "liên hệ chủ nhà" → NHÓM KHÔNG BAO GIỜ tự trả lời.
  // Có người nhắc tới anh trong nhóm thì chỉ 🔔 báo anh.
  // 24/12 19h34 anh dặn tự xử lý: chuyện ngoài lề trong nhóm (chúc mừng, tán gẫu) → bỏ qua, không 🔔. Chỉ 🔔 khi nhắc anh về căn/khách/chủ/giá.
  if (c.group) { const about = /căn|thuê|bán|giá|\bpn\b|\dpn|cọc|khách|chủ|hợp đồng|\bhđ\b|phí|xem nhà|bàn giao|sổ|vay|\b[a-z]{1,3}\d{0,2}[.\s]?\d{2}[.\s]?\d{2}/i.test(String(lastIn?.text || ""));
    await sb.from("zalo_chat").upsert({ ...base, escalate: about, why: about ? "Nhóm nhắc anh về căn/khách: để anh trả lời" : "Nhóm nhắc anh chuyện ngoài lề: bỏ qua" }); return { why: about ? "Nhóm: để anh trả lời" : "Nhóm: ngoài lề" }; }
  // Việc không phải của mình (tạm trú, VNeID, giấy tờ khách thuê, công an khu vực…) → bỏ qua, không trả lời, không báo
  if (/t[ạa]m\s*tr[úu]|vneid|c[ưu]\s*tr[úu]|khai b[áa]o|c[ôo]ng an|h[ộo] kh[ẩa]u/i.test(String(lastIn?.text || ""))) { await sb.from("zalo_chat").upsert({ ...base, why: "Việc giấy tờ/tạm trú: không phải việc mình, bỏ qua" }); return { why: "Không phải việc mình" }; }
  if (row?.status === "stop") { await sb.from("zalo_chat").upsert(base); return { why: "Anh đã tắt trả lời người này" }; }
  // 27/12 anh chốt 18h41: chủ/sales trả lời câu hỏi giờ xem (hen_chu) → hẹn được thì báo lại khách ok rồi báo anh dẫn đi; chưa rõ/không được thì để anh.
  if (waiting && !c.group) { const hk = await henTraLoi(c, row, burstT).catch(() => null); if (hk) return hk; }
  const keepHen = /^Xin hẹn xem/.test(row?.why || "") && row?.escalate ? { escalate: true, why: row.why } : null;   // hẹn xem giữ trong Việc chờ anh tới khi anh bấm xong
  if (msgs[msgs.length - 1].dir === "out") { await sb.from("zalo_chat").upsert({ ...base, escalate: false, ...keepHen }); return { why: "Tin cuối là của mình" }; }   // anh đã trả lời → tắt 🔔
  // 25/12 Quản lý tổng soát: sales A A Thanh Van nhờ hẹn xem 2PN 8h CN 27/12 mà web ghi "không có tin cần anh".
  // Tin xin HẸN XEM / dẫn khách đi xem → 🔔 Việc chờ anh + báo ntfy ngay, trợ lý không tự trả lời (hẹn là việc của anh).
  // 28/12: bài rao dài của chủ/sales ("CHỈ CÒN 50 TỶ…", S201.2315) bị hiểu là xin xem → tin ≥400 ký tự không bao giờ là xin hẹn; bài rao chỉ tính khi ngắn (<250) và có giờ/mai/câu hỏi
  { const burst = []; for (let k = msgs.length - 1; k >= 0 && msgs[k].dir === "in"; k--) burst.unshift(msgs[k].text); const T = burst.join(" ");
    if (/hẹn\s*(xem|đi xem|giúp|dùm|giùm|lịch|chủ)|đặt lịch|dẫn khách|đưa khách|khách (đi |qua |muốn |cần )?xem|đi xem|xem nhà|coi nhà|xem căn|qua xem|xem thực tế|sắp xếp (cho )?(xem|khách)/i.test(T) && !XIN_INFO(T) && T.length < 400 && (!isListing(T) || T.length < 250 && /\?|\b\d{1,2}h\d{0,2}\b|\bmai\b|khách (mình|em|e|bên)/i.test(T))) {
      const why = "Xin hẹn xem: " + T.replace(/\s+/g, " ").slice(0, 200);
      const was = row?.escalate && /^Xin hẹn xem/.test(row?.why || "") && row?.why === why;
      // 27/12 19h30 anh chốt: khách xin giờ xem → trợ lý nói "để em hẹn lại rồi báo sớm nhất" → hỏi CHỦ/SALES của căn đó giờ đó xem được không → báo anh dẫn đi.
      let henNote = "";
      if (!was && TU_GUI && !/\bMTG\b/i.test(c.name || "")) {
        const codes = [...new Set(msgs.slice(-30).flatMap(m => String(m.text || "").match(CODE_RE) || []).map(x => x.toUpperCase()))].slice(-3);
        const { data: U } = codes.length ? await sb.from("units").select("id,code,status").in("code", codes) : { data: [] };
        const { data: PV } = (U || []).length ? await sb.from("unit_private").select("unit_id,owner_phone,poster_phone,poster_name").in("unit_id", U.map(u => u.id)) : { data: [] };
        const hoi = [];
        for (const u of (U || []).filter(u => !/het|da_/.test(u.status || ""))) { const pv = (PV || []).find(x => x.unit_id === u.id); const ph = nPhone(pv?.owner_phone) || nPhone(pv?.poster_phone);
          if (!ph || ph === "0933114527" || ph === nPhone(row?.phone)) continue;
          const { error } = await sb.from("zalo_out").upsert({ day: vnDay(), kind: "hoi_lai", phone: ph, name: pv?.poster_name || null, status: "queued",
            ref: { hen_chu: true, code: u.code, gio: T.replace(/\s+/g, " ").slice(0, 200), khach: c.name || "", conv } }, { onConflict: "day,kind,phone", ignoreDuplicates: true });
          if (!error) hoi.push(u.code); }
        henNote = hoi.length ? ` · trợ lý đã hỏi người nắm căn ${hoi.join(", ")} giờ xem` : codes.length ? " · chưa có SĐT người nắm căn, anh hẹn giúp" : " · chưa rõ căn nào";
        await sb.from("zalo_chat").upsert({ ...base, escalate: true, why: why + henNote });
        await sb.from("assist_log").insert({ kind: "anh", body: `📅 ${c.name || "?"} xin xem: «${T.replace(/\s+/g, " ").slice(0, 160)}»${henNote}`, ref: { hen: 1, conv } }).then(() => {}, () => {});
        ZCHAT.esc++; ZCHAT.last = { at: Date.now(), esc: true, name: c.name, why }; onChange();
        sb.functions.invoke("ai-hoi", { body: { mode: "ntfy", title: "📅 Xin hẹn xem (Zalo)", body: `${c.name || "?"}: ${T.replace(/\s+/g, " ").slice(0, 200)}${henNote}`, tags: "calendar" } }).catch(() => {});
        return { send: "Dạ để em hẹn lại chủ nhà rồi em báo lại sớm nhất nha", items: [], ask: "", wait: 5000 }; }
      await sb.from("zalo_chat").upsert({ ...base, escalate: true, why });
      if (!was) { ZCHAT.esc++; ZCHAT.last = { at: Date.now(), esc: true, name: c.name, why }; onChange();
        sb.functions.invoke("ai-hoi", { body: { mode: "ntfy", title: "📅 Xin hẹn xem (Zalo)", body: `${c.name || "?"}: ${T.replace(/\s+/g, " ").slice(0, 220)}`, tags: "calendar" } }).catch(() => {}); }
      return { why: "Xin hẹn xem: để anh" }; } }
  // 18/12 8h44 anh dặn: hội thoại ANH đang tự nói chuyện thì trợ lý KHÔNG chen vào (trước đó trợ lý bịa "khách đang thuê", "chủ vẫn gửi bán")
  { const { data: bl } = await sb.from("zalo_chat_log").select("body").eq("conv", conv).like("ext", "bot:%").gte("at", new Date(Date.now() - 3 * 864e5).toISOString()).limit(40);
    // 27/12 14h: tin khai thác/hỏi lại/chăm do trợ lý tự nhắn (zalo_out) không mang dấu "bot:" → bị coi là ANH nhắn → hội thoại bị gác "anh đang nói chuyện" (Sales Tiên Tiên, Cn S501…)
    if (!ZOB.at || Date.now() - ZOB.at > 120e3) { const { data: zo } = await allRows(() => sb.from("zalo_out").select("body").eq("status", "sent").gte("sent_at", new Date(Date.now() - 3 * 864e5).toISOString()).order("id", { ascending: false }), 1000); ZOB.L = (zo || []).map(x => String(x.body || "").replace(/\s+/g, " ").slice(0, 60)).filter(x => x.length >= 15); ZOB.at = Date.now(); }
    const B = [...(bl || []).map(x => String(x.body || "").replace(/\s+/g, " ")), ...ZOB.L];
    const anhOut = msgs.filter(m => m.dir === "out" && (/^\[/.test(m.text) || !B.some(b => { const T = String(m.text).replace(/\s+/g, " ").trim(); return b.includes(T) || (b.length >= 15 && T.includes(b)); })) && (!m.at || Date.now() - new Date(m.at) < 24 * 3600e3));
    // 26/12 12h (Thanh Van: anh gửi tin thoại 11h27, 4 phút sau trợ lý vẫn chen): anh vừa gửi BẤT CỨ GÌ (chữ, thoại, ảnh, sticker) trong 20 phút → anh đang xử lý, trợ lý không chen
    // 27/12 14h55: tin trên màn hình có giờ sai (Hoang Khai: tin cuối của anh 8h58 mà tính "anh vừa nhắn 3 phút") → giờ anh nhắn lấy theo SỔ tin (zalo_chat_log), bỏ tin trợ lý tự gửi
    const { data: AL } = await sb.from("zalo_chat_log").select("at,ext,body").eq("conv", conv).eq("dir", "out").not("ext", "is", null).gte("at", new Date(Date.now() - 864e5).toISOString()).order("at", { ascending: false }).limit(20);
    const lastAnh = (AL || []).filter(m => !/^bot/.test(m.ext || "") && !B.some(b => { const T = String(m.body || "").replace(/\s+/g, " ").trim(); return b.includes(T) || (b.length >= 15 && T.includes(b)); })).map(m => +new Date(m.at)).filter(t => t <= Date.now() + 60e3)[0];
    // 27/12 18h45: Thanh Van tin cuối của HỌ lúc 13h44 mà 18h41 vẫn bị gác "anh vừa nhắn 4 phút" → tin của họ đã chờ >20 phút thì anh không còn "đang nói chuyện": trợ lý trả lời
    const { data: LI } = await sb.from("zalo_chat_log").select("at,dir").eq("conv", conv).in("dir", ["in", "out"]).order("at", { ascending: false }).limit(1);
    // 27/12 19h30 anh chốt LUẬT CHEN TIN: tin tới mà 3–5 phút anh chưa trả lời → trợ lý vào tiếp (thay "anh vừa nhắn 20 phút thì không chen")
    const inCu = LI?.[0]?.dir === "in" && Date.now() - new Date(LI[0].at) > 4 * 60e3;   // sổ: tin cuối là của họ, anh để quá 4 phút
    if (lastAnh && Date.now() - lastAnh < 20 * 60e3 && !inCu) { await sb.from("zalo_chat").upsert({ ...base, escalate: false, why: "Anh đang nói chuyện (anh vừa nhắn " + Math.round((Date.now() - lastAnh) / 60e3) + " phút trước), trợ lý không chen", ...keepHen }); return { why: "Anh vừa nhắn, không chen" }; }
    // 26/12 10h19 anh: "mấy vấn đề này sao k xử lý mà đợi a" → anh đã nhắn trong hội thoại nhưng CHƯA trả lời tin mới nhất (quá ~2 phút)
    // thì trợ lý xử lý luôn; chỉ để anh khi là giá chốt/cọc/hẹn xem/phí (canAnh). Anh đã trả lời tin cuối thì nhánh trên đã dừng.
    if (anhOut.length && waiting && !canAnh(burstT)) { /* đi tiếp xuống trợ lý trả lời */ }
    else if (anhOut.length && (!inCu || canAnh(burstT))) { await sb.from("zalo_chat").upsert({ ...base, escalate: waiting, why: waiting ? `Đang đợi anh trả lời${canAnh(burstT) ? " (" + canAnh(burstT) + ")" : ""}: ${burstT.slice(0, 200)}` : "Anh đang tự nói chuyện, trợ lý không chen", ...keepHen }); return { why: "Anh đang nói chuyện" }; } }
  // giới hạn: 1 người tối đa 1 tin / 45 giây, cả máy tối đa 40 tin / giờ (Zalo dễ khoá nếu gửi dồn)
  const now = Date.now(); while (HOUR.length && now - HOUR[0] > 3600e3) HOUR.shift();
  if (HOUR.length >= 40) return { why: "Đủ 40 tin trong 1 giờ, chờ chút" };
  if (row?.last_reply_at && now - new Date(row.last_reply_at) < 45e3) return { why: "Vừa trả lời người này" };
  // 25/12 11h anh báo: sales gửi tin CHÀO CĂN (S.O.S down giá, giá bán, phí hh…) mà trợ lý lại gửi căn của mình cho họ → "Ủa anh nhắn lộn hả".
  // Tin chào căn = NGUỒN HÀNG: không gửi căn, không trả lời; đưa vào ☰ 📥 Tin nhóm Zalo để nhập.
  { const burst = []; for (let k = msgs.length - 1; k >= 0 && msgs[k].dir === "in"; k--) burst.unshift(msgs[k].text); const T = burst.join("\n");
    if (isListing(T)) {
      await sb.from("zalo_inbox").upsert({ ext: "dm-" + conv + "-" + (lastIn?.id || Date.now()), grp: "Tin riêng: " + String(c.name || "").slice(0, 60), sender: c.name || "", body: T.slice(0, 4000), at: lastIn?.at || new Date().toISOString(), n_photos: 0 }, { onConflict: "ext", ignoreDuplicates: true }).then(() => {}, () => {});
      await sb.from("zalo_chat").upsert({ ...base, who: row?.who || "sales", escalate: false, why: "Họ CHÀO CĂN (nguồn hàng): không gửi căn, đã đưa vào Tin nhóm Zalo để nhập" });
      return { why: "Tin chào căn: đưa vào nguồn hàng" }; } }
  if (/nhắn (lộn|nhầm)|gửi (lộn|nhầm)|nhầm người|lộn người/i.test(String(lastIn?.text || ""))) { await sb.from("zalo_chat").upsert({ ...base, escalate: true, why: "Họ nói mình nhắn lộn: để anh trả lời" }); return { why: "Nhắn lộn: để anh" }; }
  let known = row ? [row.who && "là " + row.who, row.need && "nhu cầu/căn: " + row.need, row.phone && "SĐT " + row.phone].filter(Boolean).join(", ") : "";
  { const hs = await hoSo(conv).catch(() => null);   // hồ sơ: căn đã gửi + bước tiếp → không gửi lại, không hỏi lại
    if (hs?.sent?.length) known += (known ? ". " : "") + "CĂN MÌNH ĐÃ GỬI/NHẮC với người này (đừng gửi lại trừ khi họ hỏi): " + hs.sent.slice(-12).join(", ");
    if (hs?.status || hs?.note) known += `. Sổ: ${hs.status || ""} ${String(hs.note || "").slice(0, 150)}`;
    // 31/12 anh: hồ sơ anh xác nhận + GHI CHÚ GIAO VIỆC từng người → ưu tiên hơn luật chung (trừ giá, cọc, giảm phí: vẫn để anh)
    const so = hs?.so; if (so) { const t = [so.vai?.length && "ANH XÁC NHẬN là " + so.vai.join(" + "), so.gioi && "giới tính " + so.gioi, so.goi && `gọi họ "${so.goi}", xưng "${so.xung || "em"}"`, so.can && "cần: " + so.can, so.noi && "đã nói: " + so.noi, so.hua && "mình đã hứa: " + so.hua].filter(Boolean).join("; ");
      if (so.goi) known = `XƯNG HÔ ANH CHỐT (đè dòng GỌI HỌ): gọi họ "${so.goi}", mình xưng "${so.xung || "em"}". ` + known;   // để đầu vì known bị cắt 900 ký tự
      if (t) known += ". HỒ SƠ: " + t.slice(0, 600);
      known += ". " + CHAO_TIM;
      if (so.giao) known += `. ANH GIAO VIỆC CHO NGƯỜI NÀY (làm theo, ưu tiên hơn luật chung; riêng giá, cọc, giảm phí vẫn để anh): ${String(so.giao).slice(0, 600)}`; } }
  // 26/12 14h52 anh chốt: NHẬN RA LÀ AI TRƯỚC (tên gợi nhớ Sale/CN/KM/KT → chắc; họ nói rõ → chắc; còn lại đoán + hỏi khéo) rồi làm theo đúng loại
  const allIn = msgs.filter(m => m.dir === "in").map(m => m.text).join("\n");
  const W = c.group ? { who: "", chac: false } : await laAi(conv, c.name, allIn, row?.phone).catch(() => ({ who: "", chac: false }));
  if (!c.group) known = (W.who ? `NGƯỜI NÀY LÀ: ${nhanAi(W)}${W.chac ? " (chắc chắn)" : " (đoán, chưa chắc: " + W.ly_do + ")"}. ` : "CHƯA RÕ người này là khách, chủ hay sales. ") + (LAM[W.who] || LAM[""]) + (known ? " " + known : "");
  // 28/12 (chủ bị hỏi lại giá đã báo): chủ → tách mục ĐÃ BIẾT từ tin họ đã nhắn, cấm hỏi lại; khách đã có nhu cầu → không hỏi để ở hay cho khách; căn lệch → nói thẳng chỗ lệch
  { const isChu = W.who === "chu" || row?.who === "chu" || /^cn\b/i.test(c.name || ""), I = (() => { const k = msgs.map(m => m.dir === "out" && /\b[A-Z]{1,3}\d{1,4}\.\d{2,4}/i.test(String(m.text || ""))).lastIndexOf(true); return msgs.slice(Math.max(0, k)).filter(m => m.dir === "in").map(m => String(m.text || "")).join("\n"); })();   // chỉ tin họ từ lần mình hỏi căn gần nhất (chủ nhiều căn)
    if (isChu && !c.group) { const B = [];
      const thue = I.match(/(cho thuê|thuê)[^\n]{0,25}?(\d+[,.]?\d*\s*(tr|triệu)(\s*\d{1,3})?)/i); if (thue) B.push("giá thuê " + thue[2]);
      const ban = I.match(/(bán|giá)[^\n]{0,25}?(\d+[,.]?\d*\s*(tỷ|ty|tỉ)(\s*\d{1,3})?)/i); if (ban) B.push("giá bán " + ban[2]);
      if (/thu (nét|net)|giá net/i.test(I)) B.push("chủ thu NET"); if (/(không|ko|k|chưa)\s+(bao|gồm)\s+(thuế|phí)/i.test(I)) B.push("CHƯA bao thuế phí"); else if (/bao (thuế|phí)|đã gồm (thuế|phí)/i.test(I)) B.push("đã bao thuế phí");
      if (/(chưa|không|ko|k)\s+(có\s+)?sổ|hđmb|hợp đồng mua bán/i.test(I)) B.push("chưa có sổ"); else if (/có sổ|đã có sổ|sổ hồng/i.test(I)) B.push("đã có sổ");
      if (/(không|ko|k) vay|chưa vay|vay (ngân hàng|nh)|dư nợ/i.test(I)) B.push("đã nói về vay");
      if (/full|đầy đủ nội thất|nội thất (cơ bản|đầy đủ)|nhà (trống|chống)|^\s*(trống|chống)\b|bếp rèm/im.test(I)) B.push("đã nói nội thất");
      if (B.length) known = (known ? known + ". " : "") + "CHỦ ĐÃ BÁO (đọc kỹ tin họ, KHÔNG hỏi lại các mục này): " + B.join(", ") + ". Chỉ hỏi mục còn thiếu; đủ rồi thì cô đọng lại, cảm ơn và dừng"; }
    if ((W.who === "khach" || row?.who === "khach") && row?.need) known = (known ? known + ". " : "") + "ĐÃ BIẾT là KHÁCH, nhu cầu: " + String(row.need).slice(0, 150) + " → KHÔNG hỏi tìm để ở hay tìm cho khách. Căn nào lệch yêu cầu (giá cao hơn, thiếu nội thất, khác khu) thì NÓI THẲNG chỗ lệch, không tự khen là hợp lý"; }
  // 28/12 : MÌNH là bên đi hỏi căn của họ → họ là chủ/sales có căn, câu "tìm để ở hay tìm cho khách" luôn sai
  { const iL = msgs.map(m => m.dir).lastIndexOf("out"), po = iL >= 0 ? String(msgs[iL].text || "") : "";
    if (!c.group && row?.who !== "khach" && /cho (em|e) hỏi căn|xin (mã căn|thông tin căn|giá chốt)|có cho thuê hay|còn( nữa)? (không|khong|hông|ko|k)(?=\s|[,.!?]|$)|còn (cho thuê|bán)[^.!?\n]{0,40}\s(không|khong|hông|ko|k)(?=\s|[,.!?]|$)/i.test(po)) {
      known = (known ? known + ". " : "") + "MÌNH LÀ BÊN ĐI HỎI CĂN CỦA HỌ (tin mình vừa nhắn: «" + po.slice(0, 200) + "»): họ là chủ hoặc sales đang có căn. TUYỆT ĐỐI KHÔNG hỏi họ tìm để ở hay tìm cho khách, không gửi căn cho họ";
      if (/căn nào|căn gì|căn đâu|mã (căn )?nào/i.test(burstT)) {
        const ma = (po.match(/\b[A-Z]{1,3}\d{1,4}\.\d{2,4}(\.\d{2,4})*\b/i) || [])[0];
        const { data: fp } = ma ? { data: [] } : await sb.from("fb_posts").select("body,need").in("kind", ["chu_dang", "sales_dang"]).ilike("author", String(c.name || "").replace(/[%_]/g, "")).order("updated_at", { ascending: false }).limit(2);
        if (ma) known += ". Họ hỏi lại căn nào: là căn " + ma + " mình đã ghi trong tin → nhắc lại đúng mã đó";
        else if (fp?.length === 1) known += ". Họ hỏi lại căn nào: là căn trong bài họ đăng: «" + String(fp[0].need || fp[0].body || "").slice(0, 250) + "» → nói đúng căn đó (không nêu mã căn thật nếu bài không ghi)";
        else { await sb.from("zalo_chat").update({ escalate: true, why: "Để anh: họ hỏi lại mình hỏi căn nào, không tìm thấy bài gốc: " + String(burstT).slice(0, 120) }).eq("conv", conv); return { why: "Họ hỏi căn nào: để anh" }; } } } }
  if (c.retry) known = `LẦN TRƯỚC EM VIẾT SAI (${c.retry}). Đọc lại toàn bộ hội thoại, viết lại đúng như anh Thuận sẽ nhắn (đúng xưng hô dòng GỌI HỌ, không lặp câu cũ, không hứa suông: làm luôn hoặc chọn de_anh). ` + known;
  // 26/12 16h06 anh hỏi "để a làm là sao" (Mogivi xin ảnh/toà/WC/cọc + hẹn xem, 3 tin không ai trả lời): tin có phần việc của anh
  // (hẹn xem, giá, cọc, phí) → trợ lý VẪN trả lời phần THÔNG TIN, còn giờ xem / giá / chốt để anh (Việc của anh)
  const HEN = !c.group && waiting && canAnh(burstT) ? canAnh(burstT) : "";
  if (HEN) known = `TIN NÀY CÓ PHẦN VIỆC CỦA ANH THUẬN (${HEN}): anh tự lo giờ xem, giá/bớt giá, cọc chốt, phí. Em KHÔNG trả lời giờ xem, KHÔNG nhận hẹn, KHÔNG hứa/bớt giá, không escalate vì phần đó. Em CHỈ trả lời phần THÔNG TIN họ hỏi (còn căn, ảnh căn, toà, mấy WC, nội thất, hướng, cọc mấy tháng theo dữ liệu căn): họ xin ảnh/thông tin căn cụ thể thì viec = gui_can đúng căn đó; hỏi thông tin thì tra_loi. Hẹn đã qua giờ thì đừng nói như hẹn còn đó. Cuối tin 1 câu ngắn: giờ xem với giá e hỏi chủ rồi báo lại. Họ KHÔNG hỏi thông tin gì (chỉ hẹn/giá) thì viec = de_anh. ` + known;
  if (c.group) known = "ĐÂY LÀ NHÓM ZALO, có người NHẮC TỚI anh Thuận: chỉ trả lời đúng câu nhắc tới anh, 1–2 câu, không gửi căn nếu họ không hỏi căn. " + known;
  // 18/12: hôm trước em đã nhắn hỏi còn/hết người này → cho trợ lý biết danh sách căn để ghi kết quả họ trả lời
  const { data: asked } = await sb.from("zalo_out").select("ref").eq("conv", conv).eq("kind", "hoi_lai").eq("status", "sent").gte("sent_at", new Date(now - 4 * 864e5).toISOString());
  const AU = (asked || []).flatMap(r => r.ref?.u || []);
  if (AU.length) known += (known ? ". " : "") + "EM ĐÃ HỎI CÒN/HẾT các căn (id|mã|loại|giá|còn thiếu): " + AU.map(u => [u.id, u.ma, u.loai, u.gia, u.thieu || ""].join("|")).join("; ");
  let ai, G = null;
  try {
    G = await goiOfConv(conv, msgs);
    // 31/12: xưng hô cô/chú/bác… (anh chốt trong Sổ người) chưa có bộ soát + ai-hoi chưa deploy → KHOÁ: không tự gửi, để anh
    if (G?.goi && !["anh", "chị", "em"].includes(G.goi) && !GOI_DU_OK) { const li = msgs.filter(m => m.dir === "in").slice(-1)[0];
      if (li) await sb.from("zalo_chat").upsert({ conv, name: c.name || null, last_in: String(li.text || "").slice(0, 500), escalate: true, why: `Xưng hô "${G.goi}/${G.xung || ""}": AI chưa được nhắn, anh trả lời`, updated_at: new Date().toISOString() }, { onConflict: "conv" }).then(() => {}, () => {});
      return { why: "Xưng hô " + G.goi + ": chờ bản AI mới, để anh" }; }
    // 28/12: mình vừa hỏi chủ còn cho thuê/bán không, chủ đáp ngắn "bán rồi / chưa / đang thuê / hết rồi" → chỉ cảm ơn ngắn, KHÔNG hỏi nhu cầu, không nhận chạy căn
    // (chủ đáp "Chưa" bị nhắn "để em chạy cho thuê"; chủ báo đã bán bị hỏi "tìm để ở hay cho khách")
    if (!c.group && waiting && !c.retry) { const T = String(burstT || "").trim(), iL = msgs.map(m => m.dir).lastIndexOf("out"), po = iL >= 0 ? String(msgs[iL].text || "") : "";
      if (!AU.length && T.length <= 80 && !/\?/.test(T) && !/\d|còn|trống|tháng|trả nhà|muốn|khác(?!h)|nhưng|gửi|(^|\s)(mà|có khách không)(\s|$)/i.test(T) && /cho thuê|bán|chuyển nhượng|\bcòn\b/i.test(po) && /bán (rồi|lâu|xong)|đã (bán|cho thuê)|(cho thuê|thuê) (rồi|xong)|khách đang thuê|đang (có khách )?thuê|hết rồi|(không|ko|k|hông) (bán|cho thuê) (nữa|đâu)|đang ở\b|ở rồi/i.test(T)) {
        await sb.from("zalo_chat").update({ why: "Chủ báo: " + T.slice(0, 120) }).eq("conv", conv);
        return { send: G?.goi === "em" ? "Ok e, cảm ơn e nha" : "Dạ ok, em cảm ơn nha", items: [], ask: "", wait: 5000 }; }
      // "Chưa" phải đọc theo câu mình vừa hỏi: hỏi "tìm được khách chưa" → căn CÒN, để não khai thác tiếp; hỏi kiểu khác (còn cho thuê/bán không…) → không rõ nghĩa → Việc chờ anh
      if (T.length <= 30 && /^chưa\b/i.test(T) && !/(được|có) khách chưa|tìm được (khách|người)/i.test(po)) {
        await sb.from("zalo_chat").update({ escalate: true, why: "Để anh: chủ đáp \"" + T.slice(0, 40) + "\" cho câu \"" + po.slice(0, 80) + "\" (chưa rõ còn hay không)" }).eq("conv", conv);
        return { why: "Chủ đáp \"chưa\": để anh" }; } }
    const fit = c.group ? { units: await unitsForAI(), note: "" } : fitNeed(await unitsForAI(), burstT + " " + (row?.need || ""));
    let known2 = fit.note ? (known ? known + ". " : "") + fit.note : known;
    // 28/12 (trả lời bù tới 4 ngày): tin cuối của họ đã quá 1 ngày → nhắc não trả lời tự nhiên kiểu nối lại chuyện, không như vừa nhận tin
    { const li = msgs.filter(m => m.dir === "in").slice(-1)[0], h = li?.at ? (Date.now() - new Date(li.at).getTime()) / 3600e3 : 0;
      if (h >= 24) known2 = (known2 ? known2 + ". " : "") + `Tin cuối của họ đã cách đây khoảng ${Math.round(h / 24)} ngày, mình chưa trả lời: nối lại chuyện cho tự nhiên (vd 1 câu ngắn xin lỗi giờ mới trả lời), đừng trả lời như vừa nhận tin, và đừng hứa việc đã quá hạn; xưng hô đúng như dòng gọi họ`; }
    const { data, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "reply", name: c.name, msgs: cheMsgs(msgs), known: known2, units: capU(fit.units, 40, msgs.slice(-20).map(m => m.text).join(" ")).map(({ p, dl, ...u }) => u), goi: G.goi, xung: G.xung, goi_so: 1, giong: [...giongNhau(burstT, conv, await anhPairs().catch(() => [])), ...G.mine.slice(-12), ...(await anhVoice().catch(() => []))] } });
    if (error || data?.error) throw new Error(data?.error || error.message);
    ai = data;
  } catch (e) { await sb.from("zalo_chat").upsert({ ...base, why: "Trợ lý lỗi: " + String(e.message || e).slice(0, 150) }); return { why: "Trợ lý lỗi" }; }
  let reply = String(ai.reply || "").trim().slice(0, 1800);
  // 27/12 15h29 anh: link trang web nguồn hàng mỗi tài khoản CHỈ gửi 1 lần (Zalo + Messenger). Đã từng gửi thì bỏ câu có link.
  if (/can-ho-grand-park/.test(reply)) { const { data: dl } = await sb.from("zalo_chat_log").select("id").eq("conv", conv).in("dir", ["out", "fail"]).ilike("body", "%can-ho-grand-park%").not("body", "like", "Chưa gửi được%").limit(1);
    if ((dl || []).length) reply = boLinkWeb(reply); }
  const upd = { ...base, who: (W.chac ? W.who : ai.who || W.who || row?.who) || null, need: String(ai.need || "").slice(0, 400) || row?.need || null, phone: String(ai.phone || "").replace(/\D/g, "").slice(0, 12) || row?.phone || null,
    escalate: !!ai.escalate || !!row?.escalate, why: ai.escalate ? String(ai.ly_do || "Cần anh xem").slice(0, 300) : row?.why || null };
  await sb.from("zalo_chat").upsert(upd);
  if (!c.group) await sauNhanDien(conv, c, W, upd, ai).catch(e => console.warn("nhan-dien", e));
  // ghi kết quả còn/hết họ trả lời (chỉ căn em đã hỏi họ)
  if (AU.length && Array.isArray(ai.check)) for (const k of ai.check) {
    if (!AU.some(u => u.id === k?.id) || !["con", "het", "ban", "thue"].includes(k?.kq)) continue;
    const { error } = await sb.rpc("check_result", { p_id: k.id, p_result: k.kq, p_note: "Trợ lý Zalo: " + String(lastIn?.text || "").slice(0, 200) });
    if (!error) ZOUT.checked++;
    // họ báo thêm mục còn thiếu → điền vào căn (chỉ chỗ trống) + tự học sổ mặt bằng
    const b = k.bo_sung || {}; if (k.kq !== "con" || !Object.values(b).some(Boolean)) continue;
    const { data: u } = await sb.from("units").select("id,code,type,area,dir,view,furnish,details,deal").eq("id", k.id).maybeSingle(); if (!u) continue;
    const patch = {}; if (!u.dir && dirOf(b.huong)) patch.dir = dirOf(b.huong); if (!u.view && b.view) patch.view = String(b.view).slice(0, 60); if (!u.furnish && b.noi_that) patch.furnish = String(b.noi_that).slice(0, 60);
    if (!u.details && (b.phap_ly || b.coc)) { const d = khaiPub(u.deal, { phaply: b.phap_ly, coc: b.coc, phi: FEE_DEFAULT[u.deal] }); if (d) patch.details = d; }
    if (Object.keys(patch).length) { await sb.from("units").update(patch).eq("id", k.id).then(() => {}, () => {}); learn({ ...u, ...patch }, "tro_ly_hoi"); }
  }
  if (ai.escalate) { ZCHAT.esc++; ZCHAT.last = { at: Date.now(), esc: true, name: c.name, why: upd.why }; onChange(); }
  // khách / chủ có SĐT → vào sổ Khách & chủ (không lưu SĐT sales, anh dặn 2/12)
  if (upd.phone && /^0\d{9}$/.test(upd.phone) && ["khach", "chu"].includes(upd.who)) {
    try { const { data: lid } = await sb.rpc("lead_log", { p: { phone: upd.phone, name: c.name, who: upd.who, dept: c.fb ? "facebook" : "zalo", channel: c.fb ? "messenger" : "zalo", source: c.fb ? "Messenger (trợ lý trực tin)" : "Zalo (trợ lý trực tin)", need: upd.need || "",
      call_me: !!ai.escalate, msgs: msgs.slice(-6).map(m => ({ dir: m.dir === "out" ? "out" : "in", body: String(m.text).slice(0, 2000), at: m.at, ext: "z:" + (m.id || "") })) } });
      if (lid) await sb.from("zalo_chat").update({ lead_id: lid }).eq("conv", conv); } catch {}
  }
  const items = unitItems(ai.ids, ai.mo_ta); let ask2 = items.length ? String(ai.hoi || "").trim().slice(0, 400) : "";
  // 28/12 (chủ chờ 26 phút vì bị chặn 2 lần "chưa rõ anh/chị"): chưa rõ xưng hô thì bỏ đại từ như tin chủ động, không chặn
  if (G && !G.goi && saiGoi([reply, ask2].join("\n"), "")) { reply = boDaiTu(reply); ask2 = boDaiTu(ask2); }
  // 27/12 23h (anh chốt 19h24 + 18h55): KHÁCH TRẢ GIÁ → 1 câu cố định rồi để anh; KHÁCH/CHỦ HẾT NHU CẦU → 1 câu chào rồi thôi chăm.
  // Làm ngay trên web, không chờ ai-hoi (ai-hoi đang ép trả lời rỗng cho 2 việc này). Hẹn xem đã có câu cố định ở trên.
  { const kq = tuXuLy({ waiting, group: c.group, name: c.name, who: upd.who, ww: W.who, goi: G.goi, reply, items: items.length, T: burstT });
    if (kq && !trung(kq.send, G.outs)) {
      if (kq.k === "gia") {
        await sb.from("zalo_chat").update({ escalate: true, why: `Khách trả giá (trợ lý đã hỏi nếu làm được giá thì có chốt không, giá anh lo): ${burstT.slice(0, 180)}` }).eq("conv", conv);
        await sb.from("assist_log").insert({ kind: "anh", body: `💰 ${c.name || "?"} trả giá: «${burstT.slice(0, 160)}» · trợ lý đã hỏi có chốt không, anh làm giá với chủ` }).then(() => {}, () => {});
        ZCHAT.esc++; ZCHAT.last = { at: Date.now(), esc: true, name: c.name, why: "Khách trả giá" }; onChange();
      } else {
        await sb.from("zalo_chat").update({ escalate: false, why: "Hết nhu cầu: đã chào, thôi chăm" }).eq("conv", conv);
        const ph = /^0\d{9}$/.test(upd.phone || "") ? upd.phone : "";
        if (ph) { await sb.from("leads").update({ status: "khong_nhu_cau", next_step: "Hết nhu cầu (" + burstT.slice(0, 80) + ")" }).eq("phone", ph).then(() => {}, () => {});
          await sb.from("zalo_out").update({ status: "skip", err: "Hết nhu cầu" }).eq("phone", ph).eq("status", "queued").eq("kind", "cham").then(() => {}, () => {}); }
      }
      return { send: kq.send, items: [], ask: "", wait: 4000 }; } }
  // 26/12 BƯỚC 1 "anh sẽ làm gì": im → không nhắn; để anh → Việc chờ anh; gửi căn mà không có căn → để anh
  if (ai.viec === "im") return { why: "Trợ lý: không cần trả lời" };
  // gửi căn CHỈ khi họ đang hỏi/tìm căn; đang làm việc với 1 căn cụ thể (pass, chìa khoá, chủ, đi xem) hoặc khách nói chưa gấp → không chào căn
  if (ai.viec === "gui_can" && !HEN && (!/(tìm|tim|cần|can|kiếm|kiem|có căn|co can|còn căn|con can|có k|co k|có không|\?|thuê|thue|mua|giá tầm|tầm giá|ngân sách)/i.test(burstT) || /chưa (cần|gấp)|chua (can|gap)|pass|chìa|chia khoa|đi xem|lên xem|gọi.{0,6}chủ|goi.{0,6}chu/i.test(burstT))) ai.viec = "de_anh";
  // 26/12 anh chốt: KHÁCH cần mà giỏ không có căn hợp → không bỏ cho anh: nói thật chưa có căn đúng, đang tìm thêm (FB săn chính chủ theo nhu cầu này), có là gửi liền
  if (ai.viec === "gui_can" && !items.length && upd.who === "khach" && !c.retry && !c.khongCan) {
    await choCan(conv, c.name, upd.need || burstT).catch(() => {});
    return onChat({ ...c, khongCan: 1, retry: "GIỎ KHÔNG CÓ CĂN HỢP nhu cầu này: KHÔNG gửi căn (viec = tra_loi). Nói thật ngắn gọn là hiện chưa có căn đúng ý, bên e đang tìm thêm, có căn hợp là gửi liền; nếu nhu cầu còn thiếu ý gì (khu, giá, nội thất, ngày vào) thì hỏi thêm 1 ý" }); }
  if (ai.viec === "de_anh" || (ai.viec === "gui_can" && !items.length)) { if (waiting) await sb.from("zalo_chat").update({ escalate: true, why: ai.ly_do || ai.need ? `Để anh: ${String(ai.ly_do || ai.need).slice(0, 200)}` : `Để anh: AI chưa chắc: ${String(burstT).slice(0, 180)}` }).eq("conv", conv); return { why: "Để anh" }; }
  // 18/12 8h anh dặn: việc trợ lý không xử lý được (hẹn xem, trả giá, cọc, phí…) thì KHÔNG trả lời, để anh — chỉ báo 🔔
  if (HEN && (reply || items.length)) { await sb.from("zalo_chat").update({ escalate: true, why: `Xin hẹn xem · ${HEN} (trợ lý đã trả lời phần thông tin, giờ xem/giá anh lo): ${burstT.slice(0, 180)}` }).eq("conv", conv); }
  else if (ai.escalate) return { why: "Cần anh: " + String(ai.ly_do || "").slice(0, 80) };
  if (ai.lienquan && (reply || items.length) && !(+ai.tu_tin >= 0.8)) { await sb.from("zalo_chat").update({ escalate: true, why: "Trợ lý chưa chắc (" + Math.round((+ai.tu_tin || 0) * 100) + "%), để anh trả lời: " + String(ai.ly_do || ai.need || "").slice(0, 150) }).eq("conv", conv); return { why: "Chưa chắc, để anh" }; }
  if (!ai.lienquan || (!reply && !items.length)) {
    if (waiting && (ai.lienquan || canAnh(burstT))) { await sb.from("zalo_chat").update({ escalate: true, why: `Đang đợi anh${canAnh(burstT) ? " (" + canAnh(burstT) + ")" : ""}: ${burstT.slice(0, 200)}` }).eq("conv", conv); return { why: "Đang đợi anh" }; }
    return { why: ai.lienquan ? "Không cần trả lời" : "Không liên quan căn hộ" }; }
  // tin họ hỏi giá chốt/cọc/phí/hẹn mà AI định tự trả lời → để anh
  if (waiting && canAnh(burstT) && !ai.escalate && !HEN) { await sb.from("zalo_chat").update({ escalate: true, why: `${canAnh(burstT)}: ${burstT.slice(0, 200)}` }).eq("conv", conv); return { why: "Việc của anh: " + canAnh(burstT) }; }
  // 24/12 ANH CHỌN (thẻ quyết định): người quen tự gửi, NGƯỜI LẠ soạn sẵn chờ anh bấm Gửi.
  // Người quen = hội thoại có tin mình gửi, hoặc có tin cũ hơn 1 ngày, hoặc đã có trong sổ Khách & chủ.
  // 25/12 21h51 anh: Messenger (kể cả Tin nhắn chờ = người lạ) phải được trả lời, không chỉ soạn nháp
  // 26/12 9h52 + 10h19 ANH ĐỔI: tin liên quan căn hộ/BĐS Vinhomes thì trợ lý XỬ LÝ LIỀN, kể cả người lạ ("sao k xử lý mà đợi a") → bỏ soạn nháp chờ duyệt
  if (false && !c.fb && await isStranger(conv, msgs, upd.phone)) {
    await sb.from("zalo_chat").update({ draft: { send: reply, items, ask: ask2, status: "draft" }, draft_at: new Date().toISOString(), escalate: true,
      why: "Người lạ: trợ lý đã soạn sẵn, anh bấm Gửi" }).eq("conv", conv);
    ZCHAT.esc++; ZCHAT.last = { at: Date.now(), esc: true, name: c.name, why: "Người lạ: chờ anh duyệt" }; onChange();
    return { why: "Người lạ: soạn sẵn, chờ anh duyệt" };
  }
  // 26/12 12h CHỐT CHẶN XƯNG HÔ / TRÙNG / CHỈ HỨA — sai thì không gửi, để anh (kèm nháp để anh 1 chạm gửi)
  { const all = [reply, ask2, ...items.map(x => x.text)].filter(Boolean).join("\n");
    const bad = saiGoi(all, G.goi) || trung(reply, G.outs) || chiHua(reply, items.length);
    if (bad && !c.retry) return onChat({ ...c, retry: bad });   // 26/12 12h19: bị chặn thì SOẠN LẠI 1 lần (nói rõ lỗi), không để khách chờ im
    // 27/12 22h50 anh: "2 người này sales nên k cần" → SALES không hỏi căn cụ thể thì bỏ, không soạn nháp đưa vào Việc chờ anh
    if (bad && upd.who === "sales" && !String(burstT).match(CODE_RE)) { await sb.from("zalo_chat").update({ draft: null, escalate: false, why: "Sales: không cần trả lời" }).eq("conv", conv); return { why: "Sales: bỏ, không soạn" }; }
    if (bad) { await sb.from("zalo_chat").update({ draft: { send: reply, items, ask: ask2, status: "draft" }, draft_at: new Date().toISOString(), escalate: true,
        why: `Trợ lý không gửi (${bad}). Họ cần: ${String(ai.need || burstT).slice(0, 160)}` }).eq("conv", conv);
      ZCHAT.esc++; ZCHAT.last = { at: Date.now(), esc: true, name: c.name, why: bad }; onChange();
      await sb.from("assist_log").insert({ kind: "chan", body: `Zalo ${c.name}: ${bad} · «${reply.slice(0, 120)}»` }).then(() => {}, () => {});
      return { why: "Chặn: " + bad }; } }
  // 26/12 12h30: bộ thử 16 hội thoại thật — xưng hô đã đúng nhờ chốt chặn, nhưng NỘI DUNG chưa giống anh (gửi căn khi anh đang hẹn xem, chen chuyện riêng…)
  // → TẠM chỉ soạn sẵn (anh 1 chạm Gửi ở Việc chờ anh), KHÔNG tự gửi tin trả lời cho tới khi bộ thử đạt. Bật lại: TU_GUI = true.
  if (!TU_GUI) { await sb.from("zalo_chat").update({ draft: { send: reply, items, ask: ask2, status: "draft" }, draft_at: new Date().toISOString(), escalate: true,
      why: `Trợ lý soạn sẵn, anh xem rồi bấm Gửi. Họ cần: ${String(ai.need || burstT).slice(0, 160)}` }).eq("conv", conv);
    ZCHAT.esc++; ZCHAT.last = { at: Date.now(), esc: true, name: c.name, why: "Soạn sẵn chờ anh" }; onChange(); return { why: "Soạn sẵn, chờ anh bấm Gửi" }; }
  HOUR.push(now);
  return { send: reply, items, ask: ask2, wait: 6000 + Math.round(Math.random() * 14000) };
}
// 18/12 7h anh dặn "đào tạo AI": tin tới mà ANH tự trả lời trong 7–10 phút chờ → lưu cặp (họ hỏi → anh trả lời) làm BÀI MẪU, trợ lý đọc mỗi lần trả lời
// 27/12 anh: "anh nhắn rồi mà bên web chưa hiện". Trước đây tin chỉ lên web khi tiện ích MỞ hội thoại (chờ 2 phút + máy rảnh),
// tin anh tự nhắn từ điện thoại thì có khi không bao giờ lên. Giờ tiện ích thấy dòng xem trước đổi là báo ngay → ghi dòng tạm ext "pv:",
// khi tiện ích mở hội thoại đọc đủ tin thì xoá dòng tạm (pvXoa).
async function onPeek(c) {
  const conv = String(c.conv || "").slice(0, 200), p = String(c.prev || "").normalize("NFC").replace(/\s+/g, " ").trim().replace(/^(\d+\s*(giây|phút|giờ|ngày|tuần)|vài giây|vừa xong|hôm qua)\s+/i, ""); if (!/^(u-|fb:)/.test(conv) || !p) return {};   // 28/12: mốc giờ đầu dòng xem trước đổi mỗi phút → ghi trùng, "Bạn:" bị tính là tin của họ
  const out = /^(Bạn\s*:|Bạn đã (gửi|gọi)|You:|You sent)/i.test(p), body = p.replace(/^(Bạn|You)\s*:\s*/i, "").trim(); if (!body) return {};   // 31/12: "Bạn đã gửi…/gọi…" là tin mình
  const n = s => String(s || "").replace(/\s+/g, " ").trim().toLowerCase().replace(/…$/, ""), k = n(body).slice(0, 60);
  const same = b => { const x = n(b); return x.length > 2 && (x.startsWith(k) || k.startsWith(x.slice(0, 60))); };
  // 31/12 phiên máy: Messenger ghi giờ thật (có khi 1 ngày trước) → lọc 12h không thấy dòng vừa ghi → ghi trùng. fb: so 10 dòng mới nhất theo id
  const { data: L } = conv.startsWith("fb:") ? await sb.from("zalo_chat_log").select("body").eq("conv", conv).in("dir", ["in", "out"]).order("id", { ascending: false }).limit(10)
    : await sb.from("zalo_chat_log").select("body,dir,at").eq("conv", conv).in("dir", ["in", "out"]).order("at", { ascending: false }).limit(3);
  if (conv.startsWith("fb:")) { if (((+c.phut || 0) < 720 ? (L || []).slice(0, 1) : (L || [])).some(r => same(r.body))) return {}; }
  else {   // 01/01 soát 2 lần: Zalo không gửi giờ → cuộc cũ mới hiện trong danh sách bị ghi thành tin "vừa nhắn". Dòng mới nhất cùng chiều + cùng nội dung: bỏ qua, không giới hạn giờ; dòng 2–3: chỉ khi trong 12h.
    // "Cùng nội dung": bằng nhau; chỉ so phần đầu khi một bên bị cắt "…" (xét trước khi bỏ dấu); bỏ "[cuộc gọi: ]". Không so hai chiều kiểu cũ để khỏi sót "Ok" của khách sau "Ok em mai chị xem"
    const cat = t => /(\.\.\.|…)\s*$/.test(String(t || "").trim()), m = t => String(t || "").replace(/^\[cuộc gọi:\s*|\]$/gi, "").replace(/(\.\.\.|…)\s*$/, "").replace(/\s+/g, " ").trim().toLowerCase();
    const giong = r => { const a = m(body), b = m(r.body); if (!a || !b) return false; return cat(body) ? b.startsWith(a.slice(0, 60)) : cat(r.body) ? a.startsWith(b.slice(0, 60)) : a === b; }, d0 = out ? "out" : "in";
    if ((L || []).some((r, i) => r.dir === d0 && giong(r) && (i === 0 || Date.now() - Date.parse(r.at || 0) < 12 * 3600e3))) return {}; 
    // 01/01 máy soát: "Hình ảnh /-heart <tên>" = tin cũ vừa được thả cảm xúc, không phải tin mới → cắt đuôi, trùng 1 trong 3 dòng mới nhất (chiều nào cũng được) thì bỏ qua
    const tha = body.replace(/\s*\/-(heart|strong|like|ok|haha|sad|angry|cry|kiss)\s+\S.*$/i, "").trim(); if (tha !== body && tha && (L || []).some(r => m(r.body) === m(tha) || (cat(r.body) && m(tha).startsWith(m(r.body).slice(0, 60))))) return {}; }   // tin mới: chỉ so dòng mới nhất (khách nhắn lại "ok em" vẫn báo)   // đã có (tin mới nhất trùng)
  if (out) { const { data: Z } = await sb.from("zalo_out").select("body").not("body", "is", null).gte("created_at", new Date(Date.now() - 864e5).toISOString()).order("id", { ascending: false }).limit(300);
    if ((Z || []).some(z => String(z.body).split(/\n\n+/).some(same))) return {}; }   // tin trợ lý gửi, không phải anh
  const atPv = new Date(Date.now() - (Math.min(+c.phut || 0, 1440)) * 60e3).toISOString();   // Messenger báo "· N phút" → ghi giờ thật
  await sb.from("zalo_chat_log").insert({ conv, dir: out ? "out" : "in", body: body.slice(0, 2000), at: atPv, ext: "pv:" + Date.now() }).then(() => {}, () => {});
  if (conv.startsWith("fb:") && !out && (+c.phut || 0) < 720) await sb.from("zalo_chat").upsert({ conv, ...(c.name ? { name: String(c.name).slice(0, 120) } : {}), last_in: body.slice(0, 500), last_in_at: atPv, escalate: true, why: "Tin Messenger mới (tự nhắn đang tắt): anh xem, trả lời", updated_at: new Date().toISOString() }, { onConflict: "conv" }).then(() => {}, () => {});   // 2.0.117: Messenger chỉ báo dòng xem trước khi công tắc TẮT
  else if (c.name) await sb.from("zalo_chat").upsert({ conv, name: String(c.name).slice(0, 120), updated_at: new Date().toISOString() }, { onConflict: "conv", ignoreDuplicates: true }).then(() => {}, () => {});   // soát lần 3: giữ tên Zalo thật (có dấu) cho Sổ người
  // 01/01 máy soát: 34 cuộc Zalo có tin mới chỉ nằm ở dòng xem trước, zalo_chat đứng ở tin cũ → danh sách, Việc hôm nay xếp sai. Cập nhật giờ tin, KHÔNG bật 🔔
  // Chỉ khi máy ngưng / tự nhắn tắt: lúc bật mà ghi trước last_in ở đây thì bước "Đã xét tin này rồi" tưởng tin mới là tin cũ và bỏ qua
  // 02/01: người chưa duyệt thì máy không mở đoạn chat nữa, dòng xem trước là chỗ duy nhất báo có tin mới → luôn ghi; người mới tinh cũng ghi (bỏ khi Zalo báo tin đã quá 12 tiếng)
  const chuaD = laZ(conv) && !(await duyetSet().catch(() => new Set())).has(conv), gio = String(c.gio || "").normalize("NFC").trim(), cuZ = /ngày|tuần|tháng|hôm qua|^\d{1,2}\/\d{1,2}/i.test(gio) || +(gio.match(/^(\d+)\s*giờ/i) || [])[1] >= 12;
  if (conv.startsWith("u-") && ((DUNG || TAT_ZALO) && (L || []).length || chuaD && !cuZ)) await sb.from("zalo_chat").update(out ? { last_reply: body.slice(0, 1800), last_reply_at: atPv, updated_at: new Date().toISOString() } : { last_in: body.slice(0, 500), last_in_at: atPv, updated_at: new Date().toISOString() }).eq("conv", conv).then(() => {}, () => {});
  return { ok: 1 };
}
// 01/01 soát: dòng xem trước chỉ bị xoá khi tin đọc đủ CÙNG NỘI DUNG đã ghi xong. Ghi lỗi, tin không có giờ, hay không khớp thì giữ dòng xem trước (trước đây xoá hết của cả cuộc)
async function pvXoa(conv, M, loi) {
  const n = s => String(s || "").replace(/^\[cuộc gọi:\s*|\]$/gi, "").replace(/(\.\.\.|…)\s*$/, "").replace(/\s+/g, " ").trim().toLowerCase(), D = (M || []).map(m => ({ d: m.dir === "out" ? "out" : "in", t: n(m.text), at: Date.parse(m.at) })).filter(m => m.t && m.at > 0);
  if (loi) { console.warn("pvXoa: chưa ghi được tin, giữ dòng xem trước", conv, loi.message); return; } if (!D.length) return;
  const { data, error } = await sb.from("zalo_chat_log").select("id,dir,body,at").eq("conv", conv).like("ext", "pv:%").gte("at", new Date(Math.min(...D.map(m => m.at)) - 12e4).toISOString()).limit(200); if (error) { console.warn("pvXoa", conv, error.message); return; }
  const ids = (data || []).filter(r => { const a = n(r.body), cat = /(\.\.\.|…)\s*$/.test(String(r.body || "")), at = Date.parse(r.at); return a && D.some(m => m.d === r.dir && (cat ? a.length > 7 && m.t.startsWith(a) : m.t === a) && (a.length > 15 ? at > m.at - 18e4 : Math.abs(at - m.at) <= 18e4)); }).map(r => r.id);
  if (ids.length) { const { error: e } = await sb.from("zalo_chat_log").delete().in("id", ids).like("ext", "pv:%"); if (e) console.warn("pvXoa", conv, e.message); }
}
// 01/01 máy soát: ghiLog (đường dùng khi tự nhắn tắt / chưa duyệt) KHÔNG xoá dòng pv → 53 dòng trùng ở 7 cuộc. Cố ý không thêm xoá ở đó (ghiLog chỉ có 12 tin cuối, xoá thêm ở đó chưa cần); trang quản lý bỏ trùng lúc vẽ (boPv)
async function onLearn(c) {
  const conv = String(c.conv || ""), msgs = (c.msgs || []).filter(m => m && (m.text || "").trim()); if (!conv || msgs.length < 2) return {};
  if (!conv.startsWith("fb:") && !(await conDuyet(conv).catch(() => false))) return {};   // 02/01: chưa duyệt thì không lưu, không học
  // 27/12: tin anh tự trả lời trước đây không ghi lịch sử → web không hiện. Giờ ghi đủ như onChat
  await sb.from("zalo_chat_log").upsert(msgs.map(m => ({ conv, at: m.at || new Date().toISOString(), dir: m.dir === "out" ? "out" : "in", body: String(m.text).slice(0, 2000), ext: String(m.id || "") || null })), { onConflict: "conv,ext", ignoreDuplicates: true }).then(r => pvXoa(conv, msgs, r?.error)).catch(() => {});
  const { data: bot } = await sb.from("zalo_chat_log").select("body").eq("conv", conv).like("ext", "bot:%").gte("at", new Date(Date.now() - 3 * 864e5).toISOString()).limit(30);
  const B = (bot || []).map(x => String(x.body || "").replace(/\s+/g, " "));
  const isBot = t => { const k = String(t).replace(/\s+/g, " ").trim(); return k.length > 3 && B.some(b => b.includes(k)); };
  let k = msgs.length - 1; const mine = []; while (k >= 0 && msgs[k].dir === "out") { if (!isBot(msgs[k].text) && !/^\[/.test(msgs[k].text)) mine.unshift(msgs[k].text); k--; }
  const cutAt = k + 1;
  const theirs = []; while (k >= 0 && msgs[k].dir === "in" && theirs.length < 3) { theirs.unshift(msgs[k].text); k--; }
  if (!mine.length || !theirs.length) return {};
  // 25/12 23h: trợ lý học cả chat riêng / nhóm bạn bè → nói lung tung. Chỉ học hội thoại riêng về căn hộ với khách/chủ/sales.
  if (c.group || !/căn|thuê|bán|giá|\dpn|\bpn\b|studio|cọc|khách|chủ|xem nhà|nội thất|\b[a-z]{1,3}\d{0,2}\.\d{2}/i.test(theirs.join(" ") + " " + mine.join(" "))) return {};
  { const { data: zc } = await sb.from("zalo_chat").select("who").eq("conv", conv).maybeSingle(); if (zc?.who && !["khach", "chu", "sales"].includes(zc.who)) return {}; }
  const cut = t => String(t).replace(/(?:\+?84|0)\d[\d .]{7,11}\d/g, "***").replace(/\s+/g, " ").slice(0, 300);
  const body = `Mẫu anh Thuận tự trả lời Zalo${c.group ? " (trong nhóm)" : ""}: HỌ nhắn "${theirs.map(cut).join(" / ")}" → ANH trả lời "${mine.map(cut).join(" / ")}". Học giọng + cách xử lý này.`;
  const { data: old } = await sb.from("ai_memory").select("id,body").eq("kind", "mau").like("body", "Mẫu anh Thuận tự trả lời Zalo%").order("id", { ascending: false }).limit(200);
  chamThu(conv, c.name, msgs.slice(0, cutAt), theirs.join(" "), mine.join(" / ")).catch(() => {});   // đề xuất 2: tự chấm
  if ((old || []).some(o => o.body === body)) return {};
  await sb.rpc("ai_mem_add", { p_body: body, p_kind: "mau", p_scope: "admin" });
  const extra = (old || []).slice(59).map(o => o.id); if (extra.length) await sb.from("ai_memory").delete().in("id", extra);   // giữ 60 mẫu mới nhất
  await sb.from("zalo_chat_log").insert({ conv, dir: "note", body: "🧠 Trợ lý học: " + mine.join(" / ").slice(0, 500), ext: "learn:" + Date.now() }).then(() => {}, () => {});
  return { ok: 1 };
}
// 26/12 14h52 anh chốt: luật làm việc theo từng loại (đưa vào known khi soạn trả lời)
// 27/12 19h30 anh chốt (bản 5 vị trí, /quy-trinh-anh-lam-khach.md): luật theo từng loại người — THAY luật cũ, không chồng thêm
const LAM = {
  khach: "KHÁCH (mục tiêu: khách tin và CHỊU ĐI XEM): hỏi căn, hỏi giá, chê giá, hỏi thêm căn là việc của TRỢ LÝ (không de_anh); chỉ de_anh khi cọc/chốt. đọc lại cả câu chuyện trước khi nhắn. Nhu cầu còn chung chung → nhắc lại đúng nhu cầu họ nói rồi gửi THỬ 1 căn giá tốt, đẹp (có thể nhỉnh giá chút) và hỏi \"căn này thấy hợp chưa\"; họ chê thì hỏi thêm 1–2 ý (tài chính, nội thất, ở mấy người, khi nào dọn vào) rồi gửi căn sát ý hơn. Mỗi lần gửi căn NÓI RÕ VÌ SAO HỢP (vì A, B, C) và hỏi khi nào tiện đi xem. Khách xin giờ xem → nói \"để em hẹn lại chủ nhà rồi em báo lại sớm nhất\" (không tự hứa giờ). Khách trả giá → chỉ nói \"để em làm việc với chủ nhà, nếu em làm được giá đó thì mình có chốt không?\" rồi để anh. Khách nói đã thuê/mua được rồi → \"dạ ok, khi nào có nhu cầu nhắn lại em nha\" và thôi. Nói chuyện xong 1 đoạn thì cô đọng lại những gì đã thống nhất.",
  chu: "CHỦ NHÀ (mục tiêu: căn ĐỦ THÔNG TIN, GIÁ RÕ): KHÔNG gửi căn cho chủ. Chủ BÁO GIÁ, báo thông tin căn hay HỎI PHÍ là việc của TRỢ LÝ (viec = tra_loi, hỏi tiếp ý còn thiếu), KHÔNG phải de_anh; chỉ de_anh khi chủ xin GIẢM phí, nói chuyện cọc, hoặc chốt giờ xem. Chủ nói đã bán/đã cho thuê → \"dạ ok, khi nào có căn cần gửi thì nhắn em nha\". Cái gì bài/ảnh đã có thì không hỏi lại. THUÊ: giá, full hay nhà trống, giá chốt. BÁN: giá bán; HỎI RÕ giá này chủ THU NET hay ĐÃ BAO thuế phí; có sổ chưa hay còn HĐMB; còn HĐMB thì giá đã bao 5% ra sổ chưa (chưa bao thì hỏi giá ban đầu mua với chủ đầu tư để tính tiền sổ). Chỉ hỏi ý CHƯA biết, 1–2 ý/tin. Giá chào khách do web tự tính, KHÔNG nói giá chào/phần cộng thêm cho chủ. Mỗi tin 1–2 ý. Chủ đòi giá cao → \"dạ ok, giá này em nhận\" rồi chia sẻ thật giá thị trường loại căn đó, giá thị trường thì ra nhanh, giá này cần thêm thời gian nhưng em vẫn cố chạy. Chủ hỏi phí → thuê ký 1 năm phí 1 tháng, trên 1 năm 1,5 tháng; bán 2%; chủ xin giảm phí thì để anh. Thấy nhiều sales đăng căn chủ giá khác nhau → hỏi chủ đang chốt giá bao nhiêu để chào khách. Chỉ nói đang có khách khi sổ có khách thật. KHÔNG nói có chứng chỉ môi giới. Xong thì cô đọng lại thông tin căn đã thống nhất.",
  sales: "SALES: KHÔNG nhắn chủ động. Họ hỏi căn nào thì trả lời ĐÚNG căn đó (mã, giá, tình trạng, ảnh nếu có); không chào căn khác khi họ không hỏi. Cuối tin thêm 1 câu ngắn: \"Bên e đang có nhiều nguồn hàng, xem thêm ở https://mtgroupq9.com/can-ho-grand-park.html nha (link PHẢI có https://; CHỈ thêm khi trong hội thoại mình CHƯA từng gửi link này — anh dặn mỗi tài khoản chỉ gửi 1 lần)\". Họ gửi căn có ĐỦ mã căn thì ghi nhận căn đó gắn với họ; thiếu mã căn thì bỏ qua. Họ xin hẹn xem căn của mình cho khách họ → \"để em hẹn lại chủ nhà rồi báo lại sớm nhất\".",
  nha: "NGƯỜI NHÀ, BẠN BÈ, MTG: để anh trả lời.",
  "": "Chưa rõ là ai: trả lời đúng câu họ hỏi, và hỏi khéo 1 câu \"mình tìm để ở hay tìm cho khách ạ\" (chỉ hỏi 1 lần, đã hỏi rồi thì thôi). Xưng hô: thường gọi anh/chị theo tài khoản (nữ → chị, nam → anh), ít khi dùng \"bạn\"." };
// sau khi soạn: lưu nhận diện, người chưa rõ → mục "Người mới chờ anh gắn loại", họ nói rõ → tự đổi tên gợi nhớ, chủ khai thác đủ → báo anh 1 bản tóm tắt
async function sauNhanDien(conv, c, W, upd, ai) {
  // 26/12 22h28 anh: chưa biết là ai thì để Trắng (bình thường, không đoán, không đổi tên), anh xem rồi tự gắn. Vẫn trả lời nếu họ nhắn chuyện căn hộ.
  if (W.src === "noi_ro") await luuAi(conv, W, W.src);
  if (!W.chac && !c.fb) {   // người chưa chắc → chờ anh gắn loại (1 dòng / người)
    const { data: ex } = await sb.from("assist_log").select("id").eq("kind", "ganloai").eq("ref->>conv", conv).limit(1);
    if (!ex?.length) await sb.from("assist_log").insert({ kind: "ganloai", body: `${c.name}: chưa rõ, đang để Trắng${W.who ? " (trợ lý đoán " + nhanAi(W) + (W.ly_do ? ": " + W.ly_do : "") + ")" : ""}`, ref: { conv, name: c.name, doan: W.who || "", deal: W.deal || "" }, done: false });
  }
  if (W.chac && W.src !== "ten" && !c.fb) {   // họ nói rõ / anh đã gắn → đổi tên gợi nhớ theo tiền tố
    const moi = tenMoi(c.name, W, upd.need || "");
    if (moi) { const { data: ex } = await sb.from("assist_log").select("id").eq("kind", "doiten").eq("ref->>conv", conv).limit(1);
      if (!ex?.length) await sb.from("assist_log").insert({ kind: "doiten", body: `Đổi tên gợi nhớ: ${c.name} → ${moi}`, ref: { conv, cu: c.name, moi }, done: false }); }
  }
  if (W.who === "chu") {   // chủ đã khai thác đủ → 1 bản tóm tắt báo anh
    // 27/12 19h50 anh: làm trực tiếp với chủ → hỏi net hay bao thuế phí, sổ, 5% → tính tổng giá chào (thiếu khoản nào cộng khoản đó). Chỉ đọc tin CỦA CHỦ.
    try { const ins = (c.msgs || []).filter(m => m.dir === "in").map(m => String(m.text || "")).slice(-15), tx = ins.join("\n");
      const tyOf = t => { const k = t.replace(new RegExp(GOC_RE.source + "[\\d.,]+\\s*(?:t[ỷy]|ty|t)?\\s*\\d{0,3}", "gi"), " "); return tyVal(k.match(TY_RE)); };   // bỏ số sau "giá gốc"
      const price = [...ins].reverse().filter(t => /\bnet\b|thu\s*v[ềe]|nh[ậa]n\s*v[ềe]/i.test(t)).map(tyOf).find(v => v > 0) || 0;
      const gn = price >= 0.5 && price <= 40 ? giaNet(tx, price, "ban") : null;
      if (gn) { const key = conv + ":" + gn.gia; const { data: ex } = await sb.from("assist_log").select("id").eq("ref->>net_k", key).limit(1);
        if (!ex?.length) await sb.from("assist_log").insert({ kind: "anh", body: `💰 Chủ ${c.name} bán thu net: giá chào khách ${gn.gia} tỷ (${gn.cach})${gn.thieu ? ". Còn thiếu: " + gn.thieu : ""}`, ref: { conv, net_k: key, net: price, gia: gn.gia }, done: !gn.thieu }); } } catch (e) { console.warn("giaNet", e); }
    const nd = String(upd.need || ""), du = /\b[A-Z]{1,3}\d{0,2}(?:\.\d{1,4}){2,3}\b/i.test(nd) && /\d\s*(tr|triệu|tỷ|ty)/i.test(nd) && [/nội thất|full|trống|cơ bản|bếp|rèm/i, /cọc/i, /sổ|hđmb|pháp lý|vay/i, /xem|đang ở|đang thuê|hiện trạng/i].filter(r => r.test(nd)).length >= 2;
    if (du) { const { data: ex } = await sb.from("assist_log").select("id").eq("kind", "anh").eq("ref->>chu_tt", conv).limit(1);
      if (!ex?.length) await sb.from("assist_log").insert({ kind: "anh", body: `🏠 Chủ ${c.name} khai thác xong: ${nd.slice(0, 400)}`, ref: { conv, chu_tt: conv }, done: false }); }
  }
}
// khách cần mà giỏ không có căn → ghi "khách chờ căn" (FB săn bài chính chủ theo nhu cầu này; căn mới về hợp thì fitNew tự gửi)
async function choCan(conv, name, need) {
  const { data: ex } = await sb.from("assist_log").select("id").eq("kind", "chocan").eq("ref->>conv", conv).gte("at", new Date(Date.now() - 7 * 864e5).toISOString()).limit(1);
  if (ex?.length) return;
  const t = String(need || "").toLowerCase(), deal = /mua|bán/.test(t) && !/thuê/.test(t) ? "bán" : "cho thuê";
  const loai = (t.match(/studio|1pn\+?|2pn\+?|3pn/) || [""])[0], khu = (t.match(/beverly|solari|origami|rainbow|glory|masteri|lumi[eè]re|opus|bs\d+|gh\d|s\d{1,2}\b/) || [""])[0];
  const q = ["chính chủ", deal, loai || "căn hộ", khu || "vinhomes grand park"].join(" ").replace(/\s+/g, " ").trim();
  await sb.from("assist_log").insert({ kind: "chocan", body: `Khách ${name} chờ căn: ${String(need).slice(0, 200)}`, ref: { conv, q }, done: false });
}
// FB hỏi thêm câu tìm kiếm theo khách đang chờ căn (xoay vòng)
let TIMQ_I = 0;
async function onFbTimQ() {
  const { data } = await sb.from("assist_log").select("ref").eq("kind", "chocan").eq("done", false).gte("at", new Date(Date.now() - 7 * 864e5).toISOString()).order("id", { ascending: false }).limit(20);
  const Q = [...new Set((data || []).map(r => r.ref?.q).filter(Boolean))]; if (!Q.length) return {};
  return { q: Q[(TIMQ_I++) % Q.length] };
}
// Anh gắn loại 1 chạm (Trung tâm) → nhớ chắc + đổi tên gợi nhớ
export async function ganLoai(id, conv, name, who, deal) {
  const e1 = await luuAi(conv, { who, deal, chac: true, ly_do: "anh gắn" }, "anh"); if (e1) throw new Error(e1.message || "lưu loại lỗi");
  const { error: e2 } = await sb.from("assist_log").update({ done: true, body: `${name}: anh gắn ${nhanAi({ who, deal })}` }).eq("id", id); if (e2) throw new Error(e2.message);
  const { data: z } = await sb.from("zalo_chat").select("need,lead_id").eq("conv", conv).maybeSingle();
  if (z?.lead_id && ["khach", "chu"].includes(who)) await sb.from("leads").update({ who }).eq("id", z.lead_id).then(() => {}, () => {});
  const moi = tenMoi(name, { who, deal }, z?.need || "");
  if (moi && !/^fb:/.test(conv)) await sb.from("assist_log").insert({ kind: "doiten", body: `Đổi tên gợi nhớ: ${name} → ${moi}`, ref: { conv, cu: name, moi }, done: false });
}
// tiện ích hỏi việc đổi tên gợi nhớ / báo kết quả (đổi xong thì chuyển lịch sử sang mã hội thoại mới)
async function onDoiTen() {
  const { data } = await sb.from("assist_log").select("id,ref").eq("kind", "doiten").eq("done", false).order("id").limit(5);
  const DT = await duyetSet().catch(() => new Set()), j = (data || []).find(r => (!r.ref?.thu || r.ref.thu < 2) && DT.has(r.ref?.conv)); if (!j) return {};
  await sb.from("assist_log").update({ ref: { ...j.ref, thu: (j.ref.thu || 0) + 1 } }).eq("id", j.id);
  return { id: j.id, conv: j.ref.conv, cu: j.ref.cu, moi: j.ref.moi };
}
async function onDoiTenXong(c) {
  const { data: j } = await sb.from("assist_log").select("id,ref,body").eq("id", +c.id).maybeSingle(); if (!j) return {};
  if (!c.ok) { await sb.from("assist_log").update({ ref: { ...j.ref, loi: String(c.err || "").slice(0, 200), dbg: String(c.dbg || "").slice(0, 600) }, done: (j.ref.thu || 0) >= 2 }).eq("id", j.id); return {}; }
  await sb.from("assist_log").update({ done: true, body: j.body + " ✓" }).eq("id", j.id);
  const neu = String(c.newConv || ""), cu = j.ref.conv;
  if (neu && neu !== cu) {   // mã hội thoại tính theo tên → đổi tên thì chuyển sổ sang mã mới
    await sb.from("zalo_chat_log").update({ conv: neu }).eq("conv", cu).then(() => {}, () => {});
    const { data: z } = await sb.from("zalo_chat").select("*").eq("conv", cu).maybeSingle();
    if (z) { await sb.from("zalo_chat").upsert({ ...z, conv: neu, name: j.ref.moi }); await sb.from("zalo_chat").delete().eq("conv", cu); }
    await sb.from("zalo_out").update({ conv: neu }).eq("conv", cu).then(() => {}, () => {});
  }
  return {};
}
// 26/12 đề xuất 4: HỒ SƠ TỪNG NGƯỜI — ai, cần gì, xưng hô, căn đã gửi, bước tiếp, tin gần nhất. Trợ lý đọc trước khi nhắn; anh xem ở Trung tâm.
const CODE_RE = /\b(?:S\d{1,2}|GH\d|BS\d{1,2}|BE\d{1,2}|OS\d|D\d|E\d|MS\d|LP\d|MC\d|TR\d|SA\d|LBV|MCP)\.?\d{0,2}\.\d{2}\.\d{2}(?:\.\d{2})?\b/gi;
export async function hoSo(conv) {
  const [{ data: z }, { data: L }, { data: so }] = await Promise.all([
    sb.from("zalo_chat").select("conv,name,who,phone,need,why,escalate,lead_id,last_in,last_in_at,last_reply_at").eq("conv", conv).maybeSingle(),
    sb.from("zalo_chat_log").select("dir,body,at,ext").eq("conv", conv).in("dir", ["in", "out"]).order("at", { ascending: false }).limit(80),
    sb.from("zalo_chat_log").select("body").eq("conv", conv).eq("ext", "goi").maybeSingle()]);
  const so2 = (await sb.from("assist_log").select("ref").eq("kind", "hoso").eq("ref->>conv", conv).order("id", { ascending: false }).limit(1)).data?.[0]?.ref || null;
  const lead = z?.lead_id ? (await sb.from("leads").select("name,who,need,next_step,due_at,status,note").eq("id", z.lead_id).maybeSingle()).data : null;
  const M = (L || []).reverse(), sent = [...new Set(M.filter(m => m.dir === "out").flatMap(m => String(m.body).match(CODE_RE) || []).map(x => x.toUpperCase()))];
  const goi = String(so?.body || "").split(" ")[0], last = M[M.length - 1];
  const buoc = lead?.next_step || (z?.escalate ? "Chờ anh: " + String(z.why || "").slice(0, 100) : last?.dir === "in" ? "Họ đang đợi mình trả lời" : last ? "Mình nhắn sau cùng, chờ họ" : "");
  return { conv, name: z?.name || lead?.name || conv, who: z?.who || lead?.who || "", phone: z?.phone || "", need: lead?.need || z?.need || "", goi: goi === "em" ? "xưng a, gọi e" : goi ? "xưng em, gọi " + goi : "chưa rõ (viết không đại từ)",
    sent, buoc, status: lead?.status || "", note: lead?.note || "", so: so2, recent: M.slice(-6).map(m => ({ dir: m.dir, bot: /^bot:/.test(m.ext || ""), text: String(m.body).slice(0, 200), at: m.at })) };
}
// 26/12 đề xuất 2 (anh "Ok"): mỗi lần ANH tự trả lời trước, trợ lý soạn thử (KHÔNG gửi) rồi so với câu anh → assist_log kind "chamthu"; báo cáo 22h đếm
export async function chamThu(conv, name, ctx, ho, anh) {
  const day = vnDay();
  const { count } = await sb.from("assist_log").select("id", { count: "exact", head: true }).eq("kind", "chamthu").gte("at", new Date(Date.now() - 864e5).toISOString());
  if ((count || 0) >= 40) return;   // tối đa 40 lần chấm/ngày cho đỡ tốn
  const G = await goiOfConv(conv, ctx), fit = fitNeed(await unitsForAI(), ctx.filter(m => m.dir === "in").slice(-6).map(m => m.text).join(" "));
  const { data: ai } = await sb.functions.invoke("ai-hoi", { body: { mode: "reply", name, msgs: cheMsgs(ctx.slice(-20)), known: fit.note || "", units: capU(fit.units, 40, ctx.slice(-20).map(m => m.text).join(" ")).map(({ p, dl, ...u }) => u), goi: G.goi, xung: G.xung, goi_so: 1,
    giong: [...giongNhau(ho, conv, (await anhPairs().catch(() => [])).filter(p => !String(anh).includes(p.anh.slice(0, 20)))), ...G.mine.slice(-12)] } });
  if (!ai) return;
  const tl = String(ai.reply || "").trim(), viec = ai.viec || (ai.escalate ? "de_anh" : tl ? "tra_loi" : "im");
  const ta = anhStyle(anh), loi = [];
  if (tl && ta && G.goi && ta !== G.goi) loi.push("xưng hô khác anh");
  if (tl && saiGoi(tl, G.goi)) loi.push("sai xưng hô");
  if (tl && tl.length > Math.max(60, anh.length * 2.5)) loi.push("dài hơn anh nhiều");
  if (viec === "gui_can" && !/căn|🏠|tr\b|tỷ|ty\b/i.test(anh)) loi.push("anh không gửi căn mà trợ lý gửi");
  if (viec === "im" && anh.length > 3) loi.push("anh có trả lời mà trợ lý im");
  const kq = viec === "de_anh" ? "nhuong" : loi.length ? "lech" : "giong";
  await sb.from("assist_log").insert({ kind: "chamthu", body: `${name || conv}: HỌ «${String(ho).slice(0, 120)}» · ANH «${String(anh).slice(0, 120)}» · TRỢ LÝ «${tl.slice(0, 160) || "(" + viec + ")"}»${loi.length ? " · lệch: " + loi.join(", ") : ""}`, ref: { conv, kq, viec, loi, day }, done: true });
}
/* 25/12 21h51 anh: Messenger có tin chờ không ai trả lời → tiện ích FB (giờ FB) đọc Hộp thư + Tin nhắn chờ, gửi về đây; dùng chung trợ lý trực tin Zalo */
async function onFbChat(c) {
  const h = vnNow().getHours(); if (h < 8 || h >= 22) return { why: "Ngoài giờ 8h–22h" };
  const aid = String(c.aid || "").replace(/[^A-Za-z0-9.]/g, ""); if (!aid) return {};
  // tin "mình" gửi trong hội thoại do tiện ích tự nhắn trước (bot) → không coi là anh đang nói chuyện; hội thoại anh tự nhắn thì trợ lý không chen
  const msgs = (c.msgs || []).map(m => c.bot && m.dir === "out" ? { ...m, at: new Date(Date.now() - 2 * 864e5).toISOString() } : m);
  // 28/12 9h50: cùng 1 tin Messenger cũ bị tiện ích đưa lại 8–9 lần/2 tiếng, mỗi lần 1 câu Claude → tin cuối của họ y như lần trước mà đã xét "không cần trả lời"/anh bấm Xong thì thôi, không gọi AI
  const conv = "fb:" + aid, ins = msgs.filter(m => m.dir === "in"), liT = String(ins[ins.length - 1]?.text || "").slice(0, 500);
  // dấu = cụm 4 tin "in" cuối (tin cuối "[gửi ảnh]"/"ok" trùng lần trước nhưng tin trước nó mới thì vẫn là tin mới)
  const dau = (() => { let h = 0; for (const ch of ins.slice(-4).map(m => String(m.text || "")).join("|")) h = (h * 31 + ch.charCodeAt(0)) | 0; return (h >>> 0).toString(36); })();
  if (liT && msgs[msgs.length - 1]?.dir === "in") { const { data: row } = await sb.from("zalo_chat").select("last_in,why,escalate").eq("conv", conv).maybeSingle();
    const w = String(row?.why || ""), m = w.match(/#d:(\w+)$/);
    if (row && !row.escalate && (m ? m[1] === dau && /không cần trả lời/.test(w) : String(row.last_in || "") === liT && /^Xong:/.test(w) && liT.length >= 15 && !/^\[gửi/i.test(liT))) return { why: "Đã xét tin này rồi: " + w.slice(0, 60) }; }
  const r = await naoChat({ conv, name: String(c.name || "").slice(0, 80), msgs, fb: 1 });
  if (!r?.send && /không cần trả lời|^Sales: bỏ/i.test(r?.why || "") && liT) await sb.from("zalo_chat").update({ why: (/^Sales: bỏ/i.test(r.why) ? "Sales: không cần trả lời" : String(r.why).slice(0, 120)) + " #d:" + dau }).eq("conv", conv).eq("escalate", false).then(() => {}, () => {});
  return r;
}
// 27/12: tin tới (Zalo + Messenger) cũng ghi quyết định của não (Nhận → Hiểu → Quyết) vào nhật ký "nao" để anh xem trên Phòng điều hành
// 27/12 9h56 anh: não quyết sai thì phải QUAY LẠI xem xét và sửa cho tới khi xong việc (đích: ra khách, ra chủ, ra giao dịch).
// Đọc phản hồi ngay sau tin mình gửi: "không nắm / nhầm / em cũng sales / không có nhu cầu / đừng nhắn", hoặc ANH nhắn "gửi nhầm" ngay sau tin trợ lý
// → ghi "nao_sai" + tự sửa dữ liệu gốc (bỏ người đăng sai, gắn sales, ngưng nhắn) + lưu bài học "baihoc" để não đọc lại lần sau.
const SAI = [
  [/(kh[oô]ng|k|ko|hong)\s*(c[oó]\s*)?n[aắ]m|kh[oô]ng ph[aả]i c[aă]n (c[uủ]a )?(em|anh|ch[iị]|a|e|c)|kh[oô]ng (c[oó] )?(đ[aă]ng|bi[eế]t) c[aă]n|nh[aầ]m (ng[uư][oờ]i|c[aă]n|s[oố])|sai (ng[uư][oờ]i|s[oố])/i, "sai_nguoi"],
  [/(em|anh|ch[iị]|e|a|c|b[eê]n em)\s*(c[uũ]ng\s*)?(l[aà]\s*)?(sale|sales|m[oô]i gi[oớ]i)\b/i, "la_sales"],
  [/(kh[oô]ng|k|ko)\s*(c[oó]\s*)?nhu c[aầ]u|[đd][uừ]ng nh[aắ]n|kh[oô]ng c[aầ]n n[uữ]a|t[iì]m (đ[uư][oợ]c|xong) r[oồ]i|thu[eê] r[oồ]i|mua r[oồ]i/i, "het_nhu_cau"]];
async function naoSuaSai(c) {
  const msgs = (c.msgs || []).slice(-6), conv = String(c.conv || ""); if (!conv || !msgs.length) return;
  const { data: O } = await sb.from("zalo_out").select("id,kind,phone,name,ref,sent_at,body").eq("conv", conv).eq("status", "sent").gte("sent_at", new Date(Date.now() - 3 * 864e5).toISOString()).order("sent_at", { ascending: false }).limit(1);
  const o = O?.[0]; if (!o) return;
  const lastIn = msgs.filter(m => m.dir === "in").map(m => m.text).join(" "), anhNham = msgs.some(m => m.dir === "out" && /(g[uử]i|nh[aắ]n) nh[aầ]m/i.test(m.text || ""));
  const hit = SAI.find(([re, k]) => re.test(lastIn) && (k !== "het_nhu_cau" || o.kind === "cham")) || (anhNham ? [null, "sai_nguoi"] : null); if (!hit) return;   // "thuê rồi" khi hỏi còn/hết = căn hết, không phải hết nhu cầu
  const kind = hit[1], key = "sai:" + o.id + ":" + kind;
  const { count } = await sb.from("assist_log").select("id", { count: "exact", head: true }).eq("kind", "nao_sai").eq("ref->>key", key); if (count) return;
  let sua = "";
  if (kind === "sai_nguoi" && o.kind === "hoi_lai") { const ids = (o.ref?.u || []).map(x => x.id);
    const { data: PV } = ids.length ? await sb.from("unit_private").select("unit_id,poster_phone,poster_name,note").in("unit_id", ids) : { data: [] };
    for (const p of PV || []) if (nPhone(p.poster_phone) === nPhone(o.phone)) {
      await sb.from("unit_private").update({ poster_name: null, poster_phone: null, note: [p.note, `🔎 ${vnDay()}: ${p.poster_name || o.name} báo không nắm căn này → bỏ tên, chờ tìm đúng người nắm`].filter(Boolean).join("\n"), updated_at: new Date().toISOString() }).eq("unit_id", p.unit_id);
      await sb.from("assist_log").insert({ kind: "xacminh", body: `Xác minh: ${p.poster_name || o.name} báo không nắm căn`, ref: { unit: p.unit_id, kq: "sai_nguoi", cu: p.poster_name } }); }
    XMC = null; sua = `bỏ tên ${o.name || o.phone} khỏi ${ids.length} căn, tìm lại người nắm (tìm mã căn trong Zalo)`; }
  else if (kind === "la_sales" || (kind === "sai_nguoi" && /cham|khai_thac/.test(o.kind))) {
    await sb.from("zalo_chat").update({ who: "sales" }).eq("conv", conv);
    if (o.ref?.lead_id) await sb.from("leads").update({ who: "sales" }).eq("id", o.ref.lead_id);
    sua = "gắn sales: không chăm/khai thác như khách, chủ nữa; họ hỏi căn thì vẫn gửi"; }
  else if (kind === "het_nhu_cau") {
    if (o.ref?.lead_id) await sb.from("leads").update({ status: "khong_nhu_cau", due_at: null }).eq("id", o.ref.lead_id);
    if (/[đd][uừ]ng nh[aắ]n/i.test(lastIn)) await sb.from("zalo_chat").update({ status: "stop" }).eq("conv", conv);
    sua = "ngưng chăm (hết nhu cầu)"; }
  else sua = "báo anh xem";
  const bai = `${o.kind} gửi ${o.name || o.phone}: ${kind === "sai_nguoi" ? "sai người" : kind === "la_sales" ? "người này là sales" : "họ hết nhu cầu"}. Họ nói: «${lastIn.slice(0, 120)}». Đã sửa: ${sua}`;
  await sb.from("assist_log").insert({ kind: "nao_sai", body: bai.slice(0, 500), ref: { key, out: o.id, viec: o.kind, loai: kind, conv } });
  await sb.from("assist_log").insert({ kind: "baihoc", body: bai.slice(0, 400), ref: { out: o.id } });
}
// 30/12 + 31/12 anh (bản chốt bước 1): người MỚI anh xem trước, nhắn vài câu, xác nhận khách/chủ/sales, nam/nữ, xưng hô, rồi DUYỆT từng người;
// duyệt 1 lần là trợ lý nhắn luôn về sau. Sổ duyệt = assist_log kind "duyet" ref {conv, ok}; hồ sơ = kind "hoso" ref {conv, vai, gioi, goi, xung, can, noi, hua} (dòng mới nhất thắng).
let DUYET = null, DUYET_AT = 0;
// Công tắc trên từng hội thoại phải ăn liền: đọc thẳng dòng duyệt mới nhất của người đó, lỗi mạng thì coi như chưa duyệt
async function conDuyet(conv) { const { data, error } = await sb.from("assist_log").select("ref").eq("kind", "duyet").eq("ref->>conv", String(conv)).order("id", { ascending: false }).limit(1); return !error && !!data?.[0]?.ref?.ok; }
export async function duyetSet(force) {
  if (!force && DUYET && Date.now() - DUYET_AT < 60e3) return DUYET;
  const { data } = await allRows(() => sb.from("assist_log").select("ref,at").eq("kind", "duyet").order("id"), 20000);
  const M = new Map(); (data || []).forEach(r => { if (r.ref?.conv) M.set(r.ref.conv, !!r.ref.ok); });
  DUYET = new Set([...M].filter(([, v]) => v).map(([k]) => k)); DUYET_AT = Date.now(); return DUYET;
}
// Messenger không gửi giờ tin: tin trùng tin đã lưu thì GIỮ giờ cũ (không thì lần đọc sau tin cũ thành "mới" và bị trả lời)
async function liAt(c, li) {
  if (li.at) return { last_in_at: li.at };
  const { data: z } = await sb.from("zalo_chat").select("last_in,last_in_at").eq("conv", String(c.conv)).maybeSingle();
  return z && z.last_in_at && String(z.last_in || "").trim() === String(li.text || "").slice(0, 500).trim() ? {} : { last_in_at: new Date().toISOString() };
}
// anh tự nhắn (tin out không phải bot:) SAU lần duyệt gần nhất → tạm dừng người này, anh bật lại ở Sổ người (duyệt lại)
async function anhVuaNhan(c) {
  const { data: d } = await sb.from("assist_log").select("at").eq("kind", "duyet").eq("ref->>conv", String(c.conv)).order("id", { ascending: false }).limit(1); if (!d?.[0]) return false;
  // đọc sổ tin (cả Messenger: tin không có giờ thì sổ ghi giờ lúc thấy) — tin "out" sau lần duyệt mà không phải tin AI gửi = anh tự nhắn
  const { data: O } = await sb.from("zalo_chat_log").select("body,ext").eq("conv", String(c.conv)).eq("dir", "out").gt("at", d[0].at).limit(50);
  const outs = [...(O || []).filter(m => !/^bot:/.test(m.ext || "")).map(m => m.body), ...(c.msgs || []).filter(m => m.dir === "out" && m.at && Date.parse(m.at) > Date.parse(d[0].at)).map(m => m.text)];
  if (!outs.length) return false;
  const B = await botTexts(String(c.conv)).catch(() => []), nx = x => String(x || "").replace(/\s+/g, " ").trim();
  return outs.some(t => { const x = nx(t); return x.length > 1 && !B.some(b => x.includes(b.slice(0, 40)) || b.includes(x.slice(0, 40))); });
}
const CHAO_TIM = "ĐỌC KỸ HỌ ĐANG LÀM GÌ: nếu họ đang CHÀO/BÁO căn của HỌ cho mình (gửi mã căn, giá, 'bên em có căn', 'em có khách thuê rồi') thì KHÔNG chào căn ngược lại; cảm ơn, hỏi thêm đúng thông tin còn thiếu của căn đó hoặc làm đúng việc họ nhờ (vd nhờ lên quay video thì trả lời việc quay video). Chỉ gửi căn khi họ đang TÌM căn.";
// AI viết thử câu trả lời cho 1 người (KHÔNG gửi) để anh chấm "giống anh / không giống"
export async function vietThu(conv) {
  const { data: L } = await sb.from("zalo_chat_log").select("dir,body,at,ext").eq("conv", conv).in("dir", ["in", "out"]).order("at", { ascending: false, nullsFirst: false }).limit(40);
  const ctx = (L || []).reverse().map(m => ({ dir: m.dir, text: String(m.body || "").slice(0, 600), at: m.at }));
  if (!ctx.length) return { err: "Chưa có tin nào với người này" };
  const { data: z } = await sb.from("zalo_chat").select("name").eq("conv", conv).maybeSingle();
  const G = await goiOfConv(conv, ctx), fit = fitNeed(await unitsForAI(), ctx.filter(m => m.dir === "in").slice(-6).map(m => m.text).join(" "));
  const { data: hs } = await sb.from("assist_log").select("ref").eq("kind", "hoso").eq("ref->>conv", conv).order("id", { ascending: false }).limit(1);
  const h = hs?.[0]?.ref || {}, so = [h.vai?.length && "ANH XÁC NHẬN người này là " + h.vai.join(" + "), h.gioi && "giới tính " + (h.gioi === "nu" ? "nữ" : "nam"), h.goi && `gọi họ "${h.goi}", xưng "${h.xung || "em"}"`, h.can && "Cần: " + h.can, h.noi && "Đã nói: " + h.noi, h.hua && "Mình đã hứa: " + h.hua,
    h.giao && "ANH GIAO VIỆC CHO NGƯỜI NÀY (làm theo, ưu tiên hơn luật chung; riêng giá, cọc, giảm phí vẫn để anh): " + h.giao].filter(Boolean).join(". ");
  const { data: ai, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "reply", name: z?.name || "", msgs: cheMsgs(ctx.slice(-20)), known: [so, CHAO_TIM, fit.note || ""].filter(Boolean).join("\n"), units: capU(fit.units, 30, ctx.slice(-20).map(m => m.text).join(" ")).map(({ p, dl, ...u }) => u), goi: G.goi, xung: G.xung, goi_so: 1, giong: G.mine.slice(-12) } });
  if (error || !ai) return { err: error?.message || "AI không trả lời" };
  const text = [String(ai.reply || "").trim(), ...((ai.items || []).map(i => String(i.text || "").trim()))].filter(Boolean).join("\n\n");
  const viec = ai.viec || (ai.escalate ? "de_anh" : text ? "tra_loi" : "im");
  const ho = ctx.filter(m => m.dir === "in").slice(-2).map(m => m.text).join(" / ");
  return { text, viec, why: ai.reason || ai.why || "", ho };
}
// bản chốt bước 5: AI TẬP theo mẫu câu anh dạy (ai_memory "Mẫu câu anh: HỌ nhắn … → ANH trả lời …"). Chỉ viết, KHÔNG gửi, KHÔNG ghi.
// AI viết như lúc nhắn thật (não vẫn đọc bộ nhớ ai_memory gồm cả mẫu câu): đo xem lúc chạy thật có ra giọng anh không.
export async function tapMau() {
  const { data } = await sb.from("ai_memory").select("id,body").eq("kind", "mau").eq("active", true).like("body", "Mẫu câu anh%").order("id");
  return (data || []).map(r => { const m = String(r.body).match(/HỌ nhắn "(.*?)" → ANH trả lời "(.*?)"(?:\s*\((.*)\))?/); return m ? { id: r.id, ho: m[1], anh: m[2], ghi: m[3] || "" } : null; }).filter(Boolean);
}
export async function tapViet(t) {
  const ho = String(t.ho || "").replace(/^\(.*?\)\s*/, "").trim() || String(t.ho || ""), tinh = (String(t.ho).match(/^\((.*?)\)/) || [])[1] || "";
  const vai = /sales/i.test(t.ghi + t.ho) ? "sales" : /chủ/i.test(t.ghi + t.ho) ? "chủ nhà" : /khách|mua|thuê/i.test(t.ghi + t.ho) ? "khách" : "";
  const ctx = [{ dir: "in", text: ho || tinh, at: new Date().toISOString() }];
  const fit = fitNeed(await unitsForAI(), ctx[0].text);
  const known = [vai && "Người này là " + vai, tinh && "Tình huống: " + tinh, "BÀI TẬP: anh đang chấm xem em viết có giống anh không. Viết đúng như sẽ nhắn thật.", CHAO_TIM, fit.note || ""].filter(Boolean).join("\n");
  const { data: ai, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "reply", name: "", msgs: ctx, known, units: capU(fit.units, 20, ctx[0].text).map(({ p, dl, ...u }) => u), goi: vai === "sales" ? "em" : "chị", goi_so: 1, giong: [] } });
  if (error || !ai) return { err: error?.message || "AI không trả lời" };
  const text = [String(ai.reply || "").trim(), ...((ai.items || []).map(i => String(i.text || "").trim()))].filter(Boolean).join("\n\n");
  return { text, viec: ai.viec || (ai.escalate ? "de_anh" : text ? "tra_loi" : "im") };
}
// 31/12 bản chốt bước 2: CÔ ĐỌNG cuộc nói chuyện (Gemini qua ai-hoi "giao", không gửi gì), anh xem rồi Lưu hồ sơ. Che SĐT, tên, mật khẩu, STK trước khi gửi AI.
export async function coDong(conv) {
  const { data: L } = await sb.from("zalo_chat_log").select("dir,body,at,ext").eq("conv", conv).in("dir", ["in", "out"]).not("at", "is", null).order("at", { ascending: false }).limit(120);
  const ctx = (L || []).reverse().map(m => ({ dir: m.dir, text: String(m.body || "").slice(0, 500), at: m.at }));
  if (!ctx.length) return { err: "Chưa có tin nào với người này" };
  const day = d => new Date(+new Date(d) + 7 * 3600e3).toISOString().slice(0, 10);
  const log = cheMsgs(ctx).map(m => `[${day(m.at)}] ${m.dir === "in" ? "HỌ" : "MÌNH"}: ${String(m.text || "").replace(/(?:\+?84|0)\d[\d .]{7,11}\d/g, "***")}`).join("\n");
  const ask = `Hôm nay ${day(Date.now())}. CÔ ĐỌNG đoạn chat ở SỐ LIỆU THẬT (HỌ = người kia, MÌNH = anh Thuận/AI; tin mới nhất ở cuối), không soạn tin. CHỈ ghi điều CÓ trong chat, không đoán, không thêm. Tin MÌNH đã trả lời thì ghi đã trả lời. "reply" đúng 5 dòng:
CAN: mọi ý nhu cầu / căn mà HỌ nói (không lấy căn MÌNH gửi; trống nếu chưa rõ)
NOI: 1–3 câu đã trao đổi tới đâu, nêu các căn MÌNH đã gửi (MÌNH mới hỏi mà họ chưa trả lời thì ghi là đang chờ họ)
HUA: MÌNH đã hứa gì, kể cả câu ngắn như "để a tìm", "để a cố gắng tìm tầm đó", "xíu e gửi", "có căn e báo" (trống nếu không)
VIEC: việc nên làm tiếp
HEN: YYYY-MM-DD nên nhắn lại (trống nếu không cần)`;
  const { data: ai, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "giao", side: "zalo", facts: "ĐOẠN CHAT:\n" + log.slice(-6800), hist: [{ who: "anh", text: ask }] } });
  if (error || !ai) return { err: error?.message || "AI không trả lời" };
  const t = String(ai.reply || ""), g = k => (t.match(new RegExp("^[ \\t]*" + k + "[ \\t]*:[ \\t]*(.*)$", "mi"))?.[1] || "").trim();
  const g2 = k => { const v = g(k); return /^[(\[]?\s*(trống|không|không có|chưa rõ|chưa có|none|-)\s*[)\]]?\.?$/i.test(v) ? "" : v; };
  const hen0 = (g("HEN").match(/\d{4}-\d{2}-\d{2}/) || [""])[0];
  const r = { can: g2("CAN").slice(0, 300), noi: g2("NOI").slice(0, 800), hua: g2("HUA").slice(0, 300), viec: g2("VIEC").slice(0, 300) };
  // ngày chăm tiếp do code tính: tin cuối của họ → hôm nay; tin cuối của mình (đang chờ họ) → 1 ngày sau tin đó (mẫu anh: cứ 1 ngày có căn thì nhắn);
  // AI chỉ được đặt ngày khi có lời hứa cụ thể và ngày đó còn tới
  { const last = ctx[ctx.length - 1], today = day(Date.now()); let h = last.dir === "in" ? today : day(Date.parse(last.at) + 864e5); if (h < today) h = today;
    if (r.hua && hen0 && hen0 >= today && hen0 <= day(Date.now() + 45 * 864e5)) h = hen0; r.hen = h; }
  if (!r.can && !r.noi && !r.viec) return { err: "AI trả lời không đúng mẫu, anh bấm lại" };
  // chốt: số (giá, số phòng) AI ghi mà đoạn chat không có → không điền ô đó
  // đưa 6tr5 / 6,5tr / 6.5 triệu / 3ty45 / 3,45 tỷ về cùng dạng 6.5, 3.45 rồi mới so
  const so = x => String(x || "").toLowerCase().replace(/(\d+)\s*(?:tr|triệu|trieu|ty|tỷ|tỉ|ti)\s*(\d+)/g, "$1.$2").replace(/(\d+),(\d+)/g, "$1.$2");
  const nums = x => new Set((so(x).match(/\d+(?:\.\d+)?/g) || []).flatMap(n => [n, n.replace(/\.0+$/, ""), n.replace(/\./g, "")]));
  { const have = nums(log), lack = [];
    for (const k of ["can", "noi", "hua"]) { const bad = (so(r[k]).match(/\d+(?:\.\d+)?/g) || []).filter(n => !have.has(n) && !have.has(n.replace(/\.0+$/, "")) && !have.has(n.replace(/\./g, "")));
      if (bad.length) { lack.push(bad.join(", ")); r[k] = ""; } }
    if (lack.length) r.warn = "AI ghi số không có trong chat (" + lack.join("; ") + "), em bỏ ô đó"; }
  return r;
}
// 31/12 phiên máy đo: công tắc TẮT/chưa duyệt thì tin Messenger chỉ vào zalo_chat.last_in, KHÔNG vào zalo_chat_log → Hội thoại, Sổ người không thấy khách Messenger.
// Ghi lịch sử cả khi không trả lời. Messenger không có mã tin/giờ → chống trùng bằng so nội dung với 30 tin gần nhất của người đó.
async function ghiLog(c) { try {
  const conv = String(c.conv || "").slice(0, 200), M = (c.msgs || []).filter(m => m && String(m.text || "").trim()).slice(-12); if (!conv || c.group || !M.length) return;
  // mã tin Messenger đổi theo vị trí cuộn → Messenger luôn so nội dung
  if (M.every(m => m.id) && !conv.startsWith("fb:")) { await sb.from("zalo_chat_log").upsert(M.map(m => ({ conv, at: m.at || new Date().toISOString(), dir: m.dir === "out" ? "out" : "in", body: String(m.text).slice(0, 2000), ext: String(m.id) })), { onConflict: "conv,ext", ignoreDuplicates: true }); return; }
  const n = x => String(x || "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 300);
  const { data: L } = await sb.from("zalo_chat_log").select("body,dir").eq("conv", conv).in("dir", ["in", "out"]).order("at", { ascending: false }).limit(30);
  const co = new Set((L || []).map(r => r.dir + "|" + n(r.body)));
  // chỉ lấy đoạn đuôi chưa có: đi ngược tới tin đã có thì dừng (tin cũ hơn chắc đã ghi)
  const moi = []; for (let i = M.length - 1; i >= 0; i--) { const d = M[i].dir === "out" ? "out" : "in"; if (co.has(d + "|" + n(M[i].text))) break; moi.unshift({ d, t: String(M[i].text) }); }
  if (!moi.length) return; const t0 = Date.now() - moi.length * 1000;
  await sb.from("zalo_chat_log").insert(moi.map((m, i) => ({ conv, dir: m.d, body: m.t.slice(0, 2000), at: new Date(t0 + i * 1000).toISOString(), ext: "nl:" + (t0 + i) })));
} catch (e) { console.warn("ghiLog", e); } }
async function naoChat(c) {
  if (!c.fb && !String(c.conv || "").startsWith("fb:") && !(c.conv && await conDuyet(c.conv).catch(() => false))) return { why: "Chưa duyệt người này: máy không xem đoạn chat" };   // 02/01 14h03 anh: không lưu, không đưa AI đọc
  { const li0 = (c.msgs || []).filter(m => m.dir === "in").slice(-1)[0];
    if (!tatKenh(c) && li0 && c.conv) { let t = Date.parse(li0.at || "");
      if (!t) { const { data: z0 } = await sb.from("zalo_chat").select("last_in,last_in_at").eq("conv", String(c.conv)).maybeSingle();   // Messenger không gửi giờ tin: tin trùng tin đã lưu trước giờ mở = tin cũ
        t = z0 && String(z0.last_in || "").trim() === String(li0.text || "").slice(0, 500).trim() ? Date.parse(z0.last_in_at || 0) : Date.now(); }
      if (t < moKenhAt(c)) c = { ...c, __cu: 1 }; } }   // tin trước giờ anh mở công tắc → vẫn để anh
  if (c.group && !tatKenh(c) && NHOM_OFF) return { why: "Nhóm Zalo: AI không tự trả lời (anh chưa duyệt phần nhóm)" };
  if (tatKenh(c) || c.__cu) { await ghiLog(c); const li = (c.msgs || []).filter(m => m.dir === "in").slice(-1)[0], la = (c.msgs || []).slice(-1)[0];
    if (!c.group && li && la?.dir === "in" && c.conv) await sb.from("zalo_chat").upsert({ conv: String(c.conv).slice(0, 200), name: c.name || null, last_in: String(li.text || "").slice(0, 500), ...(await liAt(c, li)), escalate: true, why: (c.__cu ? "Tin trước lúc mở tự nhắn, anh trả lời: " : "Anh tự trả lời (tự nhắn đang TẮT): ") + String(li.text || "").slice(0, 150), updated_at: new Date().toISOString() }).then(() => {}, () => {});
    // 01/01: anh đã trả lời rồi (tin cuối là tin ra) thì trước đây không ghi gì vào zalo_chat → danh sách đứng ở tin cũ (vd 31/12 trong khi chat có tin hôm nay). Giờ vẫn cập nhật tin tới + giờ anh trả lời, KHÔNG bật 🔔
    else if (!c.group && li && la?.dir === "out" && c.conv) await sb.from("zalo_chat").update({ last_in: String(li.text || "").slice(0, 500), ...(li.at ? { last_in_at: li.at } : {}), last_reply: String(la.text || "").slice(0, 1800), ...(la.at ? { last_reply_at: la.at } : {}), updated_at: new Date().toISOString() }).eq("conv", String(c.conv).slice(0, 200)).then(() => {}, () => {});
    return { why: "Tạm tắt tự gửi: anh tự trả lời" }; }
  // chưa được anh duyệt → không tự trả lời, đưa lên Việc chờ anh để anh xem + duyệt trong 👥 Sổ người
  if (!c.group && c.conv && !(await conDuyet(c.conv).catch(() => false)) || (!c.group && DUNG_KHI_ANH_NHAN && await anhVuaNhan(c))) { await ghiLog(c); const li = (c.msgs || []).filter(m => m.dir === "in").slice(-1)[0];
    if (li) await sb.from("zalo_chat").upsert({ conv: String(c.conv).slice(0, 200), name: c.name || null, last_in: String(li.text || "").slice(0, 500), ...(await liAt(c, li)), escalate: true, why: "Người chưa duyệt: anh xem, nhắn, rồi duyệt ở 👥 Sổ người: " + String(li.text || "").slice(0, 120), updated_at: new Date().toISOString() }, { onConflict: "conv" }).then(() => {}, () => {});
    return { why: "Chưa duyệt người này" }; } try { await naoSuaSai(c); } catch (e) { console.warn("naoSuaSai", e); } let r = await onChat(c); if (!c.group && c.conv && (r?.send || r?.items?.length || r?.ask) && !(await conDuyet(c.conv).catch(() => false))) r = { why: "Anh vừa tắt tự nhắn người này" }; try { const last = (c.msgs || []).filter(m => m.dir === "in").slice(-1)[0];
  if (last && (r?.why || r?.send || r?.items)) sb.from("assist_log").insert({ kind: "nao", body: `tin tới · ${String(c.name || c.conv || "").slice(0, 40)}: ${r?.why ? "không trả lời — " + r.why : "trả lời"}`.slice(0, 400), ref: { viec: c.fb ? "fb_inbox" : "chat", conv: c.conv, quyet: r?.why ? "bo_qua" : "lam" } }).then(() => {}, () => {}); } catch {}
  return r; }
const onFbChatSent = c => onSent({ ...c, conv: "fb:" + String(c.aid || "").replace(/[^A-Za-z0-9.]/g, "") });
async function onSent(c) {
  const conv = String(c.conv || ""); if (!conv) return {};
  if (c.ok) {
    ZCHAT.sent++;
    const { data: row } = await sb.from("zalo_chat").select("n_reply").eq("conv", conv).maybeSingle();
    await sb.from("zalo_chat").update({ last_reply: String(c.text || "").slice(0, 1800), last_reply_at: new Date().toISOString(), n_reply: (row?.n_reply || 0) + 1, updated_at: new Date().toISOString() }).eq("conv", conv);
    await sb.from("zalo_chat_log").insert({ conv, dir: "out", body: String(c.text || "").slice(0, 2000), ext: "bot:" + Date.now() });
    // 26/12: trợ lý hứa "để a check lại / tìm rồi gửi" → tự tạo việc làm tiếp (zalo_out kind "cham" + ref.hua; bảng chỉ cho các kind cũ), không để lời hứa treo
    if (/(để|đợi|chờ)\s*(a|anh|e|em|mình)?\s*(check|kiểm|tìm|xem|lọc|coi)\s*(lại|thêm)?|(tìm|check|kiểm)\s*(thêm|lại)\s*(rồi|r)?\s*(gửi|báo)|có căn (hợp|phù hợp|đúng)[^.\n]{0,30}(gửi|báo)/i.test(String(c.text || ""))) {
      const { data: zc } = await sb.from("zalo_chat").select("phone,name,last_in,need").eq("conv", conv).maybeSingle();
      const { data: ins } = await sb.from("zalo_chat_log").select("body").eq("conv", conv).eq("dir", "in").order("at", { ascending: false }).limit(4);
      const need = [zc?.need, ...(ins || []).map(x => x.body)].filter(Boolean).join(" | ").slice(0, 600);
      const ph = conv.startsWith("fb:") ? conv : nPhone(zc?.phone);
      if (ph) await sb.from("zalo_out").upsert({ day: vnDay(), kind: "cham", phone: ph, name: zc?.name || c.name || "", ref: { hua: true, need, conv, ...(conv.startsWith("fb:") ? { fb: true } : {}) } }, { onConflict: "day,kind,phone", ignoreDuplicates: true });
    }
  } else await sb.from("zalo_chat_log").insert({ conv, dir: "fail", body: ("Chưa gửi được: " + (c.err || "") + "\n" + String(c.text || "")).slice(0, 2000) });
  ZCHAT.last = { at: Date.now(), ok: !!c.ok, name: c.name, text: c.text }; onChange(); return {};
}
/* ===== NHẮN CHỦ ĐỘNG (18/12 1h, anh chọn trên thẻ quyết định, SQL 73) =====
   Mỗi ngày web lập danh sách zalo_out: hỏi còn/hết (căn tới hạn, gom theo người đăng có SĐT), chăm khách cũ, khai thác chủ (sổ Khách).
   Tiện ích hỏi { kind:"out" } khi Zalo rảnh → web soạn 1 tin (ai-hoi mode "out") → tiện ích mở người đó bằng SĐT, gửi → { kind:"outdone" }.
   Chỉ 8h–20h, tối đa 12 tin/giờ, cách nhau ≥ 3 phút. Không nhắn sales "Thảo Vương" (anh dặn 2/12). */
export const ZOUT = { sent: 0, fail: 0, checked: 0, last: null };
const vnNow = () => { const d = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" })); return d; };
const vnDay = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
const NO_MSG = /thảo\s*vương|thao\s*vuong|\bMTG\b/i;   // 25/12 23h: người nhà MTG (Thùy MTG bị nhắn như chủ lạ) không bao giờ nhắn chủ động
let builtAt = 0;
// 24/12 24h anh dặn: căn MỚI về (nhập từ nhóm / anh nhập) hợp khách nào trong sổ thì gửi NGAY cho khách đó,
// kèm phân tích vì sao gửi căn này. Mỗi cặp khách–căn chỉ gửi 1 lần (assist_log kind "fit").
let fitAt = 0;
async function fitNew() {
  if (Date.now() - fitAt < 5 * 60e3) return; fitAt = Date.now();
  const since = new Date(Date.now() - 2 * 864e5).toISOString();
  const { data: U } = await sb.from("units").select("id,code,zone,type,area,price,deal,status,pending,dir,view,furnish,tier,created_at").eq("status", "ok").eq("pending", false).gte("created_at", since).limit(80);
  if (!U?.length) return;
  const { data: L } = await sb.from("leads").select("id,phone,name,who,need,status").eq("who", "khach").not("status", "in", "(da_chot,khong_nhu_cau)").not("need", "is", null).limit(400);
  const { data: DONE } = await allRows(() => sb.from("assist_log").select("ref").eq("kind", "fit").gte("at", new Date(Date.now() - 30 * 864e5).toISOString()).order("id", { ascending: false }), 2000);
  const seen = new Set((DONE || []).map(r => r.ref?.lead + ":" + r.ref?.unit));
  const day = vnDay(), pick = new Map();
  for (const l of L || []) {
    const ph = nPhone(l.phone); if (!ph || NO_MSG.test(l.name || "")) continue;
    if (!parseNeed(l.need || "")?.deal) continue;   // 25/12 anh báo: khách cần THUÊ bị gửi căn BÁN → chưa rõ thuê hay mua thì không tự gửi căn mới
    const fits = U.filter(u => !seen.has(l.id + ":" + u.id) && needFits(u, l.need || ""));
    if (!fits.length) continue;
    const best = suggestUnits(l.need || "", fits, { max: 1 })[0], u = best?.u || fits[0];
    pick.set(ph, { l, u, why: [...(best?.why || []), ...(best?.miss || []).map(m => "chênh: " + m)].join("; ").slice(0, 300) });
  }
  for (const [ph, { l, u, why }] of [...pick].slice(0, 10)) {
    const { data: ex } = await sb.from("zalo_out").select("id,status,ref").eq("day", day).eq("kind", "cham").eq("phone", ph).maybeSingle();
    const ref = { lead_id: l.id, new_unit: u.id, why };
    if (ex && ex.status !== "queued") continue;   // hôm nay đã nhắn người này → để mai gửi
    if (ex) await sb.from("zalo_out").update({ ref: { ...(ex.ref || {}), ...ref } }).eq("id", ex.id);
    else await sb.from("zalo_out").insert({ day, kind: "cham", phone: ph, name: l.name, ref });
  }
}
// 26/12 22h50 anh: "cứ 2 tiếng xem lại tất cả các căn nhập mới, rà soát toàn bộ thông tin, căn nào thiếu thì đối chiếu rồi bổ sung;
// căn cũ cũng nhập lại cho đầy đủ, không biết thì hỏi lại" → soatCan(): mỗi 2 tiếng rà MỌI căn còn hàng (căn mới trước):
// 1) tự điền theo sổ mặt bằng / căn cùng trục (loại, DT, hướng, view), 2) SĐT người đăng theo tên, 3) còn thiếu → hỏi người đăng (zalo_out hoi_lai kèm "còn thiếu").
/* ===== XÁC MINH NGƯỜI ĐĂNG (27/12 9h35 anh: Tuân Phạm "Căn này a k có nắm" GH3.02.28 — nhập sai người đăng → hỏi lại sai người) =====
   Gốc: trước tiện ích 2.0.59 tin ANH tự đăng trong nhóm (bên phải, Zalo không hiện tên) bị gán tên người nhắn ngay trước → người đăng sai,
   rồi 26/12 22h tự điền SĐT theo tên đó, sáng 27/12 hỏi theo. Luật: chỉ nhắn NGƯỜI ĐĂNG khi đã xác minh (tìm mã căn trong Zalo thấy đúng
   người đó gửi bài, hoặc bài nhập sau 2.0.59); chưa xác minh thì giữ lại, không nhắn riêng, không hỏi trong nhóm. Chủ nhà (owner_phone) vẫn hỏi. */
const XM_CUT = "2026-12-27T01:30:00Z";
let XMC = null, XMC_AT = 0;
async function xacMinhSet() {
  if (XMC && Date.now() - XMC_AT < 5 * 60e3) return XMC;
  const ok = new Set(), da = new Set();
  const { data: X } = await allRows(() => sb.from("assist_log").select("ref").eq("kind", "xacminh").order("at"), 3000);
  const { data: I } = await allRows(() => sb.from("zalo_inbox").select("unit_ids").gte("created_at", XM_CUT).not("unit_ids", "is", null).neq("sender", "ANH").order("id", { ascending: false }), 2000);
  (I || []).forEach(x => (x.unit_ids || []).forEach(id => ok.add(id)));
  (X || []).forEach(x => { const id = x.ref?.unit; if (!id) return; da.add(id); if (["dung", "sua"].includes(x.ref?.kq)) ok.add(id); if (x.ref?.kq === "sai_nguoi") { ok.delete(id); da.delete(id); } });
  XMC = { ok, da }; XMC_AT = Date.now(); return XMC;
}
const tenK = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/(\+?84|0)[\d.\s]{6,}.*$/, "").replace(/\.{2,}.*$/, "").replace(/^(sales?|sl)\s+/, "").replace(/[^a-z]/g, "");
let soatAt = 0;
async function soatCan() {
  if (Date.now() - soatAt < 2 * 3600e3) return; soatAt = Date.now();
  const { data: LS } = await sb.from("assist_log").select("at").eq("kind", "soat").order("at", { ascending: false }).limit(1);
  if (LS?.[0] && Date.now() - new Date(LS[0].at) < 2 * 3600e3 - 60e3) { soatAt = new Date(LS[0].at).getTime(); return; }
  const { data: U } = await allRows(() => sb.from("units").select("id,code,tower,deal,type,area,price,dir,view,furnish,photos,details,created_at,hot").eq("status", "ok").eq("pending", false).order("created_at", { ascending: false }), 1000);
  const { data: PV } = await sb.from("unit_private").select("unit_id,poster_name,poster_phone,owner_phone").in("unit_id", (U || []).map(u => u.id));
  const PM = Object.fromEntries((PV || []).map(x => [x.unit_id, x]));
  let dien = 0, sdt = 0, giu = 0; const can = []; const XM = await xacMinhSet();
  // 27/12 19h51 anh: ảnh phải rõ nét. Đo ảnh đầu của từng căn (nhớ kết quả theo link), ảnh < 600px cạnh ngắn = mờ → hỏi người đăng xin ảnh gốc rõ.
  const SZ = (() => { try { return JSON.parse(localStorage.getItem("q9AnhSz") || "{}"); } catch { return {}; } })();
  const doAnh = url => SZ[url] != null ? Promise.resolve(SZ[url]) : new Promise(r => { const i = new Image(); const t = setTimeout(() => r(-1), 15e3); i.onload = () => { clearTimeout(t); r(SZ[url] = Math.min(i.naturalWidth, i.naturalHeight)); }; i.onerror = () => { clearTimeout(t); r(-1); }; i.src = url; });
  const MO = new Set(); await Promise.all((U || []).filter(u => (u.photos || []).length).map(async u => { const s = await doAnh(u.photos[0]); if (s > 0 && s < 600) MO.add(u.id); }));
  try { localStorage.setItem("q9AnhSz", JSON.stringify(SZ)); } catch {}
  for (const u of U || []) {
    if (u.code && (!u.type || !u.area || !u.dir || !u.view)) { const row = { ...u }; const got = await fillStack(row).catch(() => []);
      if (got.length) { const patch = {}; ["type", "area", "dir", "view"].forEach(k => { if (!u[k] && row[k]) patch[k] = row[k]; });
        const { error } = await sb.from("units").update(patch).eq("id", u.id); if (!error) { Object.assign(u, patch); dien++; } } }
    const pv = PM[u.id] || {}; let ph = nPhone(pv.owner_phone) || nPhone(pv.poster_phone);
    if (!ph && pv.poster_name) { ph = await phoneByName(pv.poster_name).catch(() => null); if (ph) { await sb.from("unit_private").update({ poster_phone: ph }).eq("unit_id", u.id); sdt++; } }
    const thieu = [!u.type && "loại căn", !(+u.area > 0) && "diện tích", !(+u.price > 0) && "giá", !u.dir && "hướng ban công", !u.view && "view", !u.furnish && "nội thất", !(u.photos || []).length && "ảnh", MO.has(u.id) && "ảnh gốc rõ nét (ảnh đang có bị mờ)", !u.details && (u.deal === "ban" ? "pháp lý" : "cọc mấy tháng")].filter(Boolean);
    if (thieu.length && ph && u.code && !nPhone(pv.owner_phone) && !XM.ok.has(u.id)) { giu++; continue; }   // 27/12: người đăng chưa xác minh → chưa hỏi
    if (thieu.length && ph && u.code && !NO_MSG.test(pv.poster_name || "")) can.push({ u, ph, name: pv.owner_phone ? null : pv.poster_name, thieu: thieu.join(", "), chu: !!nPhone(pv.owner_phone) });
  }
  // hỏi bổ sung: gộp theo người đăng, người đã được hỏi 3 ngày qua thì thôi; mỗi lượt tối đa 15 người (Zalo vẫn giãn cách như cũ)
  const day = vnDay(), G = new Map();
  const { data: REC } = await allRows(() => sb.from("zalo_out").select("id,phone,status,day,ref").eq("kind", "hoi_lai").gte("day", vnDay(new Date(Date.now() - 3 * 864e5))).order("id", { ascending: false }), 1000);
  const recent = new Set((REC || []).filter(r => r.status !== "queued" && r.status !== "fail").map(r => r.phone));
  for (const c of can) { if (recent.has(c.ph)) continue;
    if (!G.has(c.ph)) G.set(c.ph, { day, kind: "hoi_lai", phone: c.ph, name: c.name || null, ref: { u: [], role: c.chu ? "chu" : "sales", bo_sung: true } });
    const g = G.get(c.ph); if (g.ref.u.length < 6) g.ref.u.push({ id: c.u.id, ma: c.u.code, loai: (c.u.type || "") + (+c.u.area ? " " + c.u.area + "m²" : ""), gia: (c.u.deal === "thue" ? "thuê " : "bán ") + fmtPrice(c.u.price, c.u.deal), thieu: c.thieu }); }
  let hoi = 0;
  for (const g of [...G.values()].slice(0, 15)) {
    const q = (REC || []).find(r => r.phone === g.phone && r.status === "queued" && r.day === day);
    if (q) { const ids = new Set((q.ref?.u || []).map(x => x.id)); const u2 = [...(q.ref?.u || []), ...g.ref.u.filter(x => !ids.has(x.id))].slice(0, 8);
      await sb.from("zalo_out").update({ ref: { ...(q.ref || {}), u: u2, bo_sung: true } }).eq("id", q.id); }
    else { const { error } = await sb.from("zalo_out").insert(g); if (error) continue; }
    hoi++; }
  await sb.from("assist_log").insert({ kind: "soat", body: `Rà soát ${(U || []).length} căn: tự điền ${dien} căn theo mặt bằng/căn cùng trục, điền SĐT ${sdt} căn, ${MO.size} căn ảnh mờ (xin ảnh gốc), xếp hỏi bổ sung ${hoi} người đăng (${can.length} căn còn thiếu có SĐT; ${giu} căn chờ xác minh người đăng, chưa hỏi)`, done: true });
}
async function buildOut() {
  if (Date.now() - builtAt < 30 * 60e3) return; builtAt = Date.now();
  try { await fillPhones(); } catch {}
  try { await soatCan(); } catch (e) { console.warn("soat", e); }
  const day = vnDay(), rows = [], now = Date.now();
  // 1. Hỏi còn/hết: căn tới hạn, chưa nhắn lượt này, có SĐT người nắm
  const { data: F } = await sb.rpc("follow_list");
  // 24/12 anh chốt trọng số A-B-C-D: căn hạng A hỏi lại trước
  const { data: SCR } = await sb.from("unit_scores").select("unit_id,grade"); const GR = Object.fromEntries((SCR || []).map(x => [x.unit_id, x.grade]));
  (F || []).sort((a, b) => (GR[a.id] || "E").localeCompare(GR[b.id] || "E"));
  // 25/12 17h07 anh: "mấy này là sales mà, có phân biệt được chủ không?" → người đăng trong 3 nhóm An Tín Gia mặc định là SALES;
  // chỉ coi là CHỦ khi tên Zalo/danh bạ dạng "CN …"/"Chủ …" hoặc sổ Khách & chủ ghi số này là chủ nhà
  const { data: CHU } = await allRows(() => sb.from("leads").select("phone").eq("who", "chu").order("id", { ascending: false }), 3000);
  const chuSet = new Set((CHU || []).map(x => nPhone(x.phone)).filter(Boolean));
  const roleOf = (ph, nm) => (chuSet.has(ph) || /^\s*(cn|chủ|chu)\b/i.test(String(nm || ""))) ? "chu" : "sales";
  const G = new Map(), NOPH = [];
  const XM = await xacMinhSet(); let XMg = 0;
  const { data: FPV } = (F || []).length ? await sb.from("unit_private").select("unit_id,owner_phone").in("unit_id", (F || []).map(f => f.id)) : { data: [] };
  const OWN = new Set((FPV || []).filter(x => nPhone(x.owner_phone)).map(x => x.unit_id));
  for (const f of F || []) {
    if (new Date(f.due_at) > now) continue;
    if (!OWN.has(f.id) && !XM.ok.has(f.id)) XMg++;   // 27/12 20h13 anh: căn tới hạn thì nhắn thẳng người gửi hàng / chủ, KHÔNG giữ lại chờ xác minh (người trả lời "không nắm" thì naoSuaSai tự sửa nguồn)
    if (f.last_result && ["da_hoi", "khong_tra_loi"].includes(f.last_result) && new Date(f.last_result_at) > new Date(f.last_at) && now - new Date(f.last_result_at) < 2 * 864e5) continue;
    // 26/12 22h34 anh: "web báo căn cần hỏi lại thì xử lý luôn" → người đăng thiếu SĐT: tìm SĐT theo tên (tin nhóm/sổ căn); vẫn không có → hỏi ngay trong nhóm (NOPH)
    let ph = nPhone(f.ask_phone); if (NO_MSG.test(f.ask_name || "")) continue;
    if (!ph && f.ask_name) { ph = await phoneByName(f.ask_name).catch(() => null) || ""; if (ph) f.ask_phone = ph; }
    if (!ph) { NOPH.push(f); continue; }
    if (!G.has(ph)) G.set(ph, { day, kind: "hoi_lai", phone: ph, name: f.ask_name || null, ref: { u: [], role: roleOf(ph, f.ask_name) } });
    const g = G.get(ph); if (g.ref.u.length < 8) g.ref.u.push({ id: f.id, han: 1, ma: f.code || "Toà " + f.tower, loai: f.type + (+f.area ? " " + f.area + "m²" : ""), gia: (f.deal === "thue" ? "thuê " : "bán ") + fmtPrice(f.price, f.deal) });
  }
  const HL = [...G.values()].slice(0, 30);
  // 18/12 (anh dặn): hỏi lại thì hỏi luôn mục căn còn THIẾU (hướng, view, nội thất, ảnh, khai thác) để trợ lý điền
  const ids = HL.flatMap(g => g.ref.u.map(u => u.id));
  if (ids.length) { const { data: UU } = await sb.from("units").select("id,dir,view,furnish,photos,details").in("id", ids);
    const MI = {}; (UU || []).forEach(x => MI[x.id] = [!x.dir && "hướng ban công", !x.view && "view", !x.furnish && "nội thất", !(x.photos || []).length && "ảnh", !x.details && (x.deal === "ban" ? "pháp lý" : "cọc mấy tháng")].filter(Boolean).join(", "));
    HL.forEach(g => g.ref.u.forEach(u => { if (MI[u.id]) u.thieu = MI[u.id]; })); }
  rows.push(...HL);
  // 26/12 15h13 anh: hỏi còn/hết được nói "đang có khách quan tâm" → CHỈ khi sổ có khách thật (đang chăm, có nhu cầu) khớp loại căn đó (fitNeed)
  try { const { data: KH } = await sb.from("leads").select("need").eq("who", "khach").in("status", ["da_nhan", "dang_cham", "co_nhu_cau"]).gte("updated_at", new Date(now - 14 * 864e5).toISOString()).not("need", "is", null).limit(80);
    const UA = await unitsForAI(), CK = new Set();
    for (const l of KH || []) { const f = fitNeed(UA, l.need); if (f.units !== UA && f.units.length && f.units.length <= 25) f.units.forEach(u => CK.add(u.id)); }
    HL.forEach(g => { g.ref.u.forEach(u => { if (CK.has(u.id)) u.co_khach = true; }); if (g.ref.u.some(u => u.co_khach)) g.ref.khach = true; }); } catch {}
  // 26/12 15h13 anh: hỏi còn/hết có thể "nhắn trả lời trực tiếp ngay trong nhóm". Cách em chọn: nhắn riêng trước; quá 12 tiếng người đăng
  // chưa trả lời (và căn chưa được cập nhật) → hỏi 1 lần trong đúng nhóm An Tín Gia đã đăng căn, mỗi căn 1 lần, tối đa 6 tin nhóm/ngày.
  try { const NHOM = ["Cho Thuê An Tín Gia", "Trực tiếp chủ chuyên viên An Tín Gia", "Liên kết An Tín Gia"];
    // follow_list không trả "da_hoi" → đọc thẳng unit_checks: lần cuối là "da_hoi" cách 12 tiếng–3 ngày, sau đó chưa có kết quả nào khác
    const { data: CHK } = await allRows(() => sb.from("unit_checks").select("unit_id,at,result").gte("at", new Date(now - 3 * 864e5).toISOString()).order("at", { ascending: false }), 1000);
    const lastC = {}; (CHK || []).forEach(c => { if (!lastC[c.unit_id]) lastC[c.unit_id] = c; });
    const cand = (F || []).filter(f => { const c = lastC[f.id]; if (!c || c.result !== "da_hoi" || now - new Date(c.at) < 12 * 3600e3 || !f.code || new Date(f.due_at) > now) return false; f.last_result_at = c.at; return true; });
    for (const f of NOPH) if (f.code && !cand.includes(f)) { f.last_result_at = new Date(now - 864e5).toISOString(); cand.push(f); }   // không có SĐT → hỏi trong nhóm luôn
    if (cand.length) {
      const { data: SRC } = await sb.from("units").select("id,source").in("id", cand.map(f => f.id));
      const SM = Object.fromEntries((SRC || []).map(x => [x.id, x.source]));
      const { data: OLD } = await sb.from("zalo_out").select("phone,day").like("phone", "grp:%").neq("status", "fail").gte("day", vnDay(new Date(now - 10 * 864e5)));
      const done = new Set((OLD || []).map(o => o.phone)), today = (OLD || []).filter(o => o.day === day).length;
      let n = today;
      for (const f of cand) { if (n >= 12) break;   // 26/12 22h34: 6 → 12 tin nhóm/ngày vì căn thiếu SĐT người đăng cũng hỏi trong nhóm
        const grp = SM[f.id]; if (!NHOM.includes(grp) || done.has("grp:" + f.id)) continue;   // 27/12 20h: dòng này từng dính vào ghi chú (26/12 22h35) → hỏi trong nhóm không chạy
        // người đăng đã trả lời riêng sau lần hỏi → thôi
        const { data: O } = await sb.from("zalo_out").select("conv").eq("phone", nPhone(f.ask_phone) || "-").eq("kind", "hoi_lai").eq("status", "sent").not("conv", "is", null).limit(3);
        const cv = [...new Set((O || []).map(o => o.conv))];
        if (cv.length) { const { count } = await sb.from("zalo_chat_log").select("conv", { count: "exact", head: true }).in("conv", cv).eq("dir", "in").gte("at", f.last_result_at); if (count) continue; }
        const u = { id: f.id, ma: f.code, loai: f.type + (+f.area ? " " + f.area + "m²" : ""), gia: (f.deal === "thue" ? "thuê " : "bán ") + fmtPrice(f.price, f.deal), co_khach: HL.some(g => g.ref.u.some(x => x.id === f.id && x.co_khach)) };
        rows.push({ day, kind: "hoi_lai", phone: "grp:" + f.id, name: grp, ref: { grp, poster: f.ask_name || "", u: [u], role: roleOf(nPhone(f.ask_phone), f.ask_name), khach: u.co_khach || undefined } }); n++; } } } catch (e) { console.warn("hoi nhom", e); }
  // 0. (anh dặn 18/12 1h) "Việc anh cần làm · Tới hẹn hôm nay": khách/chủ tới hẹn (due_at ≤ hết hôm nay) → nhắn trước, làm xong trước 21h
  const endDay = new Date(new Date(day + "T23:59:59+07:00")).toISOString();
  const { data: D } = await sb.from("leads").select("id,phone,name,who,status").lte("due_at", endDay).not("status", "in", "(da_chot,khong_nhu_cau)").order("due_at").limit(40);
  (D || []).filter(l => nPhone(l.phone) && l.who !== "sales" && !NO_MSG.test(l.name || "")).forEach(l => rows.push({ day, kind: "cham", phone: nPhone(l.phone), name: l.name, ref: { lead_id: l.id, hen: true } }));
  // 2. Chăm khách cũ + 3. khai thác chủ (sổ Khách & chủ)
  const old = d => new Date(now - d * 864e5).toISOString();
  const { data: K } = await sb.from("leads").select("id,phone,name,who,status,need,note,contacted_at,due_at").eq("who", "khach").in("status", ["da_nhan", "dang_cham", "co_nhu_cau"])
    .or(`contacted_at.is.null,contacted_at.lt.${old(1)}`)   /* 26/12 22h28 anh duyệt: khách nhận căn 1 ngày chưa trả lời → nhắn lần 2 (trước 2 ngày) */.order("contacted_at", { ascending: true, nullsFirst: true }).limit(40);
  (K || []).filter(l => nPhone(l.phone) && !NO_MSG.test(l.name || "") && String(l.need || "").trim() /* 25/12 23h: không biết họ cần gì = không có việc kế tiếp → không nhắn */ && (!l.due_at || new Date(l.due_at) < now + 12 * 3600e3)).slice(0, 15)
    .forEach(l => rows.push({ day, kind: "cham", phone: nPhone(l.phone), name: l.name, ref: { lead_id: l.id } }));
  const { data: C } = await sb.from("leads").select("id,phone,name,status,contacted_at").eq("who", "chu").in("status", ["moi", "da_nhan", "dang_cham"])
    .or(`contacted_at.is.null,contacted_at.lt.${old(3)}`)   /* chủ hạng A/B: mỗi 3 ngày */.order("contacted_at", { ascending: true, nullsFirst: true }).limit(20);
  (C || []).filter(l => nPhone(l.phone) && !NO_MSG.test(l.name || "")).slice(0, 10).forEach(l => rows.push({ day, kind: "khai_thac", phone: nPhone(l.phone), name: l.name, ref: { lead_id: l.id } }));
  // 27/12 20h: soatCan có thể đã xếp dòng hỏi bổ sung (queued) cho cùng người trong ngày → ignoreDuplicates làm rơi lượt hỏi còn/hết. Gộp căn vào dòng đang chờ.
  { const hl = rows.filter(r => r.kind === "hoi_lai" && !/^grp:/.test(r.phone));
    if (hl.length) { const { data: Q } = await sb.from("zalo_out").select("id,phone,ref").eq("day", day).eq("kind", "hoi_lai").eq("status", "queued").in("phone", hl.map(r => r.phone));
      for (const q of Q || []) { const r = hl.find(x => x.phone === q.phone); if (!r) continue; const ids = new Set((q.ref?.u || []).map(x => x.id));
        const hn = new Set((r.ref?.u || []).map(x => x.id)), u2 = [...(q.ref?.u || []).map(x => hn.has(x.id) ? { ...x, han: 1 } : x), ...(r.ref?.u || []).filter(x => !ids.has(x.id))].slice(0, 10); await sb.from("zalo_out").update({ ref: { ...(q.ref || {}), u: u2 } }).eq("id", q.id); } } }
  if (rows.length) await sb.from("zalo_out").upsert(rows, { onConflict: "day,kind,phone", ignoreDuplicates: true });
}
// 25/12 anh dặn: hỏi/nhắn sao để người ta biết là ANH đang hỏi chứ không phải AI → mỗi lần nhắn đọc các tin ANH TỰ GÕ gần đây
// (tin "out" trong Zalo không phải do trợ lý gửi) để bắt chước ngôn từ, ngữ điệu, độ dài. Tự học dần theo tin mới của anh.
let VOICE = null, VOICE_AT = 0;
async function anhVoice() {
  if (VOICE && Date.now() - VOICE_AT < 30 * 60e3) return VOICE;
  const since = new Date(Date.now() - 21 * 864e5).toISOString(), norm = t => String(t || "").replace(/\s+/g, " ").trim();
  // 25/12 23h: chỉ học giọng từ hội thoại công việc (khách/chủ/sales), bỏ chat riêng, nhóm bạn bè, người nhà
  const { data: WK } = await allRows(() => sb.from("zalo_chat").select("conv").in("who", ["khac", "nha"]).order("conv"), 3000);
  const notWork = new Set((WK || []).map(x => x.conv));
  const [{ data: O }, { data: Z }, { data: Bt }] = await Promise.all([
    sb.from("zalo_chat_log").select("conv,body,ext").eq("dir", "out").gte("at", since).order("at", { ascending: false }).limit(600),
    sb.from("zalo_out").select("body").not("body", "is", null).gte("created_at", since).limit(800),
    sb.from("zalo_chat_log").select("body").like("ext", "bot:%").gte("at", since).limit(800)]);
  const bot = [...(Z || []), ...(Bt || [])].map(x => norm(x.body)).filter(b => b.length > 5);
  const seen = new Set();
  VOICE = (O || []).filter(r => !/^bot:/.test(r.ext || "") && !notWork.has(r.conv)).map(r => norm(r.body))
    .filter(t => t.length >= 6 && t.length <= 280 && !/^\[/.test(t) && !/https?:\/\/|[☘🏠👉📐💰🧭]/u.test(t) && !bot.some(b => b.includes(t) || t.includes(b.slice(0, 40))))
    .filter(t => !seen.has(t) && seen.add(t)).slice(0, 40).map(t => t.replace(/(?:\+?84|0)\d[\d .]{7,11}\d/g, "***").replace(/(^|\s)(anh|chị|chi|a|c|em|e|cô|chú)\s+[A-ZĐÂĂÊÔƠƯÁÀẢÃẠ][\p{L}]*/gu, "$1$2 X"));   // không đưa tên người khác cho AI
  VOICE_AT = Date.now(); return VOICE;
}
// 25/12 9h anh báo (chị Tuyền bị gọi "anh" + gửi căn bán cho khách cần thuê; Btee nói "tìm được rồi" vẫn bị hỏi):
// trước khi nhắn phải đọc ĐỦ tin Zalo thật của người đó. Gộp lead_msgs + zalo_chat_log theo hội thoại đã từng nhắn SĐT này.
async function zaloHist(phone) {
  if (!phone) return { msgs: [], name: "" };
  const { data: O } = await sb.from("zalo_out").select("conv,name").eq("phone", phone).not("conv", "is", null).limit(20);
  const convs = [...new Set((O || []).map(o => o.conv).filter(Boolean))]; if (!convs.length) return { msgs: [], name: "" };
  const { data: Lg } = await sb.from("zalo_chat_log").select("dir,body,at").in("conv", convs).in("dir", ["in", "out"]).order("at", { ascending: false }).limit(30);
  const { data: Z } = await sb.from("zalo_chat").select("name").in("conv", convs).limit(1);
  return { msgs: (Lg || []).reverse().map(m => ({ dir: m.dir, text: m.body, at: m.at })), name: Z?.[0]?.name || "" };
}
function mergeHist(a, b) {
  const k = m => m.dir + "|" + String(m.text || "").replace(/\s+/g, " ").slice(0, 80);
  const seen = new Set(), all = [...a, ...b].filter(m => m && String(m.text || "").trim()).sort((x, y) => String(x.at || "").localeCompare(String(y.at || "")));
  return all.filter(m => { const x = k(m); if (seen.has(x)) return false; seen.add(x); return true; }).slice(-30);
}
// khách/chủ đã nói tìm được / không cần → ghi sổ "không nhu cầu" để lần sau không lập việc nhắn nữa
async function stopLead(it, ai) {
  if (!ai?.stop || !it.ref?.lead_id || !/^Họ đã nhắn/.test(String(ai.ly_do || ""))) return;
  const { data: l } = await sb.from("leads").select("note").eq("id", it.ref.lead_id).maybeSingle();
  await sb.from("leads").update({ status: "khong_nhu_cau", due_at: null, note: ((l?.note ? l.note + "\n" : "") + "Trợ lý Zalo " + vnDay() + ": " + ai.ly_do).slice(0, 2000), updated_at: new Date().toISOString() }).eq("id", it.ref.lead_id).then(() => {}, () => {});
}
// 1.9.8: tiện ích mở hội thoại, đọc TIN THẬT rồi hỏi lại web → web soạn lại theo đúng lịch sử + tên Zalo (xưng hô) hoặc bỏ không nhắn
// 26/12 20h37 ANH CHỐT MẪU khai thác chủ (lần đầu): "Cho em hỏi căn (mã căn) có cho thuê hay bán không ạ! Nếu có cho e xin thông tin chào khách nha"
// → dùng NGUYÊN câu này, không qua AI. Mã căn lấy y như trong tin TTM ("Mã căn : S205.1702"), nhiều căn thì nối bằng dấu phẩy.
// 01/01/2027 23h24 anh: "nhắn hỏi căn còn hết, người ta nhìn vô là biết AI liền… anh ơi, chị ơi, em ơi, căn này còn không, để em gửi khách". Câu cố định, không qua AI (thay luật 25/12 cho riêng câu hỏi còn hết)
export function conTpl(it, goi) {
  const L = (it?.ref?.u || []).filter(u => u.ma); if (it?.kind !== "hoi_lai" || it.ref?.grp || it.ref?.hen_chu || !L.length || L.every(u => u.thieu)) return "";
  const [g, x0] = String(goi || "").split("/"), x = x0 || (g === "em" ? "anh" : "em"), ten = u => [u.ma, String(u.loai || "").replace(/\s+\d+(?:[.,]\d+)?\s*m²/, "").trim(), String(u.gia || "").replace(/^(?:thuê|bán)\s+/, "")].filter(Boolean).join(" "), m = L.length > 1;
  return `${g ? g[0].toUpperCase() + g.slice(1) + " ơi, " : ""}${m ? "mấy căn này" : "căn " + ten(L[0])} còn không${g ? `, để ${x} gửi khách` : " ạ, để gửi khách"}${m ? "\n" + L.map(ten).join("\n") : ""}`.replace(/^\p{Ll}/u, c => c.toUpperCase());
}
export function khaiTpl(it) {
  // 27/12 8h10 anh: chủ từ FB thì khai thác như cách anh làm (AI soạn theo giọng anh); mẫu này CHỈ cho chủ nhóm TTM
  if (it?.ref?.src === "FB") return "";
  const need = String(it?.ref?.need || "");
  let codes = [...need.matchAll(/m[ãa]\s*c[ăa]n\s*[:：]?\s*([A-Za-z]{1,3}\d{0,3}(?:[.\s-]?\d{1,4}){1,3})/gi)].map(m => m[1].trim().toUpperCase().replace(/\s+/g, "."));
  if (!codes.length) codes = (need.toUpperCase().match(/\b[A-Z]{1,3}\d{0,3}(?:\.(?:\d{1,4}|XX)){1,3}\b/g) || []).map(c => c.replace(/XX$/, "xx"));
  if (it?.ref?.moi_can) codes = String(it.ref.moi_can).split(/[,\s]+/).filter(Boolean);
  codes = [...new Set(codes)].slice(0, 4);
  if (!codes.length) return "";
  return `Cho em hỏi căn ${codes.join(", ")} có cho thuê hay bán không ạ! Nếu có cho e xin thông tin chào khách nha`;
}
function boDaiTu(t) {
  if (!t) return t;
  const L = "(?<!\\p{L})", R = "(?!\\p{L})";
  t = String(t).replace(new RegExp(`${L}(?:anh\\s*\\/?\\s*chị|a\\s*\\/\\s*c|anh chị)${R}\\s*`, "giu"), "")
    .replace(new RegExp(`${L}bên\\s+(?:em|e)${R}`, "giu"), "bên này")
    .replace(new RegExp(`${L}(để|cho|rồi|thì)\\s+(?:em|e)\\s+(?=hẹn|gửi|check|báo|tìm|lấy|xin|sắp|giữ|dẫn)`, "giu"), "$1 ")
    .replace(new RegExp(`(^|[.!?\\n]\\s*)(?:em|e)\\s+(?=hẹn|gửi|check|báo|tìm|lấy|xin|có)`, "giu"), "$1")
    .replace(new RegExp(`${L}(?:anh|chị|em|a|c|e)\\s+(?=ưng|thích|cần|muốn|xem|coi|thấy|ok)`, "giu"), "")
    .replace(new RegExp(`${L}nhé${R}`, "gu"), "nha");
  return trungTinh(t).split("\n").map(x => x.trim().replace(/^\p{Ll}/u, c => c.toUpperCase())).join("\n");
}
// bỏ đại từ khi chưa biết anh hay chị: "Anh ơi, căn X của anh hiện anh có cho thuê k a, cho e xin…" → "Căn X hiện có cho thuê k ạ, cho xin…"
function trungTinh(t) {
  const P = "(?:anh|chị|chi|em|a|c|e)";
  return String(t).replace(new RegExp(`^\\s*(?:dạ\\s+)?${P}(?:\\s+[\\p{Lu}][\\p{L}]*){0,2}\\s+ơi\\s*[,!.]?\\s*`, "iu"), "")
    .replace(new RegExp(`\\s+(?:của|bên)\\s+${P}(?=[\\s,.?!]|$)`, "giu"), "")
    .replace(new RegExp(`\\b(hiện|giờ|còn)\\s+${P}\\s+(?=có|còn|cho|muốn|định|tính)`, "giu"), "$1 ")
    .replace(new RegExp(`\\b(?:k|không|ko)\\s+${P}(?=[\\s,.?!]|$)`, "giu"), "k ạ")
    .replace(new RegExp(`\\bcho\\s+${P}\\s+xin\\b`, "giu"), "cho xin")
    .replace(new RegExp(`\\s+${P}\\s+(?=nha|nhé|ạ)`, "giu"), " ")
    .replace(new RegExp(`(nha|nhé|ạ)\\s+${P}(?=[\\s,.?!]|$)`, "giu"), "$1")
    .replace(new RegExp(`(\\s)(?:em|e)\\s+(?=thấy|xin|hỏi|muốn|gửi|check)`, "giu"), "$1")
    .replace(/\s*(?:để|cho)\s+(?:em|e|a|anh)\s+(?:chào|báo|gửi)\s+khách(?:\s+(?:nhé|nha|ạ))?/giu, " nha").replace(/\s+(?:bên|nhà|của)\s+mình\b/giu, "").replace(/\bmình\s+cho\s+(?:em|e)\s+xin\b/giu, "cho xin").replace(/\bmình\s+/giu, "")
    .replace(/không\s+ạ(?=[\s,.?!]|$)/giu, "k ạ").replace(/\bnhé\b/giu, "nha").replace(/\bNếu còn cho thuê,\s*/u, "Còn thì ").replace(/\bnha\s+nha\b/g, "nha")
    .replace(/\bk e(?=[\s,.?!]|$)/g, "k ạ")   // chủ lạ: không đại từ (luật 26/12, lỗi Thanh Van)
    .replace(/\b(hiện|giờ)\s+chủ\s+(?=còn|có)/giu, "$1 ")   // đang nhắn chính chủ thì không nói "chủ còn cho thuê"
    .replace(/\b([A-Z]{1,3}\d{1,2}(?:\.\d{1,4}){2,3})\s+([A-Z]{1,3}\d{3,4})\b/g, "$1")   // "S2.05.1702 S205" lặp mã
    .replace(/k ạ ạ/g, "k ạ").replace(/[ \t]{2,}/g, " ").replace(/^\p{Ll}/u, x => x.toUpperCase()).trim();
}
export { trungTinh, fillPhones, phoneByName };
async function onOutCheck(c) {
  const id = +c.id; if (!id) return {};
  const { data: it } = await sb.from("zalo_out").select("*").eq("id", id).maybeSingle(); if (!it || it.kind === "duyet") return { go: 1 };
  let msgs = (c.msgs || []).filter(m => m && String(m.text || "").trim()).map(m => ({ dir: m.dir === "out" ? "out" : "in", text: String(m.text).slice(0, 800), at: m.at }));
  // 25/12 23h (Quản lý tổng soát): nhắn chủ động phải theo TỪNG NGƯỜI, không theo chỉ tiêu
  { const zt = String(c.title || ""), skip = async why => { await sb.from("zalo_out").update({ status: "skip", err: why }).eq("id", id); return { skip: 1, why }; };
    if (NO_MSG.test(zt)) return skip("Người nhà MTG / người anh dặn không nhắn");
    const last = msgs[msgs.length - 1];
    // họ đang đợi mình trả lời → không chen tin chủ động; đưa lên Việc chờ anh nếu là việc của anh
    if (last && last.dir === "in" && !XAGIAO.test(last.text) && (!last.at || Date.now() - new Date(last.at) < 3 * 864e5)) {
      if (canAnh(last.text)) await sb.from("zalo_chat").update({ escalate: true, why: `Đang đợi anh (${canAnh(last.text)}): ${String(last.text).slice(0, 200)}` }).eq("phone", it.phone).then(() => {}, () => {});
      return skip("Họ đang đợi trả lời tin trước: trả lời trước, không nhắn chủ động chen vào"); }
    // 27/12 8h27 anh: "Sales Huyền Vinhomes" bị nhắn chăm như chủ ("căn của chị còn trống k"). Anh đặt tên gợi nhớ tiền tố Sale/Sales = SALES (chắc chắn):
    // không chăm/khai thác như khách/chủ; ghi sổ lại là sales để khỏi lập việc nữa
    if (["cham", "khai_thac"].includes(it.kind) && (/^\s*sales?\b/i.test(zt) || /^\s*sales?\b/i.test(String(it.name || "")))) {
      if (it.ref?.lead_id) await sb.from("leads").update({ who: "sales", due_at: null, updated_at: new Date().toISOString() }).eq("id", it.ref.lead_id).then(() => {}, () => {});
      return skip("Tên Zalo tiền tố Sales: là sales, không chăm/khai thác như khách/chủ"); }
    // chăm theo hẹn với người sổ ghi CHỦ mà tên Zalo kiểu trang/công ty ("CHO THUÊ CĂN HỘ VINHOME…") → là sales
    if (it.kind === "cham" && it.ref?.hen && /land|vinhome|bđs|bds|nhà đất|real|môi giới|an tín|group|invest|house|home|cho thuê|căn hộ|mua bán/i.test(zt + " " + String(it.name || ""))) {
      if (it.ref?.lead_id) await sb.from("leads").update({ who: "sales", due_at: null, updated_at: new Date().toISOString() }).eq("id", it.ref.lead_id).then(() => {}, () => {});
      return skip("Tên Zalo kiểu trang/công ty môi giới: là sales, không chăm như chủ"); }
    if (["cham", "khai_thac"].includes(it.kind)) { const { data: ZS } = await sb.from("zalo_chat").select("who").eq("phone", it.phone).limit(1);
      if (ZS?.[0]?.who === "sales") return skip("Sổ ghi người này là sales: không chăm như khách/chủ"); }
    // khai thác chủ: tên Zalo kiểu sales/công ty, hoặc 1 SĐT đăng nhiều căn → là sales, không hỏi như chủ
    if (it.kind === "khai_thac" && !/TTM/.test(it.ref?.src || "")) {   // số anh tự gửi vào nhóm TTM = chủ nhà, không đoán lại là sales
      if (/land|vinhome|bđs|bds|nhà đất|real|sales?\b|môi giới|an tín|mtg|group|invest|house|home/i.test(zt)) return skip("Tên Zalo là sales/công ty: không khai thác như chủ");
      const { count } = await sb.from("unit_private").select("unit_id", { count: "exact", head: true }).eq("poster_phone", it.phone);
      if ((count || 0) >= 3) return skip(`SĐT này đăng ${count} căn: là sales, không khai thác như chủ`);
      const { data: ZC } = await sb.from("zalo_chat").select("who").eq("phone", it.phone).limit(1);
      if (ZC?.[0]?.who && ZC[0].who !== "chu") return skip("Sổ ghi người này là " + ZC[0].who + ", không phải chủ"); } }
  let known = "", units = [];
  if (it.ref?.lead_id) {
    const { data: l } = await sb.from("leads").select("name,who,need,note,status,next_step").eq("id", it.ref.lead_id).maybeSingle();
    known = l ? [l.who && "là " + ({ khach: "khách", chu: "chủ nhà", sales: "sales" }[l.who] || l.who), l.need && "nhu cầu/căn: " + l.need, l.note && "ghi chú: " + String(l.note).slice(0, 300), l.next_step && "VIỆC TIẾP THEO anh ghi (làm đúng việc này): " + l.next_step].filter(Boolean).join(". ") : "";
    const { data: M } = await sb.from("lead_msgs").select("dir,body,at").eq("lead_id", it.ref.lead_id).order("at", { ascending: false }).limit(20);
    msgs = mergeHist((M || []).reverse().map(m => ({ dir: m.dir, text: m.body, at: m.at })), msgs);
    if (it.kind === "cham") { UCACHE = null; const tx = msgs.slice(-20).map(m => m.text).join(" "); units = capU(keepNu(it, (await unitsForAI()).filter(u => u.anh >= 1), (A, need) => fitNeed(A, need).units, (l?.need || "") + " " + msgs.filter(m => m.dir === "in").slice(-6).map(m => m.text).join(" ")), 40, tx + " " + (it.ref?.new_unit || "")); }   // 28/12: trước gửi cả giỏ (~106k token)
    if (it.ref?.new_unit) { const nu = units.find(u => u.id === it.ref.new_unit); if (nu) { units = [nu, ...units.filter(u => u !== nu)]; known += `. CĂN MỚI VỀ (id ${nu.id}) có thể hợp nhu cầu, khớp ở: ${it.ref.why || "loại căn, giá, khu"}. Chỉ gửi nếu ĐÚNG thuê/mua họ cần, và giải thích ngắn vì sao hợp.`; } }
  } else if (it.ref?.hua) {   // 26/12: trợ lý đã hứa "để a check lại / có căn gửi" → làm tiếp: gửi căn khớp, không có thì nói thật
    const H = String(it.phone).startsWith("fb:") ? { msgs: [], name: "" } : await zaloHist(it.phone); msgs = H.msgs || [];   // 27/12: bỏ zname (không khai báo trong onOutCheck → lỗi, tin hứa gửi không được kiểm lại)
    if (it.ref.conv && !msgs.length) { const { data: M } = await sb.from("zalo_chat_log").select("dir,body,at").eq("conv", it.ref.conv).in("dir", ["in", "out"]).order("at", { ascending: false }).limit(16); msgs = (M || []).reverse().map(m => ({ dir: m.dir, text: m.body, at: m.at })); }
    const f = fitNeed((await unitsForAI()).filter(u => u.anh >= 1), it.ref.need || "");
    units = f.units.map(({ p, dl, ...u }) => u).slice(0, 40);
    known = `Lần trước em đã hứa tìm căn cho người này. Nhu cầu họ nói: «${String(it.ref.need || "").slice(0, 300)}». ${f.note || ""} Giờ nhắn tiếp: gửi căn khớp nhất (tối đa 2), hoặc nếu không có thì nói thật chưa có căn đúng ý, có em báo liền. Không chào lại, không hỏi lại điều họ đã nói.`;
  } else if (it.ref?.src) known = `là chủ nhà (SĐT lấy từ tin trong nhóm ${it.ref.src}). Khai thác ĐỦ TỪNG căn trong tin gốc (có nhiều căn thì hỏi đủ các căn, ghi đủ mã): mã căn, giá, nội thất, cọc, pháp lý. Tin gốc: ${String(it.ref.need || "").replace(/(?:\+?84|0)[35789][\d.\s-]{8,12}/g, "***").slice(0, 1200)}`;
  else units = (it.ref?.u || []).map(u => ({ id: u.id, ma: u.ma, loai: u.loai, gia: u.gia, con_thieu: u.thieu || "", co_khach: !!u.co_khach }));
  if (it.kind === "hoi_lai") known = (it.ref?.role === "chu"
    ? "là CHỦ NHÀ của các căn trong danh sách (được nói 'căn của anh/chị')."
    : "là SALES/môi giới đăng các căn này trong nhóm Zalo An Tín Gia, KHÔNG phải chủ nhà. Nhắn kiểu sales với sales: 'căn … chị đăng', 'căn … bên chị', KHÔNG nói 'căn của chị', không hỏi như hỏi chủ. Sales nói căn đó không liên kết/không chia thì thôi, không nài.")
    + " BẮT BUỘC ghi ĐỦ mã căn y như cột 'ma' (vd S3.05.12.08, không rút gọn thành S3.05 hay 'căn BS')."
    + (it.ref?.khach ? " Căn có co_khach=true là căn sổ đang có khách thật tìm đúng loại này: được hỏi kèm 'bên e đang có khách quan tâm căn này', hỏi giá còn thương lượng không, xem nhà trước bao lâu. Căn khác thì KHÔNG nhắc khách." : " KHÔNG nhắc tới khách (sổ chưa có khách thật cho căn này): hỏi giờ xem nhà, nội thất, giá còn thương lượng không.")
  // 26/12 20h25: tin khai thác THẬT được soạn ở đây (sau khi mở Zalo), trước đó không xét xưng hô → 6/6 tin 19h38–20h23 vẫn "Anh ơi/chị ơi… của anh"
  const ktMoi = it.kind === "khai_thac" && !it.ref?.moi_can && !(msgs || []).some(m => m.dir === "out");
  if (it.kind === "khai_thac" && !(msgs || []).some(m => m.dir === "out")) { const tp = khaiTpl(it);
    if (tp) { await sb.from("zalo_out").update({ body: tp }).eq("id", id); return { text: tp, items: [], ask: "" }; } }
  if (ktMoi) known += " ĐANG NHẮN THẲNG CHỦ NHÀ lần đầu, CHƯA BIẾT anh hay chị: KHÔNG dùng đại từ nào (anh/chị/em/a/c/e), không gọi tên, không mở đầu “… ơi”, KHÔNG nói “chủ” ở ngôi thứ ba (người này CHÍNH LÀ chủ), ghi mã căn ĐÚNG 1 lần y như trong tin gốc (vd S205.1702, không đổi thành S2.05.1702, không lặp mã). Mẫu: “Căn S205.1702 2PN Rainbow hiện có cho thuê hay bán k ạ? Có thì cho xin giá, nội thất, cọc với lịch xem nha”. Cấm “mình”, “bạn”, “không ạ”, cấm nói “chào khách/có khách”.";
  // 28/12: soạn lại sau khi đọc Zalo thật trước đây KHÔNG biết xưng hô đã chốt, không qua chốt chặn → "bên e đăng… k e?" gửi cho người anh gọi anh
  const gx = await goiOfConv(it.ref?.conv || ("u-" + String(c.title || it.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]/g, "")), msgs).catch(() => ({ goi: "" }));
  if (gx.goi && !["anh", "chị", "em"].includes(gx.goi) && !GOI_DU_OK) { await sb.from("zalo_out").update({ status: "skip", err: `Xưng hô "${gx.goi}": AI chưa được nhắn người này, để anh` }).eq("id", id); return { skip: 1, why: "xưng hô " + gx.goi }; }   // 31/12 khoá xưng hô
  { const tp = conTpl(it, gx.goi); if (tp) { await sb.from("zalo_out").update({ body: tp }).eq("id", id); return { text: tp, items: [], ask: "" }; } }
  let ai;
  try { const { data, error } = await sb.functions.invoke("ai-hoi", { body: { goi: gx.goi, xung: gx.xung, goi_so: 1, mode: "out", kind: it.ref?.new_unit ? "can_moi" : it.kind === "hua" ? "cham" : it.kind, name: it.name, zname: String(c.title || "").slice(0, 80), known, msgs, units, giong: await anhVoice().catch(() => []) } });
    if (error || data?.error) throw new Error(data?.error || error.message); ai = data; }
  catch (e) { return { go: 1 }; }   // lỗi soạn lại → dùng tin đã soạn (đã qua luật cứng ở máy chủ)
  let text = String(ai.send || "").trim().slice(0, 1800);
  if (ktMoi && text) text = trungTinh(text);
  // 25/12: hỏi lại mà tin không có đủ mã căn (AI viết "S3.05", "căn BS") → chèn mã căn đầy đủ
  if (it.kind === "hoi_lai" && text) { const miss = (it.ref?.u || []).filter(u => u.ma && !/^Toà/.test(u.ma) && !text.replace(/\s/g, "").includes(String(u.ma).replace(/\s/g, "")));
    for (const u of miss) { let hit = false;   // mã rút gọn (S3.05) → thay bằng mã đủ
      text = text.replace(/\b[A-Z]{1,3}\d{0,2}(?:\.\d{1,3}){1,3}\b/g, t => (!hit && String(u.ma).startsWith(t) && t !== u.ma) ? (hit = true, u.ma) : t); u._ok = hit; }
    const still = miss.filter(u => !u._ok);
    if (still.length && still.length === (it.ref?.u || []).length) text = text.replace(/^([^,\n]{0,25},\s*)?/, (m) => m + `căn ${still.map(u => u.ma).join(", ")}: `); }
  // 27/12 8h41: tin chăm vẫn mở đầu "Chị Thảo ơi," / "Chị ơi," / "Chào chị White House, em Thuận đây ạ." → cắt lời gọi + tự giới thiệu (luật 25/12 22h)
  if (text) { text = String(text).replace(/^\s*(?:dạ\s*)?(?:chào\s+(?:anh|chị|em|a|c|e)(?:\s+[\p{L}\d]+){0,3}\s*[,!.]|(?:anh|chị|em|a|c|e)(?:\s+[\p{L}\d]+){0,2}\s+ơi\s*[,!.]?)\s*/iu, "")
      .replace(/^\s*(?:em\s+(?:là\s+)?thuận(?:\s+đây)?(?:\s+ạ)?|em\s+bên\s+[^,.]{0,30})\s*[,.!]\s*/iu, "").replace(/^\s*[\p{Ll}]/u, c => c.toUpperCase()); }
  if (ai.skip || !text) { await sb.from("zalo_out").update({ status: "skip", err: "Đọc Zalo thật: " + String(ai.ly_do || "không cần nhắn").slice(0, 280) }).eq("id", id); await stopLead(it, ai); return { skip: 1, why: ai.ly_do }; }
  const items = it.kind === "cham" || it.kind === "hua" ? unitItems(ai.ids, ai.mo_ta).slice(0, 2) : []; let ask = items.length ? String(ai.hoi || "").trim().slice(0, 400) : "";
  { if (!gx.goi && saiGoi([text, ask].join("\n"), "")) { text = boDaiTu(text); ask = boDaiTu(ask); }
    const bad = saiGoi([text, ask, ...items.map(x => x.text)].filter(Boolean).join("\n"), gx.goi);
    if (bad) { sb.from("assist_log").insert({ kind: "nao", body: `[outcheck] bản soạn lại sai xưng hô (${bad}) → dùng bản đã duyệt`, done: true }).then(() => {}, () => {}); return { go: 1 }; } }
  await sb.from("zalo_out").update({ body: [text, ...items.map(x => x.text), ask].filter(Boolean).join("\n\n").slice(0, 4000) }).eq("id", id);
  return { text, items, ask };
}
// 27/12 14h34 anh: "em cứ nghĩ mình là người sale". Vòng SOÁT SÓT NGƯỜI (30 phút/lần): ai để SĐT trong 3 ngày (khách/chủ, không phải sales,
// chưa chốt/không nhu cầu) mà Zalo chưa có việc nhắn nào sống (đã gửi / đang chờ / não bỏ qua có lý do) → tự xếp việc nhắn.
// Việc bị CHẶN (xưng hô, chốt chặn) không tính là đã xử lý → xếp lại. Ghi assist_log kind "soat" để báo cáo.
let SOT_AT = 0;
async function soatSot() {
  if (Date.now() - SOT_AT < 30 * 60e3) return; SOT_AT = Date.now();
  try {
    const d3 = new Date(Date.now() - 3 * 864e5).toISOString(), day = vnDay();
    const { data: L } = await sb.from("leads").select("id,phone,name,who,need,status,dept,source").gte("created_at", d3).in("who", ["khach", "chu"]).not("status", "in", "(da_chot,khong_nhu_cau)").limit(300);
    const P = (L || []).filter(l => /^0\d{9}$/.test(String(l.phone || "")) && !NO_MSG.test(String(l.name || "")));
    if (!P.length) return;
    const { data: Z } = await allRows(() => sb.from("zalo_out").select("id,phone,status,err,kind,day").in("phone", P.map(l => l.phone)).gte("day", vnDay(new Date(Date.now() - 3 * 864e5))).order("id", { ascending: false }), 1000);
    const ok = new Set((Z || []).filter(z => ["sent", "queued", "sending", "fail"].includes(z.status) || (z.status === "skip" && !/xưng hô|Chốt chặn|Chặn:|lỗi|Không gửi được/i.test(z.err || ""))).map(z => z.phone));
    let them = 0, lai = 0;
    for (const l of P) {
      if (ok.has(l.phone)) continue;
      const kind = l.who === "chu" ? "khai_thac" : "cham";
      const ref = { lead_id: l.id, need: l.need || null, sot: true, ...(/facebook|fb/i.test(String(l.dept || "") + String(l.source || "")) ? { src: "FB" } : {}) };
      const ex = (Z || []).find(z => z.phone === l.phone && z.kind === kind && z.day === day);
      if (ex) { await sb.from("zalo_out").update({ status: "queued", err: null }).eq("id", ex.id); lai++; }
      else { const { error } = await sb.from("zalo_out").insert({ day, kind, phone: l.phone, name: l.name, ref }); if (!error) them++; }
    }
    if (them || lai) await sb.from("assist_log").insert({ kind: "soat", body: `[Soát sót người] ${P.length} người để SĐT 3 ngày: xếp nhắn mới ${them}, xếp lại việc bị chặn ${lai}`, done: true });
  } catch (e) { console.warn("soatSot", e); }
}
// 28/12 8h53: não bỏ qua 1 việc là mất nguyên lượt (~3,5 phút/việc, 8h–8h53 gửi 0 tin) → bỏ qua thì xét tiếp việc kế trong CÙNG lượt, tối đa 6 việc.
// Giãn cách 3–6 phút, 12 tin/giờ, 25 chủ/ngày giữ nguyên (chỉ tính tin đã gửi).
async function onOut() {
  let r = {};
  const t0 = Date.now();   // tiện ích chờ tối đa 120 giây → quá 60 giây thì thôi xét thêm
  for (let i = 0; i < 6 && Date.now() - t0 < 60e3; i++) { r = await onOut1(i > 0); if (r?.id || /đang TẮT/.test(r?.why || "") || !/^(Não bỏ qua|Bỏ qua 1 người vừa nhắn|Giữ lại: người đăng chưa xác minh|Để anh)/.test(r?.why || "")) break; }
  return r;
}
// 31/12 phiên máy soát: hàng chờ tồn (295 khai thác, việc chăm dính sales) KHÔNG được tự đi khi anh mở công tắc → chỉ việc tạo SAU giờ mở
const moTu = () => new Date(MO_AT.zalo || Date.now()).toISOString();
async function onOut1(lap) {
  if (!lap && !TAT_ZALO) await soatSot();
  { const { data: A } = await sb.from("zalo_out").select("*").eq("kind", "duyet").eq("status", "queued").not("phone", "like", "fb:%").order("id").limit(1);
    const it = A?.[0];
    if (it && !dangGui(GZ) && await giu(it.id)) { GZ = { id: it.id, t: Date.now() };
      const d = it.ref?.draft || {};
      return { id: it.id, phone: "", conv: it.ref?.conv || "", name: it.name, text: d.send || "", items: d.items || [], ask: d.ask || "", kind: "duyet" }; } }
  // 31/12: tin ANH gõ trên web (trên) luôn đi; việc AI tự nhắn chỉ khi công tắc Zalo MỞ (trước đây chặn cả tin anh gõ trên web)
  if (TAT_ZALO) return { why: "Tự nhắn Zalo đang TẮT (anh bật ở 👥 Sổ người)" };
  const h = vnNow().getHours();
  if (h < 8 || h >= 22) return { why: "Ngoài giờ nhắn (8h–22h)" };   // 25/12 21h51 anh: Zalo được nhắn/chăm tới khi hết lịch (22h)
  const { data: S } = await sb.from("zalo_out").select("sent_at").eq("status", "sent").gte("sent_at", new Date(Date.now() - 3600e3).toISOString()).order("sent_at", { ascending: false });
  if ((S || []).length >= 12) return { why: "Đủ 12 tin chủ động trong 1 giờ" };
  if (S?.[0] && Date.now() - new Date(S[0].sent_at) < (3 + Math.random() * 3) * 60e3) return { why: "Chờ giãn cách" };
  // tin đang "sending" quá 10 phút (tiện ích mất kết nối) → trả lại hàng đợi
  await sb.from("zalo_out").update({ status: "queued" }).eq("status", "sending").lt("created_at", new Date(Date.now() - 10 * 60e3).toISOString());
  if (!lap) { await buildOut(); await fitNew().catch(() => {}); }
  // 26/12: việc khai thác chủ từ nhóm TTM xếp hôm trước mà chưa kịp nhắn (12 số 24/12 bị kẹt) → vẫn làm tiếp trong 7 ngày
  // 26/12 18h41 anh: khai thác chủ CHỈ 25 chủ/ngày, còn lại để mai làm tiếp (giữ hàng chờ 30 ngày). Tách 2 truy vấn để 170 việc khai thác cũ không đè mất việc hỏi còn/hết hôm nay.
  const d0 = new Date(vnDay() + "T00:00:00+07:00").toISOString();
  const [{ data: Lo }, { count: ktN }] = await Promise.all([
    sb.from("zalo_out").select("*").eq("status", "queued").gte("created_at", moTu()).eq("day", vnDay()).neq("kind", "khai_thac").order("id").limit(40),
    sb.from("zalo_out").select("id", { count: "exact", head: true }).eq("kind", "khai_thac").eq("status", "sent").gte("sent_at", d0)]);
  const { data: Lk } = (ktN || 0) < 25 ? await sb.from("zalo_out").select("*").eq("status", "queued").gte("created_at", moTu()).eq("kind", "khai_thac").gte("day", vnDay(new Date(Date.now() - 30 * 864e5))).order("id").limit(20) : { data: [] };
  // 27/12 14h31 anh: chủ/khách FB để lại SĐT mà Zalo không nhắn → 5 chủ FB kẹt sau trần 25 chủ TTM/ngày (2 người từ 26/12). Trần 25 chỉ cho TTM; người FB tự để số thì nhắn ngay.
  const { data: Lf } = await sb.from("zalo_out").select("*").eq("status", "queued").gte("created_at", moTu()).eq("kind", "khai_thac").eq("ref->>src", "FB").gte("day", vnDay(new Date(Date.now() - 7 * 864e5))).order("id").limit(10);
  const L0 = [...(Lo || []), ...(Lf || []), ...(Lk || []).filter(x => !(Lf || []).some(y => y.id === x.id))];
  // 31/12 (soát của máy anh): mở công tắc KHÔNG được nhắn người anh chưa duyệt, không làm dồn việc xếp trước giờ mở.
  // Khai thác chủ + hỏi còn/hết là nhắn người MỚI → TẮT riêng (MO_LOI_ZALO) tới khi anh nói.
  const DZ = await duyetSet().catch(() => new Set());
  const L = (L0 || []).filter(x => !x.ref?.fb && (MO_LOI_ZALO || (!["khai_thac", "hoi_lai"].includes(x.kind) && (x.conv || x.ref?.conv) && DZ.has(String(x.conv || x.ref?.conv)) && Date.parse(x.created_at) >= MO_AT.zalo)));   // 25/12: việc nhắn Messenger (ref.fb) là của tiện ích FB
  // 25/12 anh duyệt: đầu giờ Zalo làm VIỆC ĐƯỢC GIAO trước (FB tìm được khách/chủ có SĐT, căn mới hợp khách) rồi mới việc thường ngày
  // 27/12 9h33: hỏi BỔ SUNG thông tin (ref.bo_sung) chiếm hết lượt, khai thác chủ TTM ra 0 → xen kẽ: vừa gửi bổ sung thì lượt sau khai thác (vẫn ≤25 chủ/ngày); hỏi căn tới hạn vẫn trước
  const { data: LS } = await sb.from("zalo_out").select("kind,ref").eq("status", "sent").in("kind", ["hoi_lai", "khai_thac"]).order("sent_at", { ascending: false }).limit(1);
  const ktTurn = !!(LS?.[0] && LS[0].kind === "hoi_lai" && LS[0].ref?.bo_sung);
  const pri = it => it.ref?.hen_chu || it.ref?.hen_bao ? -2 : it.ref?.src === "FB" || it.ref?.new_unit || it.ref?.hua ? -1 : it.ref?.hen ? 0 : it.kind === "hoi_lai" && it.ref?.bo_sung ? 1.5 : it.kind === "khai_thac" ? (ktTurn ? 1.4 : 1.6) : { hoi_lai: 1, cham: 2 }[it.kind];
  const it = (L || []).sort((a, b) => pri(a) - pri(b) || a.id - b.id)[0];
  if (!it) return { why: "Hôm nay hết việc nhắn" };
  // 27/12 9h35: việc hỏi lại đã xếp trước khi có luật xác minh → lọc lại căn, người đăng chưa xác minh thì không hỏi
  if (it.kind === "hoi_lai" && it.ref?.bo_sung && (it.ref?.u || []).length) {   // 27/12 20h13 anh: căn TỚI HẠN hỏi thẳng người gửi hàng; chỉ hỏi BỔ SUNG mới cần xác minh
    const XM = await xacMinhSet(), uids = it.ref.u.map(x => x.id);
    const { data: PO } = await sb.from("unit_private").select("unit_id,owner_phone").in("unit_id", uids);
    const ownOk = new Set((PO || []).filter(x => nPhone(x.owner_phone) && nPhone(x.owner_phone) === nPhone(it.phone)).map(x => x.unit_id));
    const keep = it.ref.u.filter(x => x.han || XM.ok.has(x.id) || ownOk.has(x.id));   // căn tới hạn (han) gộp vào dòng bổ sung vẫn hỏi
    if (!keep.length) { await sb.from("zalo_out").update({ status: "skip", err: "Chờ xác minh người đăng (tìm mã căn trong Zalo)" }).eq("id", it.id);
      sb.from("assist_log").insert({ kind: "nao", body: `hoi_lai · ${it.name || it.phone}: bo_qua — người đăng chưa xác minh`, ref: { out: it.id, viec: "hoi_lai", quyet: "bo_qua" } }).then(() => {}, () => {}); return { why: "Giữ lại: người đăng chưa xác minh" }; }
    if (keep.length < it.ref.u.length) { it.ref = { ...it.ref, u: keep }; await sb.from("zalo_out").update({ ref: it.ref }).eq("id", it.id); } }
  // vừa nhắn người này trong 2 ngày (việc khác) → bỏ qua
  let { data: rec } = await sb.from("zalo_out").select("id,kind,ref").eq("phone", it.phone).eq("status", "sent").gte("sent_at", new Date(Date.now() - 2 * 864e5).toISOString()).limit(20);
  // 27/12 20h: hỏi còn/hết chỉ bỏ khi CHÍNH các căn đó vừa được hỏi, không bỏ vì việc khác
  if (it.kind === "hoi_lai" && !/^grp:/.test(it.phone || "")) { const mine = new Set((it.ref?.u || []).map(x => x.id)); rec = (rec || []).filter(r => r.kind === "hoi_lai" && (r.ref?.u || []).some(x => mine.has(x.id))); }
  if (rec?.length && !it.ref?.hen && !it.ref?.hen_chu && !it.ref?.hen_bao && !it.ref?.new_unit && !it.ref?.moi_can) { await sb.from("zalo_out").update({ status: "skip", err: "Vừa nhắn trong 2 ngày" }).eq("id", it.id); return { why: "Bỏ qua 1 người vừa nhắn" }; }
  // 27/12 9h41 anh: BỘ NÃO là trung tâm — mọi việc nhắn chủ động phải qua não: NHẬN (gom hồ sơ người + hội thoại) → HIỂU (ai, đang chờ gì)
  // → QUYẾT (làm / thăm dò / để anh / bỏ qua) rồi mới soạn. Quyết định + lý do ghi assist_log kind "nao" (Phòng điều hành xem được).
  if (["cham", "khai_thac"].includes(it.kind) && !it.ref?.hua && !it.ref?.hen_bao && !/^grp:/.test(it.phone || "")) {
    const d = await naoXet(it, { ai: it.kind === "cham" }).catch(e => ({ quyet: "lam", ly_do: "não lỗi: " + (e.message || e) }));
    sb.from("assist_log").insert({ kind: "nao", body: `${it.kind} · ${it.name || it.phone}: ${d.quyet} — ${d.ly_do || ""}`.slice(0, 500), ref: { out: it.id, viec: it.kind, loai: d.loai || "", quyet: d.quyet, ho_noi: d.ho_noi || "" } }).then(() => {}, () => {});
    if (d.quyet === "bo_qua" || d.quyet === "de_tra_loi") { await sb.from("zalo_out").update({ status: "skip", err: ("Não: " + (d.ly_do || d.quyet)).slice(0, 300) }).eq("id", it.id); return { why: "Não bỏ qua: " + (d.ly_do || "") }; }
    if (d.quyet === "de_anh") { await sb.from("zalo_out").update({ status: "skip", err: ("Não: để anh — " + (d.ly_do || "")).slice(0, 300) }).eq("id", it.id);
      await sb.from("assist_log").insert({ kind: "anh", body: `Não để anh: ${it.name || it.phone} — ${d.ly_do || ""}`.slice(0, 400) }); return { why: "Để anh" }; }
    if (d.quyet === "tham_do") it.ref = { ...(it.ref || {}), tham_do: d.ly_do || "chưa rõ là khách, chủ hay sales" };
  }
  await sb.from("zalo_out").update({ status: "sending" }).eq("id", it.id);
  const r = await compose(it); if (r.id) r.phone = /^0\d{9}$/.test(it.phone || "") ? it.phone : ""; if (r.id && it.ref?.grp) { r.grp = it.ref.grp; r.name = ""; }   // khách chỉ có tên Zalo → tiện ích mở theo tên
  if (r.id && await holdIfNeeded(it, r)) return { why: "Soạn sẵn chờ anh: " + (it.name || it.phone) };
  return r;
}
// 26/12 12h45 (coordinator mục 2): chăm khách / căn mới hợp khách / lời hứa chọn căn bằng cùng cách soạn chưa đạt → khi TU_GUI tắt chỉ soạn sẵn cho anh 1 chạm Gửi.
// Hỏi lại còn/hết + khai thác chủ vẫn tự gửi: câu theo mẫu anh đã duyệt (mã căn + 1 câu hỏi), qua chốt chặn xưng hô/trùng.
async function holdIfNeeded(it, r) {
  if (TU_GUI || it.ref?.hen_bao || !(it.kind === "cham" || it.ref?.hua || it.ref?.new_unit)) return false;
  const fb = String(it.phone || "").startsWith("fb:");
  const conv = it.ref?.conv || (fb ? it.phone : "u-" + String(it.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]/g, ""));
  await sb.from("zalo_chat").upsert({ conv, name: it.name || null, phone: /^0\d{9}$/.test(it.phone || "") ? it.phone : null, draft: { send: r.text, items: r.items || [], ask: r.ask || "", status: "draft" }, draft_at: new Date().toISOString(), escalate: true,
    why: `Trợ lý soạn sẵn tin ${it.ref?.hua ? "làm tiếp lời hứa" : it.ref?.new_unit ? "căn mới hợp khách" : "chăm khách"}, anh xem rồi bấm Gửi`, updated_at: new Date().toISOString() });
  await sb.from("zalo_out").update({ status: "skip", err: "Soạn sẵn chờ anh duyệt (tạm ngưng tự gửi 26/12)" }).eq("id", it.id);
  return true;
}
async function compose(it) {
  let msgs = [], known = "", units = [], zname = "";
  if (it.ref?.hen_bao && it.ref?.text) { await sb.from("zalo_out").update({ body: it.ref.text }).eq("id", it.id); return { id: it.id, phone: it.phone, name: it.name, text: it.ref.text, items: [], ask: "", kind: it.kind }; }
  if (it.ref?.lead_id) {
    const { data: l } = await sb.from("leads").select("name,who,need,note,status,next_step,due_at").eq("id", it.ref.lead_id).maybeSingle();
    known = l ? [l.who && "là " + ({ khach: "khách", chu: "chủ nhà", sales: "sales" }[l.who] || l.who), l.need && "nhu cầu/căn: " + l.need, l.note && "ghi chú: " + String(l.note).slice(0, 300), l.status && "trạng thái sổ: " + l.status,
      l.next_step && "VIỆC TIẾP THEO anh ghi (làm đúng việc này): " + l.next_step].filter(Boolean).join(". ") : "";
    const { data: M } = await sb.from("lead_msgs").select("dir,body,at").eq("lead_id", it.ref.lead_id).order("at", { ascending: false }).limit(20);
    msgs = (M || []).reverse().map(m => ({ dir: m.dir, text: m.body, at: m.at }));
    // 25/12 anh báo: Btee nhắn "tìm được rồi" mà vẫn bị hỏi lại → gộp thêm tin Zalo thật (zalo_chat_log) của người này
    const H = await zaloHist(it.phone); msgs = mergeHist(msgs, H.msgs); zname = H.name || "";
    if (it.kind === "cham") { if (it.ref?.new_unit) UCACHE = null; const tx = msgs.slice(-20).map(m => m.text).join(" "); units = capU(keepNu(it, (await unitsForAI()).filter(u => u.anh >= 1), (A, need) => fitNeed(A, need).units, known + " " + msgs.filter(m => m.dir === "in").slice(-6).map(m => m.text).join(" ")), 40, tx + " " + (it.ref?.new_unit || "")); }   // chỉ đưa AI căn có đủ ảnh; 28/12: lọc theo nhu cầu + tối đa 40 căn (trước gửi cả giỏ ~106k token)
    if (it.ref?.new_unit) { const nu = units.find(u => u.id === it.ref.new_unit);
      if (nu) { units = [nu, ...units.filter(u => u !== nu)];
        known += `. CĂN MỚI VỀ (id ${nu.id}) hợp nhu cầu của họ, khớp ở: ${it.ref.why || "loại căn, giá, khu"}. Gửi căn này và giải thích ngắn vì sao hợp với họ.`; } }
  } else if (it.ref?.hua) {   // 26/12: trợ lý đã hứa "để a check lại / có căn gửi" → làm tiếp: gửi căn khớp, không có thì nói thật
    const H = String(it.phone).startsWith("fb:") ? { msgs: [], name: "" } : await zaloHist(it.phone); msgs = H.msgs || []; zname = H.name || "";
    if (it.ref.conv && !msgs.length) { const { data: M } = await sb.from("zalo_chat_log").select("dir,body,at").eq("conv", it.ref.conv).in("dir", ["in", "out"]).order("at", { ascending: false }).limit(16); msgs = (M || []).reverse().map(m => ({ dir: m.dir, text: m.body, at: m.at })); }
    const f = fitNeed((await unitsForAI()).filter(u => u.anh >= 1), it.ref.need || "");
    units = f.units.map(({ p, dl, ...u }) => u).slice(0, 40);
    known = `Lần trước em đã hứa tìm căn cho người này. Nhu cầu họ nói: «${String(it.ref.need || "").slice(0, 300)}». ${f.note || ""} Giờ nhắn tiếp: gửi căn khớp nhất (tối đa 2), hoặc nếu không có thì nói thật chưa có căn đúng ý, có em báo liền. Không chào lại, không hỏi lại điều họ đã nói.`;
  } else if (it.ref?.hen_chu) {   // 27/12 anh: hẹn xem → trợ lý hỏi người nắm căn giờ đó có xem được không
    const H = await zaloHist(it.phone); msgs = H.msgs || []; zname = H.name || "";
    known = `Mình đang có KHÁCH THẬT muốn đi xem căn ${it.ref.code}. Khách nói về giờ xem: «${it.ref.gio}». Viết 1 tin ngắn hỏi người nắm căn ${it.ref.code}: căn còn không và giờ khách muốn đó có xem được không (nêu đúng giờ/ngày khách nói; khách chưa nói giờ thì hỏi khi nào xem được). Không nêu tên/SĐT khách. Không hỏi thêm chuyện khác.`;
  } else if (it.ref?.src) known = `là chủ nhà (SĐT lấy từ tin trong nhóm ${it.ref.src}), ${it.ref.moi_can ? `mình ĐÃ nhắn người này về căn khác; giờ hỏi thêm căn mới ${it.ref.moi_can} (không chào lại, không hỏi lại căn cũ).` : "mình CHƯA nhắn người này lần nào."} Khai thác ĐỦ TỪNG căn trong tin gốc (có nhiều căn thì hỏi đủ các căn, ghi đủ mã): mã căn, giá, nội thất, cọc, pháp lý. Tin gốc: ${String(it.ref.need || "").replace(/(?:\+?84|0)[35789][\d.\s-]{8,12}/g, "***").slice(0, 1200)}`;
  else units = (it.ref?.u || []).map(u => ({ id: u.id, ma: u.ma, loai: u.loai, gia: u.gia, con_thieu: u.thieu || "", co_khach: !!u.co_khach }));
  if (it.ref?.grp) known = `Đây là tin GỬI TRONG NHÓM Zalo «${it.ref.grp}» (nhiều người đọc), hỏi người đăng «${String(it.ref.poster || "").replace(/(?:\+?84|0)\d[\d\s.]{8,12}/g, "").trim()}» về căn họ đã đăng trong nhóm; em đã nhắn riêng hơn 12 tiếng chưa thấy trả lời. Viết 1 tin NGẮN như sales hỏi trong nhóm: "Căn <mã đủ> <loại> <giá> ${it.ref.role === "chu" ? "của" : "bên"} <tên người đăng, bỏ SĐT> còn không, để em gửi khách" (giữ đúng kiểu câu này). Không ghi SĐT, không chào, không "ơi".`
    + (it.ref.khach ? " Sổ có khách thật cần loại căn này: được nói 'bên e đang có khách quan tâm'." : " KHÔNG nhắc tới khách.");
  if (it.kind === "cham" || it.kind === "hua") known += " Căn gửi mà lệch yêu cầu của khách (giá cao hơn, thiếu nội thất, khác khu) thì NÓI THẲNG chỗ lệch, KHÔNG nói là hợp lý; đã biết nhu cầu thì không hỏi tìm để ở hay cho khách.";   // 28/12
  if (it._fix) known += it._fix;   // lần soạn trước bị chốt chặn → soạn lại 1 lần
  // 27/12: não chưa chắc người này là khách, chủ hay sales → tin chỉ 1 câu thăm dò để họ tự nói (không gửi căn, không chào hàng, không "mình")
  if (it.ref?.tham_do) known += ` CHƯA CHẮC người này là khách, chủ nhà hay sales (${it.ref.tham_do}). Chỉ viết 1 câu ngắn hỏi khéo để họ tự nói nhu cầu, vd "Căn … tìm để ở hay tìm cho khách vậy a". KHÔNG gửi căn, KHÔNG chào hàng, không dùng "mình/bạn".`;
  let ai;
  // xưng hô: tính trên tin thật (bỏ tin trợ lý), hội thoại Zalo theo conv nếu có
  const gx = await goiOfConv(it.ref?.conv || ("u-" + String(zname || it.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]/g, "")), msgs).catch(() => ({ goi: "", mine: [], outs: [] }));
  if (gx.goi && !["anh", "chị", "em"].includes(gx.goi) && !GOI_DU_OK) { await sb.from("zalo_out").update({ status: "skip", err: `Xưng hô "${gx.goi}": AI chưa được nhắn người này, để anh` }).eq("id", it.id); return {}; }   // 31/12 khoá xưng hô
  { const tp = conTpl(it, gx.goi); if (tp) { await sb.from("zalo_out").update({ body: tp }).eq("id", it.id); return { id: it.id, phone: it.phone, name: it.name, text: tp, items: [], ask: "", kind: it.kind }; } }
  // 26/12 19h35: chủ TTM lần đầu nhắn (chưa từng nói chuyện) → chưa biết anh hay chị → KHÔNG dùng đại từ, vào thẳng câu hỏi căn
  // (9/14 tin khai thác hôm nay soạn "Chị ơi… căn của chị…" vì đoán xưng hô từ chữ đang hiện trên màn hình)
  if (it.kind === "khai_thac" && !(gx.outs || []).length) { const tp = khaiTpl(it);
    if (tp) { await sb.from("zalo_out").update({ body: tp }).eq("id", it.id); return { id: it.id, phone: it.phone, name: it.name, text: tp, items: [], ask: "", kind: it.kind }; } }
  if (it.kind === "khai_thac" && !it.ref?.moi_can && !(gx.outs || []).length) { gx.goi = ""; known += " ĐANG NHẮN THẲNG CHỦ NHÀ lần đầu, CHƯA BIẾT anh hay chị: KHÔNG dùng đại từ nào (anh/chị/em/a/c/e), không gọi tên, không mở đầu “… ơi”, KHÔNG nói “chủ” ở ngôi thứ ba (người này CHÍNH LÀ chủ), ghi mã căn ĐÚNG 1 lần y như trong tin gốc (vd S205.1702, không đổi thành S2.05.1702, không lặp mã). Mẫu: “Căn S205.1702 2PN Rainbow hiện có cho thuê hay bán k ạ? Có thì cho xin giá, nội thất, cọc với lịch xem nha”. Cấm “mình”, “bạn”, “không ạ”, cấm nói “chào khách/có khách”."; }
  try {
    const { data, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "out", kind: it.ref?.new_unit ? "can_moi" : it.kind === "hua" ? "cham" : it.kind, name: it.name, zname, known, msgs, units, goi: gx.goi, goi_so: 1, giong: [...gx.mine.slice(-15), ...(await anhVoice().catch(() => []))] } });
    if (error || data?.error) throw new Error(data?.error || error.message);
    ai = data;
  } catch (e) { await sb.from("zalo_out").update({ status: "queued", err: "Trợ lý lỗi: " + String(e.message || e).slice(0, 150) }).eq("id", it.id); return { why: "Trợ lý lỗi, thử lại sau" }; }
  let text = String(ai.send || "").trim().slice(0, 1800);
  if (ai.skip || !text) { await sb.from("zalo_out").update({ status: "skip", err: String(ai.ly_do || "Trợ lý bỏ qua").slice(0, 300) }).eq("id", it.id); await stopLead(it, ai); return { why: "Trợ lý bỏ qua " + (it.name || it.phone) }; }
  if (it.ref?.new_unit && UCACHE?.some(u => u.id === it.ref.new_unit)) ai.ids = [it.ref.new_unit, ...(Array.isArray(ai.ids) ? ai.ids : []).filter(x => x !== it.ref.new_unit)];
  const items = it.kind === "cham" || it.kind === "hua" ? unitItems(ai.ids, ai.mo_ta).slice(0, 2) : [];
  let ask2 = items.length ? String(ai.hoi || "").trim().slice(0, 400) : "";
  // 26/12 21h15: khách FB để SĐT bị bỏ vì lần 2 AI vẫn viết "Anh chị ưng… để em hẹn" → chưa rõ xưng hô thì tự bỏ đại từ rồi gửi, không bỏ khách
  if (!gx.goi && saiGoi([text, ask2].join("\n"), "")) { text = boDaiTu(text); ask2 = boDaiTu(ask2); }
  // 26/12 12h chốt chặn chung cho tin chủ động/lời hứa: đúng xưng hô đã chốt, không trùng tin cũ, không chỉ hứa
  { const all = [text, ask2, ...items.map(x => x.text)].filter(Boolean).join("\n");
    // 26/12 13h30: chủ mới chưa từng nhắn mà câu đầu nói "em gửi lại thông tin…", "như hôm trước" → sai (Kim Ngânn 11h14)
    const moi = !(gx.outs || []).length && !(gx.mine || []).length && /g[ửu]i l[ạa]i|nh[ắa]c l[ạa]i|nh[ưu] (đã|hôm|lúc)|h[ôo]m tr[ưu][ớo]c|l[úu]c n[ãa]y|nh[ưu] (e|em|a|anh) (đã )?n[óo]i/i.test(text) ? "Câu đầu với người mới mà nói như đã nhắn trước" : "";
    const bad = saiGoi(all, gx.goi) || trung(text, gx.outs) || moi || (it.ref?.hua ? chiHua(text, items.length) : "");
    // 26/12 15h38 anh: "không được bỏ sót một cái tin nào, một cái căn nào" → bị chặn thì soạn lại 1 lần trước khi bỏ (4 chủ TTM 24/12 bị bỏ vì xưng hô)
    // 28/12: chưa rõ xưng hô mà soạn lại vẫn có đại từ → bỏ đại từ ở cả tin căn rồi xét lại, không bỏ việc
    if (bad && it._fix && !gx.goi && /xưng hô/.test(bad)) { text = boDaiTu(text); ask2 = boDaiTu(ask2); items.forEach(x => { if (x.text) x.text = boDaiTu(x.text); });
      const all2 = [text, ask2, ...items.map(x => x.text)].filter(Boolean).join("\n"); if (!saiGoi(all2, "") && !trung(text, gx.outs)) { await sb.from("zalo_out").update({ body: all2.slice(0, 4000) }).eq("id", it.id); return { id: it.id, phone: it.phone, name: it.name, text, items, ask: ask2, kind: it.kind }; } }
    if (bad && !it._fix) { it._fix = ` LẦN TRƯỚC BỊ CHẶN (${bad}): viết lại cho đúng${/xưng hô/.test(bad) ? ", KHÔNG dùng đại từ anh/chị/em (a/c/e), vào thẳng câu hỏi căn" : ""}.`; return compose(it); }
    if (bad) { await sb.from("zalo_out").update({ status: "skip", err: "Chặn: " + bad, body: all.slice(0, 4000) }).eq("id", it.id);
      if (it.ref?.conv && it.ref?.hua) await sb.from("zalo_chat").update({ escalate: true, why: `Trợ lý chưa làm được lời hứa (${bad}). Họ cần: ${String(it.ref.need || "").slice(0, 160)}` }).eq("conv", it.ref.conv).then(() => {}, () => {});
      return { why: "Chặn: " + bad }; } }
  await sb.from("zalo_out").update({ body: [text, ...items.map(x => x.text), ask2].filter(Boolean).join("\n\n").slice(0, 4000) }).eq("id", it.id);
  return { id: it.id, phone: it.phone, name: it.name, text, items, ask: ask2, kind: it.kind };
}
/* 25/12 13h05 anh: "Việc chờ anh, e cài đặt cho xử lý thay anh" → căn mới hợp khách chỉ có Facebook: tiện ích FB tự nhắn Messenger
   (giờ FB, 8h–20h), soạn y như Zalo chăm (đọc nhu cầu, đúng thuê/mua, xưng hô), không cần anh bấm Gửi khách nữa. */
async function onFbFit() {
  const h = vnNow().getHours(); if (h < 8 || h >= 22) return {};   // 25/12 21h51: tới hết lịch FB
  await sb.from("zalo_out").update({ status: "queued" }).eq("status", "sending").eq("ref->>fb", "true").lt("created_at", new Date(Date.now() - 10 * 60e3).toISOString());
  // 31/12: tin ANH gõ trên web (kind duyet) luôn đi; việc AI chỉ đi khi công tắc Messenger MỞ, người đã duyệt, việc xếp SAU giờ mở
  const D = TAT_FB ? new Set() : await duyetSet().catch(() => new Set());
  const { data: L0 } = await sb.from("zalo_out").select("*").eq("status", "queued").eq("ref->>fb", "true").gte("day", vnDay(new Date(Date.now() - 2 * 864e5))).order("id").limit(30);
  const L = (L0 || []).filter(x => x.kind === "duyet" ? !x.ref?.tu_anh : (!TAT_FB && D.has(String(x.phone)) && Date.parse(x.created_at) >= MO_AT.fb));
  const it = L[0]; if (!it) return {};
  await sb.from("zalo_out").update({ status: "sending" }).eq("id", it.id);
  if (it.kind === "duyet") return { id: it.id, aid: String(it.phone).replace(/^fb:/, ""), text: String(it.body || "").slice(0, 3500) };
  if (await anhVuaNhan({ conv: String(it.phone) }).catch(() => true)) { await sb.from("zalo_out").update({ status: "skip", err: "Anh đang xử lý người này, máy không nhắn" }).eq("id", it.id); return {}; }   // 02/01 14h03 anh
  const r = await compose(it); if (!r.id) return {};
  if (await holdIfNeeded(it, r)) return {};
  const text = [r.text, ...(r.items || []).map(x => x.text), r.ask].filter(Boolean).join("\n\n").slice(0, 3500);
  return { id: it.id, aid: String(it.phone).replace(/^fb:/, ""), text };
}
// 26/12 19h03 anh: tin anh gõ trên web gửi NGAY (tiện ích hỏi mỗi 5 giây), không qua hàng chờ nhắn chủ động
// 01/01: web đẩy mỗi 3 giây nên 2 lượt hỏi có thể chồng nhau → mỗi lúc chỉ giao 1 tin, và chỉ giao khi tin còn "queued" (không gửi trùng)
let GZ = null, GF = null;
const dangGui = g => !!g && Date.now() - g.t < 150e3;
const giu = async id => { const { data } = await sb.from("zalo_out").update({ status: "sending" }).eq("id", id).eq("status", "queued").select("id"); return !!data?.length; };
async function onAnhOut() {
  if (dangGui(GZ)) return {}; GZ = { id: 0, t: Date.now() };
  let r = {}; try { r = await anhOut1(); } finally { GZ = r.id ? { id: r.id, t: Date.now() } : null; } return r;
}
// 2.0.124 (01/01 "Cn S305.3310 2pn+" không gửi được vì chưa có số): tên Zalo của chủ có mã căn kiểu anh ghi "S305.3310" (= căn S3.05.33.10)
// → lấy SĐT chủ trong sổ chủ nhà, CHỈ khi mã đó ra đúng 1 số chủ (mọi dòng thuê/bán của căn cùng 1 số). Tiện ích vẫn phải thấy tên mở ra khớp nguyên văn mới gửi.
let ZV = 0;   // số bản tiện ích Zalo, theo nhịp tab; bản cũ mở theo SĐT mà không so tên nên không đưa số tra được
const soBan = v => String(v || "").split(".").reduce((a, x) => a * 1000 + (+x || 0), 0);
async function soChu(name) {
  if (ZV < soBan("2.0.124")) return "";
  const M = [...String(name || "").matchAll(/\bS(\d)(\d{2})\.(\d{2})(\d{2})\b/gi)].map(m => `S${m[1]}.${m[2]}.${m[3]}.${m[4]}`);
  if (M.length !== 1) return "";
  const { data: U } = await sb.from("units").select("id").eq("code", M[0]).limit(5); if (!U?.length) return "";
  const { data: P } = await sb.from("unit_private").select("owner_phone").in("unit_id", U.map(u => u.id));
  const S = [...new Set((P || []).map(x => nPhone(x.owner_phone)).filter(Boolean))];
  return S.length === 1 ? S[0] : "";
}
async function anhOut1() {
  await sb.from("zalo_out").update({ status: "queued" }).eq("kind", "duyet").eq("status", "sending").eq("ref->>tu_anh", "true").lt("created_at", new Date(Date.now() - 3 * 60e3).toISOString());
  const { data: A } = await sb.from("zalo_out").select("*").eq("kind", "duyet").eq("status", "queued").eq("ref->>tu_anh", "true").not("phone", "like", "fb:%").order("id").limit(1);
  const it = A?.[0]; if (!it || !(await giu(it.id))) return {};
  const { data: zc } = await sb.from("zalo_chat").select("phone,name").eq("conv", it.ref?.conv || "-").maybeSingle();
  const ph = nPhone(zc?.phone) || nPhone((String(it.name || "").match(/0\d{9}/) || [])[0]) || await soChu(zc?.name || it.name);
  return { id: it.id, phone: "", phone2: ph || "", conv: it.ref?.conv || "", name: zc?.name || it.name, text: it.ref?.draft?.send || "", items: it.ref?.draft?.items || [], ask: "", kind: "duyet" };
}
// Tab FB ghi bước gửi rồi mới chuyển trang: lượt hỏi chồng trong 4 giây nhận lại đúng tin đó để không ghi đè mất bước
async function onFbAnh() {
  if (GF && Date.now() - GF.t < 4e3) return GF.p; if (dangGui(GF)) return {};
  const g = GF = { id: 0, t: Date.now(), p: fbAnh1() }; let r = {}; try { r = await g.p; } finally { if (r.id) { g.id = r.id; g.t = Date.now(); } else if (GF === g) GF = null; } return r;
}
async function fbAnh1() {
  await sb.from("zalo_out").update({ status: "queued" }).eq("kind", "duyet").eq("status", "sending").eq("ref->>tu_anh", "true").like("phone", "fb:%").lt("created_at", new Date(Date.now() - 5 * 60e3).toISOString());
  const { data: A } = await sb.from("zalo_out").select("*").eq("kind", "duyet").eq("status", "queued").eq("ref->>tu_anh", "true").like("phone", "fb:%").order("id").limit(1);
  const it = A?.[0]; if (!it || !(await giu(it.id))) return {};
  return { id: it.id, aid: String(it.phone).replace(/^fb:/, ""), text: (it.ref?.draft ? [it.ref.draft.send, ...(it.ref.draft.items || []).map(x => x.text)].filter(x => String(x || "").trim()).join("\n\n") : String(it.body || "")).slice(0, 3500), photos: (it.ref?.draft?.items || []).flatMap(x => x.photos || []).slice(0, 10) };
}
async function onOutDone(c) {
  const id = +c.id; if (!id) return {}; if (GZ?.id === id) GZ = null; if (GF?.id === id) GF = null;
  if (!c.ok && c.retry) { await sb.from("zalo_out").update({ status: "queued", err: String(c.err || "").slice(0, 300) }).eq("id", id); return {}; }
  const { data: it } = await sb.from("zalo_out").select("*").eq("id", id).maybeSingle(); if (!it) return {};
  if (!c.ok) { ZOUT.fail++; await sb.from("zalo_out").update({ status: "fail", err: String(c.err || "").slice(0, 300) }).eq("id", id); ZOUT.last = { at: Date.now(), ok: false, name: it.name, err: c.err }; onChange(); return {}; }
  ZOUT.sent++;
  if (it.ref?.new_unit && it.ref?.lead_id) await sb.from("assist_log").insert({ kind: "fit", body: `Căn mới hợp nhu cầu → đã gửi ${it.name || it.phone}${it.ref.why ? " (" + it.ref.why + ")" : ""}`, ref: { lead: it.ref.lead_id, unit: it.ref.new_unit } }).then(() => {}, () => {});
  await sb.from("zalo_out").update({ status: "sent", sent_at: new Date().toISOString(), conv: String(c.conv || "").slice(0, 200) || null, err: null }).eq("id", id);
  if (it.kind === "duyet" && it.ref?.conv) {   // tin người lạ anh đã duyệt: ghi lịch sử, tắt 🔔
    await sb.from("zalo_chat").update({ draft: { ...(it.ref.draft || {}), status: "sent" }, escalate: false, why: null, last_reply: String(it.body || "").slice(0, 1800), last_reply_at: new Date().toISOString() }).eq("conv", it.ref.conv);
    await sb.from("zalo_chat_log").insert({ conv: it.ref.conv, dir: "out", body: String(it.body || "").slice(0, 2000), ext: (it.ref.tu_anh ? "anh:web:" : "bot:duyet:") + id })   /* 26/12: tin anh gõ trên web = tin ANH (trợ lý học, không chen), không phải tin trợ lý */.then(() => {}, () => {});
  }
  if (it.kind === "hoi_lai") for (const u of it.ref?.u || []) await sb.rpc("check_result", { p_id: u.id, p_result: "da_hoi", p_note: "Trợ lý Zalo đã nhắn hỏi" });
  if (it.ref?.lead_id) {
    await sb.from("lead_msgs").insert({ lead_id: it.ref.lead_id, dir: "out", channel: it.ref?.fb ? "facebook" : "zalo", body: String(it.body || "").slice(0, 2000), ext: "out:" + id });
    const upd = { contacted_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    if (it.ref.hen) { const { data: l } = await sb.from("leads").select("next_step").eq("id", it.ref.lead_id).maybeSingle();
      upd.due_at = new Date(Date.now() + 2 * 864e5).toISOString();   // đã làm việc tới hẹn → hẹn kiểm lại sau 2 ngày nếu họ chưa trả lời
      upd.next_step = ("Trợ lý Zalo đã nhắn " + new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + " · chờ trả lời. Trước: " + (l?.next_step || "")).slice(0, 500); }
    await sb.from("leads").update(upd).eq("id", it.ref.lead_id);
  }
  ZOUT.last = { at: Date.now(), ok: true, name: it.name, kind: it.kind }; onChange(); return {};
}
let FBMSG = "";
async function onFbBeat(c) {   // 25/12: tình trạng tab FB (tiện ích 1.9.9)
  // 2.0.5: lưu lịch sử trạng thái tab FB (đổi mới ghi) để biết giờ FB không đạt vì đâu (chờ anh rời máy, tab bị che, không đọc được bài…)
  const m = String(c.msg || "").slice(0, 200); if (m && m !== FBMSG) { FBMSG = m; sb.from("assist_log").insert({ kind: "fbdiag", body: m, ref: { on: !!c.on, url: c.url, v: c.v } }).then(() => {}, () => {}); }
  await sb.from("zalo_inbox").upsert({ ext: "diag-fb", grp: "diag-fb", sender: "tiện ích FB", body: JSON.stringify({ on: !!c.on, mine: !!c.mine, par: !!c.par, msg: String(c.msg || "").slice(0, 200), url: c.url, v: c.v, t: new Date().toISOString() }), status: "skip", action: "khac", note: "Tình trạng tab FB" }, { onConflict: "ext" });
  return {};
}
// 01/01: nhịp tab Zalo (tiện ích ≥2.0.122) → 1 dòng zalo_inbox "diag-zalo"; trang quản lý thấy cũ >10 phút thì báo "Zalo trên máy tính chưa mở, tin chưa về"
async function onZBeat(c) { ZV = soBan(c.v); await sb.from("zalo_inbox").upsert({ ext: "diag-zalo", grp: "diag-zalo", sender: "tiện ích Zalo", body: JSON.stringify({ on: !!c.on, dg: !!c.dg, hid: !!c.hid, v: c.v, t: new Date().toISOString() }), status: "skip", action: "khac", note: "Nhịp tab Zalo" }, { onConflict: "ext" }).then(() => {}, () => {}); return {}; }
async function onDiag(c) {
  await sb.from("zalo_inbox").upsert({ ext: "diag-" + new Date().toISOString().slice(0, 13), grp: "diag", sender: "tiện ích", body: JSON.stringify({ ...(c.d || {}), t: new Date().toISOString() }).slice(0, 20000), status: "skip", action: "khac", note: "Chẩn đoán Zalo Web" }, { onConflict: "ext" });
  return {};
}
// 24/12 spec mục 16: tiện ích đọc bài nhóm FB anh đang mở → phân loại + chọn căn → Draft bình luận/tin nhắn (fb_posts).
// KHÔNG tự đăng: anh bấm "Chép + mở bài" ở tiện ích hoặc ☰ Trợ lý Zalo > 📘 Bài nhóm FB.
const FB_REL = /((?<![\p{L}\d])stu(?![\p{L}])|(?<![\p{L}\d])(gh|be|bs)\s?\d{1,2}(?!\d)|(c[ầa]n|t[ìi]m|thu[êe]|mua)[^\n]{0,60}(?<![\p{L}\d])gh(?![\p{L}\d])|vinhome|grand\s*park|vhgp|rainbow|origami|beverly|glory|lumi[eè]re|masteri|\bs\d{1,2}\.\d|\b[123]\s*pn|studio|căn\s*hộ|can\s*ho|cho thuê|cần thuê|can thue|cần mua|cần bán|sang nhượng)/iu;
// 02/01/2027 phòng họp soát 8h–10h: 16/25 bình luận hỏng vì máy đi trả lời vào bình luận của sales khác dưới bài khách; gửi căn thuê cho người tìm mua vì đọc chữ "Cho Thuê" trong TÊN NHÓM.
// → tách bài gốc và bình luận; chỉ giữ bình luận mà CHÍNH người đó đang tìm căn (hoặc chủ rao chính chủ). Bài khách thì bình luận thẳng dưới bài, mỗi bài một lần.
const tachCmt = t => { const m = String(t || "").match(/^\[Bình luận dưới bài của ([\s\S]*?): «([\s\S]*?)»\]\s*([\s\S]*)$/); return m ? { bai: m[2], cmt: m[3].trim() } : null; };
const loiKhach = t => { const g = tachCmt(t); return g ? g.cmt : String(t || ""); };
// 02/01/2027 11h17 anh: bài chợ, bài không về căn hộ thì bỏ. Có chữ "Vinhomes" chưa đủ, phải nói chuyện căn nhà; tìm việc, tuyển người, quán ăn thì bỏ
const LA_CAN = t => { t = pnHoa(t); return /(?<!\p{L})căn(?!\s*(tin|cước|bản|bệnh))|\d\s*pn|studio|thuê|(?<!\p{L})(thue|can ho)(?!\p{L})|sang nhượng|chuyển nhượng|chính chủ|(mua|bán) (nhà|căn)/u.test(t) && !/tuyển dụng|việc làm|tìm việc|cần tuyển|tuyển (gấp|nhân|ctv|nam|nữ)/u.test(t.slice(0, 400)); };
const lienQuan = t => { const g = tachCmt(t); return FB_REL.test(t) && (g ? LA_CAN(g.bai) || LA_CAN(g.cmt) : LA_CAN(t)) && !(g && /tuyển dụng|việc làm|tìm việc/i.test(String(t).normalize("NFC").slice(0, 300))); };
const dangTim = t => { t = pnHoa(t); return /(cần|tìm|kiếm|muốn|nhu cầu)\s+(?:\p{L}+\s+){0,2}?(thuê|thue|mua|tìm|căn|\d\s*pn|studio)|còn căn nào|ai (có|còn) căn/u.test(t) && !/cần (cho thuê|bán|sang|pass|tìm khách)|(?<!\p{L})(ib|inbox|zalo|lh|liên hệ|alo|gọi)(?!\p{L})|(em|mình|bên em) (có|sẵn|còn)|0\d{2}[\s.]?\d{3}[\s.]?\d{3,4}/u.test(t); };
const cmtBo = t => { const g = tachCmt(t); return !!g && !dangTim(g.cmt) && !/ch[íi]nh\s*ch[ủu]/i.test(g.cmt); };
// mua hay thuê: lời khách nói rõ trước, rồi tới giá, cách nói "ở liền / dọn vào", cuối cùng mới dựa tên nhóm chỉ có một loại. Không rõ thì "" (không gửi bừa)
function giaoDich(text, grp) {
  const t = pnHoa(text), m = t.match(/(?<!\p{L})(?:cần|tìm|tim|muốn|hỏi|kiếm|nhu cầu|định|tính)\s+(?:\p{L}+\s+){0,2}?(mua|thuê|thue)(?!\p{L})/u);
  if (m) return m[1] === "mua" ? "Bán" : "Cho thuê";
  if (/chuyển nhượng|sang nhượng|vay ngân hàng|\d\s*(tỷ|ty)(?!\p{L})/u.test(t)) return "Bán";
  if (/thuê|(?<!\p{L})thue(?!\p{L})/u.test(t)) return "Cho thuê";
  if (/(?<!\p{L})mua(?!\p{L})/u.test(t)) return "Bán";
  if (/\d\s*(tr|triệu|củ)(?!\p{L})(?!\s*\/\s*m)|ở (liền|ngay|lâu|ghép|gia đình|\d)|dọn (vào|vô|qua)|vào ở|theo tháng/u.test(t)) return "Cho thuê";
  const g = gk(grp), th = /thue/.test(g), mu = /ban|mua/.test(g); return th && !mu ? "Cho thuê" : mu && !th ? "Bán" : "";
}
// viết rõ chữ tắt trước khi đưa AI đọc (stu, GH, BE3, BS10)
const moChu = t => String(t || "").replace(/(?<![\p{L}\d])stu(?![\p{L}])/giu, "studio").replace(/(?<![\p{L}\d])gh\s?(\d{0,2})(?![\p{L}\d])/giu, (x, n) => "Glory Heights" + (n ? " GH" + n : "")).replace(/(?<![\p{L}\d])be\s?(\d{1,2})(?!\d)/giu, "The Beverly BE$1").replace(/(?<![\p{L}\d])bs\s?(\d{1,2})(?!\d)/giu, "Beverly Solari BS$1");
// mức tiền tối đa khách nói (thuê: triệu, mua: tỷ) để bình luận nói rõ căn chênh giá (anh duyệt 19/12: chênh ≤15% vẫn gửi, nói rõ chênh)
function nganSach(text) {
  const t = pnHoa(text), rg = t.match(/(\d+(?:[.,]\d+)?)\s*(?:-|–|đến|tới|~)\s*(\d+(?:[.,]\d+)?)\s*(tr|triệu|tỷ|ty)/), one = t.match(/(\d+(?:[.,]\d+)?)\s*(tr|triệu|tỷ|ty)(?![a-z])/);
  const v = rg ? rg[2] : one?.[1], u = rg ? rg[3] : one?.[2]; return v ? { v: parseFloat(v.replace(",", ".")), ty: /t/.test(u) && /ỷ|y/.test(u) } : null;
}
function chonCan(U, text, ids, grp = "") {
  const t = pnHoa(text), gd = giaoDich(text, grp); if (!gd) return [];
  const cut = [...t.matchAll(/studio|\b\d\s*pn/g)].map(m => m.index), seg = cut.length > 1 ? cut.map((k, i) => t.slice(k, cut[i + 1] ?? t.length)) : [t];
  // bản chốt 31/12 (lời anh 29/12 20h19): lệch giá thuê tối đa 10%, bán 3–5% → lấy 5% (đè mốc 15% ngày 19/12)
  // 31/12 bản chốt mục 7: thiếu nội thất vẫn gửi tham khảo; chỉ lệch giá quá mức mới bỏ
  const ok = new Map(); for (let i = 0; i < seg.length; i++) { const sg = seg.length > 1 ? t.slice(0, cut[0]) + seg.map((x, j) => j === i ? x : x.replace(/studio|\b\d\s*pn\s*\+?/g, " ")).join("") : seg[0]; const f = fitNeed(U, sg, { tol: gd === "Bán" ? 1.05 : 1.1, gd }); if (!f.note || /CHƯA có căn khớp[^.]*giá/.test(f.note)) continue; for (const u of f.units) if (!ok.has(u.id)) ok.set(u.id, u); }
  if (!ok.size) return [];
  const keep = (ids || []).filter(id => ok.has(id)); for (const id of ok.keys()) { if (keep.length >= 3) break; if (!keep.includes(id)) keep.push(id); }
  return keep.slice(0, 3);
}
function fbComment(r, U) {
  const us = (r.ids || []).map(id => U.find(u => u.id === id)).filter(Boolean).slice(0, 3);   // 25/12: bình luận ngắn, tối đa 3 căn đúng nhất
  if (r.loai === "khach_tim" || r.loai === "sales_tim") {
    if (!us.length) return "";
    // 24/12 20h50 anh dặn: bình luận NGẮN GỌN nhưng đủ ý (loại, DT, khu, giá, nội thất), không link
    const mo = String(r.mo || "").split(/(?<=[.!?])\s/)[0].slice(0, 70) || "Em có căn hợp nè";
    // 26/12 22h24 anh: bình luận phải có link web để khách bấm xem ảnh căn (h=1: ẩn mã căn, tầng vì FB công khai)
    const L = [mo, ...us.map(u => `🏠 ${[u.loai, u.dt, u.phan_khu].filter(Boolean).join(" ")} · ${u.gia}${u.noi_that ? " · " + u.noi_that : ""}${r.ngan && (u.dl === "ban") === r.ngan.ty && u.p > r.ngan.v * 1.02 ? ` · cao hơn tầm giá ~${Math.round((u.p / r.ngan.v - 1) * 100)}%` : ""}\n👉 https://mtgroupq9.com/can.html?id=${u.id}&h=1`), "Zalo 0933114527 em gửi thêm ảnh + hẹn xem nha"];
    if (r.moi) L.push(r.moi);   // 24/12 21h51 anh dặn: thêm câu mời vào web (luật cũ 29/11: 3–5 bình luận có link/ngày)
    return L.join("\n");
  }
  // 26/12 22h24 anh: bài chủ đăng thì xin thông tin cho đúng (không gọi anh/chị đoán mò, không câu chung chung "ib em")
  if (r.loai === "chu_dang") return "Căn này còn k ạ? Bên em có tệp khách tìm khu này, cho em xin thông tin căn với Zalo nha. Zalo em 0933114527";   // không hứa dẫn khách khi chưa có khách thật
  return "";
}
// 01/01/2027 anh: tài khoản FB anh đã lưu là sales thì lần sau gặp lại KHÔNG lấy thông tin nữa, chỉ bình luận căn.
// 22h51 anh: anh sẽ phân loại từng tài khoản là khách, chủ hay sales; sales thì không đem về nữa, chỉ đem khách hoặc chủ về.
// Nhận ra theo: nút chọn Khách / Chủ nhà / Sales ở mục Facebook, đoạn chat Messenger đã gắn sales, hồ sơ sales từ Facebook cùng tên, hoặc SĐT trong bài là số sales đã lưu.
const AN_DANH = /ẩn danh|anonymous|^người (tham gia|dùng)/i, tenFb = t => String(t || "").normalize("NFC").trim();
async function vaiFb(L) {   // L: [{ author, phone, aid }] → mảng "sales" | "chu" | "khach" | "" cùng thứ tự
  const ten = [...new Set(L.map(x => tenFb(x.author)).filter(t => t && !AN_DANH.test(t)))], so = [...new Set(L.map(x => nPhone(x.phone)).filter(Boolean))], aid = [...new Set(L.map(x => x.aid).filter(Boolean))].map(a => "fb:" + a);
  const lay = async q => { const { data, error } = await q; if (error) throw error; return data || []; }, ko = Promise.resolve([]);
  const [A, P, T, C, D] = await Promise.all([
    ten.length ? lay(sb.from("assist_log").select("body,ref").eq("kind", "fbsales").in("body", ten).order("id")) : ko,
    so.length ? lay(sb.from("leads").select("phone").eq("who", "sales").in("phone", so)) : ko,
    ten.length ? lay(sb.from("leads").select("name,phone").eq("who", "sales").in("name", ten).or("source.ilike.%FB%,source.ilike.%facebook%,dept.eq.facebook")) : ko,
    ten.length ? lay(sb.from("zalo_chat").select("name").eq("who", "sales").like("conv", "fb:%").in("name", ten)) : ko,
    aid.length ? lay(sb.from("zalo_chat").select("conv").eq("who", "sales").in("conv", aid)) : ko]);
  const luu = new Map(); A.forEach(r => luu.set(tenFb(r.body), r.ref?.bo ? "" : r.ref?.vai || "sales"));   // bấm sau cùng thắng
  return L.map(x => { const t = tenFb(x.author), s = nPhone(x.phone); if (s && P.some(r => nPhone(r.phone) === s)) return "sales"; if (x.aid && D.some(r => r.conv === "fb:" + x.aid)) return "sales";
    if (!t || AN_DANH.test(t)) return ""; if (luu.has(t)) return luu.get(t);
    return T.some(r => tenFb(r.name) === t && (!s || nPhone(r.phone) === s)) || C.some(r => tenFb(r.name) === t) ? "sales" : ""; });   // cùng tên mà khác số là người khác
}
// Các bài trước đó của từng người: so = cùng số điện thoại, ten = chỉ trùng tên
const timDuoc = b => timCan(loiHo(b).t);
async function baiCu(K) {
  const so = [...new Set(K.map(r => nPhone(r.phone) || nPhone(phoneIn(r.body))).filter(Boolean))], ten = [...new Set(K.map(r => tenFb(r.author)).filter(t => t && !AN_DANH.test(t) && !tenNhom(t)))], tu = new Date(Date.now() - 60 * 864e5).toISOString();
  const lay = async (cot, L) => { if (!L.length) return []; const { data, error } = await sb.from("fb_posts").select("url,author,phone,body").in(cot, L).gte("created_at", tu).order("id", { ascending: false }).limit(600); if (error) throw error; return data || []; };
  const [S, T] = await Promise.all([lay("phone", so), lay("author", ten)]);
  return K.map(r => { const s = nPhone(r.phone) || nPhone(phoneIn(r.body)), t = tenFb(r.author); return { so: [...S.filter(x => s && x.phone === s), ...T.filter(x => s && nPhone(phoneIn(x.body)) === s)].filter(x => x.url !== r.url).map(x => x.body), ten: T.filter(x => t && tenFb(x.author) === t && x.url !== r.url).map(x => x.body) }; });
}
const NGAN_NGAY = /\b\d{1,2}\/\d{1,2}\s*[-–]\s*\d{1,2}\/\d{1,2}|check\s*-?\s*(in|out)|homestay|\b\d+\s*(đêm|dem|night)|theo\s*ngày|ngắn\s*ngày|thuê\s*ngày|ngày\s*\d{1,2}\s*[-–,]\s*\d{1,2}(\s*[-–,]\s*\d{1,2})?\s*\/\s*\d{1,2}|(vào|in)\s*(ngày\s*)?\d{1,2}\/\d{1,2}.{0,25}(ra|out)\s*(ngày\s*)?\d{1,2}\/\d{1,2}/i;
// 29/12 20h13 + 01/01 23h10 anh: bài tìm căn đăng bao lâu cũng mặc kệ, có căn hợp thì cứ bình luận gửi căn → mỗi lượt đọc trả thêm 1 bài cũ còn treo, chọn căn theo giỏ đang có.
// Chỉ bình luận dưới bài, không nhắn riêng.
const CO_TIM = /c[ầa]n\s*(thuê|thue|mua|tìm|tim|căn|can|gấp|\d)|t[ìi]m|ki[ếe]m|mu[ốo]n\s*(thuê|mua)|ai\s*c[óo]|c[ăa]n\s*n[àa]o|nh[ờo]\s*(tìm|ae|anh em)|g[ấa]p|cho\s*(mình|em|e|m)\s*(xin|thuê|hỏi)|need|looking/i;
/* 02/01/2027 11h31 anh: "xử lý cho triệt để, không muốn tình trạng nào lỗi hay hỏng": bài bình luận hỏng thì thử lại đúng 1 lần, hỏng nữa mới hiện ở mục Facebook.
   Ghi chú "Bình luận hỏng lần 1: …" = đang chờ thử lại; "Bình luận hỏng, chờ anh: …" = chờ anh tự bấm; "Tự bình luận lỗi: …" là cách ghi cũ, soát lại một lần. */
const HONG1 = "Bình luận hỏng lần 1: ", HONG2 = "Bình luận hỏng, chờ anh: ";
async function soatHong() {
  const { data } = await sb.from("fb_posts").select("id,url,body,kind,note").eq("status", "err").like("note", "Tự bình luận lỗi:%").limit(60);
  for (const p of data || []) { const ly = String(p.note).replace("Tự bình luận lỗi: ", ""), bo = cmtBo(p.body) ? "Bình luận của người khác dưới bài khách: không trả lời" : p.kind === "khach_tim" && !CO_TIM.test(loiKhach(p.body).normalize("NFC")) ? "Bài rao căn, không phải khách tìm: bỏ qua" : "";
    await sb.from("fb_posts").update(bo ? { status: "skip", note: bo } : /không ăn/.test(ly) ? { note: HONG2 + ly } : { status: "draft", note: HONG1 + ly }).eq("id", p.id); }
}
async function baiTon(U, tranh) {
  const { data } = await sb.from("fb_posts").select("id,url,grp,author,phone,kind,body,need,note,updated_at").eq("status", "draft").in("kind", ["khach_tim", "sales_tim"]).not("url", "like", "%q9post=%").order("id", { ascending: false }).limit(60);
  // 02/01/2027: bài tìm căn trước đây chưa có căn khớp (hoặc máy đọc nhầm "6tr5" thành 6 triệu) mà giờ có căn hợp thì cũng bình luận
  const { data: cho } = await sb.from("fb_posts").select("id,url,grp,author,phone,kind,body,need").eq("status", "skip").like("note", "Chưa có căn khớp%").in("kind", ["khach_tim", "sales_tim"]).not("url", "like", "%q9post=%").gte("created_at", new Date(Date.now() - 7 * 864e5).toISOString()).order("id", { ascending: false }).limit(60);
  const L = [...(cho || []), ...(data || [])].sort((a, b) => b.id - a.id).filter(p => !tranh.has(p.url) && !(String(p.note || "").startsWith(HONG1) && Date.now() - new Date(p.updated_at) < 10 * 60e3) && !NGAN_NGAY.test(String(p.body || "").normalize("NFC"))), la = L.length ? await vaiFb(L).catch(() => []) : [], k80 = x => String(x || "").replace(/\s+/g, " ").trim().slice(0, 80).toLowerCase();
  for (let i = 0; i < L.length; i++) { const p = L[i]; if (la[i] === "bo" || la[i] === "chu") continue;
    if (cmtBo(p.body)) { await sb.from("fb_posts").update({ status: "skip", note: "Bình luận của người khác dưới bài khách: không trả lời" }).eq("id", p.id); continue; }
    if (p.kind === "khach_tim" && !CO_TIM.test(loiKhach(p.body).normalize("NFC"))) { await sb.from("fb_posts").update({ status: "skip", note: "Bài rao căn, không phải khách tìm: bỏ qua" }).eq("id", p.id); continue; }
    const tx = loiKhach(p.body) + " " + String(p.need || ""), ids = chonCan(U, tx, [], p.grp), cm = ids.length ? fbComment({ loai: p.kind, ids, ngan: nganSach(tx) }, U) : ""; if (!cm) continue;
    if (p.author) { const { data: da } = await sb.from("fb_posts").select("body").eq("author", p.author).eq("status", "done").not("comment", "is", null).limit(50); if ((da || []).some(x => k80(x.body) === k80(p.body))) continue; }   // cùng người, cùng bài đã bình luận rồi
    const { error } = await sb.from("fb_posts").update({ comment: cm, units: ids, status: "draft", note: String(p.note || "").startsWith(HONG1) ? p.note : null }).eq("id", p.id); if (error) return null;
    return { url: p.url, kind: p.kind, comment: cm, inbox: "", aid: "" }; }
  return null;
}
async function onFb(c) {
  const posts = (Array.isArray(c.posts) ? c.posts : []).filter(p => p && /^https:\/\/(www|m|web)\.facebook\.com\//.test(p.url || "") && String(p.text || "").trim().length > 15).slice(0, 30).map(p => /^\d+\s*(giây|phút|giờ|ngày|tuần|tháng|năm)|^(vừa xong|hôm qua|hôm nay)/i.test(String(p.author || "").normalize("NFC").trim()) || tenNhom(p.author) ? { ...p, author: "" } : p);   // 02/01/2027: bài ẩn danh hiện TÊN NHÓM ở chỗ tên người, máy tưởng là sales nên bỏ mất khách thật. // đọc nhầm giờ đăng thành tên thì bỏ trống
  if (!posts.length) return { n: 0, drafts: [] };
  const { data: old } = await sb.from("fb_posts").select("url,kind,comment,inbox,status,note").in("url", posts.map(p => p.url));
  const daHong = r => /^(Tự bình luận lỗi|Bình luận hỏng)/.test(r?.note || "");   // bình luận hỏng khác với trợ lý không trả lời: không đọc lại từ đầu
  await soatHong().catch(() => {});
  const seen = new Map((old || []).map(r => [r.url, r]));
  const fresh = posts.filter(p => !seen.has(p.url) || (seen.get(p.url).status === "err" && !daHong(seen.get(p.url))));   // 25/12: bài trợ lý lỡ không trả lời → đọc lại lần sau
  sb.from("assist_log").insert({ kind: "fbread", body: `${String(c.grp || "").slice(0, 60)}: thấy ${(c.posts || []).length} bài, mới ${fresh.length}`, ref: { n: (c.posts || []).length, moi: fresh.length } }).then(() => {}, () => {});   // 26/12 20h15: đo mỗi lượt đọc được bao nhiêu bài
  // 25/12 anh ok: bài mới (dưới 2 tiếng) làm trước — "at" là chữ FB ghi kiểu "5 phút", "2 giờ", "Hôm qua"
  const age = t => { t = String(t || "").toLowerCase(); if (/vừa|just|now/.test(t)) return 0; const m = t.match(/(\d+)\s*(phút|p\b|m\b|min|giờ|h\b|hr|ngày|d\b|tuần|w\b)/); if (!m) return /hôm qua|yesterday/.test(t) ? 1440 : 9999;
    return +m[1] * (/phút|p|m/.test(m[2]) && !/^h/.test(m[2]) ? 1 : /giờ|h/.test(m[2]) ? 60 : /ngày|d/.test(m[2]) ? 1440 : 10080); };
  const rel = fresh.filter(p => lienQuan(p.text)).sort((a, b) => age(a.at) - age(b.at)), skip = fresh.filter(p => !lienQuan(p.text));
  // 25/12 giờ FB 20h: 14 bài "Trợ lý không trả lời" và 12 bài sót giờ 18h không được đọc lại (chỉ đọc lại khi FB hiện lại đúng bài đó) → mỗi lượt lấy thêm tối đa 6 bài lỗi trong 24h từ sổ
  { const { data: E } = await sb.from("fb_posts").select("url,grp,author,body,posted_at,note").eq("status", "err").not("note", "like", "Tự bình luận lỗi%").not("note", "like", "Bình luận hỏng%").gte("created_at", new Date(Date.now() - 864e5).toISOString()).order("created_at", { ascending: false }).limit(12);
    for (const e of (E || []).filter(e => !rel.some(p => p.url === e.url)).slice(0, 6)) { rel.push({ url: e.url, grp: e.grp, author: tenNhom(e.author) ? "" : e.author, text: e.body, at: e.posted_at }); seen.set(e.url, { status: "err" }); } }
  // 02/01/2027: bài 2 ngày gần đây bị bỏ vì máy chưa hiểu chữ tắt (stu, GH, BE3) → đọc lại, mỗi lượt tối đa 3 bài
  { const { data: E } = await sb.from("fb_posts").select("url,grp,author,body,posted_at").eq("status", "skip").eq("note", "Không nói về căn hộ").or("body.ilike.%stu%,body.ilike.%gh%,body.ilike.%be%,body.ilike.%bs%").gte("created_at", new Date(Date.now() - 2 * 864e5).toISOString()).order("id", { ascending: false }).limit(200);
    for (const e of (E || []).filter(e => lienQuan(String(e.body || "").normalize("NFC")) && !rel.some(p => p.url === e.url)).slice(0, 3)) { rel.push({ url: e.url, grp: e.grp, author: tenNhom(e.author) ? "" : e.author, text: e.body, at: e.posted_at }); seen.set(e.url, { status: "err" }); } }
  { const B = rel.filter(p => cmtBo(p.text)); if (B.length) { rel.splice(0, rel.length, ...rel.filter(p => !B.includes(p)));
    await sb.from("fb_posts").upsert(B.map(p => ({ url: p.url, grp: p.grp || c.grp, author: p.author, body: String(p.text).slice(0, 3000), posted_at: p.at, kind: "khac", status: "skip", comment: null, inbox: null, note: "Bình luận của người khác dưới bài khách: không trả lời" })), { onConflict: "url" }); } }
  if (skip.length) await sb.from("fb_posts").upsert(skip.map(p => ({ url: p.url, grp: c.grp, author: p.author, body: String(p.text).slice(0, 3000), posted_at: p.at, kind: "khac", status: "skip", note: "Không nói về căn hộ" })), { onConflict: "url", ignoreDuplicates: true });
  const out = [];
  const U = await unitsForAI();
  for (let i = 0; i < rel.length; i += 6) {   // 25/12 giờ FB 18h: gói 12 bài AI bỏ sót 11 bài ("Trợ lý không trả lời bài này") → gói 6
    const part = rel.slice(i, i + 6);
    const units = U.map(u => ({ id: u.id, hang: u.hang, loai_gd: u.loai_gd, phan_khu: u.phan_khu, loai: u.loai, dt: u.dt, noi_that: u.noi_that, gia: u.gia, gia_tot: u.gia_tot }));
    const MOI_NEXT = []; { const m = await moiWeb(); if (m) MOI_NEXT.push(m); }   // mỗi lượt đọc tối đa 1 câu mời
    const { data, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "fb", grp: c.grp, posts: part.map(p => ({ text: moChu(tachCmt(p.text)?.cmt || p.text), author: p.author })), units } });
    const L = !error && Array.isArray(data?.bai) ? data.bai : [];
    // 25/12: AI hay bỏ sót vài bài trong gói → hỏi lại riêng các bài sót 1 lần
    const miss = part.map((p, k) => k).filter(k => !L.some(x => +x.i === k));
    if (miss.length && !error) { const r2 = await sb.functions.invoke("ai-hoi", { body: { mode: "fb", grp: c.grp, posts: miss.map(k => ({ text: moChu(tachCmt(part[k].text)?.cmt || part[k].text), author: part[k].author })), units } }).catch(() => ({}));
      (Array.isArray(r2?.data?.bai) ? r2.data.bai : []).forEach(x => { const k = miss[+x.i]; if (k != null && !L.some(y => +y.i === k)) L.push({ ...x, i: k }); }); }
    const rows = part.map((p, k) => {
      const r = L.find(x => +x.i === k);
      if (!r) return { url: p.url, grp: p.grp || c.grp, author: p.author, body: String(p.text).slice(0, 3000), posted_at: p.at, status: "err", note: error ? String(error.message).slice(0, 200) : (data?.error || "Trợ lý không trả lời bài này") };
      // 25/12 17h09 anh dặn: FB chỉ coi là CHỦ khi bài/bình luận GHI "chính chủ"; không ghi thì là sales đăng → không hỏi, không nhắn, không chuyển Zalo
      if (r.loai === "chu_dang" && !/ch[íi]nh\s*ch[ủu]|\bcc\b|\bcchu\b/i.test(String(p.text || "").normalize("NFC"))) { r.loai = "sales_dang"; r.nhan = ""; r.sdt = ""; }
      // 26/12 22h24 anh: dạo nhóm toàn vào bài SEO/sales xin thông tin → bài ghi "chính chủ" mà có dấu hiệu môi giới (hỗ trợ tìm căn, ký gửi, tư vấn, nhiều căn) thì coi là sales
      if (r.loai === "chu_dang" && /h[ỗo]\s*tr[ợo]\s*(tìm|xem|khách)|nh[ậa]n\s*(ký|kí)\s*g[ửu]i|k[ýí]\s*g[ửu]i|t[ưu]\s*v[ấa]n|nhiều căn|giỏ hàng|em nhận|chuyên (cho thuê|mua bán)/i.test(String(p.text || "").normalize("NFC"))) { r.loai = "sales_dang"; r.nhan = ""; r.sdt = ""; }
      // 27/12 9h30 soát: AI chọn căn lệch bài (tìm thuê 3PN 8tr → gửi 3PN 10tr + 1 căn BÁN; cần TV máy giặt bếp rèm → gửi nhà trống; mua 2 tỷ → 2,5 tỷ + studio)
      // → lọc lại bằng fitNeed theo từng nhu cầu trong bài (thuê/mua, loại căn, giá ≤ +10%, nội thất); không còn căn khớp thì không gửi căn
      // 31/12 phiên máy soát: AI xếp "khách tìm" cho bài sales RAO căn (có giá + Zalo, không có chữ tìm/cần) → sales_dang, không nhắn riêng
      if (r.loai === "khach_tim" && !CO_TIM.test(String(p.text || "").normalize("NFC"))) { r.loai = "sales_dang"; r.nhan = ""; r.sdt = ""; }
      // 31/12 phiên máy: thuê NGẮN NGÀY (checkin/out, đêm, homestay, ngày 1-2-3/1) → giỏ chỉ có căn thuê tháng, chưa có luật → không bình luận, chờ anh quyết
      if (/khach_tim|sales_tim/.test(r.loai) && NGAN_NGAY.test(String(p.text || "").normalize("NFC"))) {
        return { url: p.url, grp: p.grp || c.grp, author: p.author, body: String(p.text).slice(0, 3000), posted_at: p.at, kind: r.loai, need: String(r.can || "").slice(0, 300), phone: nPhone(r.sdt) || null, units: [], comment: null, inbox: null, status: "skip", note: "Thuê ngắn ngày: chờ anh quyết" }; }
      // 31/12: AI không chọn căn nào thì vẫn tự lọc giỏ theo bài (trước đây bỏ luôn → 6/18 bài khách tìm bị bỏ)
      if ((r.loai === "khach_tim" || r.loai === "sales_tim")) { const tl = loiKhach(p.text), tx = tl + " " + String(r.can || ""), gd = giaoDich(tl) || giaoDich(r.can) || giaoDich("", p.grp || c.grp); r.ids = gd ? chonCan(U.filter(u => u.loai_gd === gd), (gd === "Bán" ? "cần mua " : "cần thuê ") + tx, r.ids) : []; r.ngan = nganSach(tl) || nganSach(tx); r.moho = !gd; }
      if (r.loai === "khach_tim" && (r.ids || []).length && !r.moi) r.moi = MOI_NEXT.shift() || "";
      const comment = fbComment(r, U), inbox = false && (r.loai === "khach_tim" || r.loai === "chu_dang") ? String(r.nhan || "") : "";
      return { url: p.url, grp: p.grp || c.grp, author: p.author, body: String(p.text).slice(0, 3000), posted_at: p.at, kind: r.loai, need: String(r.can || "").slice(0, 300),
        phone: nPhone(r.sdt) || null, units: (r.ids || []).filter(id => U.some(u => u.id === id)), comment: comment || null, inbox: inbox || null,
        status: comment || inbox ? "draft" : "skip", note: comment || inbox ? null : /khach_tim|sales_tim/.test(r.loai) ? r.moho ? "Chưa rõ khách cần mua hay thuê" : `Chưa có căn khớp (đúng loại + khu, giá lệch ≤${giaoDich(loiKhach(p.text), p.grp || c.grp) === "Bán" ? 5 : 10}%): ${String(r.can || "").slice(0, 120)}` : r.loai === "sales_dang" ? "Bài sales rao căn: bỏ qua" : "Không có việc" };
    });
    // 27/12 16h38 anh: sales "Vy" đăng 1 bài "chính chủ" ở nhiều nhóm → trợ lý nhắn Messenger 2 lần, xưng chị rồi anh.
    // Chốt chung: (1) cùng người + cùng nội dung bài đã làm trong 14 ngày → bỏ hẳn; (2) đã nhắn riêng người này rồi → không nhắn nữa (chưa trả lời thì chờ);
    // (3) người anh đã xác nhận là sales (note "anh xác nhận sales") → coi là sales_dang, không bình luận/nhắn.
    const SL = new Set(); { const K = rows.filter(r => /khach_tim|sales_tim|chu_dang|sales_dang/.test(r.kind)), la = K.length ? await vaiFb(K.map(r => ({ author: r.author, phone: r.phone, aid: String(part.find(p => p.url === r.url)?.aid || "") }))).catch(() => []) : [];
      K.forEach((r, i) => { if (!la[i]) return; SL.add(r.url);
        if (la[i] === "bo") { Object.assign(r, { kind: "khac", phone: null, comment: null, inbox: null, status: "skip", note: "Anh đã bỏ người này" }); return; }
        if (la[i] === "khach") { if (r.kind === "sales_tim") { r.kind = "khach_tim"; r.phone = r.phone || nPhone(phoneIn(r.body)) || null; } return; }
        if (la[i] === "chu") { if (r.kind === "sales_dang") { const cm = fbComment({ loai: "chu_dang" }, U); Object.assign(r, { kind: "chu_dang", phone: nPhone(phoneIn(r.body)) || null, comment: cm || null, status: cm ? "draft" : "skip", note: null }); } return; } r.phone = null; r.inbox = null;
        if (/_dang$/.test(r.kind)) Object.assign(r, { kind: "sales_dang", comment: null, status: "skip", note: "Tài khoản anh đã lưu là sales: không lấy thông tin nữa" }); else { r.kind = "sales_tim"; if (!r.comment) r.status = "skip"; } }); }
    // 02/01/2027 19h03 anh: "fb đi lấy thông tin về web không chuẩn, chưa phân biệt được chủ khách sales" → soát lại từng bài bằng lời họ viết + các bài họ đã rao (fb-vai.js). Anh đã phân loại thì theo anh.
    { const K = rows.filter(r => !SL.has(r.url) && /khach_tim|sales_tim|chu_dang/.test(r.kind)), cu = await baiCu(K).catch(() => null);
      K.forEach((r, i) => { const v = cu ? vaiBai(r.body, cu[i].so, cu[i].ten) : vaiBai(r.body); r.vaiRo = v.vai;
        const bo = ly => Object.assign(r, { kind: "sales_dang", phone: null, comment: null, inbox: null, units: [], status: "skip", note: "Là sales, không lấy về: " + ly });
        if (r.kind === "chu_dang") { if (v.vai !== "chu") bo(v.vi || "không rõ chính chủ"); }
        else if (v.vai === "sales") { if (/^Tìm căn cho khách/.test(v.vi)) { r.kind = "sales_tim"; r.phone = null; } else if (timDuoc(r.body)) { r.kind = "sales_tim"; r.phone = null; } else bo(v.vi); }
        else if (v.vai === "chu") bo("ghi chính chủ nhưng đọc nhầm là tìm căn"); }); }
    { const au = [...new Set(rows.filter(r => r.comment || r.inbox).map(r => r.author).filter(Boolean))];
      if (au.length) { const { data: old } = await allRows(() => sb.from("fb_posts").select("url,author,body,kind,inbox,note,status").in("author", au).gte("created_at", new Date(Date.now() - 30 * 864e5).toISOString()).order("id", { ascending: false }), 2000);
        const O = (old || []).filter(o => !rows.some(r => r.url === o.url)), k80 = t => String(t || "").replace(/\s+/g, " ").trim().slice(0, 80).toLowerCase();
        rows.forEach(r => { if (!(r.comment || r.inbox)) return; const mine = O.filter(o => o.author === r.author);
          // 27/12 17h54 anh: "sale đăng căn mà em cứ tưởng chủ nhà… anh chỉ cần lấy hàng của CHỦ NHÀ" → bài "chính chủ" phải qua thêm các dấu hiệu sales:
          // (a) người này đăng ≥2 căn/bài khác nhau trong 30 ngày, hoặc cùng bài ở ≥2 nhóm (chủ thật 1 căn, ít khi rải nhiều nhóm);
          // (b) bài kiểu mẫu sales: ≥4 dòng "Tên mục: giá trị" (Loại căn:/Diện tích:/Phân khu:/Tòa:…), hoặc ghi phí/hoa hồng/LH/ib/ký gửi/nhiều căn.
          if (r.kind === "chu_dang" && !SL.has(r.url)) { const k = k80(r.body), khac = new Set(mine.map(o => k80(o.body)).filter(x => x && x !== k)), lap = mine.filter(o => k80(o.body) === k).length;
            const mau = (String(r.body || "").match(/^[^\n:]{2,20}:\s*\S/gm) || []).length >= 4, chu = /h[oa]{1,2}\s*h[ồo]ng|\bHH\b|ph[íi]\s*(mg|môi giới|sale)|\bLH\b|li[êe]n h[ệe]\s*(em|e|ngay)|\bib\b|inbox|k[ýí]\s*g[ửu]i|nhi[ềe]u c[ăa]n|còn nhiều|qu[ỹy] c[ăa]n|giỏ hàng/i.test(String(r.body || ""));
            if (khac.size >= 1 || lap >= 1 || mau || chu) { Object.assign(r, { kind: "sales_dang", comment: null, inbox: null, phone: null, status: "skip", note: "Bài ghi chính chủ nhưng là sales (" + [khac.size ? "đăng " + (khac.size + 1) + " bài khác nhau" : "", lap ? "rải nhiều nhóm" : "", mau ? "bài kiểu mẫu sales" : "", chu ? "có chữ phí/LH/ib" : ""].filter(Boolean).join(", ") + "): bỏ qua, anh chỉ lấy hàng chủ" }); return; } }
          if (!SL.has(r.url) && (TEN_CTY.test(r.author || "") || mine.some(o => /anh xác nhận sales/i.test(o.note || "")))) { Object.assign(r, { kind: "sales_dang", comment: null, inbox: null, status: "skip", note: "Anh đã xác nhận người này là sales: bỏ qua" }); return; }
          if (mine.some(o => k80(o.body) === k80(r.body) && o.status !== "skip" && o.status !== "err")) { Object.assign(r, { comment: null, inbox: null, status: "skip", note: "Trùng bài người này đã đăng (nhóm khác), đã làm rồi: bỏ qua" }); return; }
          if (r.inbox && mine.some(o => o.inbox && /Đã nhắn riêng|đang mở lại bài/.test(o.note || ""))) { r.inbox = null; if (!r.comment) { r.status = "skip"; r.note = "Đã nhắn riêng người này rồi: chờ họ trả lời"; } } }); } }
    const CHAC = new Set(rows.filter(r => r.vaiRo === (r.kind === "khach_tim" ? "khach" : "chu") || SL.has(r.url)).map(r => r.url)); rows.forEach(r => { delete r.vaiRo; if (!CHAC.has(r.url)) r.phone = null; });   // chỉ người chắc là khách hay chủ mới ghi vào sổ
    const redo = rows.filter(r => seen.get(r.url)?.status === "err"), neu = rows.filter(r => !redo.includes(r));
    if (neu.length) await sb.from("fb_posts").upsert(neu, { onConflict: "url", ignoreDuplicates: true });
    if (redo.length) await sb.from("fb_posts").upsert(redo, { onConflict: "url" });
    out.push(...rows);
  }
  // 25/12 8h anh dặn: dạo nhóm phải TỰ XỬ LÝ, không đợi anh. Bài khách/chủ có SĐT → ghi sổ + trợ lý Zalo tự nhắn ngay (giờ Zalo kế tiếp)
  for (const r of out.filter(r => r.phone && r.phone !== "0933114527" && ["khach_tim", "chu_dang"].includes(r.kind))) {   // không bao giờ tự nhắn số của anh
    try {
      const who = r.kind === "khach_tim" ? "khach" : "chu";
      const { data: lid } = await sb.rpc("lead_log", { p: { phone: r.phone, name: r.author || "", who, dept: "facebook", channel: "facebook", source: "FB nhóm: " + String(r.grp || "").slice(0, 80), need: r.need || "",
        next_step: who === "khach" ? "Trợ lý Zalo: gửi căn hợp nhu cầu, hỏi thêm thời gian vào ở" : "Trợ lý Zalo: khai thác căn (mã căn, giá, nội thất, ảnh)", due_at: new Date().toISOString(), status: "moi",
        msgs: [{ dir: "in", body: ("Bài FB: " + r.body).slice(0, 1800), ext: "fb:" + r.url }] } });
      const leadId = typeof lid === "string" ? lid : lid?.id || lid?.lead_id || null;
      await sb.from("zalo_out").upsert({ day: vnDay(), kind: who === "khach" ? "cham" : "khai_thac", phone: r.phone, name: r.author || "", ref: { lead_id: leadId, src: "FB", need: (String(r.need || "") + "\n" + String(r.body || "")).slice(0, 500) } }, { onConflict: "day,kind,phone", ignoreDuplicates: true });
      await sb.from("fb_posts").update({ note: "🤖 Đã ghi sổ + chuyển trợ lý Zalo nhắn " + r.phone }).eq("url", r.url);
    } catch {}
  }
  onChange();
  const AID = new Map(posts.map(p => [p.url, String(p.aid || "")]));
  const PRI = { khach_tim: 0, sales_tim: 1, chu_dang: 2 };   // 25/12 23h: FB ưu tiên bài khách tìm rồi sales tìm căn (Mogivi đến từ loại này)
  const drafts = [...out.filter(r => r.status === "draft"), ...(old || []).filter(r => r.status === "draft" && !daHong(r))].sort((a, b) => (PRI[a.kind] ?? 3) - (PRI[b.kind] ?? 3)).map(r => ({ url: r.url, kind: r.kind, comment: r.comment || "", inbox: r.phone ? "" : r.inbox || "", aid: AID.get(r.url) || "" }));
  if (!drafts.some(d => d.comment)) { const b = await baiTon(U, new Set(posts.map(p => p.url))).catch(() => null); if (b) drafts.push(b); }   // không có bài mới cần làm thì làm bài cũ
  return { n: posts.length, fresh: fresh.length, drafts };
}
async function onFbDone(c) {
  if (!["done", "skip"].includes(c.status)) return {};
  const { error } = await sb.from("fb_posts").update({ status: c.status, updated_at: new Date().toISOString() }).eq("url", String(c.url || "")); onChange();
  return error ? { why: error.message } : { ok: true };
}
/* 24/12 20h15 ANH DẶN "tự đăng tự duyệt như zalo": tiện ích tự đăng căn Giá tốt vào nhóm FB + tự bình luận bài khách/sales/chủ.
   Theo luật FB anh đã chốt: mỗi lượt/ngày 5 căn thuê + 5 căn bán GIÁ TỐT (có ảnh), mỗi căn 1 nhóm chính + 6 nhóm (3 nhóm top tương tác),
   phủ hết nhóm trước (nhóm lâu chưa đăng nhất đi trước), không đăng lại 1 căn vào cùng nhóm trong 7 ngày. Bài không ghi mã căn/toà/tầng. */
const FB_MAIN = "vinhomegrandparktpthuduc";
const vnDay0 = () => { const d = new Date(Date.now() + 7 * 3600e3); d.setUTCHours(0, 0, 0, 0); return new Date(d.getTime() - 7 * 3600e3).toISOString(); };
// 24/12 21h06 ANH CHỐT LỊCH: mỗi giờ FB đăng 1 căn THUÊ + 1 căn BÁN, mỗi bài nhóm chính + 5–9 nhóm (Thêm nhóm), có 3 nhóm top tương tác.
const FB_MOI_NGAY = 99, FB_NGUNG = ["1704837003231530", "339682368844529"];   // 28/12 9h30: tạm ngưng đăng 2 nhóm đang gỡ bài mình; số bài/nhóm/ngày chờ anh chốt (99 = chưa giới hạn)
const FB_PRI = ["VINHOMES GRAND PARK QUẬN 9 - BÁN NHANH - MUA ĐÚNG"];   // anh dặn dạo trước mỗi giờ FB
const gk = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]/g, "");
// 28/12 7h32 anh: chỉ nhóm CĂN HỘ Vinhomes Q9, bỏ nhóm chợ / rao vặt. Xét chữ "chợ" trên tên CÓ dấu (bỏ dấu thì "cho" trùng "cho thuê").
const CAN_HO = /vinhome|grandpark|vhgp|masteri|lumiere|glory|beverly|origami|rainbow|opus/;
const KHONG_CAN_HO = /chợ|ph[oò]ng tr[oọ]|nh[aà] nguy[eê]n c[aă]n|review|thanh l[yý]|vi[eệ]c l[aà]m|tuy[eể]n d[uụ]ng|t[iì]m vi[eệ]c|lao đ[oộ]ng/i;
export const nhomCanHo = g => g && (g.id === FB_MAIN || (CAN_HO.test(gk(g.name)) && !KHONG_CAN_HO.test(String(g.name || "").normalize("NFC"))));
const gidUrl = u => (String(u || "").match(/\/groups\/([^/?#]+)/) || [])[1] || "";
async function fbTop(groups, n = 3) {
  // 25/12 18h25 anh ok: điểm "RA KHÁCH" từng nhóm (14 ngày): khách tìm ×3, SĐT ×5, chính chủ ×2, sales tìm ×0.5; 3 ngày gần đây nhân đôi
  // 28/12: bài từ Bảng tin nhóm / tìm kiếm có grp = "Bảng tin nhóm FB" → lấy id nhóm từ url /groups/<id>/ để cộng đúng nhóm
  const { data: rel } = await allRows(() => sb.from("fb_posts").select("grp,url,kind,phone,created_at").in("kind", ["khach_tim", "chu_dang", "sales_tim"]).gte("created_at", new Date(Date.now() - 14 * 864e5).toISOString()).order("id", { ascending: false }), 5000);
  const byName = {}; (rel || []).forEach(r => { const w = ({ khach_tim: 3, chu_dang: 2, sales_tim: 0.5 }[r.kind] || 0) + (r.phone && r.kind !== "sales_tim" ? 5 : 0); const key = gidUrl(r.url) ? "id:" + gidUrl(r.url) : gk(r.grp); byName[key] = (byName[key] || 0) + w * (Date.now() - new Date(r.created_at) < 3 * 864e5 ? 2 : 1); });
  const sc = x => (byName["id:" + x.id] || 0) + (byName[gk(x.name)] || 0);
  return groups.filter(x => x.id !== FB_MAIN && nhomCanHo(x) && sc(x)).sort((a, b) => sc(b) - sc(a)).slice(0, n).map(x => x.id);
}
// bản chốt 31/12 bước 4: xếp nhóm 3 hạng, chấm theo 7 ngày gần nhất (tự chấm lại mỗi lần lập bài, tức luôn là tuần gần nhất)
// A = nhóm ra khách/SĐT/chính chủ thật (điểm ≥ 5) · B = có tương tác nhẹ (điểm > 0) · C = 7 ngày chưa ra gì
export async function fbHang(groups) {
  const { data: rel } = await allRows(() => sb.from("fb_posts").select("grp,url,kind,phone,created_at").in("kind", ["khach_tim", "chu_dang", "sales_tim"]).gte("created_at", new Date(Date.now() - 7 * 864e5).toISOString()).order("id", { ascending: false }), 5000);
  const by = {}; (rel || []).forEach(r => { const w = ({ khach_tim: 3, chu_dang: 2, sales_tim: 0.5 }[r.kind] || 0) + (r.phone && r.kind !== "sales_tim" ? 5 : 0); const key = gidUrl(r.url) ? "id:" + gidUrl(r.url) : gk(r.grp); by[key] = (by[key] || 0) + w; });
  const H = {}; for (const x of groups || []) { const d = (by["id:" + x.id] || 0) + (by[gk(x.name)] || 0); H[x.id] = { diem: Math.round(d * 10) / 10, hang: d >= 5 ? "A" : d > 0 ? "B" : "C" }; }
  return H;
}
/* 24/12 21h40 ANH DẶN "VỊ TRÍ ĐO KẾT QUẢ": mỗi giờ FB thử 1 cách dạo, chấm điểm, cách kém thì đổi cách khác cho tới khi ra kết quả.
   deu = dạo đều mọi nhóm (cách cũ) · san = săn bài MỚI ở nhóm ra khách nhiều nhất · tim = tìm bằng ô tìm kiếm FB (bài mới nhất).
   Điểm 1 giờ = khách×3 + chủ×3 + SĐT×5 + sales tìm căn×1 + bình luận đã gửi×1. */
export const FB_STRATS = { deu: "Dạo đều mọi nhóm", san: "Săn bài mới ở nhóm ra khách", tim: "Tìm bằng ô tìm kiếm FB" };
async function fbScore(h) {
  const t0 = new Date(h.hk + ":00:00+07:00").toISOString(), t1 = new Date(new Date(t0).getTime() + 3600e3).toISOString();
  const { data: P } = await allRows(() => sb.from("fb_posts").select("kind,phone").gte("created_at", t0).lt("created_at", t1).order("id", { ascending: false }), 3000);
  const { count: nC } = await sb.from("fb_posts").select("id", { count: "exact", head: true }).eq("status", "done").gte("updated_at", t0).lt("updated_at", t1);
  const { count: nP } = await sb.from("fb_out").select("id", { count: "exact", head: true }).eq("status", "ok").gte("at", t0).lt("at", t1);
  const L = P || [], k = x => L.filter(p => p.kind === x).length;
  const r = { n_read: L.length, n_khach: k("khach_tim"), n_chu: k("chu_dang"), n_sales: k("sales_tim"), n_sdt: L.filter(p => p.phone && (p.kind === "khach_tim" || p.kind === "chu_dang")).length, n_cmt: nC || 0, n_post: nP || 0 };
  // 25/12 18h25 anh ok: đo bằng SĐT KHÁCH, không đo bằng số bài đọc (28/12: trước đây đếm cả SĐT sales đăng hàng → chỉ khách tìm + chính chủ)
  r.score = r.n_sdt * 10 + r.n_khach * 4 + r.n_chu * 3 + (r.n_sales + r.n_cmt) * 0.5;
  return r;
}
async function onFbStrat(c) {
  const hk = String(c.hk || "").slice(0, 13); if (!/^\d{4}-\d\d-\d\dT\d\d$/.test(hk)) return { strat: "deu" };
  const { data: H } = await sb.from("fb_hours").select("*").order("id", { ascending: false }).limit(40);
  for (const h of (H || []).filter(h => !h.done && h.hk < hk)) { const r = await fbScore(h); Object.assign(h, r, { done: true }); await sb.from("fb_hours").update({ ...r, done: true }).eq("id", h.id);
    // 25/12 anh ok: cuối mỗi giờ FB báo 1 dòng; 0 khách thì giờ sau tự đổi cách
    const bad = !r.n_khach && !r.n_sdt;
    await sb.from("assist_log").insert({ kind: "lam", body: `Giờ FB ${+h.hk.slice(11, 13)}h (${FB_STRATS[h.strat] || h.strat}): ${r.n_khach} bài khách tìm, ${r.n_sdt} SĐT, ${r.n_chu} chính chủ · đọc ${r.n_read}, bình luận ${r.n_cmt}, đăng ${r.n_post}.` + (bad ? " Không ra khách → giờ FB sau đổi cách dạo." : ""), ref: { key: "fbgio_" + h.hk }, done: true }); }
  const cur = (H || []).find(h => h.hk === hk);
  if (cur && c.set && FB_STRATS[c.set]) { await sb.from("fb_hours").update({ strat: c.set }).eq("id", cur.id); return { strat: c.set }; }   // giữa giờ đổi cách (cách cũ không chạy được)
  if (cur) return { strat: cur.strat };
  // 28/12: điểm cũ đếm cả SĐT sales (vd 20h 27/12: 343 điểm) → chỉ so các giờ chấm theo cách mới (từ 8h 28/12)
  const done = (H || []).filter(h => h.done && h.hk >= "2026-12-28T08"), keys = Object.keys(FB_STRATS);
  const avg = s => { const L = done.filter(h => h.strat === s).slice(0, 6); return L.length ? L.reduce((a, h) => a + +h.score, 0) / L.length : -1; };
  let strat = keys.find(s => done.filter(h => h.strat === s).length < 2);   // mỗi cách thử ít nhất 2 giờ
  if (!strat) { const best = keys.sort((a, b) => avg(b) - avg(a))[0]; strat = Math.random() < 0.2 ? keys.filter(s => s !== best)[Math.floor(Math.random() * 2)] : best; }   // giữ cách tốt nhất, thỉnh thoảng thử lại cách khác
  const last = done[0]; if (last && last.strat === strat && !+last.n_khach && !+last.n_sdt) strat = keys.filter(s => s !== last.strat).sort((a, b) => avg(b) - avg(a))[0];   // giờ trước 0 khách → đổi cách
  await sb.from("fb_hours").upsert({ hk, strat }, { onConflict: "hk", ignoreDuplicates: true });
  return { strat };
}
async function onFbTop(c) {   // nhóm dạo trước mỗi giờ FB: nhóm anh chỉ định + nhóm tương tác mạnh nhất
  const groups = (Array.isArray(c.groups) ? c.groups : []).filter(g => g && g.id && nhomCanHo(g));
  const pri = groups.filter(g => FB_PRI.some(n => gk(n) === gk(g.name))).map(g => g.id);
  const n = Math.min(20, +c.n || 5), top = await fbTop(groups, n);
  return { ids: [...new Set([...pri, ...top])].slice(0, n + 1) };
}
async function onFbPlan(c) {
  const groups = (Array.isArray(c.groups) ? c.groups : []).filter(g => g && g.id && nhomCanHo(g)).slice(0, 400);
  if (!groups.length) return { why: "Chưa có danh sách nhóm căn hộ" };
  const deal = c.deal === "ban" ? "ban" : "thue";
  const { data: recent } = await allRows(() => sb.from("fb_out").select("unit_id,grp,at,note,status").gte("at", new Date(Date.now() - 30 * 864e5).toISOString()).order("at", { ascending: false }), 3000);
  const { data: units } = await sb.from("units").select("id,code,deal,photos,tier,hot,created_at").eq("status", "ok").eq("pending", false).eq("hot", true).eq("deal", deal).limit(500);
  const lastAt = {}; (recent || []).forEach(r => { if (!lastAt[r.unit_id]) lastAt[r.unit_id] = r.at; });
  // căn Giá tốt có ảnh, chưa đăng trong 2 ngày; căn lâu chưa đăng nhất trước
  // 25/12 bộ não (luật anh đổi 28/11): thiếu ảnh vẫn đăng bài chữ; căn có ảnh ưu tiên trước
  const U = (units || []).filter(u => !lastAt[u.id] || Date.now() - new Date(lastAt[u.id]) > 2 * 864e5);
  // 26/12 đề xuất 5 (vòng lặp Zalo → web → FB): căn mới nhập từ Zalo trong 24h, có ảnh, chưa đăng lần nào → đăng TRƯỚC (anh dặn 29/11 ưu tiên căn mới trong ngày)
  const moi = u => (u.photos || []).length && !lastAt[u.id] && Date.now() - new Date(u.created_at) < 864e5 ? 0 : 1;
  // 27/12 12h14 anh chê ảnh bài FB mờ, vỡ: căn mà ảnh đầu < 600px (ảnh thu nhỏ Zalo 225x300) xếp SAU căn ảnh rõ
  const ro = u => { const s0 = SIDE[(u.photos || [])[0]]; return s0 === undefined ? 0 : s0 >= 700 ? 0 : 1; };
  await Promise.all(U.filter(u => (u.photos || [])[0] && SIDE[u.photos[0]] === undefined).slice(0, 60).map(async u => { SIDE[u.photos[0]] = await side(u.photos[0]); }));
  // 27/12 19h12 anh: giỏ không có căn khách cần → cô đọng nhu cầu, đăng FB "hiện khách mình đang tìm…" để sales/chủ gửi căn. Mỗi nhu cầu đăng 1 lần.
  let need = null; { const { data: CC } = await sb.from("assist_log").select("id,ref,at").eq("kind", "chocan").eq("done", false).gte("at", new Date(Date.now() - 3 * 864e5).toISOString()).order("id", { ascending: false }).limit(30);
    need = (CC || []).find(r => !r.ref?.fb_at && (deal === "ban" ? /\bbán\b/.test(r.ref?.q || "") : !/\bbán\b/.test(r.ref?.q || ""))) || null; }
  let unit = need ? { id: "need:" + need.id } : U.sort((a, b) => ro(a) - ro(b) || moi(a) - moi(b) || (!(b.photos || []).length - !(a.photos || []).length) * -1 || String(lastAt[a.id] || "").localeCompare(String(lastAt[b.id] || "")) || String(b.created_at).localeCompare(String(a.created_at)))[0];
  if (!unit) return { done: true, why: `Hết căn ${deal === "ban" ? "bán" : "thuê"} Giá tốt chưa đăng 2 ngày qua` };
  const used7 = new Set((recent || []).filter(r => r.unit_id === unit.id && Date.now() - new Date(r.at) < 7 * 864e5).map(r => r.grp));
  const gLast = {}; (recent || []).forEach(r => { if (!gLast[r.grp]) gLast[r.grp] = r.at; });
  // 25/12 anh chê căn BÁN đăng vào nhóm "CHO THUÊ": nhóm tên chỉ có thuê thì không đăng căn bán, nhóm chỉ mua bán thì không đăng căn thuê
  const kd = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
  const fitDeal = x => { const t = kd(x.name), th = /thue/.test(t), bn = /\bban\b|mua/.test(t); return deal === "ban" ? !(th && !bn) : !(bn && !th); };
  // 25/12 18h25 anh: "đăng nhóm nào đã có sẵn ở FB là được" → bỏ lọc nhóm theo chữ thuê/bán (fitDeal không dùng nữa)
  // 26/12 13h: bỏ nhóm việc làm / tuyển dụng / tìm việc (không phải nhóm nhà đất)
  // 28/12 9h30: nhóm đang gỡ bài mình (FB_NGUNG) thì không đăng, vẫn dạo/bình luận. FB_MOI_NGAY = số bài/nhóm/ngày, CHƯA chốt với anh (99 = chưa giới hạn)
  const d0 = vnDay0(), homNay = {}; (recent || []).forEach(r => { if (r.at >= d0) homNay[r.grp] = (homNay[r.grp] || 0) + 1; });
  // 02/01/2027 12h: 2 bài liền hỏng vì nhóm đầu là nhóm mình chưa đăng được lần nào (không có ô đăng, hoặc nút Đăng mờ) → nhóm đầu lấy trong các nhóm đã từng đăng được, nhóm mới thì thử ở phần "Thêm nhóm"
  const dangDuoc = new Set((recent || []).filter(r => r.status === "ok").map(r => r.grp)), khongO = new Set((recent || []).filter(r => r.status === "err" && /không có ô đăng bài/.test(r.note || "") && !dangDuoc.has(r.grp)).map(r => r.grp));
  const free = groups.filter(x => !used7.has(x.id) && !khongO.has(x.id) && !FB_NGUNG.includes(x.id) && (homNay[x.id] || 0) < FB_MOI_NGAY && !/vi[eệ]c l[aà]m|tuy[eể]n d[uụ]ng|t[iì]m vi[eệ]c|lao đ[oộ]ng/i.test(x.name || ""));
  // 02/01/2027 11h17 anh: căn Giá tốt đăng vào BẤT KỲ nhóm nào kèm 5–9 nhóm bất kỳ khác, đăng đều tất cả các nhóm, KHÔNG nhóm cố định (đè nhóm chính 24/12 và hạng A/B/C 31/12)
  // → xoay vòng: nhóm lâu chưa được đăng nhất đi trước, các nhóm ngang nhau thì bốc ngẫu nhiên
  const rn = Object.fromEntries(free.map(x => [x.id, Math.random()])), deu = L => [...L].sort((a, b) => String(gLast[a.id] || "").localeCompare(String(gLast[b.id] || "")) || rn[a.id] - rn[b.id]);
  const g = deu(free.filter(x => dangDuoc.has(x.id)))[0] || deu(free)[0];
  if (!g) return { done: true, why: "Căn này đã đăng hết nhóm trong 7 ngày" };
  const nX = 5 + Math.floor(Math.random() * 5);   // 5–9 nhóm thêm
  // 28/12: tiện ích "Thêm nhóm" chọn theo TÊN (30 ký tự đầu, hàm same() trong fb.js) → nhóm trùng tên nhóm ngưng có thể tick nhầm nhóm ngưng → bỏ khỏi nhóm thêm (nhóm chính mở theo id nên không sao)
  const nm = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const same = (a, b) => { a = nm(a); b = nm(b); return !!a && !!b && (a === b || (a.length >= 18 && b.startsWith(a.slice(0, 30))) || (b.length >= 18 && a.startsWith(b.slice(0, 30)))); };
  const ngungTen = groups.filter(x => FB_NGUNG.includes(x.id)).map(x => x.name).filter(Boolean);
  const named = free.filter(x => x.id !== g.id && x.name && !/^xem nhóm$/i.test(x.name) && !ngungTen.some(t => same(t, x.name)));
  // 31/12 anh chê mỗi căn chỉ thêm ~1–3 nhóm (28/12 TB 6,3 → 31/12 3,0): nhóm ô "Thêm nhóm" KHÔNG tìm ra (vd tên có ✅ 🇻🇳) chưa đăng được lần nào
  // → luôn bị coi là "lâu chưa đăng nhất", chiếm đầu cả extra lẫn dự phòng. Nhóm "không thấy" ≥2 lần trong 3 ngày mà 7 ngày không thêm được → xếp CUỐI (7 ngày sau tự thử lại).
  const t3 = Date.now() - 3 * 864e5, t7 = Date.now() - 7 * 864e5, khongThay = {};
  (recent || []).forEach(r => { if (new Date(r.at) < t3) return; const m = String(r.note || "").match(/không thấy:\s*(.+)$/); if (m) m[1].split(";").map(x => nm(x.replace(/\.{3}$/, ""))).filter(Boolean).forEach(k => { khongThay[k] = (khongThay[k] || 0) + 1; }); });
  const okGan = new Set((recent || []).filter(r => new Date(r.at) >= t7 && /Thêm nhóm cùng bài/.test(r.note || "")).map(r => r.grp));
  const ket = x => !okGan.has(x.id) && Object.entries(khongThay).some(([k, n]) => n >= 2 && k.length >= 6 && nm(x.name).startsWith(k.slice(0, 30)));
  const order0 = deu(named);   // nhóm kẹt (ô Thêm nhóm không tìm ra tên) xuống cuối, các nhóm đó vẫn tới lượt làm nhóm đầu vì nhóm đầu mở thẳng theo id
  const order = [...order0.filter(x => !ket(x)), ...order0.filter(ket)];
  const extra = order.slice(0, nX), spare = order.slice(nX, nX + 20);   // 31/12: dự phòng 8 → 20 cho đủ 5–9 nhóm   // 26/12: nhóm không tìm thấy trong ô Thêm nhóm → lấy nhóm dự phòng bù cho đủ
  return { unit_id: unit.id, deal, gid: g.id, gname: g.name || "", extra: extra.map(x => ({ id: x.id, name: x.name })), spare: spare.map(x => ({ id: x.id, name: x.name })) };
}
async function onFbJob(c) {
  if (/^need:\d+$/.test(String(c.unit_id || ""))) {   // bài đăng tìm căn theo nhu cầu khách
    const id = +String(c.unit_id).slice(5); const { data: r } = await sb.from("assist_log").select("id,body,ref").eq("id", id).maybeSingle(); if (!r) return { why: "Không thấy nhu cầu khách" };
    const nd = String(r.body || "").replace(/^Khách .*? chờ căn:\s*/, "").replace(/(?:\+?84|0)\d[\d .]{7,11}\d/g, "").replace(/\s+/g, " ").trim().slice(0, 300); if (!nd) return { why: "Nhu cầu trống" };
    const ban = /\bbán\b/.test(r.ref?.q || "");
    const text = `🔎 HIỆN KHÁCH MÌNH ĐANG TÌM ${ban ? "MUA" : "THUÊ"} CĂN HỘ VINHOMES GRAND PARK\n📝 Nhu cầu: ${nd}\n🙏 Anh chị chủ nhà / sales có căn phù hợp gửi mình MÃ CĂN đầy đủ + giá + ảnh giúp nha, khách thật đang chờ xem.\n📞 Zalo: 0933114527\n#vinhomesgrandpark #${ban ? "muacanho" : "thuecanho"} #q9 #thuduc #timcan`;
    await sb.from("assist_log").update({ ref: { ...(r.ref || {}), fb_at: new Date().toISOString() } }).eq("id", id);
    return { text, photos: [] };
  }
  const { data: u } = await sb.from("units").select("*").eq("id", String(c.unit_id || "")).maybeSingle();
  if (!u || u.status !== "ok") return { why: "Căn không còn hàng" };
  const { data: safe, error } = await sb.rpc("safe_photos", { c: u.code, p: u.photos || [] });
  if (error) return { why: "Không lọc được ảnh nhạy cảm: " + error.message };
  const photos = [];
  for (const url of (safe || []).slice(0, 8)) {
    try { const b = await (await fetch(url)).blob(); if (!/^image\//.test(b.type) || b.size > 6e6) continue;
      // 27/12: ảnh nhỏ (cạnh dài < 600px) lên FB bị mờ, vỡ → bỏ, không đăng
      try { const bm = await createImageBitmap(b); const big = Math.max(bm.width, bm.height); bm.close?.(); SIDE[url] = big; if (big < 700) continue; } catch {}
      photos.push(await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); })); } catch {}
  }
  // thiếu ảnh vẫn đăng bài chữ (luật anh đổi 28/11)
  // 24/12 20h50 anh dặn: bài đăng ngắn gọn nhưng đủ: loại + khu + DT, nội thất/view/hướng, giá (+ pháp lý khi bán), liên hệ, 5 hashtag
  // 25/12 16h21 anh chê bài "sơ sài, không ảnh, không link web, không ký hiệu căn" → bài có biểu tượng từng dòng, mã tin MT, link trang chủ web
  // (vẫn KHÔNG ghi mã căn/toà/tầng: luật 27/11)
  const legal = (String(u.details || "").match(/^\s*Pháp lý\s*:\s*(.+)$/mi)?.[1] || "").trim();
  const thue = u.deal === "thue", zn = zoneOf(u.zone).name, ref = refOf(u);
  const head = thue ? `🔥 CHO THUÊ ${String(u.type || "").toUpperCase()} ${zn.toUpperCase()} – GIÁ TỐT` : `🔥 BÁN ${String(u.type || "").toUpperCase()} ${zn.toUpperCase()} – GIÁ TỐT`;
  const fl = +u.floor > 0 ? (+u.floor >= 20 ? "Tầng cao" : +u.floor >= 8 ? "Tầng trung" : "") : "";
  const L = [[unitHead(u, { hide: true }), head], [   // 25/12 22h20 anh: FB không ghi mã căn thật, cần thì ghi TÒA → dòng đầu "Toà X · Mã tin | Giá | Pháp lý"
    `🏢 ${u.type} · ${zn} · Vinhomes Grand Park`,
    +u.area ? `📐 Diện tích: ${u.area}m²${fl ? " · " + fl : ""}` : fl ? `📐 ${fl}` : "",
    u.dir ? `🧭 Ban công: ${u.dir}` : "",
    u.view ? `🌇 View: ${u.view}` : "",
    u.furnish ? `🛋 Nội thất: ${u.furnish}` : "",
    `💰 Giá: ${fmtPrice(u.price, u.deal)}`,
    !thue && legal ? `📜 Pháp lý: ${legal}` : "",
    u.has_pass ? "🔑 Có pass, xem nhà dễ" : ""],   // 26/12 10h09 anh: "mã tin lặp lại 2 lần a k muốn" → mã tin chỉ ở dòng đầu
    ["📞 Zalo/gọi Thuận 0933114527", "Xem thêm căn giá tốt: https://mtgroupq9.com"],
    [hashTags(u)]];
  // 25/12 22h22 anh: bài "AI quá" → thân bài do trợ lý viết như người thật (cảm xúc, ngắn, đủ ý); lỗi thì dùng mẫu dòng cũ
  try { const { data: w } = await sb.functions.invoke("ai-hoi", { body: { mode: "fbpost", u: { loai_gd: thue ? "cho thuê" : "bán", loai: u.type, khu: zn, dt: +u.area ? u.area + "m²" : "", tang: fl, huong_ban_cong: u.dir || "", view: u.view || "", noi_that: u.furnish || "", gia: fmtPrice(u.price, u.deal), phap_ly: thue ? "" : legal, co_pass: !!u.has_pass, gia_tot: !!u.hot } } });
    const than = String(w?.than || "").trim();
    if (than.length >= 40) L.splice(0, 2, [unitHead(u, { hide: true })], [than]); } catch { /* giữ mẫu cũ */ }
  const text = L.map(g => g.filter(Boolean).join("\n")).filter(Boolean).join("\n\n")
    .replace(/\b[A-Za-z]{1,3}\d{0,2}([.\-\/]\d{1,3}){2,3}\b/g, "").replace(/tầng\s*\d+/gi, "").replace(/(^|[^0-9])(0[35789]\d{8})(?!\d)/g, (m, a, ph) => a + (ph === "0933114527" ? ph : ""));
  return { text, photos };
}
async function onFbPosted(c) {
  const st = c.ok ? "ok" : "err";
  if (/^need:/.test(String(c.unit_id || ""))) c = { ...c, unit_id: null, note: "Bài tìm căn theo nhu cầu khách " + String(c.unit_id).slice(5) + (c.note ? " · " + c.note : "") };
  const rows = [{ unit_id: c.unit_id || null, grp: String(c.gid || "?"), grp_name: String(c.gname || "").slice(0, 200), status: st, note: c.note ? String(c.note).slice(0, 300) : null },
    ...(c.ok && Array.isArray(c.extra) ? c.extra : []).map(x => ({ unit_id: c.unit_id || null, grp: String(x.id || "?"), grp_name: String(x.name || "").slice(0, 200), status: "ok", note: "Thêm nhóm cùng bài" }))];
  const { error } = await sb.from("fb_out").insert(rows);
  onChange(); return error ? { why: error.message } : { ok: true };
}
// 25/12: tiện ích tự nhắn riêng người đăng (khách tìm / chủ đăng) qua Messenger
async function onFbIb(c) {
  if (c.fit) { await onOutDone({ id: c.fit, ok: !!c.ok, err: c.note, conv: "fb:" + String(c.aid || "") }); return { ok: true }; }
  const { data: r } = await sb.from("fb_posts").select("note,status").eq("url", String(c.url || "")).maybeSingle();
  // 26/12 13h37 anh: "tự xử lý đi chứ đợi anh cái gì" → nhắn riêng không được thì KHÔNG đưa lên "cần anh" (bình luận đã có dưới bài), tiện ích tự thử lại 1 lần
  const note = (c.ok ? "🤖 Đã nhắn riêng Messenger" : "Chưa nhắn riêng được (đã bình luận dưới bài): " + String(c.note || "").slice(0, 150)) + (r?.note && !/^(🤖 Đã nhắn riêng|Nhắn riêng lỗi|Chưa nhắn riêng được)/.test(r.note) ? " · " + r.note : "");
  await sb.from("fb_posts").update({ note: note.slice(0, 300), updated_at: new Date().toISOString() }).eq("url", String(c.url || ""));
  // 01/01/2027 anh: nhắn Messenger thì phải thấy cuộc trò chuyện trên web → ghi câu đã nhắn vào đoạn của người đó
  const aid = String(c.aid || "").replace(/[^A-Za-z0-9.]/g, ""); if (c.ok && aid) { const { data: p } = await sb.from("fb_posts").select("author,inbox").eq("url", String(c.url || "")).maybeSingle(), at = new Date().toISOString();
    if (p?.inbox) { await sb.from("zalo_chat").upsert({ conv: "fb:" + aid, name: p.author || null }, { onConflict: "conv", ignoreDuplicates: true }); await sb.from("zalo_chat").update({ last_reply: p.inbox.slice(0, 1800), last_reply_at: at }).eq("conv", "fb:" + aid);
      await sb.from("zalo_chat_log").upsert({ conv: "fb:" + aid, dir: "out", body: p.inbox.slice(0, 2000), at, ext: "bot:fbib:" + String(c.url).slice(-60) }, { onConflict: "conv,ext", ignoreDuplicates: true }); } }
  onChange(); return { ok: true };
}
/* 26/12 9h52 ANH DẶN: FB có bảng thông báo — người bình luận bài mình đăng / phản hồi bình luận của mình / nhắc tên mình
   → vào tương tác (trả lời ngay dưới bình luận) + inbox người đó để ra deal. Sales đăng căn chào hàng thì bỏ (luật 25/12).
   Anh đã tự trả lời bình luận đó rồi thì thôi. Việc ngoài khả năng (giá chốt, cọc, hẹn xem, phí) → onChat tự đưa Việc chờ anh. */
// 2.0.24 (26/12): anh đang dùng Zalo nên trợ lý chưa vào được hội thoại → tin chờ quá 5 phút lên Việc chờ anh ngay (theo dòng xem trước)
// 26/12 10h19: hội thoại đang treo "Đang đợi anh trả lời" mà không phải việc của anh → tiện ích mở lại cho trợ lý xử lý
// 27/12 20h13 anh: "web phải sạch, gọn, xử lý xong hết, không tồn động". Việc chờ anh chỉ giữ việc THẬT của anh (hẹn xem, cọc, chốt, giảm phí, tin thoại, gọi điện).
const VIEC_ANH = /tho[ạa]i|g[ọo]i\s*(điện|đt|lại)|hẹn|\bhen (xem|giờ|lúc|mai|chiều|sáng|tối|đi|lịch|\d)|(mai|chiều|sáng|tối|nay) hen \d|xem nh[àa]|đi xem|c[ọo]c|ch[ốo]t|gi[ảa]m ph[íi]|b[ớo]t|th[ươ]ng l[ượ]ng|k[ýy] h[đd]|h[ợo]p đ[ồo]ng/i;
const XA_GIAO = /^\s*(ok(e|ê|ay)?|okie|oki|dạ|vâng|ừ|uh?m?|được|đc|cảm ơn|cám ơn|thanks?|tks|thank you|kk+|haha+|hihi+|👍|🙏|❤️?|😊|😁|ok em( nhé| nha| nhá)?|ok a(nh)?( nhé| nha)?|dạ (ok|vâng|được)( ạ)?)[\s.!,ạ]*$/i;
// 28/12: giữ qua lần tải lại trang (trước mất khi tiện ích tải lại app.html → 1 người bị trả ra mỗi lượt)
const _rl = k => { try { const o = JSON.parse(localStorage.getItem(k) || "{}"); for (const x in o) if (Date.now() - o[x] > 864e5) delete o[x]; return o; } catch { return {}; } };
const REDO_N = _rl("q9redoN");
async function donTon() {
  const { data: T } = await sb.from("zalo_chat").select("conv,name,why,last_in").eq("escalate", true).like("why", "Để anh:%").limit(100);
  let n = 0;
  for (const r of T || []) { const li = String(r.last_in || "").trim();
    let xong = "";
    if (XA_GIAO.test(li) || XA_GIAO.test(String(r.why).replace(/^Để anh:\s*/, ""))) xong = "Xong: tin xã giao, không cần trả lời";
    else if (TU_DONG.test(li) || TU_DONG.test(String(r.why))) xong = "Xong: tin trả lời tự động của họ, chờ họ nhắn thật";
    else if (/sales?\s*(chào|gửi|đăng)\s*căn/i.test(r.why) && !VIEC_ANH.test(r.why)) xong = "Xong: sales chào căn (anh chỉ lấy hàng chủ; đủ mã căn thì đã ghi nhận)";
    if (xong) { await sb.from("zalo_chat").update({ escalate: false, why: xong }).eq("conv", r.conv); n++; } }
  if (n) sb.from("assist_log").insert({ kind: "nao", body: `[dọn tồn] ${n} việc Zalo không phải việc của anh → xong`, done: true }).then(() => {}, () => {});
}
async function onRedo() {
  if (TAT_ZALO) return { convs: [] };
  { const h = vnNow().getHours(); if (h >= 22 || h < 8) return { convs: [] }; }   // 27/12: sau 22h không trả lời bù, 8h sáng làm trước mọi việc
  try { await donTon(); } catch (e) { console.warn("donTon", e); }
  let { data } = await sb.from("zalo_chat").select("conv,name,last_in,why").eq("escalate", true).gte("last_in_at", new Date(MO_AT.zalo || Date.now()).toISOString()).or("why.like.Đang đợi%,why.like.Người lạ:%,why.like.Xin hẹn xem%,why.like.Để anh:%,why.like.Trợ lý không gửi%").not("conv", "like", "fb:%").gte("updated_at", new Date(Date.now() - 2 * 864e5).toISOString()).limit(20);
  // 26/12 13h30: FB nhường Zalo 3 lần mà trả lời 0 tin (anh đang tự nhắn Kim Phụng MTG) → bỏ hội thoại anh tự nhắn trong 20 phút, và mỗi hội thoại chỉ mở lại tối đa 30 phút/lần
  // 27/12 12h14 anh: "người ta tương tác lại quá chừng mà sao mình không trả lời" → hội thoại bị gác vì "anh đang nói chuyện" (anh nhắn <20 phút)
  // trước đây KHÔNG ai mở lại sau 20 phút → treo cả buổi (14 người sáng 27/12). Giờ: tin cuối là của họ, anh im ≥20 phút → mở lại cho trợ lý trả lời.
  const { data: gac } = await sb.from("zalo_chat").select("conv,name,last_in,why").eq("escalate", false).or("why.like.Anh đang nói chuyện%,why.like.Anh đang tự nói chuyện%,why.is.null").not("conv", "like", "fb:%").gte("last_in_at", new Date(Date.now() - 2 * 864e5).toISOString()).lte("updated_at", new Date(Date.now() - 4 * 60e3).toISOString()).order("last_in_at", { ascending: false }).limit(15);
  // 27/12 20h13: "Để anh"/"không gửi vì chưa chắc" mà không phải việc của anh (giá, phí, thông tin căn…) → bộ não mới xét lại 1 lần
  data = (data || []).filter(r => !/^(Để anh:|Trợ lý không gửi)/.test(r.why || "") || (!VIEC_ANH.test(r.why || "") && !REDO_N[r.conv]));
  data = [...(gac || []).filter(r => r.why || /^cn\b/i.test(r.name || "")), ...(data || [])];   // 27/12 18h45: chủ (tên CN…) trả lời khai thác rồi bỏ lửng (why trống) → mở lại để khai thác tiếp   // người bị gác (chưa ai trả lời) trước, việc hẹn xem (đã báo anh) sau
  const VA = [];
  // 28/12: dòng "Để anh: <tin cuối>" do web tự đưa lên mà tin đó KHÔNG còn khớp VIEC_ANH (bắt nhầm, vd "bán rồi em hen") → trả về luồng thường để trả lời bù xét lại
  { const { data: dd } = await sb.from("zalo_chat").select("conv,last_in,why").eq("escalate", true).like("why", "Để anh:%").gte("updated_at", new Date(Date.now() - 4 * 864e5).toISOString()).limit(100);
    for (const r of dd || []) { const li = String(r.last_in || "").trim(); if (li && r.why === "Để anh: " + li.slice(0, 150) && !VIEC_ANH.test(li)) await sb.from("zalo_chat").update({ escalate: false, why: null }).eq("conv", r.conv).eq("escalate", true); } }
  // 27/12 22h: lần từng người trong 17 người "chờ >30 phút": nhiều người kẹt vì why TRỐNG / "Đang đợi" mà escalate=false / "Để anh" cũ → không lớp nào mở lại.
  // Sửa chung: MỌI hội thoại riêng có tin cuối là của HỌ (24h, quá 4 phút) đều là ứng viên, trừ tin xã giao, việc của anh (thoại, gọi, hẹn, cọc, chốt, giảm phí), người nhà/MTG, và người não đã xét xong.
  { const { data: all } = await sb.from("zalo_chat").select("conv,name,last_in,last_in_at,why,who,escalate").not("conv", "like", "fb:%").gte("last_in_at", new Date(Date.now() - 4 * 864e5).toISOString()).lte("updated_at", new Date(Date.now() - 4 * 60e3).toISOString()).limit(400);
    const have = new Set((data || []).map(r => r.conv));
    for (const r of all || []) { if (have.has(r.conv) || r.who === "nha" || /\bMTG\b/i.test(r.name || "")) continue;
      // 28/12: chủ/khách chờ quá 48h (vd chủ nhắn 26/12) trước bị rơi khỏi cửa sổ → chưa ai trả lời bao giờ. Khách/chủ xét tới 4 ngày, người khác vẫn 48h.
      if (new Date(r.last_in_at) < Date.now() - 2 * 864e5 && !(r.who === "khach" || r.who === "chu" || /^cn\b/i.test(r.name || ""))) continue;
      const li = String(r.last_in || "").trim();
      // 28/12: tin cuối là việc của anh (hẹn, cọc, chốt…) mà escalate=false → trước đây không ai trả lời, cũng không lên Việc chờ anh (vd chủ hỏi "khách chốt chưa") → đưa lên Việc chờ anh
      if (VIEC_ANH.test(li) && !r.escalate && r.who !== "khac" && !/^(Xong:|Để anh|Trợ lý: không cần trả lời)|không cần trả lời|ngoài lề|không phải việc|bỏ qua|CHÀO CĂN/i.test(r.why || "") && !TU_DONG.test(li)) VA.push(r);
      if (XA_GIAO.test(li) || TU_DONG.test(li) || VIEC_ANH.test(li) || /^\[(cuộc gọi|tin thoại)/i.test(li)) continue;
      // 28/12: anh bấm Xong/Bỏ trên web → why "Xong: anh đã xử lý <giờ>" (trước đây why = null nên bị mở lại). Họ nhắn tin MỚI sau giờ đó thì xét lại bình thường.
      const xa = String(r.why || "").match(/^Xong: anh đã xử lý (\S+)/);
      if (xa) { if (!(r.last_in_at && new Date(r.last_in_at) > new Date(xa[1]))) continue; }
      else if (/^(Xong:|Trợ lý: không cần trả lời)|không cần trả lời|ngoài lề|không phải việc|bỏ qua|CHÀO CĂN/i.test(r.why || "")) continue;
      if (Date.now() - (REDO_N[r.conv] || 0) < 3 * 3600e3 && REDO_N[r.conv] > 1) continue;   // mỗi người tối đa 1 lần xét lại / 3 tiếng
      data.push(r); have.add(r.conv); }
    if (VA.length) { const ld = {};
      for (let i = 0; i < Math.min(VA.length, 100); i += 20) { const { data: lg2 } = await allRows(() => sb.from("zalo_chat_log").select("conv,dir,at").in("conv", VA.slice(i, i + 20).map(r => r.conv)).neq("dir", "note").gte("at", new Date(Date.now() - 4 * 864e5).toISOString()).order("at", { ascending: false }), 1000);
        (lg2 || []).forEach(m => { if (!(m.conv in ld)) ld[m.conv] = m.dir; }); }
      const kc = r => (r.who === "khach" || r.who === "chu" || /^cn\b/i.test(r.name || "")) ? 0 : 1;
      for (const r of VA.filter(r => ld[r.conv] === "in").sort((x, y) => kc(x) - kc(y)).slice(0, 10)) { await sb.from("zalo_chat").update({ escalate: true, why: "Để anh: " + String(r.last_in || "").slice(0, 150), updated_at: new Date().toISOString() }).eq("conv", r.conv).eq("escalate", false); ZCHAT.esc++; }
      onChange(); } }
  const C = (data || []).filter(r => !/\bMTG\b/i.test(r.name || "") && !/an\s*t[íi]n\s*gia|antingia/i.test(String(r.name || "").replace(/\s+/g, " ") + " " + r.conv) && Date.now() - (REDO_AT[r.conv] || 0) > 10 * 60e3).map(r => r.conv);   // 27/12: khoá 30 → 10 phút (chen tin sau 4 phút)
  if (!C.length) { sb.from("assist_log").insert({ kind: "nao", body: `[redo] 0 hội thoại (ứng viên ${(data || []).length}, đều vừa mở lại <30 phút)`, done: true }).then(() => {}, () => {}); return { convs: [] }; }
  const { data: o } = await sb.from("zalo_chat_log").select("conv,ext").in("conv", C).eq("dir", "out").gte("at", new Date(Date.now() - 4 * 60e3).toISOString());
  const anh = new Set((o || []).filter(m => !/^bot:/.test(m.ext || "")).map(m => m.conv));
  // 27/12 15h: người đã được trả lời (tin cuối là của mình) cứ bị chọn lại mãi → chiếm chỗ, 8 người thật sự chờ không tới lượt. Chỉ trả người có tin cuối là của HỌ.
  // 28/12: 48h có >1000 dòng nhật ký → limit cắt mất dòng cũ nhất (đúng người chờ lâu nhất) → đọc từng nhóm 20 hội thoại
  const lg = []; for (let i = 0; i < C.length; i += 20) { const { data: part } = await allRows(() => sb.from("zalo_chat_log").select("conv,dir,at").in("conv", C.slice(i, i + 20)).neq("dir", "note").gte("at", new Date(Date.now() - 4 * 864e5).toISOString()).order("at", { ascending: false }), 1000); lg.push(...(part || [])); }
  const lastDir = {}; (lg || []).forEach(m => { if (!(m.conv in lastDir)) lastDir[m.conv] = m.dir; });
  // 28/12 7h40: 35 người chờ mà mỗi lượt chỉ 3 → xếp: khách/chủ có câu hỏi thật trước, ai chờ lâu nhất (sắp quá 48h) trước; tin xã giao/tự động sau; đã trả mà chưa mở được xếp sau người chưa thử; người vừa mở lại <3 tiếng xếp cuối
  let K = C, M2 = {}; { const { data: mt } = await sb.from("zalo_chat").select("conv,who,name,last_in,last_in_at,updated_at").in("conv", C); const M = M2; (mt || []).forEach(r => { M[r.conv] = r; });
    // 28/12 8h24: tiện ích chỉ mở được 1 người/lượt, mà web khoá cả 3 người 3 tiếng → 21 người bị khoá oan. Giờ chỉ khoá 3 tiếng khi tiện ích đã mở thật (updated_at mới hơn lúc trả ra) hoặc đã trả 3 lần.
    K.forEach(c => { if (REDO_AT[c] && M[c]?.updated_at && new Date(M[c].updated_at).getTime() > REDO_AT[c] + 5e3) { REDO_N[c] = REDO_AT[c]; REDO_G[c] = 0; } });
    K = K.filter(c => M[c]?.who !== "khac");   // anh gắn Trắng → không trả lời bù
    const rk = c => { const r = M[c] || {}, li = String(r.last_in || "").trim(); if (Date.now() - (REDO_N[c] || 0) < 3 * 3600e3) return 4; if (XA_GIAO.test(li) || TU_DONG.test(li) || XONG_NHE.test(li)) return 3; if (REDO_G[c]) return 2; return (r.who === "khach" || r.who === "chu" || /^cn\b/i.test(r.name || "")) ? 0 : 1; };
    K.sort((x, y) => rk(x) - rk(y) || String(M[x]?.last_in_at || "").localeCompare(String(M[y]?.last_in_at || ""))); }
  // 28/12 12h32 (Quản lý tổng rút mốc 4 ngày sau 3 câu sai): KHÔNG trả lời bù người có tin cuối cũ hơn 24 giờ
  K = K.filter(c => !M2[c]?.last_in_at || Date.now() - new Date(M2[c].last_in_at).getTime() < 864e5);
  const out = K.filter(c => !anh.has(c) && lastDir[c] === "in").slice(0, 3); out.forEach(c => { REDO_AT[c] = Date.now(); REDO_G[c] = (REDO_G[c] || 0) + 1; if (REDO_G[c] >= 3) { REDO_N[c] = Date.now(); REDO_G[c] = 0; } });   // 27/12: mỗi lượt Zalo chỉ tìm được 1–2 người → trả 2, người khác chưa bị khoá 30 phút
  try { localStorage.setItem("q9redoN", JSON.stringify(REDO_N)); localStorage.setItem("q9redoAt", JSON.stringify(REDO_AT)); } catch {}
  sb.from("assist_log").insert({ kind: "nao", body: `[redo] trả ${out.length} hội thoại cho Zalo mở lại (ứng viên ${C.length}, anh đang nhắn ${anh.size})`, ref: { convs: out.slice(0, 15) }, done: true }).then(() => {}, () => {});
  // 28/12: kèm tên + tin cuối để tiện ích (2.0.87) tìm bằng ô tìm kiếm khi cuộn danh sách không thấy; tiện ích phải khớp tin cuối mới trả lời
  const info = {}; out.forEach(c => { const r = M2[c]; if (r?.name && r.last_in) info[c] = { name: String(r.name).slice(0, 60), last_in: String(r.last_in).slice(0, 200) }; });
  return { convs: out, info };
}
async function onRedoFind(p) {
  sb.from("assist_log").insert({ kind: "nao", body: `[redo tìm] ${String(p?.name || "").slice(0, 40)}: ${p?.ok ? "mở được bằng ô tìm kiếm" : "không mở: " + String(p?.err || "").slice(0, 300)}`, ref: { conv: p?.conv }, done: true }).then(() => {}, () => {});
  return { ok: true };
}
const REDO_AT = _rl("q9redoAt"), REDO_G = {};
// 28/12 8h52: tin kiểu "Ok, thoải mái nha e", "em cập nhật lại nha", sticker → không cần trả lời, xếp sau
const XONG_NHE_RE = /^\[sticker\]$|^(ok|oke|okela|okie|dạ|vâng|ừ|uk)(?=\s|$|[.,!])\s*(em|e|anh|a|chị|c|ạ|nha|nhé|nhe|nhá|luôn|thoải mái|cảm ơn|cám ơn|vâng|ạ|[.,!\s])*$|(cập nhật|báo) (lại )?(sau |cho )?(nha|nhé|nhe|em|e|anh|a)(?=\s|$|[.,!])[^?]{0,10}$/i;
const XONG_NHE = { test: t => XONG_NHE_RE.test(String(t || "").trim()) && !VIEC_ANH.test(String(t || "")) };
// 26/12: nhật ký nhường giờ giữa Zalo và FB (assist_log kind "nhuong")
async function onNhuong(c) {
  const z = c.ben === "zalo", bat = c.ev === "bat";
  const body = z ? (bat ? "Giờ FB nhường Zalo: có tin tới cần trả lời" : `Zalo trả lại FB sau ${c.phut || 0} phút, trả lời ${c.tl || 0} tin`)
                 : (bat ? "Giờ Zalo nhường FB: xem thông báo bình luận + tin nhắn" : `FB trả lại Zalo (${c.buoc || 0} bước)`);
  await sb.from("assist_log").insert({ kind: "nhuong", body }).then(() => {}, () => {}); return {};
}
async function onWait(c) {
  // 28/12: dòng xem trước có giờ ở đầu ("19 phút Bạn: …") → bỏ phần giờ; tin cuối là của MÌNH ("Bạn:") thì không phải người đang đợi
  const conv = String(c.conv || "").slice(0, 200), prev = String(c.prev || "").normalize("NFC").replace(/^\s*(\d+\s*(giây|phút|giờ|ngày|tuần)|vài giây|vừa xong|hôm qua)\s+/i, "").slice(0, 300); if (!conv || !prev) return {};
  if (/^Bạn:/i.test(prev)) return {};
  if (NO_MSG.test(String(c.name || "")) && !/\bMTG\b/i.test(String(c.name || ""))) return {};
  const about = canAnh(prev) || /căn|thuê|bán|giá|\dpn|\bpn\b|studio|cọc|khách|chủ|xem nhà|nội thất|vinhome|toà|tòa|\b[a-z]{1,3}\d{0,2}\.\d{2}|\?/i.test(prev);
  if (!about) return {};
  const { data: row } = await sb.from("zalo_chat").select("escalate,why").eq("conv", conv).maybeSingle();
  if (row?.escalate && /^Xin hẹn xem/.test(row.why || "")) return {};
  await sb.from("zalo_chat").upsert({ conv, name: c.name || null, last_in: prev, last_in_at: new Date().toISOString(), escalate: true, why: "Đang đợi trả lời hơn 5 phút: " + prev.slice(0, 200), updated_at: new Date().toISOString() });
  ZCHAT.esc++; onChange(); return { ok: true };
}
async function onWaitDone(c) {
  const conv = String(c.conv || ""); if (!conv) return {};
  await sb.from("zalo_chat").update({ escalate: false, why: "Anh đã trả lời", updated_at: new Date().toISOString() }).eq("conv", conv).like("why", "Đang đợi trả lời hơn 5 phút%"); onChange(); return {};
}
async function onFbNotif(c) {
  const h = vnNow().getHours(); if (h < 8 || h >= 22) return { why: "Ngoài giờ 8h–22h" };
  const text = String(c.text || "").normalize("NFC").trim(), author = String(c.author || "").slice(0, 80), aid = String(c.aid || "").replace(/[^A-Za-z0-9.]/g, "");
  const post = String(c.post || "").normalize("NFC").slice(0, 1500), url = String(c.url || "");
  if (!text || !/^https:/.test(url)) return { why: "Không đọc được bình luận" };
  if (/minh\s*thu[aậ]n|phùng minh/i.test(author)) return { why: "Bình luận của mình" };
  const { data: old } = await sb.from("fb_posts").select("status").eq("url", url).maybeSingle();
  if (old) return { why: "Đã xử lý bình luận này" };
  const row = { url, grp: String(c.grp || "Thông báo FB").slice(0, 120), author, body: `[${c.kind === "bai" ? "Bình luận dưới bài MÌNH đăng" : c.kind === "rep" ? "Phản hồi bình luận của mình" : "Nhắc tên mình"}: «${post.slice(0, 300)}»]\n${text}`.slice(0, 3000), posted_at: "", kind: "khac", status: "skip" };
  const tagOnly = text.length < 30 && !/(ib|inbox|giá|bn|bao nhiêu|còn|xin|info|\btt\b|thông tin|quan tâm|thuê|mua|xem|căn|\dpn|\bpn\b|studio|\?|cần|zalo|sđt|\d{9})/i.test(text);
  if (tagOnly) { await sb.from("fb_posts").upsert({ ...row, note: "Bình luận chỉ gắn tên/icon: bỏ qua" }, { onConflict: "url", ignoreDuplicates: true }); return { why: "Chỉ gắn tên/icon" }; }
  // sales chào hàng dưới bài (SĐT + "bên em có/căn em") → bỏ, không nhắn (luật 25/12)
  if (/(bên em|em có|nhà em|căn em|giỏ hàng|nhiều căn|full giỏ)/i.test(text) && (phoneIn(text) || /\b(ib|inbox|zalo)\b/i.test(text)) && !/cần (thuê|mua|tìm)|tìm (căn|nhà)|khách (em|mình) cần/i.test(text)) {
    await sb.from("fb_posts").upsert({ ...row, kind: "sales_dang", note: "Sales chào hàng dưới bài: bỏ qua" }, { onConflict: "url", ignoreDuplicates: true }); return { why: "Sales chào hàng" }; }
  const U = await unitsForAI(); const mt = (post.match(/\bMT\s?(\d{2,6})\b/i) || [])[1]; const u = mt ? U.find(x => x.mt === "MT" + mt) : null;
  const isSales = /\b(sale|sales|môi giới|mg|phí|hh|hoa hồng|chia phí|%|khách (em|mình|bên em))\b/i.test(text);
  // 28/12: "khách nét cần chốt căn X, bạn nào nắm chủ mình ib" là SALES tìm hàng cho khách của họ (trước bị coi là khách → hứa nhắn Zalo mà Zalo bỏ vì sales)
  let vaiL = (await vaiFb([{ author, phone: phoneIn(text), aid }]).catch(() => []))[0] || "";   // anh đã phân loại thì theo anh
  if (vaiL === "bo") { vaiL = ""; await sb.from("assist_log").insert({ kind: "fbsales", body: tenFb(author), done: true, ref: { bo: true, url } }); }   // người đã bỏ mà có thông báo mới → đưa về lại
  const isSales2 = vaiL ? vaiL === "sales" : isSales || /nắm chủ|có chủ (căn|không|ko|k)\b|nắm (căn|hàng)|khách (nét|đang cần|cần chốt|thiện chí|chốt)|có khách (cần|thuê|mua|chốt)/i.test(text);
  // 02/01/2027: sales để số chào căn dưới bài tìm căn của mình thì không phải khách
  if (!vaiL && !isSales2) { const v = vaiBai(row.body, [], []); if (v.vai === "sales" && (/^Tìm căn cho khách/.test(v.vi) || post && !raoCan(post))) { await sb.from("fb_posts").upsert({ ...row, kind: "sales_dang", note: "Là sales, không lấy về: " + v.vi }, { onConflict: "url", ignoreDuplicates: true }); return { why: "Sales chào căn" }; } }
  const ph = nPhone(phoneIn(text)); const R = ["Em inbox rồi nha, check tin nhắn giúp em ạ", "Em nhắn tin gửi thêm ảnh + thông tin rồi nha", "Em gửi thông tin qua tin nhắn rồi nha, xem giúp em ạ", "Đã inbox, mình xem tin nhắn giúp em nha"].filter(x => !/mình/.test(x));
  let reply = aid ? R[Math.floor(Math.random() * R.length)] : "Nhắn Zalo 0933114527 giúp em, em gửi đủ ảnh + thông tin căn nha";
  if (ph) reply = "Em nhắn Zalo số mình để lại rồi nha, xem giúp em ạ".replace("số mình để lại", "số đã để lại");
  // 27/12 9h59 anh: sales bình luận bài mình → không nhắn riêng, mời qua Zalo 0933114527; sales nhắn Zalo thì trợ lý Zalo gửi căn + link web đầy đủ
  if (isSales2) reply = ["Có khách thì nhắn Zalo 0933114527 giúp em, em gửi đủ căn + link ảnh, thông tin nha", "Nhắn Zalo 0933114527 em gửi thêm mấy căn hợp kèm link xem ảnh nha", "Bên mình có khách thì Zalo 0933114527, em gửi căn + link đầy đủ liền nha"].map(x => x.replace("Bên mình", "Bên anh chị"))[Math.floor(Math.random() * 3)];
  // inbox: dùng đúng trợ lý trực tin (onChat, fb) để soạn tin như anh — có căn của bài thì đưa căn đó lên đầu
  let inbox = "";
  if (true) reply = "Nhắn Zalo 0933114527 giúp em, em gửi đủ ảnh + thông tin căn nha";   // tạm tắt tự gửi: không hứa đã inbox
  if (aid && !ph && !isSales2 && !NGUOI_MOI_OFF) {   // 27/12 9h56 anh: sales chỉ bình luận, KHÔNG nhắn riêng sales
    const ctx = `(${author} ${c.kind === "bai" ? "bình luận dưới bài FB anh đăng" : c.kind === "rep" ? "phản hồi bình luận của anh trên FB" : "nhắc tên anh trong bình luận FB"}${u ? ` căn ${u.mt} | ${u.pub || u.head}` : ""}${isSales2 ? ", có vẻ là sales" : ""}) ${text}`;
    const r = await onChat({ conv: "fb:" + aid, name: author, msgs: [{ dir: "in", text: ctx.slice(0, 1500), at: new Date().toISOString(), id: "fbn:" + url.slice(-40) }], fb: 1 }).catch(() => ({}));
    inbox = [r.send, ...((r.items || []).map(i => i.text)), r.ask].filter(Boolean).join("\n\n").trim();
    if (!inbox && r.why && /anh|Việc chờ/i.test(r.why)) reply = "Em inbox mình liền nha".replace("mình ", "");
  }
  // 27/12: người ĐĂNG bài chính chủ trả lời dưới bình luận xin căn của mình "add zalo 09…" → là CHỦ: khai thác căn, không gửi căn như khách
  if (ph && !isSales2 && (c.kind === "rep" || vaiL === "chu")) {
    const { data: CP } = await sb.from("fb_posts").select("url,need,body").eq("kind", "chu_dang").ilike("author", author.replace(/[%_]/g, "")).order("updated_at", { ascending: false }).limit(1);
    if (!CP?.[0] && vaiL === "chu") (CP || []).push({ need: "", body: post || text });
    if (CP?.[0]) {
      const loi = TAT_ZALO || !MO_LOI_ZALO ? "Dạ em nhận được số rồi nha" : "Dạ em nhắn Zalo liền nha";   // máy chưa được tự nhắn thì không hứa
      try { const { data: lid } = await sb.rpc("lead_log", { p: { phone: ph, name: author, who: "chu", dept: "facebook", channel: "facebook", source: "FB chủ đăng bài, để Zalo dưới bình luận của anh", need: String(CP[0].need || CP[0].body || text).slice(0, 200), next_step: "Trợ lý Zalo: khai thác căn chủ đăng (mã căn, giá, nội thất, ảnh)", status: "co_nhu_cau" } });
        const leadId = typeof lid === "string" ? lid : lid?.id || lid?.lead_id || null;
        await sb.from("zalo_out").upsert({ day: vnDay(), kind: "khai_thac", phone: ph, name: author, ref: { lead_id: leadId, src: "FB", need: String(CP[0].need || CP[0].body || "").slice(0, 300), why: "chủ FB để Zalo dưới bình luận" } }, { onConflict: "day,kind,phone", ignoreDuplicates: true }); } catch {}
      await sb.from("fb_posts").upsert({ ...row, kind: "chu_dang", phone: ph, comment: loi, status: "draft", note: "🔔 Chủ để Zalo: đã xếp khai thác Zalo" }, { onConflict: "url", ignoreDuplicates: true }); onChange();
      return { reply: loi, why: "Chủ để Zalo: xếp khai thác Zalo ngay" };
    }
  }
  if (ph && !isSales2) {   // khách để lại SĐT → ghi sổ + trợ lý Zalo nhắn ngay
    try { const { data: lid } = await sb.rpc("lead_log", { p: { phone: ph, name: author, who: "khach", dept: "facebook", channel: "facebook", source: "FB bình luận bài anh: " + String(c.grp || "").slice(0, 60), need: u ? `${u.mt} ${u.loai_gd} ${u.loai} ${u.phan_khu}` : text.slice(0, 200), next_step: "Trợ lý Zalo: gửi căn khách bình luận + căn tương tự", due_at: new Date().toISOString(), status: "moi", msgs: [{ dir: "in", body: row.body.slice(0, 1800), ext: "fbn:" + url }] } });
      const leadId = typeof lid === "string" ? lid : lid?.id || lid?.lead_id || null;
      await sb.from("zalo_out").upsert({ day: vnDay(), kind: "cham", phone: ph, name: author, ref: { lead_id: leadId, src: "FB", new_unit: u?.id || null, why: "khách bình luận bài FB" } }, { onConflict: "day,kind,phone", ignoreDuplicates: true }); } catch {}
  }
  await sb.from("fb_posts").upsert({ ...row, kind: isSales2 ? "sales_tim" : "khach_tim", phone: ph || null, units: u ? [u.id] : [], need: u ? u.mt : "", comment: reply, inbox: inbox || null, status: "draft", note: "🔔 Từ bảng thông báo FB" }, { onConflict: "url", ignoreDuplicates: true });
  onChange(); return { reply, inbox, aid };
}
// 25/12: bài sales đăng căn (không ghi chính chủ) / bài đã bỏ → tiện ích bỏ khỏi hàng chờ bình luận + nhắn
// 27/12 anh 14h31: bài khách/chủ đã bình luận mà chưa inbox (thiếu tài khoản người đăng) → tiện ích mở lại bài lấy tài khoản rồi nhắn bù; chỉ bài ≤2 ngày, khách tìm trước
// 27/12: tên tài khoản kiểu trang/công ty (CHO THUÊ CĂN HỘ…, Home Elegance, …Realty, BĐS…) = sales, không nhắn riêng
const TEN_CTY = /cho thu[êe]|mua b[áa]n|c[ăa]n h[ộo]|b[đd]s|b[ấa]t đ[ộo]ng s[ảa]n|nh[àa] đ[ấa]t|realty|realtor|\bland\b|\bhomes?\b|house|group|agency|vinhomes?\b|grand park|sales?\b/i;
// 27/12 anh: bấm vào người đăng xem trong nhóm họ đăng mấy bài: ≥3 = sales (bỏ qua hẳn), 1–2 = chủ (bình luận + nhắn). Trang không đọc được (0) → giữ theo bài.
async function onFbChk(c) {
  const url = String(c.url || ""), n = Math.max(0, +c.n || 0); if (!url) return { ok: false };
  const { data: r } = await sb.from("fb_posts").select("note").eq("url", url).maybeSingle();
  if (n >= 3) { await sb.from("fb_posts").update({ kind: "sales_dang", comment: null, inbox: null, phone: null, status: "skip", note: `Xem trang người đăng: ${n} bài trong nhóm → sales, bỏ qua (anh chỉ lấy hàng chủ)` }).eq("url", url);
    await sb.from("assist_log").insert({ kind: "fbdiag", body: `Xem trang người đăng: ${n} bài trong nhóm → sales, không bình luận` }).then(() => {}, () => {}); return { ok: false }; }
  await sb.from("fb_posts").update({ note: ((r?.note ? r.note + " · " : "") + `Xem trang người đăng: ${n} bài trong nhóm → chủ`).slice(0, 500) }).eq("url", url);
  return { ok: true };
}
async function onFbIbBu() {
  if (NGUOI_MOI_OFF) return {};
  const h = vnNow().getHours(); if (h < 8 || h >= 22) return {};
  const { data } = await sb.from("fb_posts").select("url,kind,inbox,updated_at").in("kind", ["khach_tim", "chu_dang"]).eq("status", "done").eq("note", "🤖 Tiện ích tự bình luận").not("inbox", "is", null).like("url", "%/posts/%").gte("updated_at", new Date(Date.now() - 2 * 864e5).toISOString()).limit(60);
  const r = (data || []).filter(x => String(x.inbox || "").trim()).sort((a, b) => (a.kind === "khach_tim" ? 0 : 1) - (b.kind === "khach_tim" ? 0 : 1) || String(b.updated_at).localeCompare(String(a.updated_at)))[0];
  if (!r) return {};
  // 27/12 16h38: người này đã được nhắn riêng ở bài khác (cùng tên) hoặc anh xác nhận sales → không nhắn bù
  { const { data: au } = await sb.from("fb_posts").select("author").eq("url", r.url).maybeSingle();
    const { data: da } = au?.author ? await sb.from("fb_posts").select("note").eq("author", au.author).or("note.ilike.%Đã nhắn riêng%,note.ilike.%anh xác nhận sales%").limit(1) : { data: [] };
    if (TEN_CTY.test(String(au?.author || "")) || (da || []).length) { await sb.from("fb_posts").update({ note: "🤖 Tiện ích tự bình luận · Đã nhắn riêng người này ở bài khác (hoặc là sales): không nhắn bù" }).eq("url", r.url); return {}; } }
  await sb.from("fb_posts").update({ note: "🤖 Tiện ích tự bình luận · đang mở lại bài để nhắn bù" }).eq("url", r.url);
  return { url: r.url, inbox: r.inbox };
}
async function onFbOk(c) {
  const urls = (Array.isArray(c.urls) ? c.urls : []).filter(u => /^https:/.test(String(u))).slice(0, 60); if (!urls.length) return { bad: [] };
  const { data } = await sb.from("fb_posts").select("url,kind,status,comment,inbox").in("url", urls);
  return { bad: (data || []).filter(r => r.kind === "sales_dang" || r.kind === "khac" || r.status === "skip" || (c.ib ? !r.inbox : (r.status === "done" || !r.comment))).map(r => r.url) };
}
async function onFbCmt(c) {
  const url = String(c.url || ""), ly = String(c.note || "").slice(0, 200), at = { updated_at: new Date().toISOString() };
  let v = { status: "done", note: "🤖 Tiện ích tự bình luận" };
  if (!c.ok && c.bo) v = { status: "skip", note: ly || "Bài đã xoá hoặc ẩn" };   // bài đã xoá / khoá bình luận: không phải hỏng
  else if (!c.ok) { const { data: cu } = await sb.from("fb_posts").select("note").eq("url", url).maybeSingle();   // lan: 2 = tiện ích ≥2.0.127 đã tự thử lại rồi; bản cũ thì web cho thử lại 1 lần, trừ khi có thể đã gửi
    v = c.lan === 2 || /không ăn|đã bấm gửi/i.test(ly) || String(cu?.note || "").startsWith(HONG1) ? { status: "err", note: HONG2 + ly } : { status: "draft", note: HONG1 + ly }; }
  const { error } = await sb.from("fb_posts").update({ ...v, ...at }).eq("url", url);
  onChange(); return error ? { why: error.message } : { ok: true };
}
// Câu mời vào web (mẫu anh duyệt 29/11, Facebook/cau-them-link-binh-luan.txt): chỉ bình luận gửi căn cho người đang TÌM căn, tối đa 5/ngày, câu xoay vòng không lặp
/* ===== TÌM NGUỒN CĂN (24/12 23h46 anh dặn) =====
   Căn chưa rõ nguồn (chưa có SĐT sales / chủ) → tiện ích tìm trong Zalo "[toà].[mã căn]" (S1.03.04.13 → "S103.0413").
   Tên Zalo anh lưu: "Sales Tên 09…" hoặc "CN S103.0413 1PN+ 09…" → điền đúng ô Sales hoặc Chủ nhà. Không chắc (0 hoặc nhiều người) → để trống, KHÔNG đoán. */
export const srcKey = code => { const p = String(code || "").trim().split("."); if (p.length < 3) return ""; return p.slice(0, -2).join("") + "." + String(p.at(-2)).padStart(2, "0") + p.at(-1); };
const ANH_PHONE = "0933114527";
// 27/12: số viết 09xx.xxx.xxx / 09xx xxx xxx / +849xxxxxxxx trước đây không đọc được → chủ FB để số mà không nhắn Zalo
const phoneIn = t => { const m = String(t || "").match(/(?:^|\D)((?:\+?84|0)[\s.-]?[35789](?:[\s.-]?\d){8})(?!\d)/); return m ? m[1].replace(/\D/g, "").replace(/^84/, "0") : ""; };
// 29/12 anh: "căn của anh đăng lên thì chắc chắn anh nắm chủ nhà" → tập căn anh đăng: tin nhóm người gửi "ANH" (tiện ích 2.0.59+), xác minh ra "anh", hoặc note ANH_DANG.
// 29/12 20h44 anh sửa: nhóm chính chủ thì là chủ; nhóm Liên kết vẫn có thể là sales → TÌM MÃ CĂN trong Zalo, kết quả TRÊN ĐẦU luôn đúng:
// tên "CN <mã căn> <loại> <SĐT>" = chủ nhà; tên "Sale(s) <tên> [SĐT]" = hàng sales đó. Tìm cả 2 kiểu mã: S103.0413 (danh bạ) và S1.03.04.13 (nhóm).
const ANH_DANG = "👤 Anh đăng bài này: tìm mã căn trong Zalo, CN = chủ, Sale = sales";
let ANHC = null, ANHC_AT = 0;
async function anhDangSet() {
  if (ANHC && Date.now() - ANHC_AT < 5 * 60e3) return ANHC;
  const A = new Set();
  const { data: I } = await allRows(() => sb.from("zalo_inbox").select("unit_ids,grp").eq("sender", "ANH").not("unit_ids", "is", null).order("id", { ascending: false }), 3000);
  (I || []).forEach(x => (x.unit_ids || []).forEach(id => A.add(id)));
  const { data: X } = await allRows(() => sb.from("assist_log").select("ref").eq("kind", "xacminh").order("id", { ascending: false }), 3000);
  (X || []).forEach(x => { if (x.ref?.kq === "anh" && x.ref?.unit) A.add(x.ref.unit); });
  const { data: N } = await allRows(() => sb.from("unit_private").select("unit_id").ilike("note", "%Anh đăng bài này%").order("unit_id"), 2000);
  (N || []).forEach(x => A.add(x.unit_id));
  ANHC = A; ANHC_AT = Date.now(); return A;
}
// 01/01/2027 22h55 anh: căn ANH đăng vào nhóm → tin nhắn gần nhất của anh về căn đó (tìm "toà.mã căn", vd S303.1313) nằm ở tài khoản nào thì tài khoản đó là chủ
// hoặc là sales của căn. Xem tên / loại đã gắn là chủ hay sales rồi điền đúng ô. Khách, người nhà thì bỏ qua; chưa rõ là ai thì để trống, không đoán.
const maRe = code => { const p = String(code || "").trim().split(".").filter(Boolean); return p.length < 3 ? null : new RegExp("(?<![A-Za-z0-9])" + p.map(x => x.replace(/[^A-Za-z0-9]/g, "")).join("[.\\s-]*") + "(?!\\d)", "i"); };
async function vaiNguoi(name, who, phone) {   // "chu" | "sales" | "bo" (không phải nguồn) | "" (chưa rõ)
  const n = String(name || "").normalize("NFC").trim(); if (/^(cn|chủ|chu)(?![\p{L}])/iu.test(n)) return "chu"; if (/^(sales?|sl)(?![\p{L}])/iu.test(n)) return "sales";
  if (["chu", "sales"].includes(who)) return who; if (["khach", "khac", "nha"].includes(who)) return "bo";
  const ph = nPhone(phoneIn(n)) || nPhone(phone); if (!ph) return "";
  const { data } = await sb.from("zalo_inbox").select("id").neq("sender", "ANH").neq("grp", "diag").ilike("sender", "%" + ph + "%").limit(1); return data?.length ? "sales" : "";   // số này từng gửi căn trong nhóm hàng
}
async function nguonGanNhat(code) {
  const re = maRe(code); if (!re) return null; const p = String(code).trim().split("."), a = p.at(-2), b = p.at(-1);
  const { data: CN } = await allRows(() => sb.from("zalo_chat").select("conv,name,phone").or("name.ilike.cn%,name.ilike.chủ%").order("conv"), 3000);
  const cn = (CN || []).filter(z => /^(cn|chủ)(?![\p{L}])/iu.test(String(z.name || "").normalize("NFC").trim()) && re.test(z.name)), soCN = z => nPhone(phoneIn(z.name)) || nPhone(z.phone) || nPhone("0" + ((String(z.name).match(/(?<!\d)[35789]\d{8}(?!\d)/) || [])[0] || ""));   // số lưu thiếu số 0 đầu ("3pn904…")
  if (cn.length && new Set(cn.map(z => z.name)).size === 1) return { vai: "chu", name: cn[0].name, ph: cn.map(soCN).find(Boolean) || "", conv: cn[0].conv };   // tên anh lưu có chữ CN và đúng mã căn này = chủ
  const { data: L } = await sb.from("zalo_chat_log").select("conv,body,at").in("dir", ["in", "out"]).like("conv", "u-%").or(`body.ilike.%${a}.${b}%,body.ilike.%${a}${b}%,body.ilike.%${a} ${b}%`).order("at", { ascending: false }).limit(300);
  const DN = await duyetSet().catch(() => new Set());   // 02/01: chỉ tra trong đoạn chat của người đã duyệt; tên "CN <mã căn>" ở trên thì vẫn dùng
  const V = [...new Set((L || []).filter(m => DN.has(m.conv) && re.test(m.body || "")).map(m => m.conv))].slice(0, 8); if (!V.length) return null;
  const sg = V.find(c => /^u-(cn|chu)/.test(c) && c.includes(String(code).toLowerCase().replace(/[^a-z0-9]/g, ""))); if (sg) return { vai: "chu", name: "CN " + code, ph: "", conv: sg };   // đoạn chat tên "CN <mã căn>" nhưng chưa có số: ghi là chủ, để trống số
  const { data: N } = await sb.from("zalo_chat").select("conv,name,who,phone").in("conv", V), M = Object.fromEntries((N || []).map(z => [z.conv, z]));
  for (const c of V) { const z = M[c]; if (!z || NO_MSG.test(z.name || "") && !phoneIn(z.name)) continue; const v = await vaiNguoi(z.name, z.who, z.phone); if (v === "bo") continue;
    return v ? { vai: v, name: z.name, ph: nPhone(phoneIn(z.name)) || nPhone(z.phone), conv: c } : null; }   // người gần nhất chưa rõ là ai → để trống
  return null;
}
const NGUON_AT = new Map();
async function dienNguon(id, code) {
  if (Date.now() - (NGUON_AT.get(id) || 0) < 30 * 60e3) return false; NGUON_AT.set(id, Date.now());
  const g = await nguonGanNhat(code); if (!g || g.ph === ANH_PHONE || !g.ph && g.vai !== "chu") return false;
  const { data: pv } = await sb.from("unit_private").select("poster_phone,owner_name,owner_phone,note").eq("unit_id", id).maybeSingle(); if (nPhone(pv?.poster_phone) || nPhone(pv?.owner_phone) || !g.ph && pv?.owner_name) return false;
  const ten = String(g.name || "").replace(/(?:\+?84|0)\d[\d .]{7,12}\d/g, "").replace(g.ph ? g.ph.slice(1) : "\0", "").replace(/\s+/g, " ").trim(), chu = g.vai === "chu";
  const { error } = await sb.from("unit_private").upsert({ unit_id: id, ...(chu ? { owner_name: ten, owner_phone: g.ph || null, poster_name: null } : { poster_name: ten, poster_phone: g.ph }), note: [pv?.note, `🔎 ${chu ? "Chủ nhà" : "Sales"} lấy từ đoạn Zalo gần nhất nhắn về căn này`].filter(Boolean).join("\n"), updated_at: new Date().toISOString() }, { onConflict: "unit_id" }); if (error) return false;
  await sb.from("assist_log").insert({ kind: "lam", body: `Điền nguồn căn ${code} (anh đăng): ${chu ? "Chủ nhà" : "Sales"} "${g.name}" (đoạn Zalo gần nhất về căn này)`, ref: { unit: id, conv: g.conv } }); return true;
}
async function onSrcNext() {
  try { const AD = await anhDangSet(); if (AD.size) { const { data: U0 } = await sb.from("units").select("id,code").in("status", ["ok", "hold"]).in("id", [...AD].slice(0, 200)).not("code", "is", null), { data: P0 } = await sb.from("unit_private").select("unit_id,poster_phone,owner_phone").in("unit_id", (U0 || []).map(u => u.id)), co = new Set((P0 || []).filter(x => x.poster_phone || x.owner_phone).map(x => x.unit_id));
    for (const u of (U0 || []).filter(u => !co.has(u.id)).slice(0, 15)) await dienNguon(u.id, u.code); } } catch (e) { console.warn("nguon", e); }   // tìm trong tin đã lưu trước, không đụng ô tìm của Zalo
  if (ZV < soBan(BAN_DUYET)) return {};   // 02/01: bản cũ đọc cả tin nhắn riêng trong kết quả tìm; từ 2.0.129 chỉ đọc TÊN
  const h = vnNow().getHours(); if (h < 8 || h >= 22) return {};
  const { count } = await sb.from("assist_log").select("id", { count: "exact", head: true }).eq("kind", "src").gte("at", new Date(Date.now() - 3600e3).toISOString());
  if ((count || 0) >= 10) return {};   // Zalo cảnh báo khi tìm quá nhiều (28/11: ~45 lần/15 phút) → tối đa 10 lần/giờ
  const { data: U } = await sb.from("units").select("id,code,source").in("status", ["ok", "hold"]).is("archived_at", null).not("code", "is", null).order("created_at", { ascending: false }).limit(600);
  const { data: P } = await allRows(() => sb.from("unit_private").select("unit_id,poster_phone,owner_phone,holder").order("unit_id"), 10000);
  const has = new Set((P || []).filter(x => x.poster_phone || x.owner_phone || String(x.holder || "").replace(/\D/g, "").length >= 9).map(x => x.unit_id));
  const { data: T } = await allRows(() => sb.from("assist_log").select("ref,at").eq("kind", "src").gte("at", new Date(Date.now() - 7 * 864e5).toISOString()).order("id", { ascending: false }), 2000);
  const tried = new Set((T || []).filter(x => x.ref?.found || x.ref?.n || Date.now() - new Date(x.at || 0) < 864e5 || x.ref?.v2).map(x => x.ref?.unit));   // 25/12: lần tìm cũ ra 0 kết quả thì thử lại bằng cách mới
  { // căn anh đăng: thử kiểu danh bạ (S103.0413) trước, không ra thì kiểu nhóm (S1.03.04.13); mỗi kiểu 3 ngày/lần; lần tìm kiểu cũ không tính
    const AT = (T || []).filter(x => x.ref?.anh && (x.ref?.found || Date.now() - new Date(x.at || 0) < 3 * 864e5)), triedQ = new Set(AT.map(x => x.ref?.unit + "|" + x.ref?.q)), done = new Set(AT.filter(x => x.ref?.found).map(x => x.ref?.unit));
    const AD = await anhDangSet(), PV = new Map((P || []).map(x => [x.unit_id, x]));
    for (const a of (U || [])) { if (!AD.has(a.id) || done.has(a.id) || PV.get(a.id)?.owner_phone || PV.get(a.id)?.poster_phone || !a.code) continue;
      const q = [srcKey(a.code), String(a.code).trim()].filter(Boolean).find(k => !triedQ.has(a.id + "|" + k)); if (q) return { id: a.id, q, mode: "anh" }; } }
  // 27/12: XÁC MINH người đăng trước (căn còn hàng có người đăng mà chưa xác minh) → tìm đúng mã căn chấm, xem ai thật sự gửi bài
  if (0) { /* 02/01: xác minh người đăng cần đọc tin trong kết quả tìm của Zalo → ngưng theo lời anh 14h03 */ const XM = await xacMinhSet(), PST = new Set((P || []).filter(x => x.poster_phone && !x.owner_phone).map(x => x.unit_id));
    // thứ tự: căn tới hạn hỏi lại trước, rồi căn Giá tốt, rồi căn mới
    const { data: FL } = await sb.rpc("follow_list"); const DUE = new Set((FL || []).filter(f => new Date(f.due_at) <= Date.now()).map(f => f.id));
    const { data: TOT } = await sb.from("units").select("id").eq("tier", "tot").eq("status", "ok"); const GT = new Set((TOT || []).map(x => x.id));
    const cands = (U || []).filter(x => PST.has(x.id) && !XM.ok.has(x.id) && !XM.da.has(x.id) && /\./.test(String(x.code || "")));
    const v = cands.find(x => DUE.has(x.id)) || cands.find(x => GT.has(x.id)) || cands[0];
    if (v) return { id: v.id, q: String(v.code).trim(), mode: "nhom" }; }
  const u = (U || []).find(x => !has.has(x.id) && !tried.has(x.id) && srcKey(x.code));
  // 24/12 23h52 anh dặn: căn từ 3 nhóm An Tín Gia → tìm đúng mã chấm như trong nhóm (S1.03.04.13), tên Zalo người đăng anh đã sửa "Tên + SĐT";
  // hàng của anh (không từ nhóm) → tìm "[toà].[mã căn]" (S103.0413) ra tên "CN … SĐT" / "Sales Tên SĐT"
  if (!u) return {};
  const nhom = /an\s*t[ií]n\s*gia/i.test(String(u.source || "").normalize("NFC")) || /an tin gia/i.test(String(u.source || "").normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
  return { id: u.id, q: srcKey(u.code), mode: "anh" };
}
// đọc kết quả tìm mã căn: dòng tên nhóm "… An Tín Gia" rồi các dòng "Người gửi: nội dung"; "Bạn: …" là ANH
async function xacMinh(id, code, items) {
  const { data: pv } = await sb.from("unit_private").select("unit_id,poster_name,poster_phone,owner_phone,note").eq("unit_id", id).maybeSingle();
  if (!pv?.poster_phone || pv.owner_phone) return null;
  const XM = await xacMinhSet(); if (XM.ok.has(id) || XM.da.has(id)) return null;
  const K = String(code || "").toLowerCase().replace(/[^a-z0-9]/g, ""), NOI = s => String(s || "").normalize("NFC");
  let grp = false; const sen = [];
  for (const x of items) { const t = NOI(x.text || x.name);
    if (!/:/.test(t) || /^\d{1,2}[/:]/.test(t)) { if (!/^\d/.test(t)) grp = /an\s*t[ií]n\s*gia/i.test(t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/i/g, "i")) || /an tin gia/i.test(t.normalize("NFD").replace(/[\u0300-\u036f]/g, "")); continue; }
    const m = t.match(/^([^:\n]{1,60}?)\s*:\s*([\s\S]*)$/); if (!m || !grp) continue;
    const body = m[2].toLowerCase().replace(/[^a-z0-9]/g, ""); if (!body.includes(K)) continue;
    if (!/mã căn|loại căn|\dpn|studio|tr\/|tỷ|ty\d|triệu|giá/i.test(m[2])) continue;   // chỉ tính bài đăng căn, không tính tin hỏi/nhắc
    sen.push(m[1].trim()); }
  const ban = sen.some(n => /^bạn$/i.test(n)), khac = [...new Set(sen.filter(n => !/^bạn$/i.test(n)))];
  // cùng tên mà khác số (hai người cùng tên "Mai Bắc") thì không tính là đúng người
  const khacSo = khac.length === 1 && phoneIn(khac[0]) && phoneIn(khac[0]) !== nPhone(pv.poster_phone);
  const mine = !khacSo && (khac.some(n => tenK(n) && tenK(n) === tenK(pv.poster_name)) || khac.some(n => phoneIn(n) && phoneIn(n) === nPhone(pv.poster_phone)));
  let kq = "chua_ro", note = "";
  if (mine) { kq = "dung"; note = "đúng " + pv.poster_name + " đăng"; }
  else if (ban && !khac.length) { kq = "anh";
    await sb.from("unit_private").update({ poster_name: null, poster_phone: null, note: [pv.note, "🔎 27/12 xác minh: bài do ANH đăng (trước ghi nhầm " + (pv.poster_name || "") + "), cần tìm chủ"].filter(Boolean).join("\n"), updated_at: new Date().toISOString() }).eq("unit_id", id);
    note = "anh tự đăng, đã bỏ tên " + (pv.poster_name || "") + ", chờ tìm chủ"; }
  else if (khac.length === 1 && !ban) { const ph = phoneIn(khac[0]) || await phoneByName(khac[0]).catch(() => null);
    if (ph) { kq = "sua"; await sb.from("unit_private").update({ poster_name: khac[0].replace(/\s*(\+?84|0)[\d.\s]{6,}.*$/, "").trim(), poster_phone: ph, updated_at: new Date().toISOString() }).eq("unit_id", id); note = `người đăng thật là ${khac[0]} (trước ghi ${pv.poster_name})`; }
    else note = `người đăng có vẻ là ${khac[0]} (trước ghi ${pv.poster_name}), chưa có SĐT`; }
  else note = sen.length ? `nhiều người cùng đăng (${[ban && "anh", ...khac].filter(Boolean).join(", ")})` : "không tìm thấy bài đăng trong 3 nhóm";
  await sb.from("assist_log").insert({ kind: "xacminh", body: `Xác minh ${code}: ${note}`, ref: { unit: id, kq, cu: pv.poster_name, sen: sen.slice(0, 6) } });
  XMC = null; return { ok: 1, xm: kq };
}
async function onSrcDone(c) {
  const id = String(c.id || ""), q = String(c.q || ""); if (!id || !q || ZV < soBan(BAN_DUYET)) return {};
  const { data: uu } = await sb.from("units").select("code,source").eq("id", id).maybeSingle();
  const nhom = !!uu && q === String(uu.code || "").trim();
  const K = q.toLowerCase().replace(/[^a-z0-9]/g, "");
  const items = (Array.isArray(c.items) ? c.items : []).filter(x => x && !x.group).slice(0, 30);
  // căn cũ đã ghi sales mà anh cũng đăng: KHÔNG tự sửa (sửa hàng loạt chờ anh duyệt) → chỉ áp cho căn anh đăng chưa có người nắm
  const { data: pv1 } = await sb.from("unit_private").select("poster_phone,owner_phone").eq("unit_id", id).maybeSingle();
  const anhD = !pv1?.poster_phone && !pv1?.owner_phone && (await anhDangSet().catch(() => new Set())).has(id);
  if (!anhD && (c.items || []).some(x => x.text && x.text !== x.name)) try { const r = await xacMinh(id, uu?.code || q, c.items || []); if (r) return r; } catch (e) { console.warn("xacminh", e); }
  const own = new Map(), sal = new Map();
  // 25/12: kết quả tìm ra TIN NHẮN trong nhóm dạng "Hoang Khai 0934…: Mã căn: BS11.15.16 …" → người gửi tin đó là người đăng căn
  for (const x of items) { const t = String(x.text || "").normalize("NFC"), m = t.match(/(?:^|\s)([^:\n]{2,60}?(?:\+?84|0)[35789][\d.\s]{7,10}\d)\s*:\s*(.*)$/);
    if (m && !/^\s*bạn\s*:/i.test(t) && !/:/.test(m[1]) && m[2].toLowerCase().replace(/[^a-z0-9]/g, "").includes(K)) { const nm = m[1].replace(/^.*?(\d{1,2}\/\d{1,2}(\/\d{2,4})?|\d{1,2}:\d{2}|hôm qua|hôm nay)\s+/i, "").replace(/^.*An\s*Tín\s*Gia\s*/i, "").trim(), ph = phoneIn(nm); if (ph && ph !== ANH_PHONE) (/^(cn|chủ|chu)\b/i.test(nm) ? own : sal).set(ph, nm); } }
  for (const x of items) {
    const nm = String(x.name || "").normalize("NFC").trim(), ph = phoneIn(nm); if (!ph || ph === ANH_PHONE || /^bạn\b|:/i.test(nm)) continue;   // tên có dấu ":" là nội dung tin, số trong đó không phải của người gửi
    if (/^(cn|chủ|chu)\b/i.test(nm) && nm.toLowerCase().replace(/[^a-z0-9]/g, "").includes(K)) own.set(ph, nm);
    else if (/^(sales?|sale|sl)\b/i.test(nm)) sal.set(ph, nm);
    else if (nhom && !/^(cn|chủ|chu)\b/i.test(nm)) sal.set(ph, nm);   // căn từ nhóm: người đăng anh lưu "Tên + SĐT" = sales
  }
  let found = null;
  const { data: pv } = await sb.from("unit_private").select("unit_id,poster_phone,owner_phone,note").eq("unit_id", id).maybeSingle();
  if (anhD) {
    // 29/12 22h59 anh: lấy TÀI KHOẢN NHẮN VỚI ANH GẦN NHẤT về đúng mã căn (kết quả tìm tin nhắn xếp mới nhất trên đầu)
    // căn anh đăng: lấy NGƯỜI TRÊN ĐẦU kết quả (bỏ nhóm, bỏ tin trong nhóm "… An Tín Gia"): "CN …" = chủ, "Sale(s) …" = sales; tên khác thì để trống
    // 31/12: dòng đầu kết quả tin nhắn có thể là mốc giờ ("6 giờ", "hôm qua", "28/12") → bỏ mốc giờ, lấy tên trước dấu ":" trong chữ của dòng
    const MOC = /^(\d+\s*(giây|phút|giờ|ngày|tuần|tháng)( trước)?|vài giây|vừa xong|hôm qua|hôm nay|\d{1,2}\/\d{1,2}(\/\d{2,4})?|\d{1,2}:\d{2})$/i;
    const tenOf = x => { let n = String(x.name || "").normalize("NFC").trim(); if (!n || MOC.test(n)) { const t = String(x.text || "").normalize("NFC").replace(MOC.source.slice(1, -1) ? new RegExp("^(" + MOC.source.slice(1, -1) + ")\\s+", "i") : /^/, "").trim(); n = (t.match(/^([^:]{2,60}?)\s*:/) || [])[1] || t.slice(0, 60); } return n.replace(/\s+/g, " ").trim(); };
    const first = items.find(x => { const n = tenOf(x); return n && !MOC.test(n) && !/an\s*t[íi]n\s*gia|^bạn$|^bạn\s*:/i.test(n); });
    // tên không có chữ CN/Sale thì xem loại anh đã gắn cho người đó, hoặc số đó có gửi căn trong nhóm hàng
    const nf = first ? tenOf(first) : "", zf = nf ? (await sb.from("zalo_chat").select("who,phone").eq("name", nf).limit(2)).data || [] : [], vf = first ? await vaiNguoi(nf, zf.length === 1 ? zf[0].who : null, zf.length === 1 ? zf[0].phone : null) : "";
    const top = ["chu", "sales"].includes(vf) ? first : null;
    const nm = top ? tenOf(top) : "", ph = phoneIn(nm) || (zf.length === 1 ? nPhone(zf[0].phone) : "") || (nm && await phoneByName(nm).catch(() => null)) || "", ten = nm.replace(/(?:\+?84|0)\d[\d .]{7,12}\d/g, "").replace(/\s+/g, " ").trim();
    if (top && top === first && ph !== ANH_PHONE) {
      if (vf === "chu" && ph) { found = { who: "chu", ph, nm };
        await sb.from("unit_private").upsert({ unit_id: id, owner_name: ten, owner_phone: ph, updated_at: new Date().toISOString() }, { onConflict: "unit_id" }); }
      else if (vf === "sales") { found = { who: "sales", ph: ph || null, nm };
        await sb.from("unit_private").upsert({ unit_id: id, poster_name: ten, poster_phone: ph || null, ...(ph ? {} : { holder: ten }), updated_at: new Date().toISOString() }, { onConflict: "unit_id" }); }
    }
    if (!found && !/Anh đăng bài này/.test(pv?.note || "")) await sb.from("unit_private").upsert({ unit_id: id, note: [pv?.note, ANH_DANG + " · chưa rõ nguồn"].filter(Boolean).join("\n"), updated_at: new Date().toISOString() }, { onConflict: "unit_id" });
    ANHC = null;
    await sb.from("assist_log").insert({ kind: "src", body: `Tìm nguồn ${q} (căn anh đăng): ${found ? (found.who === "chu" ? "Chủ nhà " : "Sales ") + found.nm : "người trên đầu không phải CN/Sale" + (first ? ` (${tenOf(first).slice(0, 40)})` : ", không ra kết quả") + ", để trống"}`, ref: { unit: id, q, n: items.length, found, v2: 1, anh: 1, sample: items.slice(0, 8).map(x => x.name + " | " + String(x.text || "").slice(0, 80)) } });
    if (found) await sb.from("assist_log").insert({ kind: "lam", body: `Điền nguồn căn ${q} (anh đăng): ${found.who === "chu" ? "Chủ nhà" : "Sales"} "${found.nm}" (tìm mã căn trong Zalo)` });
    return { ok: 1 };
  }
  // 27/12 18h44 anh: căn anh đăng ở nhóm LIÊN KẾT = hàng sales gửi → tìm sales; ở nhóm TRỰC TIẾP CHỦ = chắc chắn hàng chủ → chỉ tìm chủ
  const lk = /li[êe]n\s*k[ếe]t/i.test(uu?.source || ""), tt = /tr[ựu]c\s*ti[ếe]p\s*ch[ủu]/i.test(uu?.source || "");
  if (lk && sal.size === 1) { const [ph, nm] = [...sal][0]; found = { who: "sales", ph, nm };
    if (!pv?.poster_phone) await sb.from("unit_private").upsert({ unit_id: id, poster_name: nm, poster_phone: ph, updated_at: new Date().toISOString() }, { onConflict: "unit_id" }); }
  else if (own.size === 1) { const [ph, nm] = [...own][0]; found = { who: "chu", ph, nm };
    if (!pv?.owner_phone) await sb.from("unit_private").upsert({ unit_id: id, owner_name: nm, owner_phone: ph, updated_at: new Date().toISOString() }, { onConflict: "unit_id" }); }
  else if (!own.size && !tt && sal.size === 1) { const [ph, nm] = [...sal][0]; found = { who: "sales", ph, nm };
    if (!pv?.poster_phone) await sb.from("unit_private").upsert({ unit_id: id, poster_name: nm, poster_phone: ph, updated_at: new Date().toISOString() }, { onConflict: "unit_id" }); }
  const why = found ? "" : own.size + sal.size ? `nhiều người (${own.size} chủ, ${sal.size} sales), để trống` : "không thấy ai tên dạng Sales/CN";
  await sb.from("assist_log").insert({ kind: "src", body: `Tìm nguồn ${q}: ${found ? (found.who === "chu" ? "Chủ nhà " : "Sales ") + found.nm : why}`, ref: { unit: id, q, n: items.length, found, v2: 1, sample: items.slice(0, 8).map(x => x.name + " | " + String(x.text || "").slice(0, 80)) } });
  if (found) await sb.from("assist_log").insert({ kind: "lam", body: `Điền nguồn căn ${q}: ${found.who === "chu" ? "Chủ nhà" : "Sales"} "${found.nm}" (tìm trong Zalo)` });
  return { ok: 1 };
}
// bỏ câu chứa link trang nguồn hàng (giữ phần còn lại của tin)
function boLinkWeb(t) { return String(t || "").split(/(?<=[.!?])\s+|\n/).filter(x => !/mtgroupq9\.com\/can-ho-grand-park/.test(x)).join(" ").replace(/[ \t]{2,}/g, " ").trim(); }
const WEB_LINK = "https://mtgroupq9.com/can-ho-grand-park.html";   // 27/12 15h21 anh: link thiếu https:// bấm trên Zalo iPhone không mở được
const MOI = [
  `Xem thêm các căn giá tốt khác ở đây nhé: ${WEB_LINK}`,
  `Bên em cập nhật giỏ hàng mỗi ngày tại ${WEB_LINK}`,
  `Ngoài mấy căn này còn nhiều căn cùng tầm giá, lướt thử: ${WEB_LINK}`,
  `Kho căn Grand Park bên em đang có: ${WEB_LINK}`,
  `Hình và giá các căn tương tự em để ở ${WEB_LINK}`,
  `Danh sách căn tốt hôm nay: ${WEB_LINK}`,
  `Giỏ hàng đầy đủ thuê và bán em để ở đây: ${WEB_LINK}`,
  `Nếu chưa hợp thì chọn thêm tại ${WEB_LINK} nha`];
async function moiWeb() {
  const { data } = await sb.from("fb_posts").select("comment").like("comment", "%mtgroupq9.com%").gte("created_at", vnDay0()).limit(20);
  const n = (data || []).length; if (n >= 5) return "";
  const used = new Set((data || []).map(r => MOI.find(m => r.comment.includes(m)) || ""));
  return MOI.find(m => !used.has(m)) || "";
}
// Gọi 1 lần trong app.html khi tài khoản là Admin
export function startZaloInbox({ changed } = {}) {
  if (changed) onChange = changed;
  addEventListener("message", e => {
    if (e.source !== window || !e.data || typeof e.data !== "object") return;
    if (e.data.type === "q9-zalo-hello") { ZIN.ext = true; onChange(); postMessage({ type: "q9-zalo-ready", v: 1 }, location.origin); }
    if (e.data.type === "q9-zalo-ask" && e.data.id) {
      ZIN.ext = true;
      const H = { congtac: onCongTac, peek: onPeek, fbchk: onFbChk, fbibbu: onFbIbBu, doiten: onDoiTen, doitenxong: onDoiTenXong, fbtimq: onFbTimQ, chat: naoChat, learn: onLearn, sent: onSent, diag: onDiag, out: onOut, outcheck: onOutCheck, outdone: onOutDone, fbbeat: onFbBeat, zbeat: onZBeat, fbok: onFbOk, fb: onFb, fbdone: onFbDone, fbplan: onFbPlan, fbtop: onFbTop, fbstrat: onFbStrat, fbjob: onFbJob, fbposted: onFbPosted, fbcmt: onFbCmt, fbib: onFbIb, fbfit: onFbFit, anhout: onAnhOut, fbanh: onFbAnh, fbchat: onFbChat, fbchatsent: onFbChatSent, fbnotif: onFbNotif, wait: onWait, waitdone: onWaitDone, redo: async () => { const r = await onRedo(), D = await duyetSet().catch(() => new Set()); return { ...r, convs: (r?.convs || []).filter(x => D.has(x)) }; }, redofind: onRedoFind, henpeek: onHenPeek, nhuong: onNhuong, srcnext: onSrcNext, srcdone: onSrcDone }[e.data.kind];
      if (DUNG && !CHO_KHI_DUNG.has(e.data.kind)) { postMessage({ type: "q9-zalo-ans", id: e.data.id, res: { why: "⏸ Anh tạm ngưng tất cả", dung: 1 } }, location.origin); return; }
      sb.auth.getSession().catch(() => {}).then(() => H ? H(e.data.payload || {}) : {}).then(res => chotChan(e.data.kind, e.data.payload || {}, res))   // 25/12: mọi thứ gửi ra ngoài qua 1 chốt chặn
        .catch(err => ({ why: "Lỗi web: " + String(err.message || err).slice(0, 120) }))
        .then(res => postMessage({ type: "q9-zalo-ans", id: e.data.id, res }, location.origin));
    }
    if (e.data.type === "q9-zalo-posts" && Array.isArray(e.data.posts)) {
      ZIN.ext = true;
      const L = e.data.posts.filter(p => p && p.ext && typeof p.text === "string").slice(0, 50);
      // 17/12 23h: bài báo "đã chuyển" mà không vào web (tab nền hết phiên đăng nhập / tab tự tải lại mất hàng đợi)
      // → làm mới phiên, GHI bài vào zalo_inbox TRƯỚC rồi mới báo nhận; ghi không được thì không báo → tiện ích gửi lại.
      (async () => {
        await sb.auth.getSession().catch(() => {});
        const ok = [];
        await Promise.all(L.map(async p => {
          const { data: old } = await sb.from("zalo_inbox").select("id").eq("ext", p.ext).maybeSingle();
          if (old) { ok.push(p); return; }
          const { error } = await sb.from("zalo_inbox").insert({ ext: p.ext, grp: p.grp, sender: p.sender, body: p.text, at: p.at, n_photos: (p.photos || []).length });
          if (!error || /duplicate/.test(error.message)) ok.push(p); else console.warn("zalo-nhap ghi bài", error.message);
        }));
        if (!ok.length) return;
        if (DUNG) { postMessage({ type: "q9-zalo-ack", ids: ok.map(p => p.ext) }, location.origin); return; }   // anh tạm ngưng: giữ bài trong zalo_inbox (chờ), không tự nhập
        Q.push(...ok); postMessage({ type: "q9-zalo-ack", ids: ok.map(p => p.ext) }, location.origin); pump();
      })();
    }
  });
  postMessage({ type: "q9-zalo-ready", v: 1 }, location.origin);
  // 01/01 anh: "nhắn tin trực tiếp từ web mà đợi bên zalo hay fb nhận được thì lâu quá, a cần tốc độ nhanh nhất"
  // → tab này (tab tiện ích) xem mỗi 3 giây có tin ANH gõ đang chờ không (gõ ở máy nào cũng vậy) → đẩy tiện ích gửi NGAY (tiện ích ≥2.0.121)
  setInterval(async () => { if (!ZIN.ext) return; try {
    const { data } = await sb.from("zalo_out").select("phone").eq("kind", "duyet").eq("status", "queued").eq("ref->>tu_anh", "true").gte("created_at", new Date(Date.now() - 864e5).toISOString()).limit(10);
    if (data?.length) postMessage({ type: "q9-anh-now", fb: data.some(x => String(x.phone || "").startsWith("fb:")), zalo: data.some(x => !String(x.phone || "").startsWith("fb:")) }, location.origin); } catch {} }, 3000);
  setTimeout(() => DUNG || retryErr().catch(() => {}), 20e3); setInterval(() => DUNG || retryErr().catch(() => {}), 5 * 60e3);
}
export const zinQueue = () => Q.length + (busy ? 1 : 0);
if (typeof window !== "undefined") window.__q9Busy = () => Q.length > 0 || busy;
