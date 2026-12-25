/* 🧭 TRUNG TÂM ĐIỀU HÀNH (25/12/2026, anh: "rõ ràng từng mục web zalo fb và có hệ thống quản lý kết nối liên kết với nhau…
   a là người trực tiếp hướng dẫn cũng như hướng dẫn nhân viên a, rồi zalo hay web fb mới về chỉ lại cho từng nhiệm vụ từng vị trí").
   1 trang: sơ đồ 3 phòng FB / Web / Zalo → từng vị trí (nhiệm vụ, lời anh dạy, hôm nay làm gì, lỗi), Việc chờ anh, chuyền việc, dạy việc 1 chỗ.
   Số liệu dùng chung bao-cao.js (fetchAll/compute) và cho-anh.js → mọi trang cùng 1 số. */
import { sb } from "./supa.js?v=20261225t";
import { choAnh } from "./cho-anh.js?v=20261225t";
import { fetchAll, compute, period } from "./bao-cao.js?v=20261225t";

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const VN = d => d ? new Date(d).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }) : "";
const len = a => Array.isArray(a) ? a.length : null;
const num = a => a == null ? '<span class="na">chưa có số</span>' : `<b>${len(a) ?? a}</b>`;

// Nhiệm vụ từng vị trí: viết theo đúng lời anh đã dạy (bộ nhớ dự án). Sửa ở đây khi anh đổi cách làm.
export const PHONG = [
  { id: "fb", name: "Facebook", icon: "📘", vt: [
    { id: "fb.dang", name: "Đăng căn", go: "zfb", task: "Mỗi giờ FB đăng 1 căn thuê + 1 căn bán Giá tốt vào nhóm chính + 5–9 nhóm (có 3 nhóm tương tác mạnh), phủ đủ nhóm rồi mới ưu tiên nhóm tốt. Bài ngắn gọn đủ ý, BẮT BUỘC có ảnh, KHÔNG ghi mã căn/tòa, chỉ phân khu, loại, DT, view, tầng, giá, 0933114527. Tối đa 18 lần/giờ, cách 2–4 phút.",
      today: S => [["Đã đăng", S.fboOk], ["Lỗi", S.fboErr]], err: S => S.fboErr },
    { id: "fb.dao", name: "Dạo nhóm tìm khách", go: "zfb", task: "Lướt như người thật, ưu tiên nhóm tương tác mạnh và bài mới 2 giờ. Đọc cả bình luận ở bài nhiều bình luận. Phân loại bài: khách tìm, chủ đăng, sales tìm/đăng. Mục tiêu mỗi giờ ≥10 bài tiếp cận + ≥2 SĐT/Zalo. Không tự tham gia nhóm mới.",
      today: S => [["Bài đã đọc", S.fbp], ["Khách tìm", S.fbKhach], ["Chủ đăng", S.fbChu], ["Có SĐT", S.fbPhone]], err: S => S.fbErr },
    { id: "fb.bl", name: "Bình luận", go: "zfb", task: "Khách tìm → bình luận TẤT CẢ căn đúng yêu cầu (ưu tiên Giá tốt, chênh ≤15% vẫn gửi và nói rõ). Sales tìm → chỉ bình luận căn đúng yêu cầu. Chủ đăng → bình luận có tệp khách. Ngắn gọn, không link, không mã căn.",
      today: S => [["Đã bình luận", S.fbCmt]], err: S => S.fbErr },
    { id: "fb.ms", name: "Messenger", go: "zfb", task: "Sau khi bình luận bài khách/chủ thì nhắn riêng Messenger (anh cho tự gửi từ 25/12): mở 'Anh ơi/Chị ơi', không 'Chào', xin Zalo/SĐT để chuyển phòng Zalo chăm. KHÔNG nhắn riêng sales.",
      today: S => [["Đã nhắn", S.fbIb]], err: S => S.fbp && S.fbp.filter(p => /^Nhắn riêng lỗi/.test(p.note || "")) } ] },
  { id: "web", name: "Web", icon: "🌐", vt: [
    { id: "web.gio", name: "Giỏ hàng", go: "cart", task: "Chỉ để hàng tốt, còn hàng. Xếp A→B→C→D. Căn hết/bán/cho thuê gỡ ngay. Nhập đúng căn, đúng VAY và GIÁ. Nguồn căn không chắc thì để trống, không lấy bừa. Không đăng ảnh sổ, giấy tờ, ảnh có SĐT.",
      today: S => [["Còn hàng", S.uOk], ["Căn mới", S.uNew], ["Đã hết", S.uDone], ["Thiếu ảnh", S.uNoPh], ["Tới hạn hỏi lại", S.uStale]], err: S => null },
    { id: "web.so", name: "Sổ khách & chủ nhà", go: "leads", task: "Mọi khách/chủ từ Zalo, FB, web về 1 sổ, có lịch sử trò chuyện. Không lưu SĐT sales. Chủ nhà chỉ lưu khi họ nhắn lại. Hẹn xem, giá, cọc, phí → Việc chờ anh.",
      today: S => [["Khách/chủ mới có SĐT", S.newPhone], ["Khách", S.newKhach], ["Chủ", S.newChu]], err: S => null },
    { id: "web.tv", name: "Tư vấn trang chủ", go: "aimem", task: "Ô 'Cần tư vấn' ở trang chủ trả lời như anh Thuận: hỏi rõ nhu cầu, so sánh khu, gợi ý căn Giá tốt, xin SĐT tự nhiên. Khách chỉ thấy phân khu, KHÔNG thấy tòa/mã căn. Không nhận là Vinhomes chính thức.",
      today: S => [["Khách để SĐT trên web", S.webLead]], err: S => null },
    { id: "web.ghep", name: "Ghép căn với khách", go: "anh", task: "Căn mới về hợp khách nào trong sổ (đúng thuê/mua, loại, khu, giá) thì gửi NGAY kèm lý do vì sao hợp. Khách chưa rõ thuê hay mua thì chưa gửi. Khách chỉ có FB thì để nút 📤 Gửi khách cho anh.",
      today: S => [["Đã ghép + gửi", S.fit]], err: S => null } ] },
  { id: "zalo", name: "Zalo", icon: "💬", vt: [
    { id: "zalo.nhap", name: "Nhập hàng từ nhóm", go: "zin", task: "Đọc 24/24 3 nhóm An Tín Gia: nhập ĐỦ căn mới, cập nhật ngay căn hết/bán/cho thuê và đổi giá. Đúng căn, đúng VAY, đúng GIÁ. Tin sales/chủ chào căn trong tin riêng cũng là nguồn hàng.",
      today: S => [["Bài nhóm đã đọc", S.zin], ["Căn mới", S.zNew], ["Đổi giá", S.zGia], ["Báo hết", S.zHet]], err: S => null },
    { id: "zalo.truc", name: "Trực tin", go: "zchat", task: "Tin riêng về căn hộ: trả lời như anh, ngắn, tự nhiên, xưng hô theo người nhắn. Người lạ thì soạn sẵn chờ anh bấm Gửi. Hẹn xem, giá, cọc, phí → 🔔 để anh. Tin chào căn → nguồn hàng, không gửi căn của mình. Nhóm Zalo không tự trả lời.",
      today: S => [["Hội thoại có tin tới", S.zIn], ["Tự trả lời", S.zBotConv]], err: S => null },
    { id: "zalo.cham", name: "Chăm khách", go: "zout", task: "Đọc lịch sử thật trước khi nhắn. Khách đã tìm được/không cần thì thôi và ghi sổ. Chưa trả lời 2 tin thì dừng. Đúng thuê/mua, đúng xưng hô, trả lời đúng câu họ hỏi trước. 8h–20h, cách 3–6 phút.",
      today: S => [["Đã gửi", S.zout && S.zout.filter(o => o.kind === "cham" && o.status === "sent")], ["Lỗi", S.zout && S.zout.filter(o => o.kind === "cham" && o.status === "fail")], ["Bỏ qua", S.zout && S.zout.filter(o => o.kind === "cham" && o.status === "skip")]],
      err: S => S.zout && S.zout.filter(o => o.kind === "cham" && o.status === "fail") },
    { id: "zalo.hoi", name: "Hỏi lại & khai thác chủ", go: "zout", task: "Hỏi lại chỉ căn tới hạn (Giá tốt thuê 5/bán 10 ngày; thị trường 10/20; cao 15/30), hỏi như người thật về chi tiết khách cần để chốt, không hỏi 'còn k'. Khai thác chủ: ghi đủ mã căn, hỏi có cho thuê hay bán không, xin thông tin chào khách.",
      today: S => [["Hỏi lại đã gửi", S.zout && S.zout.filter(o => o.kind === "hoi_lai" && o.status === "sent")], ["Khai thác đã gửi", S.zout && S.zout.filter(o => o.kind === "khai_thac" && o.status === "sent")], ["Lỗi", S.zout && S.zout.filter(o => ["hoi_lai", "khai_thac"].includes(o.kind) && o.status === "fail")]],
      err: S => S.zout && S.zout.filter(o => ["hoi_lai", "khai_thac"].includes(o.kind) && o.status === "fail") } ] } ];
const ALLVT = PHONG.flatMap(p => p.vt.map(v => ({ ...v, phong: p })));
const tagOf = id => id === "all" ? "[Trợ lý của anh]" : PHONG.find(p => p.id === id) ? `[Phòng ${PHONG.find(p => p.id === id).name}]` : `[Vị trí ${ALLVT.find(v => v.id === id)?.phong.name} – ${ALLVT.find(v => v.id === id)?.name}]`;
const scopeOf = id => id === "web.tv" ? "all" : "admin";   // tư vấn trang chủ đọc bộ nhớ "Mọi người"

let STATE = { open: "", S: null, W: null, MEM: [] };
export async function loadCenter(box, { go, toast } = {}) {
  if (!box) return;
  if (!box.innerHTML) box.innerHTML = '<div class="muted">Đang tải…</div>';
  const P = period("hom_nay");
  const [D, W, MEM, FIT] = await Promise.all([fetchAll(P.from, P.to), choAnh().catch(() => null),
    sb.from("ai_memory").select("id,body,scope,created_at").eq("kind", "luat").eq("active", true).or("body.like.[Trợ lý của anh]%,body.like.[Phòng %,body.like.[Vị trí %").order("id", { ascending: false }).limit(200).then(r => r.data || []),
    sb.from("assist_log").select("id,body,at").eq("kind", "fit").gte("at", P.from.toISOString()).limit(200).then(r => r.error ? null : r.data || [])]);
  const S = compute(D, P.from, P.to); S.fit = FIT;
  STATE = { ...STATE, S, W, MEM };
  const memFor = id => MEM.filter(m => m.body.startsWith(tagOf(id)));
  const errN = v => { const e = v.err(S); return Array.isArray(e) ? e.length : 0; };
  const vtCard = v => `<button type="button" class="hvt${STATE.open === v.id ? " on" : ""}" data-vt="${v.id}"><span class="hvn">${esc(v.name)}</span><span class="hvs">${v.today(S).slice(0, 2).map(([l, a]) => `${esc(l)} ${len(a) ?? "–"}`).join(" · ")}${errN(v) ? ` · <b class="e">${errN(v)} lỗi</b>` : ""}</span></button>`;
  // chuyền việc hôm nay: FB tìm khách → vào sổ → ghép căn → Zalo chăm → hẹn xem
  const fbLeads = D.leads && D.leads.filter(l => /facebook/i.test(l.dept || "") && new Date(l.created_at) >= P.from);
  const chain = [["📘 FB tìm khách/chủ", S.fbKhach && S.fbChu ? [...S.fbKhach, ...S.fbChu] : null], ["📇 Vào sổ khách", fbLeads], ["🧩 Web ghép căn", S.fit], ["💬 Zalo chăm", S.zout && S.zout.filter(o => o.kind === "cham" && o.status === "sent")], ["📅 Hẹn xem → anh", W && W.filter(x => x.k === "hen")]];
  const open = ALLVT.find(v => v.id === STATE.open);
  box.innerHTML = `
  <style>
    .hc{display:grid;gap:12px}.hrow{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
    .hp{border:1px solid #e3e8f0;border-radius:12px;background:#fff;padding:10px}.hp h4{margin:0 0 8px;font-size:15px;color:#132a4f;display:flex;gap:6px;align-items:center}
    .hvt{all:unset;box-sizing:border-box;display:block;width:100%;cursor:pointer;border:1px solid #eef1f5;border-radius:8px;padding:7px 9px;margin-top:6px;background:#fbfcfe}
    .hvt:hover,.hvt.on{border-color:#e8692c;background:#fff7f2}.hvn{display:block;font-weight:600;font-size:13.5px;color:#132a4f}.hvs{display:block;font-size:12px;color:#5b6575;margin-top:2px}
    .e{color:#b42318}.na{color:#98a1b0;font-weight:500}.hch{display:flex;gap:6px;align-items:stretch;flex-wrap:wrap}.hch>div{flex:1;min-width:110px;border:1px solid #e3e8f0;border-radius:8px;padding:6px 8px;background:#fff;font-size:12.5px}
    .hch b{font-size:18px;color:#132a4f;display:block}.harr{flex:0 0 auto!important;min-width:0!important;border:0!important;background:none!important;align-self:center;color:#98a1b0}
    .hdet{border:2px solid #e8692c;border-radius:12px;padding:10px 12px;background:#fff}.hdet h4{margin:0 0 6px}.hdet .t{font-size:13.5px;line-height:1.5}.hdet ul{margin:4px 0;padding-left:18px;font-size:13px}
    .hw{display:grid;gap:5px;font-size:13.5px}.hw div{border-top:1px solid #eef1f5;padding-top:5px}
    .hteach textarea{width:100%;box-sizing:border-box;font:inherit;padding:8px;border:1px solid #d5dce6;border-radius:8px}
    @media(max-width:760px){.hrow{grid-template-columns:1fr}.harr{display:none}.hch>div{min-width:44%}}
  </style>
  <div class="hc">
    <div class="hp"><h4>📅 Việc chờ anh <span class="muted" style="font-weight:500">(${W ? W.length : "chưa có số"})</span><button class="btn sm" type="button" data-go="ops" style="margin-left:auto">📈 Báo cáo vận hành</button></h4>
      ${W == null ? '<div class="na">chưa có số</div>' : W.length ? `<div class="hw">${W.slice(0, 12).map(x => `<div>${x.icon} ${x.name ? `<b>${esc(x.name)}</b>: ` : ""}${esc(String(x.text).slice(0, 180))} <button class="btn sm" type="button" data-go="${x.go}">Mở</button></div>`).join("")}${W.length > 12 ? `<div class="muted">… còn ${W.length - 12} việc, xem ở Hôm nay</div>` : ""}</div>` : '<div class="muted">Không có việc nào cần anh 👍</div>'}</div>
    <div class="hp"><h4>🔗 Chuyền việc hôm nay</h4><div class="hch">${chain.map(([l, a], i) => `${i ? '<div class="harr">➜</div>' : ""}<div>${l}<b>${len(a) ?? '<span class="na" style="font-size:12px">chưa có số</span>'}</b></div>`).join("")}</div></div>
    <div class="hrow">${PHONG.map(p => `<div class="hp"><h4>${p.icon} Phòng ${p.name}</h4>${p.vt.map(vtCard).join("")}</div>`).join("")}</div>
    ${open ? `<div class="hdet" id="hDet"><h4>${open.phong.icon} ${esc(open.phong.name)} › ${esc(open.name)} <button class="btn sm" type="button" data-go="${open.go}" style="margin-left:8px">Mở mục làm việc</button></h4>
      <div class="t"><b>Nhiệm vụ:</b> ${esc(open.task)}</div>
      <div class="t" style="margin-top:6px"><b>Hôm nay:</b> ${open.today(S).map(([l, a]) => `${esc(l)} ${num(a)}`).join(" · ")}</div>
      <div class="t" style="margin-top:6px"><b>Lỗi hôm nay:</b> ${(() => { const e = open.err(S); if (e == null) return '<span class="muted">không có lỗi được ghi</span>'; if (!e.length) return "không có 👍"; return `<ul>${e.slice(0, 8).map(x => `<li>${esc(x.name || x.grp || x.author || x.phone || "")}: ${esc(String(x.err || x.note || "").slice(0, 120))}</li>`).join("")}</ul>`; })()}</div>
      <div class="t" style="margin-top:6px"><b>Lời anh dạy cho vị trí này${memFor(open.id).length + memFor(open.phong.id).length + memFor("all").length ? "" : ": chưa có"}</b>
        <ul>${[...memFor(open.id), ...memFor(open.phong.id), ...memFor("all").slice(0, 5)].map(m => `<li>${esc(m.body)} <span class="muted">· ${VN(m.created_at)}</span> <button class="btn sm ghost" type="button" data-mdel="${m.id}">Bỏ</button></li>`).join("")}</ul></div></div>` : '<div class="muted" style="font-size:13px">Bấm vào 1 vị trí để xem nhiệm vụ, lời anh dạy, hôm nay làm gì và lỗi.</div>'}
    <div class="hp hteach"><h4>🧑‍🏫 Dạy việc</h4>
      <div class="muted" style="font-size:12.5px;margin-bottom:6px">Anh gõ cách anh muốn làm, chọn dạy cho cả hệ thống, 1 phòng hay 1 vị trí. Trợ lý đọc lại cho anh xác nhận rồi mới lưu. Nhân viên mở vị trí đó là thấy lời anh dạy.</div>
      <select id="hScope" style="width:100%;margin-bottom:6px;padding:6px;border:1px solid #d5dce6;border-radius:8px;font:inherit">
        <option value="all">Cả hệ thống</option>${PHONG.map(p => `<option value="${p.id}">Phòng ${p.name}</option>${p.vt.map(v => `<option value="${v.id}"${STATE.open === v.id ? " selected" : ""}>  ${p.name} › ${v.name}</option>`).join("")}`).join("")}</select>
      <textarea id="hTeach" rows="3" placeholder="Ví dụ: Khách hỏi thuê dưới 7tr thì gửi studio Rainbow"></textarea>
      <div style="display:flex;gap:8px;margin-top:6px"><button class="btn primary sm" type="button" data-teach>Trợ lý đọc lại</button></div>
      <div id="hHieu" style="margin-top:8px"></div></div>
  </div>`;
  box.onclick = async e => {
    const vt = e.target.closest("[data-vt]")?.dataset.vt; if (vt) { STATE.open = STATE.open === vt ? "" : vt; await loadCenter(box, { go, toast }); box.querySelector("#hDet")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
    const g = e.target.closest("[data-go]")?.dataset.go; if (g) return go?.(g);
    const md = e.target.closest("[data-mdel]")?.dataset.mdel;
    if (md) { if (!confirm("Bỏ lời dạy này?")) return; await sb.from("ai_memory").delete().eq("id", md); toast?.("Đã bỏ lời dạy"); return loadCenter(box, { go, toast }); }
    if (e.target.closest("[data-teach]")) {
      const t = box.querySelector("#hTeach").value.trim(), sc = box.querySelector("#hScope").value; if (!t) return toast?.("Anh gõ lời dạy trước");
      const out = box.querySelector("#hHieu"); out.innerHTML = '<span class="muted">Trợ lý đang đọc lại…</span>';
      const { data } = await sb.functions.invoke("ai-hoi", { body: { mode: "hieu", scope: tagOf(sc), text: t } }).catch(() => ({}));
      out.innerHTML = `<div style="border:1px solid #d5dce6;border-radius:8px;padding:8px;background:#fbfcfe;font-size:13.5px"><b>Em hiểu là:</b> ${esc(data?.hieu || "(trợ lý chưa đọc lại được, anh vẫn có thể lưu)")}${data?.hoi ? `<div style="margin-top:4px"><b>Em hỏi lại:</b> ${esc(data.hoi)}</div>` : ""}
        <div style="display:flex;gap:8px;margin-top:6px"><button class="btn primary sm" type="button" data-tsave>Đúng rồi, lưu</button><button class="btn sm" type="button" data-tfix>Để anh sửa lại</button></div></div>`;
      out.dataset.t = t; out.dataset.sc = sc; return; }
    if (e.target.closest("[data-tfix]")) { box.querySelector("#hHieu").innerHTML = ""; box.querySelector("#hTeach").focus(); return; }
    if (e.target.closest("[data-tsave]")) {
      const out = box.querySelector("#hHieu"), t = out.dataset.t, sc = out.dataset.sc;
      const { error } = await sb.rpc("ai_mem_add", { p_body: tagOf(sc) + " " + t.slice(0, 1000), p_kind: "luat", p_scope: scopeOf(sc) });
      if (error) return toast?.("Chưa lưu được: " + error.message);
      await sb.from("assist_log").insert({ kind: "lam", body: "Nhận lời dạy mới " + tagOf(sc) + ": " + t.slice(0, 300) }).then(() => {}, () => {});
      toast?.("Đã lưu lời dạy cho " + tagOf(sc).replace(/[[\]]/g, "")); return loadCenter(box, { go, toast }); }
  };
}
