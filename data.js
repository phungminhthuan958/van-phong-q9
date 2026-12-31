// Dữ liệu dùng chung: phân khu, loại căn, phòng ban, dữ liệu mẫu.
export const ZONES = [
  // Theo mặt bằng tổng thể trên grandpark-vinhomes.com/mat-bang (bản 2021) và trang từng phân khu.
  // tf: số tầng + hình dáng mặt bằng (Z, T, U) của từng toà. Toà không có số liệu hình dáng thì để T.
  // c: tâm cụm toà trên sa bàn (x: Tây → Đông, z: Bắc → Nam), ang: góc xoay của cụm, cols: số toà mỗi hàng, sp: khoảng cách [dọc hàng, giữa hàng].
  { id:"rainbow", name:"The Rainbow", color:0x5fa8d3, ppm:[46,54], c:[-2.07,.12], ang:-23.5, cols:6, sp:[.33,.27],
    tf:{"S1.01":[25,"Z"],"S1.02":[35,"T"],"S1.03":[25,"Z"],"S1.05":[25,"Z"],"S1.06":[35,"T"],"S1.07":[35,"T"],"S2.01":[26,"Z"],"S2.02":[34,"T"],"S2.03":[26,"Z"],
        "S2.05":[35,"T"],"S3.01":[25,"Z"],"S3.02":[35,"T"],"S3.03":[25,"Z"],"S3.05":[35,"T"],"S5.01":[35,"U"],"S5.02":[26,"Z"],"S5.03":[35,"T"]} },
  { id:"origami", name:"The Origami", color:0xc98bd8, ppm:[52,62], c:[-1.0,-1.42], ang:0, cols:5, sp:[.27,.3],
    tf:{"S6.01":[26,"T"],"S6.02":[21,"Z"],"S6.03":[21,"Z"],"S6.05":[26,"T"],"S6.06":[29,"U"],"S7.01":[26,"T"],"S7.02":[30,"U"],"S7.03":[26,"T"],"S7.05":[21,"Z"],
        "S8.01":[26,"T"],"S8.02":[21,"Z"],"S8.03":[21,"Z"],"S9.01":[21,"Z"],"S9.02":[30,"U"],"S9.03":[20,"Z"],"S10.01":[20,"Z"],"S10.02":[26,"T"],"S10.03":[26,"T"],
        "S10.05":[20,"Z"],"S10.06":[26,"T"],"S10.07":[26,"T"]} },
  { id:"glory",   name:"Glory Heights", color:0xe2a55b, ppm:[60,68], c:[.12,-1.62], ang:-15, cols:2, sp:[.36,.36],
    tf:{"GH1":[25,"Z"],"GH2":[34,"T"],"GH3":[39,"U"],"GH5":[25,"Z"],"GH6":[24,"Z"]} },
  { id:"solari",  name:"The Beverly Solari", color:0xf0d27a, ppm:[56,66], c:[.78,-2.05], ang:0, cols:4, sp:[.32,.32],
    tf:{"BS7":[34,"T"],"BS8":[39,"T"],"BS9":[34,"T"],"BS10":[34,"T"],"BS11":[24,"T"],"BS12":[24,"T"],"BS15":[34,"T"],"BS16":[39,"T"]} },
  { id:"beverly", name:"The Beverly", color:0x6fc49a, ppm:[64,74], c:[1.62,-1.45], ang:0, cols:3, sp:[.32,.34],
    tf:{"BE1":[34,"T"],"BE2":[34,"T"],"BE3":[34,"T"],"BE5":[32,"T"],"BE6":[32,"T"],"BE7":[32,"T"]} },
  { id:"opus",    name:"The Opus One", color:0xe07a6a, ppm:[70,82], c:[.72,-.95], ang:0, cols:2, sp:[.34,.32],
    tf:{"OS1":[34,"T"],"OS2":[32,"T"],"OS3":[32,"T"],"OS5":[34,"T"]} },
  // Thêm 27/11 theo yêu cầu anh Thuận. Masteri Centre Point: 10 toà 22–39 tầng; LUMIÈRE Boulevard: 5 toà 22–30 tầng (Angelica, Banyan, Camellia, Daisy, Erica).
  // Masteri Centre Point theo mặt bằng tổng thể anh gửi 27/11: 6 block A, B, C, D, E1, E2; vị trí căn trên tầng A.01–A.13, B.01–B.13, C.01–C.17, D.01–D.17, E1.01–E1.11, E2.01–E2.11.
  // LUMIÈRE Boulevard theo mặt bằng anh gửi 27/11: Toà A Angelica, B Banyan, C Camellia, D Daisy (D1, D2), E Erica (E1, E2).
  // Hai khu dùng trùng tên block (A, B, C...), nên khi đọc tin Zalo phải dựa vào chữ "Masteri"/"Lumière" trong tin. Số tầng từng toà chưa có nguồn chính xác.
  { id:"masteri", name:"Masteri Centre Point", color:0x8fa7c9, ppm:[60,75], c:[.25,-.45], ang:0, cols:5, sp:[.3,.3],
    tf:{"A":[30,"T"],"B":[30,"T"],"C":[30,"T"],"D":[30,"T"],"E1":[30,"T"],"E2":[30,"T"]} },
  { id:"lumiere", name:"LUMIÈRE Boulevard", color:0x9fd36b, ppm:[62,78], c:[-.7,.75], ang:0, cols:5, sp:[.3,.3],
    tf:{"A":[28,"T"],"B":[28,"T"],"C":[28,"T"],"D1":[30,"T"],"D2":[30,"T"],"E1":[30,"T"],"E2":[30,"T"]} },
];
ZONES.forEach(z => z.towers = Object.keys(z.tf));
/* Mẫu mã căn chuẩn (anh Thuận chốt 27/11): TOÀ.TẦNG.CĂN, tầng và căn luôn 2 chữ số.
   VD: S1.02.03.04 · S10.03.09.23 · BS10.12.32.09 · GH1.21.32 · E1.22.11 · OS1.23.21 · BE2.14.04
   Masteri và Lumière trùng tên toà (A, B, E1...) nên phân biệt bằng phân khu (zone), không thêm tiền tố. */
export const CODE_RE = /^[A-Z]{1,3}\d{0,2}(\.\d{1,2})?\.\d{2}\.\d{2}$/;
export function normCode(c){
  let s = String(c||"").trim().toUpperCase().replace(/\s+/g,"").replace(/^(MCP|LB)-/,"").replace(/,/g,".");
  const old = s.match(/^(.+)-(\d{1,2})(\d{2})$/);                      // mẫu cũ S1.06-1713 → S1.06.17.13
  if (old) s = `${old[1]}.${old[2]}.${old[3]}`;
  s = s.replace(/-/g,".").replace(/^OP(?=\d)/,"OS").replace(/^B(?=\d)/,"BE");
  const p = s.split(".");
  if (p.length >= 3 && p.slice(-2).every(x=>/^\d{1,2}$/.test(x))) { p[p.length-1]=p.at(-1).padStart(2,"0"); p[p.length-2]=p.at(-2).padStart(2,"0"); }
  return p.join(".");
}
export const codeOK = c => CODE_RE.test(c);
// Hiểu cả mã viết liền / có tiền tố khu: "LBVE21805" → Lumière, E2.18.05 · "MCP A 1207" → Masteri, A.12.07 · "s1021805" → S1.02.18.05
const ZONE_PRE = [[/^(LUMIERE|LUMIÈRE|LBV|LB)/, "lumiere"], [/^(MASTERI|MCP)/, "masteri"]];
export function parseCode(raw){
  let s = String(raw||"").trim().toUpperCase().replace(/[\s\-_,]+/g, ""), hint = null;
  for (const [re, z] of ZONE_PRE) if (re.test(s)) { s = s.replace(re, "").replace(/^[.]/, ""); hint = z; break; }
  if (!s) return null;
  const zones = hint ? ZONES.filter(z=>z.id===hint) : ZONES;
  const flat = s.replace(/\./g, "");
  const all = zones.flatMap(z => z.towers.map(t => ({ t, z: z.id, c: t.replace(/\./g, "") }))).sort((a,b)=>b.c.length-a.c.length);
  for (const x of all) {
    if (!flat.startsWith(x.c)) continue;
    const rest = flat.slice(x.c.length); if (!/^\d{3,4}$/.test(rest)) continue;
    const fl = rest.slice(0, -2).padStart(2, "0"), no = rest.slice(-2);
    return { code: `${x.t}.${fl}.${no}`, zone: hint || x.z, tower: x.t, floor: +fl, known: true };
  }
  const c = normCode(s); const cp = codeParts(c);
  return codeOK(c) ? { code: c, zone: hint || zoneOfTower(cp.tower), tower: cp.tower, floor: cp.floor, known: zones.some(z=>z.towers.includes(cp.tower)) } : null;
}
export const codeParts = c => { const p = String(c||"").split("."); return p.length>=3 ? { tower:p.slice(0,-2).join("."), floor:+p.at(-2), no:p.at(-1) } : null; };
export const towerInfo = t => { for (const z of ZONES) if (z.tf[t]) return { zone:z, floors:z.tf[t][0], shape:z.tf[t][1] }; return null; };
export const TYPES = [{n:"Studio",a:[28,35]},{n:"1PN+",a:[43,50]},{n:"2PN",a:[59,70]},{n:"2PN+",a:[69,76]},{n:"3PN",a:[80,98]}];
export const DIRS = ["Đông Nam","Tây Bắc","Đông Bắc","Tây Nam","Nam","Bắc","Đông","Tây"];
export const VIEWS = ["Nội khu","Ngoại khu","Công viên 36ha","Hồ bơi","Thành phố","Sông"];
export const ST = { ok:"Còn hàng", hold:"Đang giữ chỗ", sold:"Đã bán", rented:"Đã cho thuê" };
export const isDone = s => s==="sold" || s==="rented";   // hết hàng: đã bán hoặc đã cho thuê
// Căn cũ: quá mốc ngày (từ lần hỏi còn/hết gần nhất, chưa hỏi thì từ ngày đăng) thì "cần kiểm tra".
// Nội thất gom 3 mức (giống hàm furnish_level trên máy chủ): căn chỉ so giá với căn cùng mức
export const FURN = { full:"Full nội thất", coban:"Nội thất cơ bản", trong:"Nhà trống" };
export const furnLevel = f => { const t = String(f || "").trim(); if (!t) return "trong";
  if (/(full|đầy đủ|day du|xịn|luxury)/i.test(t)) return "full";
  if (/(bếp|bep|rèm|rem|cơ bản|co ban|ntcb|đồ điện)/i.test(t)) return "coban";
  if (/(trống|trong|cđt|chủ đầu tư|chu dau tu|mới)/i.test(t)) return "trong"; return "coban"; };
export const STALE_DAYS = { tot:{thue:5,ban:10}, thitruong:{thue:10,ban:20}, cao:{thue:15,ban:30} };   // anh chốt 13/12 22h25 (hỏi lại còn/hết)
export const ageDays = u => { const t = u.checked_at || u.posted_at || u.created_at; return t ? (Date.now() - new Date(t)) / 864e5 : 0; };
const lim = (tier, deal) => (STALE_DAYS[tier] || STALE_DAYS.tot)[deal === "thue" ? "thue" : "ban"];
export const isStale = u => !isDone(u.status) && ageDays(u) > lim(u.tier, u.deal);
export const staleForHot = u => ageDays(u) > lim("tot", u.deal);   // quá mốc Giá tốt thì không hiện ở giỏ hàng 3D
export const stOf = status => ST[status] || status;
export const stList = () => Object.entries(ST);
export const KINDS = { khach:"Khách / Chủ nhà", sales:"Sales", ctv:"Cộng tác viên", nhanvien:"Nhân viên" };
export const ROLES = { member:"Thành viên", lead:"Trưởng phòng", admin:"Quản trị" };
export const STATUSES = { pending:"Chờ duyệt", approved:"Đã duyệt", blocked:"Đã chặn" };

export const hex = c => "#" + c.toString(16).padStart(6, "0");
export const zoneOf = id => ZONES.find(z => z.id === id) || { name:id, color:0x888888 };
// Căn bán: giá tính bằng tỷ. Căn cho thuê: giá tính bằng triệu/tháng.
export const fmtPrice = (v, deal) => deal === "thue"
  ? Number(v).toLocaleString("vi-VN", { maximumFractionDigits:1 }) + " tr/tháng"
  : Number(v).toLocaleString("vi-VN", { minimumFractionDigits:2, maximumFractionDigits:2 }) + " tỷ";
/* Chuẩn dòng đầu (spec 24/12, anh "ok"): [Mã căn] - [Giá] - [Pháp lý]. Ai không được xem mã (CTV, khách, trang ngoài) → "Toà X · MT<số>".
   tower=true (dạo nhóm FB, gợi ý nhanh) → [Mã toà] - [Giá] - [Pháp lý]. Căn thuê không có pháp lý → ghi nội thất. */
export const legalOf = u => (String(u?.details || "").match(/^\s*Pháp lý\s*:\s*(.+)$/mi)?.[1] || u?.phaply || "").trim();
export function unitHead(u, { hide = false, tower = false, zone = false } = {}) {
  const mt = u?.ref ? (String(u.ref).startsWith("MT") ? String(u.ref) : "MT" + u.ref) : "";
  // 24/12 19h28 anh dặn: trang ngoài / bài ra ngoài chỉ hiện PHÂN KHU, không hiện toà (zone=true, hoặc dữ liệu không có toà)
  const place = zone || !u.tower ? zoneOf(u.zone)?.name || "Grand Park" : "Toà " + u.tower;
  const code = tower ? place : (hide || !u.code || /^Toà /.test(u.code)) ? [place, u.type, mt].filter(Boolean).join(" · ") : u.code;
  const third = legalOf(u) || (u.deal === "thue" ? (u.furnish || "Nội thất chưa ghi") : "Pháp lý chưa xác nhận");
  return `${code} | ${u.price != null ? fmtPrice(u.price, u.deal) : "Giá liên hệ"} | ${third}`;   // 25/12 22h16 quy trình chuẩn anh: "Mã căn | Giá | Pháp lý"
}
export const headTail = u => unitHead(u).split(" | ").slice(1).join(" - ");   // Giá - Pháp lý (thẻ đã có mã ở trên)
export const DEALS = { ban:"Bán", thue:"Cho thuê" };
export const TIERS = { tot:"Giá tốt", thitruong:"Giá thị trường", cao:"Giá cao" };
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

// Phòng ban & vị trí. Anh sửa tên vị trí / nhiệm vụ tại đây.
export const DEPTS = [
  {id:"nguon",name:"Nguồn hàng",sign:"NGUỒN HÀNG",tag:"Nhập hàng · Soát kho",color:0xe0a33a,pos:[-9.5,4.6],size:[6,5.2],
   desc:"Phòng riêng (anh duyệt 13/12, chuyển từ Zalo sang): 12:10 soát kho (nhập luôn tin đêm và sáng, bổ sung thông tin, gỡ căn hết); 21:10–22:10 lượt nhập hàng cuối ngày từ 3 nhóm An Tín Gia kèm ảnh Gemini. Web luôn đủ thông tin, chỉ có hàng còn.",
   roles:[{t:"Nhập hàng 3 nhóm An Tín Gia",at:["21:10"],dur:60,kind:"table",steps:["Đọc 3 nhóm An Tín Gia","Nhập căn mới kèm ảnh","Gỡ căn hết / bán / cho thuê","Xếp lại Giá tốt"],d:"21:10–22:10 lượt cuối ngày: nhập căn mới (đủ mã, ảnh, người đăng), gỡ ngay căn hết / đã bán / đã cho thuê, xếp lại Giá tốt."},
          {t:"Chỉnh ảnh căn (Gemini)",at:["21:10"],dur:60,kind:"editor",steps:["Lọc ảnh nhạy cảm","Gemini chỉnh sáng, thẳng, nét, gọn","Thay ảnh trên web"],d:"Làm trong lượt nhập hàng 21:10: lọc ảnh sổ/bảng giá/giấy tờ, Gemini chỉnh sáng, thẳng, nét, phòng bừa thì dọn gọn; giữ kết cấu, không thêm đồ."},
          {t:"Soát kho hàng trên web",at:["12:10"],dur:50,kind:"table",steps:["Bổ sung ảnh, diện tích, giá còn thiếu","Gỡ căn đã hết","Đánh dấu căn tới hạn hỏi còn/hết","Báo Zalo hỏi lại chủ"],d:"12:10: nhập luôn tin đêm và sáng; bổ sung ảnh / diện tích / giá cho căn còn thiếu, gỡ căn hết, đánh dấu căn tới hạn để Zalo hỏi còn/hết."}]},
  {id:"zalo",name:"Zalo",sign:"ZALO",tag:"Khai thác chủ · Chăm sóc khách & chủ",color:0x2f8cff,pos:[-9.5,-1],size:[6,5.2],
   desc:"Từ 13/12 nhập hàng chuyển sang phòng Nguồn hàng. Zalo còn 2 khâu: TÌM = khai thác chủ/khách mới 13:00, 18:00, đổ SĐT + nhu cầu về sổ Khách trên web. CHĂM = Chăm sóc khách & chủ, CHỈ làm từ sổ Khách web, mỗi lần nhắn ghi lịch sử, đặt việc tiếp theo + ngày hẹn. Chạy trên Chrome, tab Zalo + web hàng cố định.",
   roles:[{g:"Khâu TÌM · Khách & chủ mới",t:"Khai thác chủ & khách mới",at:["13:00","18:00"],dur:60,kind:"chat",steps:["Tìm chủ nhà mới","Nhắn hỏi căn theo form","Đổ SĐT + nhu cầu về sổ Khách web"],d:"Tìm chủ mới, hỏi theo form thuê/bán, đổ SĐT và nhu cầu về sổ Khách trên web. Không tự chăm dài, phần chăm giao vị trí Chăm sóc."},
          {g:"Khâu CHĂM · từ sổ Khách web",t:"Chăm sóc khách",at:["09:30","15:30","19:30"],dur:60,kind:"chat",steps:["Lấy khách tới hẹn trên web","Gửi khách: ảnh trước, rồi dán bài","Hỏi nhu cầu, hẹn xem","Ghi lịch sử + việc tiếp theo"],d:"Lấy danh sách từ sổ Khách web: gửi căn hợp (bấm Gửi khách, gửi ảnh trước rồi dán bài đủ mã), hỏi nhu cầu, hẹn xem, nhắc lại 2–3 ngày/lần. Có SĐT thì nhắn + kết bạn Zalo; vui vẻ, tích cực."},
          {g:"Khâu CHĂM · từ sổ Khách web",t:"Chăm sóc chủ nhà",at:["09:30","15:30","19:30"],dur:60,kind:"chat",steps:["Lấy chủ tới hẹn trên web","Khai thác đủ form, hỏi còn/hết","Cập nhật giá, xin ảnh","Ghi lịch sử + việc tiếp theo"],d:"Khai thác đủ form, hỏi còn/hết, cập nhật giá, xin ảnh. Mỗi lần nhắn ghi lịch sử trò chuyện; cần anh gọi thì bật 📞 lên Việc anh cần làm, hẹn xem thì email anh. Mỗi lượt 1 tiếng."}]},
  {id:"facebook",name:"Facebook",sign:"FACEBOOK",tag:"Khâu TÌM · Đăng căn · Khách mới",color:0x8f7cf2,pos:[9.5,-1],size:[6,5.2],
   desc:"Khâu TÌM (anh chốt 4/12): chỉ tìm khách và chủ có nhu cầu, lấy SĐT/Zalo rồi đổ về sổ Khách trên web (nhu cầu, nguồn, tin nhắn đầu). Chưa có SĐT thì nhắn Messenger xin; họ muốn nhắn luôn bên Messenger thì cứ nhắn. Chạy trên Chrome, 5h–21h45. Mỗi lúc chỉ 1 lịch chạy (lịch mới 12/12).",
   roles:[{t:"Đăng căn Giá tốt vào nhóm & Marketplace",at:["10:45","16:45"],dur:75,kind:"feed",steps:["Lấy 5 căn thuê + 5 căn bán Giá tốt","Mỗi căn 4 nhóm, xoay vòng","Mỗi lượt đăng thêm Marketplace","Khách hỏi thì đổ về sổ Khách web"],d:"Mỗi lượt 5 căn thuê + 5 căn bán Giá tốt vào nhóm (không mã căn), mỗi căn 4 nhóm, xoay vòng phủ đủ nhóm; mỗi lượt đăng thêm Marketplace."},
          {t:"Dạo nhóm tìm khách mới (inbox)",at:["08:00","14:00"],dur:80,kind:"chat",steps:["Tìm bài \"cần thuê / cần mua\" 24h","Bình luận gửi căn hợp","Chưa có SĐT: nhắn Messenger xin","Đổ SĐT + nhu cầu về sổ Khách web"],d:"Đọc cuốn chiếu các nhóm, mỗi bài 1 bình luận gửi căn hợp; xin SĐT qua Messenger rồi đổ về sổ Khách web để vị trí Chăm sóc làm tiếp. Lịch 13/12: 8:00 và 14:00, bỏ lượt 5:00 và 21:00."}]},
  {id:"video",name:"TikTok",short:"TikTok",sign:"TIKTOK",tag:"Nuôi kênh · Khách từ TikTok",color:0xe0645c,pos:[9.5,4.6],size:[6,5.2],
   desc:"Anh duyệt 13/12: chỉ nuôi kênh TikTok, KHÔNG đăng video. Lướt video ngách Vinhomes Grand Park, thả tim, bình luận; ai hỏi căn thì ghi sổ Khách trên web để Zalo chăm.",
   roles:[{t:"Nuôi TikTok & tìm khách",at:["19:00"],dur:30,kind:"tiktok",steps:["Lướt video ngách Vinhomes Grand Park","Thả tim, bình luận tự nhiên","Ai hỏi căn: xin SĐT","Ghi sổ Khách trên web"],d:"19:00–19:30 mỗi ngày: lướt video ngách Vinhomes Grand Park, thả tim, bình luận; có người hỏi căn thì ghi sổ Khách. Không đăng video."}]},
];
/* 6/12 anh bỏ hết phòng Video (máy nhẹ): không còn trong văn phòng 3D, chỉ giữ tên để khách/báo cáo cũ vẫn hiện đúng nguồn */
export const OLD_DEPTS = [{id:"tiktokda",name:"Video – MTG 3 đại đô thị (đã dừng)",color:0xd94f9c,roles:[],old:1},
  {id:"cskh",name:"Chăm sóc khách (nay là Zalo)",color:0x2f8cff,roles:[],old:1}];
export const deptOf = id => DEPTS.find(d => d.id === id) || OLD_DEPTS.find(d => d.id === id);
export const staffOf = d => d.roles.filter(r => !r.off).length;   // số vị trí đang có người làm (bàn off = bàn trống)

// Bài đăng chuẩn: Zalo, Facebook, Video dùng chung một nội dung lấy từ giỏ hàng.
/* 25/12 anh dặn: hỏi lại còn/hết phải như NGƯỜI THẬT đang chào khách: hỏi 1 chi tiết khách cần để chốt căn,
   người ta trả lời là biết căn còn hay hết (không hỏi thẳng "còn không"). Ưu tiên hỏi đúng ý căn còn thiếu. */
export function hoiChot(u, i = Math.floor(Math.random() * 1e6)) {
  const det = String(u.details || "").toLowerCase(), thue = u.deal === "thue", gia = fmtPrice(u.price, u.deal).replace(/\s*tr\/tháng/, " tr");
  const Q = [];
  if (!u.furnish) Q.push(thue ? "nội thất có những gì a, khách em hỏi có máy giặt tủ lạnh k" : "nội thất chủ để lại hết k a");
  if (!(u.photos || []).length) Q.push("a có ảnh thực tế căn k gửi e xin với, e chào khách cho dễ");
  if (thue) {
    if (!/cọc/.test(det)) Q.push(`giá ${gia} cọc mấy tháng a, khách vô ở được từ khi nào`);
    Q.push(`khách em muốn xem căn này, mấy giờ xem được a`, `giá ${gia} chủ còn bớt chút k a, khách em đang cân căn này`, "hợp đồng tối thiểu mấy tháng a, vô ở liền được k", "chủ cho nuôi thú cưng k a, khách em có bé mèo");
  } else {
    if (!/sổ|hđmb|hdmb|pháp lý/.test(det)) Q.push("có sổ chưa a hay đang HĐMB, công chứng được liền k");
    if (!/vay/.test(det)) Q.push("còn vay ngân hàng k a, khách em hỏi để tính tiền cọc");
    Q.push(`giá ${gia} còn thương lượng k a, khách em đang cân căn này`, "khách em muốn xem nhà, mấy giờ xem được a", "bàn giao nhà được khi nào a, khách em cần nhận sớm");
  }
  return Q[Math.abs(i) % Math.min(Q.length, Q.length > 3 ? 3 : Q.length)];   // ưu tiên mấy ý còn thiếu đứng đầu
}
export function hoiTin(u, nm = "") {   // nhắn riêng: mỗi lần mở đầu + cách gọi căn khác nhau một chút cho tự nhiên
  const khu = zoneOf(u.zone).name.replace(/^The /, ""), r = Math.floor(Math.random() * 1e6), code = u.code || "toà " + u.tower;
  const mo = nm ? [nm + " ơi", "a " + nm + " ơi", nm + " ơi cho e hỏi"] : ["Anh ơi", "a ơi", "Anh ơi cho e hỏi"];
  const can = [`căn ${code} ${khu}`, `căn ${code}`, `căn ${u.type} ${code} bên ${khu}`];
  return `${mo[r % mo.length]}, ${can[(r >> 3) % can.length]} ${hoiChot(u, r >> 6)}`;
}
// Trả lời ngay dưới tin gốc trong nhóm (bấm "Trả lời" tin đó): tin gốc đã có mã căn nên chỉ cần hỏi ngắn
export function hoiNhom(u) { const r = Math.floor(Math.random() * 1e6); return (r % 2 ? "Căn này " : "") + hoiChot(u, r >> 3); }
export function postText(u, contact, hide = false) {
  const head = unitHead(u, { hide: HIDE_UNIT_CODE || hide, zone: hide });   // 25/12 anh dặn: dòng đầu đã có phân khu + mã tin thì không lặp lại
  return [
    `🏠 ${head}`,
    hide || HIDE_UNIT_CODE ? (head.includes(zoneOf(u.zone).name) ? "" : `🏢 ${zoneOf(u.zone).name}`) : `🏢 ${zoneOf(u.zone).name} · Toà ${u.tower}`,
    refOf(u) && !head.includes(refOf(u)) ? `🔖 Mã tin: ${refOf(u)}` : "",
    hide ? `📐 ${u.type} · ${u.area} m²` : `📐 ${u.type} · ${u.area} m² · Tầng ${u.floor ?? "-"}`,   // chia sẻ ra ngoài: không ghi tầng
    `🧭 Ban công ${u.dir || "-"} · View ${u.view || "-"}`,
    `🛋️ ${u.furnish || "Bàn giao cơ bản"}`,
    u.deal === "thue" ? `💰 Giá thuê: ${fmtPrice(u.price, u.deal)}` : `💰 Giá: ${fmtPrice(u.price)} (~${Math.round(u.price * 1000 / u.area)} tr/m²)`,
    `📌 Tình trạng: ${stOf(u.status,u.deal)}`,
    u.has_pass ? "🔑 Có pass, xem nhà dễ dàng bất cứ lúc nào" : "",
    detailsText(u).split("\n").filter(x => !/^📋 Pháp lý\s*:/i.test(x)).join("\n"),
    contact.phone ? `📞 Liên hệ${contact.label ? " " + contact.label : ""}: ${contact.phone} (Zalo)` : "",
  ].filter(Boolean).join("\n") + "\n\n" + hashTags(u);
}
/* 5 hashtag cho bài đăng (anh chốt 01/12): loại căn · phân khu · MTGroup · VinhomesGrandPark · mua bán/cho thuê */
export function hashTags(u) {
  const tag = x => "#" + String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").replace(/\+/g, "Plus").replace(/[^A-Za-z0-9]/g, "");
  return [tag(u.type || "CanHo"), tag(zoneOf(u.zone).name), "#MTGroup", "#VinhomesGrandPark", u.deal === "thue" ? "#ChoThueCanHoQ9" : "#MuaBanCanHoQ9"].join(" ");
}

// Dữ liệu mẫu, chỉ dùng khi chưa nối Supabase hoặc giỏ hàng còn trống.
export function sampleUnits() {
  let seed = 9; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const out = [];
  ZONES.forEach(z => z.towers.forEach(t => {
    if (rnd() < .45) return;                       // không phải toà nào cũng có hàng
    const n = 1 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const ty = pick(TYPES), area = +(ty.a[0] + rnd() * (ty.a[1] - ty.a[0])).toFixed(1);
      const floor = 3 + Math.floor(rnd() * (z.tf[t][0] - 3)), no = 1 + Math.floor(rnd() * 20);
      const ppm = z.ppm[0] + rnd() * (z.ppm[1] - z.ppm[0]);
      const r = rnd(), status = r < .6 ? "ok" : r < .82 ? "hold" : "sold";
      out.push({ code:`${t}.${String(floor).padStart(2,"0")}.${String(no).padStart(2,"0")}`, zone:z.id, tower:t, type:ty.n, area,
        floor, dir:pick(DIRS), view:pick(VIEWS), price:Math.round(area * ppm / 10) * 10 / 1000, status,
        furnish: rnd() < .5 ? "Bàn giao cơ bản" : "Full nội thất" });
    }
  }));
  return out;
}

// Đọc tin nhắn dán từ nhóm Zalo nguồn hàng → danh sách căn (cần người kiểm tra lại trước khi nhập).
const DIR_WORDS = [["đông nam","Đông Nam"],["đông bắc","Đông Bắc"],["tây nam","Tây Nam"],["tây bắc","Tây Bắc"],["đn","Đông Nam"],["đb","Đông Bắc"],["tn","Tây Nam"],["tb","Tây Bắc"],["đông","Đông"],["tây","Tây"],["nam","Nam"],["bắc","Bắc"]];
export function zoneOfTower(t, b=""){
  if (/lumi[eè]re/.test(b) && /^(A|B|C|D[12]|E[12])$/i.test(t)) return "lumiere";
  const u=t.toUpperCase(), n=parseInt(u.replace(/^S/,""));
  if (/^S\d/.test(u)) return n<=5 ? "rainbow" : "origami";
  if (/^GH/.test(u)) return "glory"; if (/^O[PS]/.test(u)) return "opus"; if (/^BS/.test(u)) return "solari"; if (/^BE?\d/.test(u)) return "beverly";
  if (/^(A|B|C|D|E[12])$/.test(u)) return "masteri";
  return null;
}
export function parseZalo(text){
  // Tách từng tin: theo dòng trống, hoặc dòng bắt đầu bằng giờ / tên người gửi kiểu Zalo ("10:32"), hoặc từ khoá bán/cho thuê.
  const blocks = text.replace(/\r/g,"").split(/\n\s*\n|\n(?=\s*(?:\[?\d{1,2}:\d{2}|[-•*🔥🏢✅📣]|bán|cần bán|chính chủ|giỏ hàng)\b)/i).map(b=>b.trim()).filter(b=>b.length>10);
  const out = [];
  for (const raw of blocks) { const r = parseBlock(raw, false); if (r) out.push(r); }
  return out;
}
// Dán nhanh 1 tin (hoặc chỉ 1 mã căn) vào form Thêm căn: nhận cả tin cho thuê
export function parseOne(text){
  const raw = String(text||"").trim(); if (!raw) return null;
  const r = parseBlock(raw, true) || {};
  // mã căn viết liền / có tiền tố khu: "LBV E2 18 05", "LBVE21805", "MCP-A-1207", "s1.02 1805"
  if (!r.code || /\?/.test(r.code)) {
    const toks = raw.split(/[\s,;:]+/).filter(Boolean);
    for (let i = 0; i < toks.length; i++) for (let k = Math.min(4, toks.length - i); k >= 1; k--) {
      const pc = parseCode(toks.slice(i, i + k).join(""));
      if (pc && pc.known) { Object.assign(r, { code: pc.code, tower: pc.tower, zone: pc.zone || r.zone, floor: r.floor || pc.floor }); i = toks.length; break; }
    }
  }
  return r.code || r.price || r.area ? r : null;
}
function parseBlock(raw, allowRent){
    const b = raw.toLowerCase();
    const rent = isRent(b, ascii(raw));
    if (rent && !allowRent) return null;                 // đọc nhóm Zalo: tạm bỏ tin cho thuê
    const tm = raw.match(/\b(S\s?\d{1,2}\.\d{2}|GH\s?\d{1,2}|O[PS]\s?\d|BS\s?\d{1,2}|BE\s?\d{1,2}|B\s?\d{1,2})\b/i)
      || (/masteri|mcp|centre point/.test(b) && raw.match(/\b(E\s?[12]|[A-D])(?=\s?[.\-]\s?\d|\s+\d)/i))      // Masteri: block A–D, E1, E2 (vd "A.12.07", "E1-1508"), chỉ khi tin có nhắc Masteri
      || (/lumi[eè]re/.test(b) && raw.match(/\b(D\s?[12]|E\s?[12]|[A-C])(?=\s?[.\-]\s?\d|\s+\d)/i));   // Lumière: A, B, C, D1, D2, E1, E2
    if (!tm && !allowRent) return null;
    if (!tm) return parseRest(raw, b, rent, null, null, null);
    let tower = tm[1].replace(/\s/g,"").toUpperCase().replace(/^OP/,"OS").replace(/^B(\d)/,"BE$1");
    const zone = zoneOfTower(tower, b);
    const after = raw.slice(tm.index + tm[0].length);
    const dot = after.match(/^\s?[.\-]\s?(\d{1,2})[.\-](\d{2})\b/);           // kiểu Masteri "A.12.07" = block A, tầng 12, căn 07
    const num = dot ? dot[1].padStart(2,"0")+dot[2] : (after.match(/^\s*[-.\s]\s*(\d{3,4})\b/) || raw.match(/căn\s*(?:số\s*)?(\d{3,4})\b/i) || [])[1];
    return parseRest(raw, b, rent, tower, zone, num);
}
// Bỏ dấu để đọc được tin gõ không dấu / viết tắt (anh dặn 4/12: nhiều tài khoản ghi tắt, phải nhận biết thông minh)
export const ascii = s => String(s||"").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
const isRent = (b, a) => { const s = " " + a.replace(/ban\s*cong|bancong/g, "bc") + " ";
  const sale = /bán/.test(b.replace(/bán\s*công/g, "")) || /[\s,.:;](?:can ban|ban gap|ban nhanh|ban)(?=[\s,.:;])/.test(s);
  return (/thuê/.test(b) || /cho thue|\bthue\b|\bct\b|c\.thue|cthue/.test(s)) && !sale; };
function parseRest(raw, b, rent, tower, zone, num){
    const a = " " + ascii(raw).replace(/\s+/g, " ") + " ";
    let floor = (a.match(/(?:tang|\bt|\blau)\s*\.?\s*:?\s*(\d{1,2})(?!\d|\s*(?:tr|ty|ti|m\b|m2|pn|n\b|wc))/) || [])[1]; floor = floor ? +floor : (num ? Math.floor(+num/100) : null);
    // Loại căn: studio/st, 1pn/1n, 1pn+/1n+/1pn+1, 2pn2wc = 2PN, 2pn+ ...
    const a2 = a.replace(/(\d)\s*(?:wc|vs|toilet)\b/g, " ");
    let type = "";
    if (/\bstudio\b|\bstu\b|\bst\b(?!\s*\d)/.test(a2)) type = "Studio";
    else { const tm2 = a2.match(/\b([123])\s*(?:pn|n|phong ngu|ngu|br)\s*(\+|plus|\s*\+?\s*1\b)?/); if (tm2) type = tm2[1] + "PN" + (tm2[2] ? "+" : ""); }
    const area = (a.match(/(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:m2|m²|m\b|met|mv)/) || a.match(/\b(?:dt|dien tich)\s*:?\s*(\d{2,3}(?:[.,]\d{1,2})?)/) || [])[1];
    let price = null, pm;
    const n = s => parseFloat(String(s).replace(",", "."));
    if ((pm = a.match(/(\d+(?:[.,]\d+)?)\s*(?:ty|ti)(?![a-z])(?:\s?(\d{1,3})(?![\d.,]|\+|\s*(?:pn|n\b|m\b|m2|wc|tr|phong)))?/))) price = n(pm[1]) + (pm[2] ? +pm[2] / Math.pow(10, pm[2].length) : 0);
    else if ((pm = a.match(/(\d+(?:[.,]\d+)?)\s*(?:trieu|tr|cu)(\d{1,3})?(?![a-z])/))) { const v = n(pm[1]) + (pm[2] ? +pm[2] / Math.pow(10, pm[2].length) : 0); price = rent ? v : (v >= 300 ? v / 1000 : v); if (!rent && v < 300) rent = true; }
    else if ((pm = a.match(/\b(?:gia|g)\s*:?\s*(\d+(?:[.,]\d+)?)/))) { const v = n(pm[1]); price = rent ? v : v >= 300 ? v / 1000 : v; }
    const DIRA = [["dong nam","Đông Nam"],["dong bac","Đông Bắc"],["tay nam","Tây Nam"],["tay bac","Tây Bắc"],["dn","Đông Nam"],["db","Đông Bắc"],["tn","Tây Nam"],["tb","Tây Bắc"],["dong","Đông"],["tay","Tây"],["nam","Nam"],["bac","Bắc"]];
    const dm = a.match(/(?:\bbc|ban cong|huong|\bh\.?|\bhb)\s*:?\s*(dong nam|dong bac|tay nam|tay bac|dn|db|tn|tb|dong|tay|nam|bac)\b/) || a.match(/\b(dong nam|dong bac|tay nam|tay bac)\b/) || (/(?:^|\s)(đn|đb)(?=\s|[,.]|$)/i.test(raw) && [0, ascii(raw.match(/(?:^|\s)(đn|đb)(?=\s|[,.]|$)/i)[1])]);
    const dir = dm ? (DIRA.find(([k])=>k===dm[1])||[])[1] || "" : "";
    const view = /cong vien|\bcv\b|36ha|\bvcv\b/.test(a) ? "Công viên 36ha" : /ho boi|\bvhb\b|\bview hb\b/.test(a) ? "Hồ bơi" : /\bsong\b|view song/.test(a) ? "Sông" : /landmark|thanh pho|\btp\b|\bq1\b|bitexco|toan canh/.test(a) ? "Thành phố" : /ngoai khu|\bnk ngoai\b|view duong|\bvnk2\b/.test(a) ? "Ngoại khu" : /noi khu|\bvnk\b|\bview nk\b/.test(a) ? "Nội khu" : "";
    let furnish = "", furnishFound = true;
    if (/\bfull\b|\bfnt\b|full nt|noi that day du|\bntdd\b|day du noi that|du do|\bfull do\b/.test(a)) furnish = "Full nội thất";
    else if (/bep\s*,?\s*(?:\+|va)?\s*rem|rem\s*,?\s*(?:\+|va)?\s*bep/.test(a)) furnish = "Bếp, rèm";
    else if (/\bntcb\b|nt cb|noi that co ban|co ban/.test(a) && !/ban giao co ban|\bbgcb\b/.test(a)) furnish = "Nội thất cơ bản";
    else if (/nha trong|\bntrong\b|\bnha tr\b|\btrong\b/.test(a)) furnish = "Nhà trống";
    else if (/ban giao co ban|\bbgcb\b|\bcdt\b|chu dau tu/.test(a)) furnish = "Bàn giao cơ bản";
    else { furnish = "Bàn giao cơ bản"; furnishFound = false; }
    const status = /da cho thue|da thue/.test(a) ? "rented" : /da ban|da coc|da chot|\bout\b|\bhet\b/.test(a) ? (/coc/.test(a) ? "hold" : "sold") : "ok";
    const phone = (raw.match(/(?:\+?84|0)[\s.]?\d{2,3}[\s.]?\d{3}[\s.]?\d{3,4}/) || [""])[0].replace(/[\s.]/g,"");
    const code = !tower ? "" : num ? `${tower}.${String(num).padStart(4,"0").slice(0,2)}.${String(num).padStart(4,"0").slice(2)}` : `${tower}.??.??`;
    // 13/12 anh duyệt đề xuất 3: tin dán có cọc / pháp lý / vay / hiện trạng / phí / pass thì tự điền phần khai thác
    const khai = {}, nf = x => String(x).replace(",", ".");
    const cm = a.match(/\bcoc\s*:?\s*(\d+(?:[.,]\d+)?)\s*(?:thang|th\b|t\b)?/); if (cm) khai.coc = nf(cm[1]) + " tháng";
    const pl = []; if (/so hong|\bshr?\b|co so|da co so|\bso\s*:?\s*(?:hong|rieng|san)/.test(a)) pl.push("Đã có sổ hồng"); else if (/\bhdmb\b|chua (?:co )?so|cho (?:ra )?so|hop dong mua ban/.test(a)) pl.push("HĐMB, chờ ra sổ");
    if (/bao thue phi|bao phi|bao thue/.test(a)) pl.push("Giá bao thuế phí"); if (/bao (?:ra )?so/.test(a)) pl.push("Bao ra sổ"); if (pl.length) khai.phaply = pl.join(", ");
    if (/khong vay|\bko vay|\bk vay|khong no\b|het no/.test(a)) khai.vay = "Không vay"; else if (/dang vay|con vay|con no|du no|dang no|vay ngan hang|vay nh\b/.test(a)) khai.vay = "Đang vay ngân hàng";
    if (!rent) { if (/dang cho thue|dang thue|hd thue|hop dong thue/.test(a)) khai.hientrang = "Đang cho thuê"; else if (/chu dang o|chu o\b/.test(a)) khai.hientrang = "Chủ đang ở"; else if (/nha trong|\bntrong\b/.test(a)) khai.hientrang = "Nhà trống"; }
    const fm = a.match(/(?:\bphi|\bhh|hoa hong)\s*:?\s*(\d+(?:[.,]\d+)?)\s*(%|thang|th\b)/); if (fm) khai.phi = fm[2] === "%" ? nf(fm[1]) + "%" : "Phí " + nf(fm[1]) + " tháng";
    const pass = /\bpass\b|co pass|pass the|the tu/.test(a);
    return { code, zone, tower, type, area: area ? area.replace(".",",") : "", floor: floor ?? "", dir, view, deal: rent ? "thue" : "ban", statusKey: status,
      price: price ? String(Math.round(price*100)/100).replace(".",",") : "", status: ST[status], furnish, furnishFound, holder: phone, khai, pass, raw };
}

/* ---------- Chia sẻ căn qua Zalo / Messenger ---------- */
// Link mở trang xem căn can.html (không cần đăng nhập, chỉ đúng căn đó + 3 căn tương tự không mã)
// Link do sales gửi có mã của sales (?s=...), khách đăng ký qua link sẽ tự ghi sales đó
let SHARE_REF = "", HIDE_UNIT_CODE = false;
export function setShareRef(id) { SHARE_REF = id || ""; }
// Link giới thiệu chung của Sales/CTV: khách mở link sẽ vào thẳng trang Đăng ký, đăng ký xong tự gắn với người giới thiệu
export const refLink = id => new URL("can-ho-grand-park.html", location.href.startsWith("http") ? location.href : "https://mtgroupq9.com/").href + "?s=" + encodeURIComponent(id) + "#lien-he";
// Cộng tác viên không được xem mã căn: bài đăng chỉ ghi toà, link mở căn theo mã ẩn (id)
export function setHideCode(v) { HIDE_UNIT_CODE = !!v; }
export const refOf = u => u?.ref ? (String(u.ref).startsWith("MT") ? String(u.ref) : "MT" + u.ref) : "";   // 13/12: mã tin riêng mỗi căn (SQL 58)
export const shownCode = u => HIDE_UNIT_CODE ? "Toà " + u.tower : u.code;
export function unitLink(u, hide = false) {
  const base = location.href.startsWith("http") ? location.href.split("#")[0].split("?")[0].replace(/[^/]*$/, "") : "https://mtgroupq9.com/";
  // Trang xem căn KHÔNG cần đăng nhập (anh duyệt 2/12): hiện liên hệ của người gửi (s), h=1 thì ẩn mã căn + tầng
  if (/^[0-9a-f-]{36}$/i.test(u.id || "")) return base + "can.html?id=" + u.id + (SHARE_REF ? "_" + encodeURIComponent(SHARE_REF) : "") + (HIDE_UNIT_CODE || hide ? "_h" : "");   // không dùng "&" trong link: Zalo iPhone bỏ chữ khi bài kèm ảnh có link chứa "&" (3/12)
  return base + "index.html" + (SHARE_REF ? "?s=" + encodeURIComponent(SHARE_REF) : "") + (HIDE_UNIT_CODE || hide ? "#u=" + encodeURIComponent(u.id) : "#can=" + encodeURIComponent(u.code));
}
export function shareText(u, contact, hide = false) {
  return postText(u, contact, hide).replace(/\n\n(#[^\n]*)$/, (m, tags) => "\n👉 Xem ảnh và thông tin căn: " + unitLink(u, hide) + "\n\n" + tags);
}
const onPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || matchMedia("(max-width:860px)").matches;
export async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; }
  catch {
    const ta = document.createElement("textarea"); ta.value = t; ta.style.cssText = "position:fixed;opacity:0;top:0";
    document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch {} ta.remove(); return ok;
  }
}
// via: "zalo" | "messenger" | "native" | "copy"
export async function shareUnit(u, contact, via, toast) {
  // Zalo / Messenger: gửi đủ thông tin (có mã căn). "Ứng dụng khác" và "Chép bài đăng kèm link": chỉ ghi toà, không ghi mã căn.
  const hide = via === "native" || via === "copy";
  const text = shareText(u, contact, hide), link = unitLink(u, hide);
  if (via === "native" && navigator.share) { try { await navigator.share({ title: (hide ? "" : "Căn ") + (hide ? "Toà " + u.tower : shownCode(u)), text }); } catch {} return; }
  if (via === "zalo" && onPhone() && navigator.share) {
    try { await navigator.share({ title: "Căn " + shownCode(u), text }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const ok = await copyText(text);
  const pasted = ok ? "Đã chép bài đăng kèm link." : "Trình duyệt chưa cho chép, anh bấm Chép bài đăng thử lại.";
  if (via === "zalo") { window.open("https://chat.zalo.me/", "_blank", "noopener"); toast(pasted + " Mở Zalo, chọn người nhận rồi dán vào."); }
  else if (via === "messenger") {
    if (onPhone()) { location.href = "fb-messenger://share/?link=" + encodeURIComponent(link); toast(pasted + " Có thể dán thêm nội dung vào tin nhắn."); }
    else { window.open("https://www.messenger.com/", "_blank", "noopener"); toast(pasted + " Mở Messenger, chọn người nhận rồi dán vào."); }
  } else toast(pasted);
}

/* ---------- Nút "📤 Gửi khách" (anh duyệt 2/12): 1 chạm = bài KHÔNG mã căn + link xem ảnh + 3–5 ảnh ----------
   Điện thoại: mở bảng chia sẻ kèm ảnh + chữ → chọn Zalo → chọn khách → gửi.
   Máy tính: chép bài và tải ảnh về máy (dán bài + kéo ảnh vào Zalo). */
// Thu nhỏ ảnh (cạnh dài ≤1600px, JPEG) để Zalo trên điện thoại nhận được
// 13/12 anh duyệt đề xuất 5: ảnh gửi khách có mã tin MT nhỏ ở góc dưới phải, khách hỏi lại là tra ra căn
function markRef(c, mark){
  if (!mark) return; const g = c.getContext("2d"), fs = Math.max(14, Math.round(Math.min(c.width, c.height) * .032));
  g.font = `600 ${fs}px system-ui, sans-serif`; const w = g.measureText(mark).width, pad = Math.round(fs * .45), x = c.width - w - pad * 3, y = c.height - fs - pad * 3;
  g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(x - pad, y - pad, w + pad * 2, fs + pad * 2); g.fillStyle = "rgba(255,255,255,.92)"; g.textBaseline = "top"; g.fillText(mark, x, y);
}
async function shrinkImage(b, name, max = 1600, mark = "") {
  try {
    const bmp = await createImageBitmap(b), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); markRef(c, mark);
    const out = await new Promise(r => c.toBlob(r, "image/jpeg", max < 1600 ? 0.8 : 0.85));
    if (out) return new File([out], name + ".jpg", { type: "image/jpeg" });
  } catch {}
  return new File([b], name + "." + ((b.type.split("/")[1] || "jpg").replace("jpeg", "jpg")), { type: b.type || "image/jpeg" });
}

// Nút lớn ở cuối màn hình cho bước kế tiếp (navigator.share cần 1 lần bấm mới)
function nextStep(label, fn) {
  document.getElementById("q9Next")?.remove();
  const w = document.createElement("div"); w.id = "q9Next";
  w.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:9999;display:flex;gap:8px";
  w.innerHTML = `<button style="flex:1;padding:16px;border:0;border-radius:14px;background:#e0a96d;color:#111;font:600 17px system-ui;box-shadow:0 6px 24px #0008">${label}</button><button aria-label="Đóng" style="padding:0 18px;border:0;border-radius:14px;background:#333;color:#fff;font-size:18px">✕</button>`;
  const [go, x] = w.querySelectorAll("button");
  go.onclick = () => { w.remove(); fn(); }; x.onclick = () => w.remove();
  document.body.appendChild(w);
}

// 3 căn tương tự (không mã căn): còn hàng, cùng thuê/bán; ưu tiên cùng loại + phân khu → cùng loại → cùng phân khu; Giá tốt trước, giá gần
export function similarUnits(u, pool = [], n = 3) {
  const sc = x => (x.type === u.type ? 2 : 0) + (x.zone === u.zone ? 1 : 0);
  return pool.filter(x => x !== u && x.code !== u.code && x.status === "ok" && !x.pending && (x.deal || "ban") === (u.deal || "ban") && sc(x) > 0)
    .sort((a, b) => sc(b) - sc(a) || (!!b.hot - !!a.hot) || Math.abs(a.price - u.price) - Math.abs(b.price - u.price)).slice(0, n);
}
// Bài gửi khách: đủ thông tin căn (có mã, CTV ẩn) + 3 căn tương tự ghi ngay trong bài (KHÔNG link: Zalo iPhone báo lỗi khi bài có link kèm ảnh)
export function clientText(u, contact, pool = []) {
  const sims = similarUnits(u, pool);
  const simTxt = sims.length ? "\n\n✨ Gợi ý thêm " + sims.length + " căn tương tự:\n" + sims.map(x => `• ${zoneOf(x.zone).name} · Toà ${x.tower} · ${x.type} ${x.area}m²${x.dir ? " · BC " + x.dir : ""} · ${x.deal === "thue" ? "Thuê " : ""}${fmtPrice(x.price, x.deal)}`).join("\n") + "\n(Nhắn em để nhận ảnh các căn này)" : "";
  // Anh thử trang thu-zalo.html trên iPhone 3/12 8:57: "4 ảnh + bài đầy đủ + link" gửi được → mọi điện thoại đều kèm link
  const link = sims.length ? "\n👉 Xem ảnh " + sims.length + " căn tương tự: " + unitLink(u, HIDE_UNIT_CODE) + "_t" : "";
  // Gửi khách: KHÔNG hashtag (chỉ cần cho bài đăng FB/nhóm), bài ngắn gọn để Zalo iPhone nhận ổn định
  return (postText(u, contact, HIDE_UNIT_CODE).replace(/\n\n(#[^\n]*)$/, () => simTxt.replace("\n(Nhắn em để nhận ảnh các căn này)", link || "\n(Nhắn em để nhận ảnh các căn này)")))
    .replace(/\n{2,}/g, "\n");   // Zalo iPhone báo "Có lỗi xảy ra" nếu bài có dòng trống kèm ảnh (anh thử 3/12 9:05: chỉ nút 10 "bỏ dòng trống" gửi được)
}
// Chuẩn bị sẵn ảnh (thu nhỏ) để bấm là mở bảng chia sẻ ngay (iPhone chỉ cho mở trong lúc bấm)
const PREP = new Map();
export function prepareSend(u) {
  if (!u) return Promise.resolve([]);
  const key = u.id || u.code;
  if (!PREP.has(key)) PREP.set(key, (async () => {
    // Anh dặn 4/12 11h14: căn có bao nhiêu ảnh thì gửi TẤT CẢ (tối đa 20). Ảnh thu nhỏ để Zalo iPhone nhận ổn định; tải song song cho nhanh.
    const urls = [...new Set((u.photos || []).filter(Boolean))].slice(0, 20), side = urls.length > 6 ? 960 : 1080;
    const got = await Promise.all(urls.map(async (url, i) => { try { const b = await (await fetch(url)).blob(); return await shrinkImage(b, `anh-${i + 1}`, side, refOf(u)); } catch { return null; } }));
    return got.filter(Boolean);
  })());
  return PREP.get(key);
}
// Trang gọi 1 lần: thấy nút Gửi khách trên màn hình thì chuẩn bị ảnh trước
export function watchSendButtons(root, findUnit) {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); prepareSend(findUnit(e.target)); } }), { rootMargin: "200px" });
  const scan = () => root.querySelectorAll("[data-send]:not([data-prep])").forEach(b => { b.setAttribute("data-prep", ""); io.observe(b); });
  new MutationObserver(scan).observe(root, { childList: true, subtree: true }); scan();
  root.addEventListener("pointerdown", e => { const b = e.target.closest?.("[data-send]"); if (b) prepareSend(findUnit(b)); }, true);
}

export async function sendToClient(u, contact, toast, pool = [], intro = "") {
  const text = (intro ? intro + "\n" : "") + clientText(u, contact, pool), phone = onPhone();
  // Điện thoại (anh chốt "cách 1", 3/12 9:21): 1 lần bấm → chép sẵn bài đầy đủ (mã căn + 3 căn tương tự + link) vào bộ nhớ,
  // đồng thời mở bảng chia sẻ CHỈ có ảnh → trong Zalo chọn khách, dán bài vào ô nhập tin rồi Gửi 1 lần (anh dặn 4/12 0h30). Mọi điện thoại.
  if (phone && navigator.share) {
    const okP = copyText(text);               // chép ngay trong lúc bấm (trình duyệt chỉ cho chép khi vừa bấm)
    const files = await prepareSend(u);       // thường đã có sẵn nên mở bảng chia sẻ ngay
    const ok = await okP;
    const tip = ok ? "Đã chép bài. Trong Zalo chọn khách, giữ ô nhập tin → Dán → Gửi: ảnh + bài đi cùng 1 lần." : "Chưa chép được bài, bấm Gửi khách lần nữa.";
    if (!files.length || !(navigator.canShare && navigator.canShare({ files }))) {
      try { await navigator.share({ text }); } catch {} return;   // căn chưa có ảnh: chia sẻ bài
    }
    toast(tip);
    try { await navigator.share({ files }); toast(tip); }
    catch (e) { if (e.name !== "AbortError") nextStep(`📷 Bấm gửi ${files.length} ảnh (bài đã chép sẵn)`, () => navigator.share({ files }).then(() => toast(tip), () => {})); }
    return;
  }
  // Máy tính (anh chê 13/12 "bấm gửi tắt rất khó"): không tự tải hàng loạt ảnh nữa, mở 1 khung gọn: bài đã chép + ảnh để kéo/chép vào Zalo, Esc / ✕ / bấm ra ngoài là tắt
  const ok = await copyText(text);
  sendPanel(u, text, ok, toast);
}
function sendPanel(u, text, ok, toast) {
  document.getElementById("q9SendDlg")?.remove();
  const urls = [...new Set((u.photos || []).filter(Boolean))].slice(0, 20);
  const d = document.createElement("dialog"); d.id = "q9SendDlg";
  d.style.cssText = "max-width:min(680px,94vw);width:100%;border:1px solid var(--line,#334);border-radius:14px;padding:0;background:var(--panel,#16222a);color:var(--text,#eee)";
  const e = x => String(x).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c]));
  d.innerHTML = `<style>#q9SendDlg::backdrop{background:rgba(0,0,0,.55)}#q9SendDlg .sg{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px}#q9SendDlg figure{margin:0;position:relative}#q9SendDlg img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px;display:block;cursor:grab}#q9SendDlg figure button{position:absolute;left:4px;bottom:4px;font-size:11px;padding:2px 7px;border-radius:999px;border:none;background:rgba(0,0,0,.7);color:#fff;cursor:pointer}#q9SendDlg .x{background:none;border:none;color:inherit;font-size:22px;cursor:pointer;line-height:1;padding:4px 8px}</style>
  <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid var(--line,#334)"><b>📤 Gửi khách · ${e(shownCode(u))}</b><button class="x" type="button" data-x aria-label="Đóng">✕</button></div>
  <div style="padding:12px 14px;display:grid;gap:10px;max-height:70vh;overflow:auto">
    <div style="font-size:13.5px">${ok ? "✅ <b>Đã chép bài.</b> Mở Zalo khách → bấm <b>Ctrl + V</b> để dán bài." : "⚠ Chưa chép được bài, bấm <b>📋 Chép bài</b> bên dưới."}</div>
    ${urls.length ? `<div style="font-size:13px;color:var(--muted,#9aa)">Ảnh: <b>kéo thả</b> ảnh vào khung chat Zalo, hoặc bấm <b>Chép</b> trên ảnh rồi Ctrl + V.</div><div class="sg">${urls.map((x, i) => `<figure><img src="${e(x)}" alt="Ảnh ${i + 1}" draggable="true" loading="lazy"><button type="button" data-ci="${i}">Chép</button></figure>`).join("")}</div>` : `<div style="font-size:13px;color:var(--muted,#9aa)">Căn chưa có ảnh, chỉ cần dán bài.</div>`}
    <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end"><button class="btn sm" type="button" data-copy>📋 Chép bài</button>${urls.length ? `<button class="btn sm" type="button" data-dl>⬇ Tải ${urls.length} ảnh</button>` : ""}<button class="btn sm primary" type="button" data-x>Xong</button></div>
  </div>`;
  document.body.appendChild(d);
  const close = () => { d.close(); d.remove(); };
  d.addEventListener("click", async ev => {
    if (ev.target === d || ev.target.closest("[data-x]")) return close();
    if (ev.target.closest("[data-copy]")) return toast(await copyText(text) ? "Đã chép bài, dán vào Zalo khách" : "Trình duyệt chặn chép, thử lại");
    const ci = ev.target.closest("[data-ci]");
    if (ci) {
      try {
        const b = await (await fetch(urls[+ci.dataset.ci])).blob(), bmp = await createImageBitmap(b), c = document.createElement("canvas");
        c.width = bmp.width; c.height = bmp.height; c.getContext("2d").drawImage(bmp, 0, 0); markRef(c, refOf(u));
        const png = await new Promise(r => c.toBlob(r, "image/png"));
        await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
        ci.textContent = "✓ Đã chép"; toast("Đã chép ảnh, Ctrl + V vào Zalo");
      } catch { toast("Không chép được ảnh này, kéo thả ảnh vào Zalo nhé"); }
      return;
    }
    if (ev.target.closest("[data-dl]")) {
      const files = await prepareSend(u);
      // 24/12 (mục 14): nhiều ảnh thì gộp 1 file .zip (ảnh đã có dấu mã tin MT, đã lọc ảnh nhạy cảm), tải 1 lần
      if (files.length > 3) try {
        if (!window.JSZip) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
        const z = new window.JSZip(); files.forEach(f => z.file(f.name, f)); z.file("bai-dang.txt", text);
        const blob = await z.generateAsync({ type: "blob" }), a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = (refOf(u) || "can") + "-anh.zip"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000);
        return toast("Đã tải 1 file .zip gồm " + files.length + " ảnh + bài đăng");
      } catch {}
      files.forEach((f, i) => setTimeout(() => { const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, i * 350));
    }
  });
  d.addEventListener("cancel", ev => { ev.preventDefault(); close(); });   // phím Esc
  d.showModal();
}

/* ---------- Thanh thả xuống (menu) dùng chung ---------- */
// <details class="dd"><summary>Tên nút</summary><div class="dd-menu">...các nút...</div></details>
function placeMenu(d) {
  const m = d.querySelector(".dd-menu"), r = d.querySelector("summary").getBoundingClientRect();
  m.style.minWidth = Math.max(200, r.width) + "px";
  const w = m.offsetWidth, h = m.offsetHeight;
  const left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8, r.left > innerWidth / 2 ? r.right - w : r.left));
  let top = r.bottom + 4; if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 4);
  m.style.left = left + "px"; m.style.top = top + "px";
}
/* 13/12 anh dặn: mục lọc cho CHỌN NHIỀU. Biến <select> thành ô chọn nhiều (giữ select ẩn: .value = giá trị đầu, .multi = mảng). */
export function multiSelect(sel) {
  if (typeof sel === "string") sel = document.querySelector(sel);
  if (!sel || sel._ms) return sel;
  const all = [...sel.options].find(o => o.value === "")?.text || "Tất cả";
  const d = document.createElement("details"); d.className = "dd msel";
  d.innerHTML = `<summary aria-label="${sel.getAttribute("aria-label") || ""}"></summary><div class="dd-menu"></div>`;
  sel.after(d); sel.hidden = true; sel._ms = d; sel.multi = sel.value ? [sel.value] : [];
  const sum = d.querySelector("summary"), menu = d.querySelector(".dd-menu");
  const paint = () => {
    const opts = [...sel.options].filter(o => o.value !== "");
    menu.innerHTML = opts.map(o => `<label class="mopt"><input type="checkbox" value="${o.value.replace(/"/g, "&quot;")}"${sel.multi.includes(o.value) ? " checked" : ""}> ${o.text}</label>`).join("")
      + `<div class="sep"></div><button type="button" data-mclear>✕ Bỏ chọn (${all.toLowerCase()})</button>`;
    const names = opts.filter(o => sel.multi.includes(o.value)).map(o => o.text);
    sum.textContent = !names.length ? all : names.length <= 2 ? names.join(", ") : `${names[0]} +${names.length - 1}`;
    d.classList.toggle("on", names.length > 0);
  };
  const fire = () => { sel.value = sel.multi[0] || ""; paint(); sel.dispatchEvent(new Event("change", { bubbles: true })); sel.dispatchEvent(new Event("input", { bubbles: true })); };
  menu.addEventListener("change", e => { const v = e.target.value; sel.multi = e.target.checked ? [...new Set([...sel.multi, v])] : sel.multi.filter(x => x !== v); fire(); });
  menu.addEventListener("click", e => { if (e.target.closest("[data-mclear]")) { sel.multi = []; fire(); d.open = false; } });
  sel.setMulti = arr => { sel.multi = [...(arr || [])].filter(Boolean); sel.value = sel.multi[0] || ""; paint(); };
  new MutationObserver(paint).observe(sel, { childList: true });   // danh sách lựa chọn đổi (VD toà theo phân khu)
  paint(); return sel;
}
/* true nếu giá trị v khớp ô chọn nhiều (không chọn gì = khớp tất cả) */
export function selOk(sel, v) { if (typeof sel === "string") sel = document.querySelector(sel); const m = sel?.multi || (sel?.value ? [sel.value] : []); return !m.length || m.includes(v); }
export function selVals(sel) { if (typeof sel === "string") sel = document.querySelector(sel); return sel?.multi || (sel?.value ? [sel.value] : []); }
export function initMenus() {
  const closeAll = except => document.querySelectorAll("details.dd[open]").forEach(d => d !== except && (d.open = false));
  document.addEventListener("toggle", e => { const d = e.target; if (d.matches?.("details.dd") && d.open) { closeAll(d); placeMenu(d); } }, true);
  document.addEventListener("click", e => {
    document.querySelectorAll("details.dd[open]").forEach(d => {
      if (!d.contains(e.target)) d.open = false;
      else if (e.target.closest(".dd-menu button, .dd-menu a") && !e.target.closest('[data-confirm="1"]')) d.open = false;
    });
  });
  addEventListener("keydown", e => { if (e.key === "Escape") closeAll(); });
  addEventListener("resize", () => closeAll());
  // Cuộn trang thì menu chạy theo nút; nút ra khỏi màn hình thì đóng menu
  addEventListener("scroll", () => document.querySelectorAll("details.dd[open]").forEach(d => {
    const r = d.querySelector("summary").getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) d.open = false; else placeMenu(d);
  }), { passive: true, capture: true });
}

/* ---------- Menu ☰ bên trái (anh duyệt 3/12 tối): gộp mọi tác vụ chính về 1 thanh ẩn, mỗi loại tài khoản thấy đúng mục của mình ---------- */
const STAFF_KINDS = ["sales", "ctv", "nhanvien"];
export const isStaffUser = me => me?.role === "admin" || STAFF_KINDS.includes(me?.kind);
export function menuFor(me) {
  const adm = me?.role === "admin", k = me?.kind, I = (key, icon, label, sub) => ({ key, icon, label, sub }), G = (key, icon, label, kids) => ({ key, icon, label, kids });
  if (adm) return [   // 18/12 2h anh dặn: menu gọn, chỉ mục CHÍNH, bấm mục chính mới xổ mục PHỤ; bỏ "Báo hàng mới cho mọi người"
    I("today", "🧭", "Trung tâm", "FB – Web – Zalo, số chính, việc chờ anh"),   // 25/12 anh chọn: thay trang Hôm nay
    I("so", "👥", "Sổ người", "Công tắc tự nhắn, duyệt từng người, AI tập"),   // 31/12 anh tìm Sổ người ở menu không thấy → mở thẳng tab Sổ người trong Trung tâm
    I("phong3", "🏢", "3 phòng", "Zalo · Web · Facebook: từng việc, từng người, từng căn"),
    G("g_cart", "🛒", "Giỏ hàng", [I("cart", "🛒", "Xem giỏ hàng"), I("add", "✏️", "Nhập 1 căn"), I("follow", "🔁", "Hỏi lại còn/hết"), I("arch", "🗄", "Lưu trữ căn hết"), I("byacc", "👥", "Căn từng tài khoản"), I("trash", "🗑", "Thùng rác")]),
    G("g_lead", "📇", "Khách & chủ nhà", [I("leads", "📇", "Sổ khách & chủ nhà"), I("deals", "🤝", "Chốt hàng", "Báo chốt chờ anh xác nhận")]),
    // 25/12 12h49 anh duyệt: menu còn 4 mục; phần kỹ thuật cất hết vào Cài đặt, bỏ mục Trợ lý Zalo – FB cũ
    // 25/12 23h anh chưa hài lòng "web nhiều mục": Cài đặt gộp 12 mục còn 4; mục con mở bằng thanh chọn trên đầu trang (SUBNAV)
    G("g_adm", "⚙️", "Cài đặt", [   // 26/12 18h49 anh: bỏ mục Nhật ký (Trung tâm đã có hội thoại + việc của anh, Phòng điều hành có việc từng vị trí; tin nhóm chưa chắc hiện ở Trung tâm)
      I("aimem", "🧠", "Dạy trợ lý", "Lời dặn, luật, bài mẫu"), I("ops", "📈", "Báo cáo", "Vận hành từng giờ, tuần, ai vào web"), I("people", "👤", "Tài khoản", "Tài khoản, link giới thiệu, xem như, kho riêng")]),
    "-", I("logout", "⎋", "Đăng xuất")];
  if (STAFF_KINDS.includes(k)) return [
    I("cart", "🛒", "Giỏ hàng"), I("mine", "🏠", "Căn của tôi", "Căn bạn nhập lên"), I("clients", "👥", "Khách của tôi"),
    I("follow", "🔁", "Hỏi lại còn/hết", "Căn bạn nắm tới hạn hỏi lại"), I("deals", "🤝", "Chốt hàng", "Báo chốt căn, xem căn mình đã chốt"), I("comm", "💰", "Hoa hồng của tôi", "Căn đã chốt, phí dự kiến"), I("level", "📊", k === "ctv" ? "Phòng của tôi · lên Sales" : "Phòng của tôi"), "-",
    I("add", "✏️", "Nhập 1 căn"), "-",
    I("ref", "🔗", "Link giới thiệu & thưởng", "100.000đ mỗi deal chốt, tối đa 300.000đ"), "-", I("logout", "⎋", "Đăng xuất")];
  return [I("cart", "🛒", "Giỏ hàng"), I("saved", "♡", "Căn đã lưu"), I("need", "🔔", "Báo tôi khi có căn hợp", "Để lại nhu cầu, có căn mới web báo"), "-", I("sendUnit", "📤", "Gửi căn lên Giỏ hàng", "Có căn bán / cho thuê? Gửi kèm ảnh"), I("myUnits", "🏠", "Căn tôi đã gửi"), "-", I("contact", "📞", "Liên hệ"), "-", I("logout", "⎋", "Đăng xuất")];
}
export const SUBNAV = [   // nhóm mục con của 4 mục Cài đặt (Admin)
  [["zchat", "💬 Trực tin Zalo"], ["zout", "📤 Nhắn chủ động"], ["zin", "📥 Tin nhóm Zalo"], ["zfb", "📘 Bài nhóm FB"]],
  [["ops", "📈 Vận hành"], ["week", "📊 Tuần"], ["act", "👣 Ai vào web"]],
  [["people", "👤 Tài khoản"], ["ref", "🔗 Link giới thiệu"], ["viewas", "👁 Xem như"], ["vault", "🔐 Kho riêng"]]];
export const menuKeys = items => items.flatMap(x => x?.kids ? x.kids : [x]).filter(x => x?.key).map(x => x.key);
let DRAWER = null;
export function mountDrawer({ host, me, items, run, active = "cart", who = "" }) {
  if (!document.getElementById("q9DrawerCss")) document.head.insertAdjacentHTML("beforeend", `<style id="q9DrawerCss">
.q9-burger{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:40px;height:38px;padding:0 10px;border-radius:10px;border:1px solid var(--line,#284049);background:var(--panel,#16242b);color:var(--text,#e8efe9);font:600 18px/1 var(--body,system-ui);cursor:pointer;position:relative;flex:none}
.q9-burger:hover{border-color:var(--brass,#d6a75c)}.q9-burger .dot{position:absolute;top:4px;right:4px;width:9px;height:9px;border-radius:50%;background:#f0a35e}
.q9-scrim{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9000;opacity:0;pointer-events:none;transition:opacity .18s}
.q9-drawer{position:fixed;top:0;bottom:0;left:0;width:min(300px,86vw);background:var(--panel,#16242b);border-right:1px solid var(--line,#284049);z-index:9001;transform:translateX(-102%);transition:transform .2s ease;display:flex;flex-direction:column;color:var(--text,#e8efe9);font-family:var(--body,system-ui);box-shadow:8px 0 30px rgba(0,0,0,.35)}
.q9-open .q9-scrim{opacity:1;pointer-events:auto}.q9-open .q9-drawer{transform:none}
.q9-dh{display:flex;align-items:center;gap:10px;padding:14px 14px 12px;border-bottom:1px solid var(--line,#284049)}
.q9-dh .av{width:36px;height:36px;border-radius:50%;background:var(--brass,#d6a75c);color:#1a1206;display:grid;place-items:center;font-weight:700;flex:none}
.q9-dh b{display:block;font-size:14.5px;line-height:1.25}.q9-dh small{color:var(--muted,#93a9a6);font-size:12px}
.q9-dh .x{margin-left:auto;background:none;border:0;color:var(--muted,#93a9a6);font-size:22px;cursor:pointer;padding:4px 6px}
.q9-dl{overflow-y:auto;padding:8px;flex:1;overscroll-behavior:contain}
.q9-dl button{display:flex;align-items:center;gap:12px;width:100%;text-align:left;background:none;border:0;border-radius:10px;color:inherit;padding:11px 12px;font:500 15px/1.25 var(--body,system-ui);cursor:pointer}
.q9-dl button:hover{background:rgba(255,255,255,.05)}.q9-dl button.on{background:rgba(214,167,92,.16);color:var(--brass,#d6a75c)}
.q9-dl i{font-style:normal;width:22px;text-align:center;flex:none}.q9-dl span{flex:1;min-width:0}.q9-dl small{display:block;color:var(--muted,#93a9a6);font-size:12px;font-weight:400;margin-top:2px}
.q9-dl .bd{flex:none;min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:#f0a35e;color:#1a1206;font-size:12px;font-weight:700;display:grid;place-items:center}
.q9-dl .q9-gh{padding:12px 12px 4px;font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted,#93a9a6)}.q9-dl .q9-gh:first-child{padding-top:4px}
.q9-dl .q9-grp{font-weight:600}.q9-dl .q9-grp.has{color:var(--brass,#d6a75c)}.q9-dl .car{font-weight:400;opacity:.7;flex:none}
.q9-dl .q9-kids{margin:0 0 4px 18px;border-left:1px solid var(--line,#284049);padding-left:4px}.q9-dl .q9-sub{padding:9px 10px;font-size:14.5px}
.q9-dl hr{border:0;border-top:1px solid var(--line,#284049);margin:6px 8px}
@media (prefers-reduced-motion:reduce){.q9-drawer,.q9-scrim{transition:none}}</style>`);
  const root = document.createElement("div"); root.className = "q9-dwrap";
  const ini = (String(me?.full_name || me?.email || "?").trim().split(/\s+/).pop()[0] || "?").toUpperCase();
  root.innerHTML = `<div class="q9-scrim"></div><nav class="q9-drawer" aria-label="Menu chính" aria-hidden="true"><div class="q9-dh"><span class="av">${esc(ini)}</span><div><b>${esc(me?.full_name || me?.email || "")}</b><small>${esc(who)}</small></div><button class="x" type="button" aria-label="Đóng menu">✕</button></div><div class="q9-dl"></div></nav>`;
  document.body.appendChild(root);
  const btn = document.createElement("button"); btn.type = "button"; btn.className = "q9-burger"; btn.setAttribute("aria-label", "Mở menu"); btn.setAttribute("aria-expanded", "false"); btn.innerHTML = "☰";
  host.prepend(btn);
  const list = root.querySelector(".q9-dl"), dr = root.querySelector(".q9-drawer");
  const badges = {};
  const OPEN = new Set();
  const btnH = (x, sub) => `<button type="button" data-k="${x.key}" class="${x.key === DRAWER.active ? "on" : ""}${sub ? " q9-sub" : ""}"><i>${x.icon}</i><span>${esc(x.label)}${x.sub ? `<small>${esc(x.sub)}</small>` : ""}</span>${badges[x.key] ? `<em class="bd">${badges[x.key]}</em>` : ""}</button>`;
  const draw = () => { list.innerHTML = items.map(x => { if (x === "-") return "<hr>"; if (typeof x === "string" && x[0] === "#") return `<div class="q9-gh">${esc(x.slice(1))}</div>`;
      if (!x.kids) return btnH(x);
      const has = x.kids.some(c => c.key === DRAWER.active), op = OPEN.has(x.key) || (has && !OPEN.has("!" + x.key)), n = x.kids.reduce((a, c) => a + (+badges[c.key] || 0), 0);
      return `<button type="button" data-g="${x.key}" class="q9-grp${has ? " has" : ""}" aria-expanded="${op}"><i>${x.icon}</i><span>${esc(x.label)}</span>${n && !op ? `<em class="bd">${n}</em>` : ""}<b class="car">${op ? "▾" : "▸"}</b></button>${op ? `<div class="q9-kids">${x.kids.map(c => btnH(c, 1)).join("")}</div>` : ""}`; }).join("");
    btn.innerHTML = "☰" + (Object.values(badges).some(Boolean) ? '<span class="dot"></span>' : ""); };
  list.addEventListener("click", e => { const g = e.target.closest("button[data-g]"); if (!g) return; const k = g.dataset.g, was = g.getAttribute("aria-expanded") === "true";
    items.forEach(x => { if (x?.kids && x.key !== k) { OPEN.delete(x.key); if (x.kids.some(c => c.key === DRAWER.active)) OPEN.add("!" + x.key); } });
    if (was) { OPEN.delete(k); OPEN.add("!" + k); } else { OPEN.add(k); OPEN.delete("!" + k); } draw(); });
  const open = () => { draw(); document.documentElement.classList.add("q9-open"); dr.setAttribute("aria-hidden", "false"); btn.setAttribute("aria-expanded", "true"); setTimeout(() => list.querySelector("button.on, button")?.focus({ preventScroll: true }), 60); };
  const close = () => { document.documentElement.classList.remove("q9-open"); dr.setAttribute("aria-hidden", "true"); btn.setAttribute("aria-expanded", "false"); };
  btn.addEventListener("click", open);
  root.querySelector(".q9-scrim").addEventListener("click", close); root.querySelector(".x").addEventListener("click", close);
  addEventListener("keydown", e => { if (e.key === "Escape" && document.documentElement.classList.contains("q9-open")) { close(); btn.focus(); } });
  let x0 = null; dr.addEventListener("touchstart", e => x0 = e.touches[0].clientX, { passive: true });
  dr.addEventListener("touchend", e => { if (x0 != null && x0 - e.changedTouches[0].clientX > 60) close(); x0 = null; });
  list.addEventListener("click", e => { const b = e.target.closest("button[data-k]"); if (!b) return; close(); run(b.dataset.k); });
  DRAWER = { active, open, close, btn, setActive: k => { DRAWER.active = k; draw(); }, badge: (k, n) => { badges[k] = n || 0; draw(); } };
  draw(); return DRAWER;
}

/* ---------- Ô tìm hàng: gõ tự nhiên, vd "2pn rainbow dưới 3 tỷ đông nam có pass", "thuê 1pn+ 8tr", "s1.02", "full nội thất view sông" ---------- */
export const deaccent = s => String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/đ/gi,"d").toLowerCase();
const ZONE_WORDS = [["beverly solari","solari"],["solari","solari"],["bs","solari"],["rainbow","rainbow"],["origami","origami"],["glory heights","glory"],["glory","glory"],["gh","glory"],
  ["beverly","beverly"],["be","beverly"],["opus one","opus"],["opus","opus"],["os","opus"],["masteri centre point","masteri"],["masteri","masteri"],["mcp","masteri"],["lumiere boulevard","lumiere"],["lumiere","lumiere"],["lbv","lumiere"]];
const DIR_SEARCH = [["dong nam","Đông Nam"],["dong bac","Đông Bắc"],["tay nam","Tây Nam"],["tay bac","Tây Bắc"],["dn","Đông Nam"],["db","Đông Bắc"],["tn","Tây Nam"],["tb","Tây Bắc"],["dong","Đông"],["tay","Tây"],["nam","Nam"],["bac","Bắc"]];
const VIEW_SEARCH = [["cong vien","Công viên 36ha"],["36ha","Công viên 36ha"],["ho boi","Hồ bơi"],["noi khu","Nội khu"],["ngoai khu","Ngoại khu"],["thanh pho","Thành phố"],["song","Sông"]];
/* Ô tìm dùng CHUNG cho giỏ 3D và trang Quản lý (anh dặn 2/12: tìm gì ra đúng cái đó).
   Đọc nhu cầu bằng parseNeed (cùng bộ với ✨ Gợi ý), lọc cứng: loại, phân khu, diện tích ±5%, giá, hướng, view, pass, nội thất, tầng.
   Mã căn/toà (s9, s9.02, os5.08.17) phải khớp mã. Chữ đệm ("tìm", "cần", "gia đình"...) bỏ qua, không làm rỗng kết quả. */
const SEARCH_FILLER = new Set(("tim can mua ban thue cho can ho chung cu nha minh em anh chi a e oi khach muon co cua toi la va voi o tai de nhu cau " +
  "gia dinh con vo chong nguoi tam khoang tren duoi tu den so hong do san ra vay xem ngay lien pass full noi that day du ban trong tang cao thap " +
  "view huong cong bc gan dat yen tinh mat thoang gio re nhat tiet kiem tot hot dau tu loi nhuan phong ngu pn studio toa khu phan the he ong ba " +
  "dong cap doi moi cuoi mot doc than sinh vien di lam xach vali vao gia hang ok nhe a ah nha nua them hoac khong qua lai max min tr trieu ty cu m2 met").split(" "));
/* Mục 7 (24/12): khoá so mã căn, không phân biệt hoa/thường, bỏ chấm thừa cuối, đủ 2 kiểu viết:
   [Toà].[Mã] S103.0903 · GH2.2002 · bs5.1531 · A.1209  và  [Toà].[Tầng].[Căn] s1.02.05.12 · S10.02.09. · Gh2.22.12 · A1.22.11 · BS11.22.33
   Tầng/căn 1 chữ số tự thêm 0 (S1.3.9.3 = S1.03.09.03). */
export function codeKey(raw) {
  const s = String(raw || "").normalize("NFC").toUpperCase().trim().replace(/[\s,;:!?]+$/g, "").replace(/\.+$/g, "")
    .replace(/^(LBV|MCP|LB)[\s.-]*/, "").replace(/\s+/g, "");
  if (!/^[A-Z]{1,3}\d{0,3}(\.\d{1,4})*$/.test(s)) return null;
  const [head, ...parts] = s.split(".");
  return head + parts.map(p => (p.length === 1 ? "0" + p : p)).join("");
}
export function findByCode(raw, units, codeOf = u => u.code) {
  const k = codeKey(raw); if (!k || k.length < 4) return [];
  const exact = units.filter(u => codeKey(codeOf(u)) === k);
  return exact.length ? exact : units.filter(u => (codeKey(codeOf(u)) || "").startsWith(k));
}
/* Mục 5 (24/12): nút nói ngay cạnh ô Trợ lý (cùng cụm với 📷 ảnh). Dùng nhận giọng nói của trình duyệt (Chrome, Edge, Safari),
   tiếng Việt; nói xong tự điền vào ô và gửi. Trình duyệt không hỗ trợ thì không hiện nút. */
export function attachVoice(input, before, onDone) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  // 25/12 anh báo: iPhone bấm mic nói mà không nhận → trên iPhone/iPad (hoặc máy không có nhận giọng) GHI ÂM rồi gửi máy chủ chép lời
  const REC = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder) && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) || !SR);
  if ((!SR && !REC) || !input || !before || before.parentNode.querySelector(".q9mic")) return;
  const b = document.createElement("button"); b.type = "button"; b.className = before.className + " q9mic"; b.title = "Bấm rồi nói, bấm lại để dừng"; b.textContent = "🎤";
  before.parentNode.insertBefore(b, before);
  const idle = () => { b.textContent = "🎤"; b.style.color = ""; b.disabled = false; };
  if (REC) {
    let mr = null, stream = null, chunks = [], timer = 0;
    const stop = () => { clearTimeout(timer); try { mr?.state === "recording" && mr.stop(); } catch {} };
    b.addEventListener("click", async () => {
      if (mr) { stop(); return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch { alert("Máy chưa cho web dùng micro. iPhone: Cài đặt > Safari > Micro > Cho phép, rồi tải lại trang."); return; }
      const mime = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"].find(t => MediaRecorder.isTypeSupported?.(t)) || "";
      chunks = []; mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      mr.ondataavailable = e => e.data?.size && chunks.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop()); const type = (mr.mimeType || mime || "audio/mp4").split(";")[0]; mr = null;
        const blob = new Blob(chunks, { type }); if (blob.size < 1500) { idle(); return; }
        b.textContent = "⏳"; b.disabled = true; const old = input.placeholder; input.placeholder = "Đang nghe lại lời anh nói…";
        try {
          // 25/12 19h32 anh báo vẫn không nhận: đổi ghi âm iPhone (mp4) sang WAV 16kHz 1 kênh cho máy chủ chắc chắn nghe được; đổi không được thì gửi nguyên
          let send = blob, sendType = type;
          try { const AC = window.AudioContext || window.webkitAudioContext, ac = new AC(); const raw0 = await blob.arrayBuffer(); const ab = await new Promise((ok, no) => { const p = ac.decodeAudioData(raw0, ok, no); p?.then?.(ok, no); });
            const sr = 16000, n = Math.ceil(ab.duration * sr), off = new OfflineAudioContext(1, n, sr), src = off.createBufferSource(); src.buffer = ab; src.connect(off.destination); src.start();
            const pcm = (await off.startRendering()).getChannelData(0), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
            w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
            for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i] || 0)) * 32767, true);
            send = new Blob([buf], { type: "audio/wav" }); sendType = "audio/wav"; ac.close?.(); } catch {}
          const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = no; r.readAsDataURL(send); });
          const { sb } = await import("./supa.js?v=20270104r");
          const { data: d, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "stt", audio: { mime: sendType, data } } });
          const t = String(d?.text || "").trim();
          if (!error && t) { input.value = t; onDone?.(t); } else input.placeholder = "Chưa nghe rõ, anh bấm 🎤 nói lại nha";
        } catch { input.placeholder = "Mạng chậm, anh bấm 🎤 nói lại nha"; }
        idle(); setTimeout(() => { if (input.placeholder !== old) input.placeholder = old; }, 4000);
      };
      mr.start(); b.textContent = "⏹"; b.style.color = "#e8692c"; timer = setTimeout(stop, 20000);   // tối đa 20 giây
    });
    return;
  }
  // máy tính (Chrome/Edge): nhận giọng của trình duyệt. Luôn tự trả nút về 🎤 (lỗi, 12 giây, bấm lại).
  let rec = null, timer = 0, old = "";
  const reset = () => { clearTimeout(timer); const r = rec; rec = null; idle(); if (r) { r.onresult = r.onerror = r.onend = null; try { r.abort(); } catch {} } };
  const finish = () => { const v = input.value.trim(); reset(); if (v && v !== old) onDone?.(input.value); };
  b.addEventListener("click", () => {
    if (rec) { try { rec.stop(); } catch {} clearTimeout(timer); timer = setTimeout(finish, 1200); return; }
    const r = new SR(); rec = r; r.lang = "vi-VN"; r.interimResults = true; r.maxAlternatives = 1; r.continuous = false;
    old = input.value; b.textContent = "⏺"; b.style.color = "#e8692c";
    r.onresult = e => { input.value = [...e.results].map(x => x[0].transcript).join(" ").trim(); };
    r.onerror = e => { if (e?.error === "not-allowed") alert("Máy chưa cho web dùng micro. Bấm biểu tượng ổ khoá cạnh địa chỉ web > Micro > Cho phép."); if (input.value.trim() === old.trim()) input.value = old; finish(); };
    r.onend = finish;
    timer = setTimeout(() => { try { r.stop(); } catch {} timer = setTimeout(finish, 1200); }, 12000);
    try { r.start(); } catch { reset(); }
  });
}
export function makeSearch(q, codeOf = u => u.code){
  const raw = deaccent(q).replace(/\s+/g, " ").trim();
  if (!raw) { const all = () => true; all.text = ""; return all; }
  const mref = raw.match(/^#?\s*mt\s*(\d+)$/);   // tìm theo mã tin: MT245
  if (mref) { const byRef = u => String(u.ref ?? "").replace(/^MT/i, "") === mref[1]; byRef.text = "Mã tin MT" + mref[1]; return byRef; }
  // 14/12 anh dặn: gõ mã căn không cần chấm (s2012403, bs71409, gh33806) vẫn ra căn
  const compact = raw.replace(/[\s.\-_/]/g, "");
  // gõ tới đâu lọc tới đó: s → s2 → s20 → s201 → s2012403
  if ((/^[a-z]{1,3}\d{0,8}$/.test(compact) || /^\d{3,8}$/.test(compact)) && !/\d\s*(ty|tr|trieu|m2|pn)/.test(raw) && !/^(pn|tr|ty|ok|cc|ct|nt|bc|hot)$/.test(compact) && !SEARCH_FILLER.has(compact)) {
    const dig = /^\d+$/.test(compact), ck = (codeKey(q) || "").toLowerCase();
    const byCode = u => { const c = deaccent(codeOf(u) || "").replace(/[^a-z0-9]/g, "");
      return c.startsWith(compact) || (ck.length >= 4 && (codeKey(codeOf(u)) || "").toLowerCase().startsWith(ck)) || ((compact.length >= 5 || dig) && c.includes(compact)) || (dig && String(u.ref ?? "").replace(/^MT/i, "") === compact); };
    byCode.text = "mã " + compact.toUpperCase(); return byCode; }
  const f = parseNeed(q);
  // mã căn / toà: bỏ giá, diện tích, loại căn trước rồi mới nhặt mã
  const rest = raw.replace(/\d+(?:[.,]\d+)?\s*(?:ty|tr|trieu|cu|m2|m²|met|m)\b/g, " ").replace(/\b[123]\s*(?:pn|phong ngu)\+?/g, " ");
  const codes = [...rest.matchAll(/(?:^|[\s,;])([a-z]{1,3}\.?\d{1,2}(?:\.\d{1,2}){0,3}|\d{2}\.\d{2}(?:\.\d{2})?)(?=$|[\s,;])/g)].map(m => m[1])
    .filter(c => !/^(m2|t\d+)$/.test(c));
  if (/\bcon hang\b|\bcon trong\b|\bcon ban\b/.test(raw)) f.status = "ok";
  if (/\b(gia tot|hot)\b/.test(raw)) f.hot = true;
  const lo = f.pmin ?? (f.ptarget != null ? f.ptarget * .9 : null), hi = f.pmax ?? (f.ptarget != null ? f.ptarget * 1.1 : null);
  const parsed = f.deal || f.type || f.types || f.zone || lo != null || hi != null || f.area || f.dir || f.view || f.pass || f.furn || f.high || f.low || f.status || f.hot || codes.length;
  // không đọc được nhu cầu nào thì mới tìm theo chữ (bỏ chữ đệm)
  const words = parsed ? [] : raw.replace(/[,;.!?]/g, " ").split(" ").filter(w => w.length > 1 && !SEARCH_FILLER.has(w));
  const fn = u => {
    const deal = u.deal || "ban";
    if (f.deal && deal !== f.deal) return false;
    if (f.zone && u.zone !== f.zone) return false;
    if (f.type && !(u.type === f.type || (f.typeLoose && u.type === f.type + "+"))) return false;
    if (!f.type && f.types && !f.types.includes(u.type)) return false;
    if (lo != null && !(u.price >= lo)) return false;
    if (hi != null && !(u.price <= hi)) return false;
    if (f.area && !(Math.abs((u.area || 0) - f.area) <= Math.max(f.area * .05, 2))) return false;
    if (f.dir && !(u.dir === f.dir || (f.dir.includes(" ") ? false : (u.dir || "").includes(f.dir)))) return false;
    if (f.view && u.view !== f.view) return false;
    if (f.pass && !u.has_pass) return false;
    if (f.furn && furnLevel(u.furnish) !== f.furn) return false;
    if (f.hot && !u.hot) return false;
    if (f.status && (u.status || "ok") !== f.status) return false;
    if (f.high || f.low) { const fl = floorNum(u); if (fl == null || (f.high && fl < 15) || (f.low && fl > 10)) return false; }
    if (codes.length) {
      const c = deaccent(codeOf(u) || ""), t = deaccent(u.tower || "");
      if (!codes.every(k => { const n = deaccent(normCode(k)); return c.startsWith(k) || c.startsWith(n) || c.includes("." + k) || t === k || t === n; })) return false;
    }
    if (!words.length) return true;
    const hay = deaccent([codeOf(u), zoneOf(u.zone).name, u.tower, u.type, u.dir, u.view, u.furnish, u.note, u.floor ? "t" + u.floor : ""].join(" "));
    return words.every(w => hay.includes(w));
  };
  fn.text = [needText(f), codes.length ? "mã " + codes.map(k => k.toUpperCase()).join(", ") : "", f.status ? "còn hàng" : "", f.hot && !f.cheap ? "giá tốt" : "", words.length ? "chữ: " + words.join(" ") : ""].filter(Boolean).join(" · ");
  return fn;
}

/* ---------- Trợ lý gợi ý căn: đọc nhu cầu gõ tự nhiên, chấm điểm mềm, đề xuất 3–5 căn hợp nhất kèm lý do ----------
   Khác ô tìm (lọc cứng): ở đây căn lệch 1 tiêu chí vẫn được xét, căn càng khớp nhiều càng lên đầu. */
const TYPE_ORDER = ["Studio","1PN","1PN+","2PN","2PN+","3PN"];
export function parseNeed(q){
  let s = " " + deaccent(q).replace(/[,;.!?]+(?!\d)/g, " ").replace(/\s+/g, " ").trim() + " ";
  const f = { why:[] }, num = x => parseFloat(String(x).replace(",", ".")), cut = m => { s = s.replace(m, " "); };
  const unitOf = u => /^(tr|trieu)/.test(u||"") ? "tr" : u ? "ty" : null;
  let m;
  if ((m = s.match(/(\d+(?:[.,]\d+)?)\s*(?:-|den|toi)\s*(\d+(?:[.,]\d+)?)\s*(ty|tr|trieu|cu)?\b/))) { f.pmin = num(m[1]); f.pmax = num(m[2]); f.unit = unitOf(m[3]); cut(m[0]); }
  if ((m = s.match(/(?:duoi|<|toi da|max|khong qua|tro lai|do lai)\s*(\d+(?:[.,]\d+)?)\s*(ty|tr|trieu|cu)?\b/))) { f.pmax = num(m[1]); f.unit = unitOf(m[2]) || f.unit; cut(m[0]); }
  if ((m = s.match(/(?:tren|>|tu|min)\s*(\d+(?:[.,]\d+)?)\s*(ty|tr|trieu|cu)?\b/))) { f.pmin = num(m[1]); f.unit = unitOf(m[2]) || f.unit; cut(m[0]); }
  if ((m = s.match(/(\d+(?:[.,]\d+)?)\s*(ty|tr|trieu|cu)\b/))) { f.ptarget = num(m[1]); f.unit = unitOf(m[2]); cut(m[0]); }
  if (/\b(dau tu|cho thue lai|dong tien|loi nhuan|luot song)\b/.test(s)) { f.invest = true; s = s.replace(/\bcho thue lai\b/g, " "); }
  if (f.unit === "tr" || /\b(thue|cho thue|thang)\b/.test(s)) f.deal = "thue";
  else if (f.unit === "ty" || /\b(mua|ban|dau tu|so hong|so do|san so|co so|ra so|vay)\b/.test(s)) f.deal = "ban";
  if (!f.unit && f.deal) f.unit = f.deal === "thue" ? "tr" : "ty";
  // giá không ghi đơn vị: "dưới 3" → tỷ nếu ≤ 20, triệu nếu lớn hơn
  for (const k of ["pmin","pmax","ptarget"]) if (f[k] != null && !f.unit) { f.unit = f[k] > 30 ? "tr" : "ty"; if (!f.deal) f.deal = f.unit === "tr" ? "thue" : "ban"; }
  if ((m = s.match(/(\d{2,3}(?:[.,]\d+)?)\s*(?:m2|m²|met|m)\b/))) { f.area = num(m[1]); cut(m[0]); }
  if (/\bstudio\b/.test(s)) f.type = "Studio";
  else if ((m = s.match(/\b([123])\s*(?:pn|phong ngu|phong)\s*(\+|plus)?/))) { f.type = `${m[1]}PN${m[2] ? "+" : ""}`; f.typeLoose = !m[2]; cut(m[0]); }
  // nhu cầu sống → gợi ý loại căn
  if (!f.type) {
    if (/\b(3 the he|ong ba|dong nguoi|5 nguoi|6 nguoi)\b/.test(s)) f.types = ["3PN","2PN+"];
    else if (/\b(gia dinh|co con|con nho|1 con|2 con|hai con|4 nguoi)\b/.test(s)) f.types = ["2PN","2PN+","3PN"];
    else if (/\b(vo chong|cap doi|moi cuoi|2 nguoi)\b/.test(s)) f.types = ["1PN+","2PN"];
    else if (/\b(o mot minh|1 minh|mot minh|doc than|sinh vien|nguoi di lam)\b/.test(s)) f.types = ["Studio","1PN","1PN+"];
  }
  if (/\b(re nhat|gia re|tiet kiem|gia tot|hot)\b/.test(s)) f.cheap = true;
  if (/\b(pass|xem nha de|xem ngay|xem lien)\b/.test(s)) f.pass = true;
  if (/\b(full|day du noi that|noi that day du|vao o ngay|xach vali)\b/.test(s)) f.furn = "full";
  else if (/\b(co ban|noi that co ban|ntcb)\b/.test(s)) f.furn = "coban";
  else if (/\b(nha trong|trong tron|ban giao tho|tu lam noi that)\b/.test(s)) f.furn = "trong";
  if (/\b(tang cao|cao tang|view cao)\b/.test(s)) f.high = true; else if (/\b(tang thap|thap tang|gan dat)\b/.test(s)) f.low = true;
  if (/\b(yen tinh|tranh on)\b/.test(s)) f.quiet = true;
  if (/\b(mat|thoang|gio)\b/.test(s) && !f.dir) f.cool = true;
  for (const [w, v] of VIEW_SEARCH) if ((m = s.match(new RegExp("(?:view )?\\b" + w + "\\b")))) { f.view = v; cut(m[0]); break; }
  for (const [w, v] of DIR_SEARCH) if ((m = s.match(new RegExp("(?:huong |bc |ban cong )\\b" + w + "\\b"))) || (w.includes(" ") && (m = s.match(new RegExp("\\b" + w + "\\b"))))) { f.dir = v; cut(m[0]); break; }
  for (const [w, v] of ZONE_WORDS) if ((m = s.match(new RegExp("\\b" + w + "\\b(?![.\\d])")))) { f.zone = v; cut(m[0]); break; }
  if ((m = s.match(/\b([a-z]{1,3}\d{1,2}(?:[.]\d{1,2})?)\b/))) f.tower = m[1];
  return f;
}
const floorNum = u => { const n = parseInt(u.floor, 10); if (!isNaN(n)) return n; const d = deaccent(u.floor); return d.includes("cao") ? 25 : d.includes("thap") ? 5 : d.includes("trung") ? 15 : null; };
/* 13/12 anh duyệt đề xuất 1: căn mới về có khớp nhu cầu khách không (khớp chặt: thuê/bán, loại, phân khu, giá, diện tích; cần ≥2 điều kiện) */
export function needFits(u, q){
  if (!u || !q || (u.status || "ok") !== "ok") return false; const f = parseNeed(q); if (!f) return false; let n = 0;
  if (f.deal && (u.deal || "ban") !== f.deal) return false;
  if (f.type) { n++; if (!(u.type === f.type || (f.typeLoose && u.type === f.type + "+"))) return false; } else if (f.types) { n++; if (!f.types.includes(u.type)) return false; }
  if (f.zone) { n++; if (u.zone !== f.zone) return false; }
  const hi = f.pmax ?? (f.ptarget != null ? f.ptarget * 1.08 : null); if (hi != null) { n++; if (u.price > hi * 1.05) return false; }
  if (f.pmin != null && u.price < f.pmin * .9) return false;
  if (f.area && Math.abs(u.area - f.area) > Math.max(f.area * .1, 3)) return false;
  return n >= 2;
}
export function suggestUnits(q, units, { codeOf = u => u.code, max = 5 } = {}){
  const f = parseNeed(q);
  const pool = units.filter(u => (u.status || "ok") === "ok" && (!f.deal || (u.deal || "ban") === f.deal));
  const ppm = u => u.area ? u.price / u.area : 0;
  const grp = {}; pool.forEach(u => { const k = (u.deal||"ban") + "|" + u.type; (grp[k] = grp[k] || []).push(ppm(u)); });
  const med = k => { const a = (grp[k] || []).slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
  const fmt = (v, deal) => fmtPrice(v, deal);
  const out = pool.map(u => {
    let sc = 0; const why = [], miss = []; const deal = u.deal || "ban";
    // loại căn
    if (f.type) { if (u.type === f.type || (f.typeLoose && u.type === f.type + "+")) { sc += 30; why.push(u.type); }
      else { const d = Math.abs(TYPE_ORDER.indexOf(u.type) - TYPE_ORDER.indexOf(f.type)); if (d === 1) { sc += 10; miss.push(`${u.type} (gần ${f.type})`); } else sc -= 25; } }
    else if (f.types) { if (f.types.includes(u.type)) { sc += 22; why.push(`${u.type} hợp nhu cầu`); } else sc -= 25; }
    // ngân sách
    const lo = f.pmin ?? (f.ptarget != null ? f.ptarget * .9 : null), hi = f.pmax ?? (f.ptarget != null ? f.ptarget * 1.08 : null);
    if (lo != null || hi != null) {
      const okLo = lo == null || u.price >= lo, okHi = hi == null || u.price <= hi;
      if (okLo && okHi) { sc += 30; why.push(`giá ${fmt(u.price, deal)} trong tầm`); }
      else if (!okHi && u.price <= hi * 1.1) { sc += 8; miss.push(`nhỉnh hơn ngân sách (${fmt(u.price, deal)})`); }
      else if (!okLo && f.pmin == null) { sc += 18; why.push(`giá ${fmt(u.price, deal)}, thấp hơn ngân sách`); }
      else sc -= 30;
    }
    if (f.zone) { if (u.zone === f.zone) { sc += 20; why.push(zoneOf(u.zone).name); } else sc -= 8; }
    if (f.tower) { if (deaccent(u.tower).startsWith(f.tower)) { sc += 15; why.push("Toà " + u.tower); } }
    if (f.area) { const d = Math.abs(u.area - f.area); if (d <= 4) { sc += 15; why.push(`${u.area}m²`); } else if (d <= 10) sc += 6; else sc -= 5; }
    if (f.dir) { if (u.dir === f.dir) { sc += 12; why.push("BC " + u.dir); } else if (u.dir && (u.dir.includes(f.dir) || f.dir.includes(u.dir))) { sc += 6; why.push("BC " + u.dir); } }
    else if (f.cool && /Đông Nam|Nam/.test(u.dir || "")) { sc += 6; why.push(`BC ${u.dir} mát`); }
    if (f.view) { if (u.view === f.view) { sc += 12; why.push("view " + u.view); } }
    if (f.pass) { if (u.has_pass) { sc += 12; why.push("có pass, xem nhà dễ"); } else sc -= 4; }
    if (f.furn) { if (furnLevel(u.furnish) === f.furn) { sc += 10; why.push(FURN[f.furn]); } else sc -= 3; }
    const fl = floorNum(u);
    if (f.high && fl != null) { if (fl >= 15) { sc += 8; why.push("tầng cao"); } else sc -= 3; }
    if (f.low && fl != null) { if (fl <= 10) { sc += 8; why.push("tầng thấp"); } else sc -= 3; }
    if (f.quiet && /Nội khu|Công viên|Hồ bơi/.test(u.view || "")) { sc += 5; why.push("yên tĩnh"); }
    // giá so mặt bằng cùng loại
    const mk = med(deal + "|" + u.type), r = mk ? ppm(u) / mk : 1;
    if (r && r < .95) { sc += f.cheap || f.invest ? 12 : 5; why.push(`rẻ hơn mặt bằng cùng loại ${Math.round((1 - r) * 100)}%`); }
    if (u.hot) { sc += f.cheap || f.invest ? 10 : 6; if (!why.some(w => w.startsWith("rẻ"))) why.push("căn giá tốt"); }
    if (f.invest && deal === "ban" && ["Studio","1PN","1PN+"].includes(u.type)) { sc += 6; why.push("dễ cho thuê lại"); }
    if (u.has_pass && !f.pass) sc += 2;
    return { u, sc, why, miss };
  });
  // Lọc cứng theo điều kiện khách nói rõ (loại, phân khu, diện tích); thiếu căn mới nới dần, có ghi chú cho người xem.
  const exactType = u => !f.type ? (!f.types || f.types.includes(u.type)) : u.type === f.type;
  const typeOk = u => exactType(u) || (!!f.type && !!f.typeLoose && u.type === f.type + "+");
  const zoneIn = u => !f.zone || u.zone === f.zone;
  const areaIn = (u, r) => !f.area || Math.abs(u.area - f.area) <= Math.max(f.area * r, 2);
  const plo = f.pmin ?? (f.ptarget != null ? f.ptarget * .9 : null), phi = f.pmax ?? (f.ptarget != null ? f.ptarget * 1.08 : null);
  const priceIn = (u, r) => (plo == null || u.price >= plo * (1 - r)) && (phi == null || u.price <= phi * (1 + r));
  const aN = f.area ? `~${f.area}m²` : "", pN = plo != null || phi != null ? "tầm giá này" : "";
  // Anh dặn 2/12: gửi ĐÚNG căn đang tìm. Loại căn, phân khu, diện tích (±5%) luôn phải đúng; chỉ nới giá một chút và ghi rõ.
  const steps = [
    [x => exactType(x.u) && zoneIn(x.u) && areaIn(x.u, .05) && priceIn(x.u, .03), ""],
    [x => typeOk(x.u) && zoneIn(x.u) && areaIn(x.u, .05) && priceIn(x.u, .03), ""],
    [x => exactType(x.u) && zoneIn(x.u) && areaIn(x.u, .05) && priceIn(x.u, .06), pN ? `giá nhỉnh hơn ${pN} một chút` : ""],
    [x => typeOk(x.u) && zoneIn(x.u) && areaIn(x.u, .05) && priceIn(x.u, .06), pN ? `giá nhỉnh hơn ${pN} một chút` : ""]];
  let note = "", cand = [];
  for (const [ok, n] of steps) { const c = out.filter(ok); if (c.length) { cand = c; note = n; break; } }
  if (f.area) cand.forEach(x => { x.sc -= Math.abs(x.u.area - f.area) * .8; });   // gần diện tích hơn thì lên trước
  cand.sort((a, b) => b.sc - a.sc || a.u.price - b.u.price);
  const top = cand.slice(0, max), best = top[0]?.sc || 0;
  // giữ 3–5 căn: bỏ căn kém xa căn đầu nếu đã có đủ 3
  const pick = top;   // đã lọc đúng nhu cầu nên giữ đủ tối đa 5 căn
  return { need: f, list: pick, summary: needText(f) + (note ? " · ⚠ " + note : ""), note };
}
function needText(f){
  const p = [];
  if (f.deal) p.push(f.deal === "thue" ? "thuê" : "mua");
  if (f.type) p.push(f.type); else if (f.types) p.push(f.types.join("/"));
  if (f.zone) p.push(zoneOf(f.zone).name);
  const u = f.unit === "tr" ? "tr" : " tỷ";
  if (f.pmin != null && f.pmax != null) p.push(`${f.pmin}–${f.pmax}${u}`); else if (f.pmax != null) p.push(`dưới ${f.pmax}${u}`); else if (f.pmin != null) p.push(`trên ${f.pmin}${u}`); else if (f.ptarget != null) p.push(`khoảng ${f.ptarget}${u}`);
  if (f.area) p.push(`~${f.area}m²`); if (f.dir) p.push("BC " + f.dir); if (f.view) p.push("view " + f.view);
  if (f.pass) p.push("có pass"); if (f.furn) p.push(FURN[f.furn]); if (f.high) p.push("tầng cao"); if (f.low) p.push("tầng thấp");
  if (f.invest) p.push("đầu tư"); if (f.cheap) p.push("ưu tiên giá tốt");
  return p.join(" · ");
}

/* Tự tải lại khi web có bản mới (điện thoại hay giữ trang cũ vài chục phút) */
/* 13/12 (anh dặn): form khai thác căn theo mẫu của anh, dùng chung cho Khách/Chủ gửi căn và tài khoản nhập hàng.
   Phần này lưu vào ghi chú nội bộ (chỉ Admin + người nhập thấy), mỗi dòng "Nhãn: giá trị". */
export const FEE_DEFAULT = { ban: "2%", thue: "HĐ 1 năm phí 1 tháng, trên 1 năm phí 1.5 tháng" };
export const KHAI = {
  ban: [
    ["phaply", "Pháp lý", ["Đã có sổ hồng", "HĐMB, chờ ra sổ", "Giá bao thuế phí", "Bao ra sổ"]],
    ["vay", "Vay", ["Không vay", "Đang vay ngân hàng", "Còn dư nợ"]],
    ["hientrang", "Hiện trạng", ["Nhà trống", "Đang cho thuê", "Chủ đang ở"]],
    ["phi", "Phí", ["2%"]],
  ],
  thue: [
    ["nguon", "Nguồn hàng", ["Chủ nhà", "Sales", "Nhóm hàng"]],
    ["pass", "PASS thẻ", ["Có pass thẻ", "Không có pass"]],
    ["coc", "Cọc", ["1 tháng", "2 tháng"]],
    ["ghichu", "Ghi chú", ["Dọn vào ngay", "Nuôi thú cưng được", "Ở tối đa 2 người"]],
    ["phi", "Phí", [FEE_DEFAULT.thue, "HĐ 6 tháng phí 50%"]],
  ],
};
const KHAI_LBL = Object.fromEntries([...KHAI.ban, ...KHAI.thue].map(([k, l]) => [deaccent(l), k]));   // 13/12 16h40 anh bỏ Xem nhà / bao thuế phí / bao sổ ở mẫu bán (dòng cũ vẫn giữ ở ghi chú)
export function khaiText(deal, vals) {
  const out = [];
  for (const [k, l] of KHAI[deal] || []) { const v = String(vals[k] ?? "").trim(); if (v) out.push(`${l}: ${v}`); }
  const fee = String(vals.phi ?? "").trim();
  if (fee && deaccent(fee).replace(/\s/g, "") !== deaccent(FEE_DEFAULT[deal] || "").replace(/\s/g, "")) out.unshift("⚠ Phí khác mặc định, Admin quyết");
  return out.join("\n");
}
// Phần khai thác công khai (mọi người xem, anh dặn 13/12 16h): không có Phí. Phí riêng ở ghi chú nội bộ.
// 13/12 16h40 anh chốt: Phí nằm chung phần khai thác (Admin/Sales/CTV/nhân viên xem), Khách/Chủ + trang công khai không thấy (SQL 65 lọc).
export const khaiPub = (deal, vals) => khaiText(deal, vals).split("\n").filter(x => !/^⚠/.test(x)).join("\n");
export const khaiFee = (deal, phi) => khaiText(deal, { phi }).split("\n").filter(x => /^⚠/.test(x)).join("\n");
export const detailsText = u => String(u?.details || "").split("\n").map(x => x.trim()).filter(x => x && !/^(phí|phi)\s*:/i.test(x) && !/^SĐT/i.test(x)).map(x => "📋 " + x).join("\n");
export const detailsHtml = (u, e = esc, fee = false) => { const L = String(u?.details || "").split("\n").map(x => x.trim()).filter(x => x && (fee || !/^(phí|phi)\s*:/i.test(x)) && !/^SĐT/i.test(x));
  return L.length ? `<div class="udet">${L.map(x => { const i = x.indexOf(":"); return i > 0 ? `<span><b>${e(x.slice(0, i))}:</b> ${e(x.slice(i + 1).trim())}</span>` : `<span>${e(x)}</span>`; }).join("")}</div>` : ""; };
export function khaiParse(note, deal, skip = []) {
  const vals = {}, rest = [], ok = (KHAI[deal] || []).map(x => x[0]).filter(k => !skip.includes(k));
  for (const line of String(note || "").split("\n")) {
    const m = line.match(/^([^:]{2,30}):\s*(.*)$/); const k = m && KHAI_LBL[deaccent(m[1].trim())] && ok.includes(KHAI_LBL[deaccent(m[1].trim())]) ? KHAI_LBL[deaccent(m[1].trim())] : null;
    if (k) vals[k] = m[2].trim(); else if (!/^⚠ Phí khác mặc định/.test(line) && line.trim()) rest.push(line);
  }
  return { vals, rest: rest.join("\n") };
}
export function khaiFields(deal, vals = {}, skip = [], e = esc) {
  return (KHAI[deal] || []).filter(([k]) => !skip.includes(k)).map(([k, l, sug]) =>
    `<label class="f khf${k === "phi" ? " wide" : ""}">${e(l)}<input name="kh_${k}" data-kh="${k}" list="khl_${deal}_${k}" autocomplete="off" value="${e(vals[k] ?? (k === "phi" ? "" : ""))}" placeholder="${e(k === "phi" ? FEE_DEFAULT[deal] : "Tự ghi")}"><datalist id="khl_${deal}_${k}">${sug.map(x => `<option value="${e(x)}">`).join("")}</datalist></label>`).join("");
}
export const normType = t => { const a = deaccent(t).replace(/\s/g, ""); if (!a) return "";
  if (/studio|^st$/.test(a)) return "Studio"; const m = a.match(/^(\d)(pn|phongngu|n)?(\+|plus|\+1)?$/); if (m) { const n = m[1] + "PN" + (m[3] ? "+" : ""); return TYPES.some(x => x.n === n) ? n : n; }
  const hit = TYPES.find(x => deaccent(x.n) === a); return hit ? hit.n : String(t).trim(); };
export const normDir = d => { const a = deaccent(d).replace(/[\s.-]/g, ""); if (!a) return "";
  const M = { dn:"Đông Nam", dongnam:"Đông Nam", db:"Đông Bắc", dongbac:"Đông Bắc", tn:"Tây Nam", taynam:"Tây Nam", tb:"Tây Bắc", taybac:"Tây Bắc", d:"Đông", dong:"Đông", t:"Tây", tay:"Tây", n:"Nam", nam:"Nam", b:"Bắc", bac:"Bắc" };
  return M[a] || String(d).trim(); };
export const APP_VER = "20270104r";
if (typeof location !== "undefined" && location.protocol.startsWith("http")) {
  const chk = () => fetch("version.json?t=" + Date.now(), { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(v => {
    if (!v || !v.ver || v.ver <= APP_VER) return;
    try { if (window.__q9Busy && window.__q9Busy()) return; } catch {}   // đang nhập tin Zalo thì chờ xong mới tải lại
    // 28/12 anh: đang xem mà trang tự tải lại là mất chỗ → tab đang hiện chỉ báo 1 dòng, anh bấm mới cập nhật; tab chạy nền vẫn tự lên bản mới
    if (document.visibilityState === "visible" && !first) { if (!document.getElementById("q9NewVer")) { const d = document.createElement("button"); d.id = "q9NewVer"; d.type = "button";
        d.textContent = "🔄 Có bản web mới, bấm để cập nhật"; d.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:14px;z-index:9999;border:0;border-radius:20px;padding:9px 16px;background:#132a4f;color:#fff;font:600 14px system-ui;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer";
        d.onclick = () => location.reload(); document.body.appendChild(d); } return; }
    try { if (sessionStorage.getItem("q9Reload") === v.ver) return; sessionStorage.setItem("q9Reload", v.ver); } catch {}
    location.reload();
  }).catch(() => {});
  let first = true; setTimeout(() => chk().finally(() => { first = false; }), 1500);
  setInterval(() => { if (document.visibilityState === "hidden") chk(); }, 10 * 60e3);   // tab ghim (nhận tin Zalo) chạy nền: tự lên bản mới
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") chk(); });
}

/* 🤖 Ô hỏi AI (anh dặn 14/12): gửi câu hỏi + giỏ hàng người hỏi đang thấy (đã ẩn theo quyền) lên Edge Function ai-hoi.
   Chưa có khoá AI (NO_KEY) hoặc lỗi mạng thì trả null để web dùng ✨ Gợi ý chạy sẵn. */
let AI_OFF = false; const AI_HIST = [];
export const aiReady = () => !AI_OFF;
export async function askAI(sb, q, units, { codeOf = u => u.code, who = "", extra = null, image = null } = {}) {
  // Admin dạy trợ lý: "nhớ: ..." → lưu vào Bộ nhớ (bảng ai_memory), không cần hỏi AI
  const teach = String(q || "").match(/^\s*nh[ớơo]\s*[:：]\s*([\s\S]{2,2000})$/i);
  if (teach && sb?.rpc) {
    // 25/12 trợ lý tổng: Admin dạy → "[Trợ lý của anh]" để cả Zalo, FB, Web (1 bộ não) cùng đọc
    const { error } = await sb.rpc("ai_mem_add", { p_body: (who === "Admin" ? "[Trợ lý của anh] " : "") + teach[1].trim(), p_kind: "luat", p_scope: "noibo" });
    return { answer: error ? "Chỉ Admin dạy trợ lý được. " + (error.message || "") : "🧠 Em đã nhớ: " + teach[1].trim() + (who === "Admin" ? "\nCả Zalo, FB, Web đều làm theo từ bây giờ." : "") + "\n(Xem/sửa ở ☰ Bộ nhớ trợ lý)", list: [], by: "mem" };
  }
  // 26/12 10h15 anh hỏi "Gh22804" mà trợ lý trả lời căn GH1.15.05 đổi tên thành GH2.28.04 ("hỏi 1 đường trả lời 1 nẻo"):
  // câu hỏi là MÃ CĂN → tra thẳng giỏ, KHÔNG đưa AI (AI hay bịa mã/tầng). Không có thì nói rõ không có + căn gần giống.
  { const m = String(q || "").match(/(?:^|[^a-z0-9])([a-z]{1,3})\s*\.?\s*(\d(?:[\d.\s-]{2,12})\d)(?![\d])/i);
    if (m && !/^mt$/i.test(m[1]) && m[2].replace(/\D/g, "").length >= 4 && String(q).replace(m[0], "").replace(/[^\p{L}\d]/gu, "").length <= 12) {
      const cp = x => String(x || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), key = cp(m[1] + m[2]), L = cp(m[1]), D = m[2].replace(/\D/g, "");
      const hit = units.filter(u => cp(codeOf(u)) === key || cp(u.code) === key);
      if (hit.length) return { answer: `Có ${hit.length > 1 ? hit.length + " căn" : "căn"} ${codeOf(hit[0]) || key} trong giỏ:`, list: hit };
      const near = units.filter(u => { const c = cp(u.code); return c.startsWith(L) && /\d/.test(c) && (c.endsWith(D.slice(-4)) || c.slice(L.length).startsWith(D.slice(0, -2))); }).slice(0, 5);
      return { answer: `Không có căn ${m[1].toUpperCase()}${m[2]} trong giỏ hàng.` + (near.length ? " Căn gần giống mã:" : " Anh gửi em thông tin căn này để em nhập nhé."), list: near };
    } }
  if (AI_OFF || !sb?.functions) return null;
  const rows = units.filter(u => !u.pending).map(u => ({ id: u.id, ma: codeOf(u), mt: refOf(u), deal: u.deal === "thue" ? "thuê" : "bán",
    loai: u.type, dt: u.area, gia: u.price, khu: zoneOf(u.zone)?.name || u.zone || "", toa: u.tower || "", tang: u.floor ?? "", huong: u.dir || "", view: u.view || "",
    noithat: u.furnish || "", pass: u.has_pass ? "có pass" : "", tt: u.status || "ok", giatot: u.hot ? "★" : "",
    khai: String(u.details || "").replace(/^(SĐT|Tên Zalo)[^\n]*$/gim, "").replace(/\n+/g, "; ").trim(), ...(extra ? extra(u) : {}) }));
  try {
    const { data, error } = await sb.functions.invoke("ai-hoi", { body: { q, units: rows, who, history: AI_HIST.slice(-4), image } });
    if (error || !data) { AI_OFF = true; return null; }
    if (data.error === "NO_KEY") { AI_OFF = true; return null; }
    if (data.error) return { error: data.error };
    AI_HIST.push({ q, a: data.answer }); if (AI_HIST.length > 8) AI_HIST.shift();
    return { answer: data.answer || "", list: (data.ids || []).map(id => units.find(u => String(u.id) === id)).filter(Boolean), by: data.by };
  } catch { return null; }
}
export const aiClear = () => { AI_HIST.length = 0; };
/* 💬 Nút Trợ lý nổi ở góc phải dưới (mọi trang): bấm là mở ô Trợ lý */
export function aiFab(onOpen) {
  if (typeof document === "undefined" || document.getElementById("aiFab")) return;
  document.head.insertAdjacentHTML("beforeend", `<style>#aiFab{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:9000;border:0;border-radius:28px;padding:12px 16px;font:700 15px/1 system-ui,sans-serif;background:#2f6fe0;color:#fff;box-shadow:0 6px 18px rgba(0,0,0,.35);cursor:pointer}#aiFab:hover{filter:brightness(1.1)}@media print{#aiFab{display:none}}</style>`);
  const b = document.createElement("button"); b.id = "aiFab"; b.type = "button"; b.textContent = "💬 Trợ lý"; b.title = "Hỏi trợ lý: tìm căn, cách dùng web, hoa hồng…";
  b.addEventListener("click", onOpen); document.body.appendChild(b);
}

/* 📷 Ảnh chụp bài đăng → thu nhỏ (cạnh dài 1280px, JPEG) để gửi AI đọc */
export function imageForAI(file) {
  return new Promise((ok, no) => { const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      ok({ mime: "image/jpeg", data: c.toDataURL("image/jpeg", .82).split(",")[1] }); };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error("Không đọc được ảnh")); }; img.src = url; });
}
