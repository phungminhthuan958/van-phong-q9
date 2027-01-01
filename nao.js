// 27/12 8h56 anh: "bộ não phải biết và xử lý trước": mọi việc phải NHẬN thông tin → HIỂU → QUYẾT ĐỊNH rồi mới làm,
// không làm theo quán tính (việc xếp sẵn tới giờ là nhắn). nao.xet(it) trả quyết định + lý do; chưa gắn vào gửi thật khi anh chưa duyệt.
import { sb } from "./supa.js?v=20270106k";
import { tienTo } from "./nhan-dien.js?v=20270106k";

const nPhone = p => { const d = String(p || "").replace(/\D/g, "").replace(/^84/, "0"); return /^0\d{9}$/.test(d) ? d : ""; };
const VIEC = { cham: "chăm (nhắn hỏi thăm/gửi căn)", khai_thac: "khai thác chủ nhà (hỏi căn có cho thuê/bán không, xin thông tin)", hoi_lai: "hỏi người đăng căn còn hay hết", fb_cmt: "bình luận dưới bài FB", fb_inbox: "nhắn Messenger" };
const TEN_SALES = /bđs|bds|land|vinhome|real|nhà đất|invest|group|môi giới|cho thuê căn hộ|mua bán căn hộ|\bsales?\b/i;

// 1. NHẬN: gom đủ thông tin mới nhất về người + việc
export async function nhanTin(it) {
  const phone = nPhone(it.phone), f = { viec: it.kind, ten_viec: VIEC[it.kind] || it.kind, ten: it.name || "", nguon: it.ref?.src || (it.ref?.hen ? "sổ khách & chủ: tới hẹn" : ""), tin_goc: String(it.ref?.need || "").slice(0, 600) };
  if (it.ref?.lead_id) { const { data: l } = await sb.from("leads").select("who,need").eq("id", it.ref.lead_id).maybeSingle(); f.so_khach = l?.who || ""; if (l?.need && !f.tin_goc) f.tin_goc = String(l.need).slice(0, 400); }
  if (!phone) return f;
  // zalo_chat thường không lưu SĐT → tìm theo hội thoại đã nhắn (conv), kể cả khi anh đổi tên ("u-huyenvinhomes" → "u-saleshuyenvinhomes")
  const { data: O0 } = await sb.from("zalo_out").select("conv").eq("phone", phone).not("conv", "is", null).limit(10);
  const slug = x => "u-" + String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]/g, "");
  const cv0 = [...new Set([it.conv, ...(O0 || []).map(x => x.conv), it.name && slug(it.name)].filter(x => x && x.length > 4))];
  const orZ = [`phone.eq.${phone}`, ...cv0.map(c => `conv.eq.${c}`), ...cv0.filter(c => /^u-/.test(c)).map(c => `conv.ilike.u-%${c.slice(2)}`)].join(",");
  const [Z, U, F, O] = await Promise.all([
    sb.from("zalo_chat").select("conv,name,who").or(orZ).limit(5),
    sb.from("unit_private").select("unit_id,owner_phone,poster_phone").or(`poster_phone.eq.${phone},owner_phone.eq.${phone}`).limit(50),
    sb.from("fb_posts").select("kind,body,author").eq("phone", phone).limit(20),
    sb.from("zalo_out").select("conv,kind,status,body,sent_at").eq("phone", phone).order("id", { ascending: false }).limit(10)]);
  const z = (Z.data || []).find(x => x.who) || (Z.data || [])[0] || {};
  f.ten_zalo = z.name || ""; f.so_ghi = z.who || "";
  f.dang_can = (U.data || []).filter(x => x.poster_phone === phone).length; f.la_chu_can = (U.data || []).filter(x => x.owner_phone === phone).length;
  f.fb = (F.data || []).map(x => x.kind); f.fb_mau = (F.data || []).slice(0, 2).map(x => String(x.body || "").slice(0, 200));
  f.sent_at = (O.data || []).filter(x => x.status === "sent" && x.sent_at).map(x => +new Date(x.sent_at));
  f.da_nhan = (O.data || []).filter(x => x.status === "sent").map(x => `${String(x.sent_at || "").slice(5, 16)} ${x.kind}: ${String(x.body || "").slice(0, 120)}`).slice(0, 4);
  const convs = [...new Set([z.conv, ...(O.data || []).map(x => x.conv)].filter(Boolean))];
  if (convs.length) { const { data: L } = await sb.from("zalo_chat_log").select("dir,body,at").in("conv", convs).in("dir", ["in", "out"]).order("at", { ascending: false }).limit(14);
    const LL = L || [], li = LL.find(m => m.dir === "in"); f.in_at = li ? +new Date(li.at) : 0; f.last_at = LL[0] ? +new Date(LL[0].at) : 0;
    f.hoi_thoai = [...LL].reverse().map(m => `${String(m.at || "").slice(5, 16)} ${m.dir === "in" ? "HỌ" : "MÌNH"}: ${String(m.body || "").replace(/\s+/g, " ").slice(0, 200)}`); }
  return f;
}

// 2a. Luật cứng (bằng chứng chắc) trước khi hỏi AI
export function luat(f) {
  const ten = f.ten_zalo || f.ten, t = tienTo(ten);
  if (t?.chac && t.who === "nha") return { loai: "nha", chac: 1, ly_do: t.ly_do };
  if (t?.chac) return { loai: t.who, chac: 1, ly_do: t.ly_do + " (anh đã gắn)" };
  if (["sales", "chu", "khach", "khac"].includes(f.so_ghi)) return { loai: f.so_ghi, chac: 0.9, ly_do: "sổ Zalo ghi " + f.so_ghi };
  if (/TTM/.test(f.nguon)) return { loai: "chu", chac: 0.9, ly_do: "số anh gửi trong nhóm TTM" };
  if (TEN_SALES.test(ten)) return { loai: "sales", chac: 0.9, ly_do: `tên "${ten}" kiểu sales/công ty` };
  if (/^FB/.test(f.nguon) && /ch[íi]nh\s*ch[ủu]/i.test(f.tin_goc)) return { loai: "chu", chac: 0.85, ly_do: "bài FB ghi chính chủ" };
  if (["khach", "chu", "sales"].includes(f.so_khach)) return { loai: f.so_khach, chac: 0.85, ly_do: "sổ Khách & chủ ghi " + f.so_khach };
  if (TEN_SALES.test(ten)) return { loai: "sales", chac: 0.9, ly_do: `tên "${ten}" kiểu sales/công ty` };
  if (f.dang_can >= 3) return { loai: "sales", chac: 0.9, ly_do: `SĐT này đăng ${f.dang_can} căn trong nhóm` };
  if ((f.fb || []).filter(k => /^sales/.test(k)).length >= 2) return { loai: "sales", chac: 0.8, ly_do: "có nhiều bài FB sales" };
  return null;
}

// 2b + 3. HIỂU + QUYẾT ĐỊNH
const HOP = { cham: ["khach", "chu"], khai_thac: ["chu"], hoi_lai: ["sales", "chu"], fb_cmt: ["khach", "sales", "chu"], fb_inbox: ["khach", "chu"] };
export async function xet(it, { ai = true } = {}) {
  const f = await nhanTin(it), L = luat(f);
  if (L && L.chac >= 0.8) {
    if (L.loai === "nha" || L.loai === "khac") return { f, loai: L.loai, quyet: "bo_qua", ly_do: L.ly_do };
    if (!(HOP[it.kind] || []).includes(L.loai)) return { f, loai: L.loai, quyet: "bo_qua", ly_do: `${L.ly_do} → không hợp việc "${f.ten_viec}"` };
    if (!ai) return { f, loai: L.loai, quyet: "lam", ly_do: L.ly_do };
  }
  // 27/12 9h13 (White House: đã nhắn 8h12, khách chưa trả lời mà não vẫn "làm"): mình đã nhắn trong 3 ngày, họ chưa trả lời → chờ họ, không nhắn tiếp
  { const sent = (f.sent_at || []).filter(t => Date.now() - t < 3 * 864e5).sort((a, b) => b - a)[0], hin = f.in_at || 0;
    const lastL = (f.hoi_thoai || []).slice(-1)[0] || "";
    if (!it.ref?.hua && ((sent && sent > hin) || (/ MÌNH: /.test(lastL) && f.last_at && Date.now() - f.last_at < 3 * 864e5)))
      return { f, loai: L?.loai || "", quyet: "bo_qua", ly_do: `Mình đã nhắn${sent ? " lúc " + new Date(sent + 7 * 3600e3).toISOString().slice(11, 16) + " " + new Date(sent + 7 * 3600e3).toISOString().slice(8, 10) + "/" + new Date(sent + 7 * 3600e3).toISOString().slice(5, 7) : ""}, họ chưa trả lời: chờ họ, không nhắn thêm` }; }
  // người đang chờ mình trả lời → trả lời trước, không nhắn chủ động chen
  const last = (f.hoi_thoai || []).slice(-1)[0] || "";
  if (/ HỌ: /.test(last) && it.kind !== "hoi_lai") return { f, loai: L?.loai || "", quyet: "de_tra_loi", ly_do: "Họ đang chờ mình trả lời tin trước: trả lời trước, không nhắn chủ động" };
  if (!ai) return { f, loai: "", quyet: "tham_do", ly_do: "Chưa đủ bằng chứng" };
  // 27/12 9h56 anh: quyết sai thì quay lại xem xét → não đọc các bài học gần nhất trước khi quyết
  const { data: BHd } = await sb.from("assist_log").select("body").eq("kind", "baihoc").order("at", { ascending: false }).limit(8); const BH = (BHd || []).map(x => "- " + String(x.body || "").slice(0, 220));
  const facts = [`NGƯỜI CẦN XÉT: ${f.ten || "?"}${f.ten_zalo ? " · tên Zalo: " + f.ten_zalo : ""}${f.so_ghi ? " · sổ ghi: " + f.so_ghi : ""}`, `Nguồn: ${f.nguon || "?"}`,
    f.tin_goc && "Tin/bài gốc: " + f.tin_goc, f.dang_can ? `SĐT này đăng ${f.dang_can} căn trong 3 nhóm Zalo` : "", f.la_chu_can ? `SĐT này là chủ ${f.la_chu_can} căn` : "",
    (f.fb || []).length ? "Bài FB của số này: " + f.fb.join(", ") + (f.fb_mau?.[0] ? " · vd: " + f.fb_mau[0] : "") : "",
    (f.da_nhan || []).length ? "Mình đã nhắn:\n" + f.da_nhan.join("\n") : "", (f.hoi_thoai || []).length ? "Hội thoại Zalo (cũ → mới):\n" + f.hoi_thoai.join("\n") : "Chưa có hội thoại Zalo",
    L ? `Luật đã xác định: ${L.loai} (${L.ly_do})` : "", BH.length ? "BÀI HỌC từ lần quyết sai trước (đừng lặp lại):\n" + BH.join("\n") : ""].filter(Boolean).join("\n");
  const q = `Xét người trong SỐ LIỆU trước khi làm việc: ${f.ten_viec}. Sales = môi giới (đăng nhiều căn, "khách em", phí, tên công ty); chủ = chủ căn; khách = cần thuê/mua cho mình. QUYET: lam = đúng người đúng việc; tham_do = chưa chắc là ai, hỏi 1 câu để họ tự nói; de_anh = hẹn xem/giá chốt/cọc/phí; bo_qua = sai người hoặc không cần. CHỈ trả 1 dòng đủ 4 khoá, ví dụ: LOAI=sales|HO_NOI=Họ chào căn 2PN cho thuê 7tr5|QUYET=bo_qua|LYDO=Sales chào hàng, không chăm như khách`;
  const { data, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "giao", side: "zalo", facts: facts.slice(0, 6000), hist: [{ who: "anh", text: q }] } }).catch(e => ({ error: e }));
  if (error) return { f, loai: L?.loai || "", quyet: L ? "lam" : "tham_do", ly_do: "AI lỗi, theo luật: " + (L?.ly_do || "chưa rõ") };
  const rp = String(data?.reply || ""), g = k => ((rp.match(new RegExp(k + "\\s*=\\s*([^|\\n]*)")) || [])[1] || "").trim();
  const qv = (g("QUYET") || g("QUYET_DINH")).toLowerCase(), o = { loai: g("LOAI").toLowerCase(), ho_noi: g("HO_NOI"), ly_do: g("LYDO") || g("QUYET_DINH"),
    quyet: /bo_qua|bỏ qua|không nhắn|chưa nhắn|chờ/.test(qv) ? "bo_qua" : /de_anh|để anh/.test(qv) ? "de_anh" : /tham_do|thăm dò|hỏi/.test(qv) ? "tham_do" : /^lam|nhắn|làm/.test(qv) ? "lam" : "" };
  const nl = x => /sale|môi giới/.test(x) ? "sales" : /ch[uủ]/.test(x) ? "chu" : /kh[aá]ch/.test(x) ? "khach" : "chua_ro";
  let quyet = ["lam", "tham_do", "de_anh", "bo_qua"].includes(o.quyet) ? o.quyet : "tham_do", loai = L?.loai || nl(o.loai || "");
  if (quyet === "lam" && !(HOP[it.kind] || []).includes(loai)) quyet = loai === "chua_ro" ? "tham_do" : "bo_qua";
  return { f, loai, ho_noi: o.ho_noi || "", quyet, ly_do: [L?.ly_do, o.ly_do].filter(Boolean).join(" · "), raw: rp.slice(0, 400) };
}

// chạy thử: xét các việc Zalo (không gửi, không ghi)
export async function thu(ids) {
  const { data } = await sb.from("zalo_out").select("*").in("id", ids);
  const out = [];
  for (const it of data || []) { const r = await xet(it).catch(e => ({ quyet: "loi", ly_do: String(e.message || e) }));
    out.push({ id: it.id, viec: it.kind, ten: it.name, ten_zalo: r.f?.ten_zalo || "", loai: r.loai, ho_noi: r.ho_noi || "", quyet: r.quyet, ly_do: r.ly_do, raw: r.raw || "", da_gui: it.status === "sent" ? String(it.body || "").slice(0, 90) : "" }); }
  return out;
}
