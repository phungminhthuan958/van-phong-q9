// 26/12 14h52 anh chốt: NHẬN RA LÀ AI TRƯỚC rồi mới làm (khách / chủ / sales).
// 1) Tên gợi nhớ Zalo anh gắn là CHẮC: "Sale…" sales · "CN…" chủ (CN + loại căn + mã căn + SĐT) · "KM…" khách mua · "KT…" khách thuê.
// 2) Người lạ: đoán theo dấu hiệu (chính chủ, đăng nhiều căn, mẫu tin sales, hỏi tìm thuê/mua); chưa rõ → hỏi khéo + anh gắn loại.
// 3) Họ tự nói rõ (cần mua / cần thuê / gửi căn) → chắc, trợ lý tự đổi tên gợi nhớ theo tiền tố.
// Không lưu SĐT sales mới: chỉ đếm trên dữ liệu sẵn có (người đăng căn trong 3 nhóm).
import { sb } from "./supa.js?v=20270103x";

const bo = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
const nPhone = p => { const d = String(p || "").replace(/\D/g, "").replace(/^84/, "0"); return /^0\d{9}$/.test(d) ? d : ""; };

// Tiền tố tên gợi nhớ anh gắn → chắc chắn
export function tienTo(name) {
  const n = bo(name).trim();
  if (/\bMTG\b/i.test(n)) return { who: "nha", chac: true, ly_do: "tên có MTG (người nhà)" };
  if (/^sale?s?\b|^sale[\s\-_.]/i.test(n)) return { who: "sales", chac: true, ly_do: "tên gắn Sale" };
  if (/^(cn|chu nha|chu)[\s\-_.]/i.test(n) || /^cn$/i.test(n)) {
    const code = (String(name).match(/\b([A-Z]{1,3}\d{0,3}[.\s]?\d{2,4}[.\s]?\d{2,4}(?:[.\s]?\d{2})?)\b/i) || [])[1] || "";
    return { who: "chu", chac: true, ly_do: "tên gắn CN", code: code.toUpperCase(), phone: nPhone((String(name).match(/(?:\+?84|0)\d[\d\s.]{8,12}/) || [])[0]) };
  }
  if (/^km[\s\-_.]/i.test(n)) return { who: "khach", deal: "mua", chac: true, ly_do: "tên gắn KM (khách mua)" };
  if (/^kt[\s\-_.]/i.test(n)) return { who: "khach", deal: "thue", chac: true, ly_do: "tên gắn KT (khách thuê)" };
  return null;
}

// Họ TỰ NÓI RÕ mình là ai (dùng để tự đổi tên gợi nhớ). Thử trên 18 hội thoại chủ thật 26/12: chủ cũng hay nói "e có khách lên xem hông",
// "hh cao quá", gửi tin theo mẫu "Mã căn: …" → những câu đó KHÔNG dùng để kết luận sales.
export function noiRo(text) {
  const t = bo(text).toLowerCase();
  const TA = "(chi|c|anh|a|minh|toi|tui)";   // không tính "em/e" (dễ là đang nói về mình)
  if (/chinh chu|giao cho (nhieu )?(dau )?sale|ky gui (can|nha)/.test(t) || new RegExp(`(can|nha|can ho) (cua )?${TA}\\b (dang |muon |can )?(cho thue|ban)`).test(t) || new RegExp(`${TA} (muon |can |dang )?(cho thue|ban) (can|nha)`).test(t) || /hop dong thue (cua )?(chi|anh|minh)|khach dang thue (nha|can) (chi|anh|minh)/.test(t)) return { who: "chu", ly_do: "họ nói căn/nhà của họ" };
  if (/tim cho khach|kiem cho khach|chia phi|an chia|phi chia|chia hh|ben (em|minh) (dang )?co khach (can|tim|muon|hoi)/.test(t)) return { who: "sales", ly_do: "họ nói tìm cho khách / chia phí" };
  if (new RegExp(`${TA}|\\b(em|e)\\b`).test(t) && /(dang |muon |can |dang can |dang tim |tim |can tim )+thue (can|nha|studio|\dpn|1pn|2pn|3pn|o)\b|(can|muon|tim) thue (can|nha|studio|\dpn)/.test(t)) return { who: "khach", deal: "thue", ly_do: "họ nói cần thuê" };
  if (/(dang |muon |can |dang can |dang tim |tim |can tim )+mua (can|nha|studio|\dpn|1pn|2pn|3pn)\b/.test(t)) return { who: "khach", deal: "mua", ly_do: "họ nói cần mua" };
  if (/tim (de )?o\b|mua de o|thue de o|gia dinh (em|minh|anh|chi) o/.test(t)) return { who: "khach", ly_do: "họ tìm để ở" };
  return null;
}

// Dấu hiệu (chưa chắc): SĐT đăng nhiều căn, nhiều mã căn khác nhau, tên kiểu sales, hỏi tìm thuê/mua
export async function dauHieu(name, texts, phone) {
  const t = bo(texts).toLowerCase();
  const codes = new Set((String(texts).match(/\b[A-Z]{1,3}\d{0,2}(?:\.\d{1,4}){2,3}\b/gi) || []).map(x => x.toUpperCase()));
  if (/chinh chu|can (cua )?(chi|anh|minh) (cho thue|ban)/.test(t)) return { who: "chu", chac: false, ly_do: "nói chính chủ / căn của mình" };
  if (codes.size >= 3) return { who: "sales", chac: false, ly_do: `nhắc tới ${codes.size} mã căn khác nhau` };
  if (/\b(sales?|bds|bat dong san|nha dat|dia oc|land|realty)\b/i.test(bo(name))) return { who: "sales", chac: false, ly_do: "tên kiểu sales/công ty" };
  const ph = nPhone(phone);
  if (ph) { const { count } = await sb.from("unit_private").select("unit_id", { count: "exact", head: true }).eq("poster_phone", ph);
    if ((count || 0) >= 3) return { who: "sales", chac: false, ly_do: `SĐT này đã đăng ${count} căn trong nhóm` }; }
  if (!codes.size && /(can|tim|kiem|muon) (thue|mua)|ngan sach|vao o|may nguoi o|tam gia|gia tam/.test(t)) return { who: "khach", chac: false, deal: /mua/.test(t) && !/thue/.test(t) ? "mua" : /thue/.test(t) ? "thue" : "", ly_do: "hỏi tìm thuê/mua" };
  return null;
}

// Đã lưu (zalo_chat_log ext "who": "<who>|<deal>|<1 chắc / 0>|<nguồn>|<lý do>")
export async function daLuu(conv) {
  const { data } = await sb.from("zalo_chat_log").select("body").eq("conv", conv).eq("ext", "who").maybeSingle();
  if (!data) return null; const [who, deal, c, src, ...r] = String(data.body).split("|");
  return { who, deal, chac: c === "1", src, ly_do: r.join("|") };
}
export async function luu(conv, w, src) {
  const { error } = await sb.from("zalo_chat_log").upsert({ conv, ext: "who", dir: "note", at: new Date().toISOString(), body: [w.who, w.deal || "", w.chac ? 1 : 0, src, w.ly_do || ""].join("|").slice(0, 300) }, { onConflict: "conv,ext" });
  await sb.from("zalo_chat").update({ who: w.who }).eq("conv", conv).then(() => {}, () => {});
  return error || null;   // trả lỗi (không ném) để luồng nhận tin không đứng; nút Gắn loại tự xem
}

// Tên mới theo tiền tố anh dặn (đã có tiền tố thì không đổi)
export function tenMoi(name, w, need = "") {
  if (tienTo(name)) return "";
  const goc = String(name || "").replace(/^\s*(sales?|cn|km|kt)[\s\-_.]+/i, "").trim().slice(0, 40);
  if (w.who === "sales") return "Sale " + goc;
  if (w.who === "khach" && w.deal === "mua") return "KM " + goc;
  if (w.who === "khach" && w.deal === "thue") return "KT " + goc;
  if (w.who === "chu") {
    const code = (String(need).match(/\b([A-Z]{1,3}\d{0,2}(?:\.\d{1,4}){2,3})\b/i) || [])[1];
    const loai = (String(need).match(/\b(studio|1pn\+?|2pn\+?|3pn\+?|4pn|duplex|penthouse|shophouse)\b/i) || [])[1];
    const ph = nPhone((String(need).match(/(?:\+?84|0)\d[\d\s.]{8,12}/) || [])[0]);
    return code ? ["CN", loai && loai.toUpperCase(), code.toUpperCase(), ph].filter(Boolean).join(" ") : "CN " + goc;
  }
  return "";
}

// Chính: người này là ai? → { who, deal, chac, ly_do, src }
export async function laAi(conv, name, texts, phone) {
  const tt = tienTo(name); if (tt) return { ...tt, src: "ten" };
  const old = await daLuu(conv).catch(() => null);
  if (old?.chac) return old;   // anh đã gắn / họ đã nói rõ → không đoán lại
  // Thử 26/12: sales cũng nói "khách cần thuê", "nhà anh…" → đếm SĐT/mã căn TRƯỚC: SĐT (sổ hoặc trong tên) đã đăng ≥3 căn, hay nhắc ≥3 mã căn → sales (chưa chắc, không tự đổi tên)
  const ph = nPhone(phone) || nPhone((String(name).match(/(?:\+?84|0)\d[\d\s.]{8,12}/) || [])[0]);
  const nPost = ph ? ((await sb.from("unit_private").select("unit_id", { count: "exact", head: true }).eq("poster_phone", ph)).count || 0) : 0;
  const nCode = new Set((String(texts).match(/\b[A-Z]{1,3}\d{0,2}(?:\.\d{1,4}){2,3}\b/gi) || []).map(x => x.toUpperCase())).size;
  if (nPost >= 3 || nCode >= 3) return { who: "sales", chac: false, ly_do: nPost >= 3 ? `SĐT này đã đăng ${nPost} căn trong nhóm` : `nhắc tới ${nCode} mã căn khác nhau`, src: "dau_hieu" };
  const nr = noiRo(texts); if (nr) return { ...nr, chac: true, src: "noi_ro" };
  const dh = await dauHieu(name, texts, phone).catch(() => null);
  return dh ? { ...dh, src: "dau_hieu" } : old || { who: "", chac: false, ly_do: "chưa có dấu hiệu", src: "" };
}

export const LOAI = { sales: "Sales", chu: "Chủ nhà", khach: "Khách", nha: "Người nhà MTG", khac: "Trắng (không liên quan công việc)" };
export const nhan = w => !w?.who ? "chưa rõ" : w.who === "khach" ? (w.deal === "mua" ? "Khách mua" : w.deal === "thue" ? "Khách thuê" : "Khách") : LOAI[w.who] || w.who;
