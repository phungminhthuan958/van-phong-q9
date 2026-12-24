// Chân trang pháp lý dùng chung (17/12/2026 anh giao). Điền đủ khi anh gửi: tên đứng web, MST, địa chỉ; có số đăng ký Bộ Công Thương thì gắn logo.
const INFO = {
  ten: "Chủ sở hữu website: Phùng Minh Thuận (Minh Thuận Group · môi giới căn hộ độc lập)",
  mst: "075096022867",
  diachi: "339A, Tổ 4, KP1, Tân Hạnh, TP. Biên Hòa, Đồng Nai",
  email: "phungminhthuan958@gmail.com",
  phone: "0933114527",
  bct: "https://online.gov.vn/nen-tang/900d279a-5ef7-4bf1-b642-472c6d3ae47c"           // link xác nhận Bộ Công Thương (online.gov.vn) khi có, sẽ hiện logo
};
const f = document.createElement("footer");
f.className = "legal-foot";
f.style.cssText = "max-width:980px;margin:32px auto 0;padding:16px;border-top:1px solid var(--line,#e6e6e9);font-size:12.5px;line-height:1.6;color:var(--muted,#6b6b76);text-align:center";
const it = [INFO.ten, INFO.mst && "MST: " + INFO.mst, INFO.diachi && "Địa chỉ: " + INFO.diachi,
  INFO.email && `Email: <a href="mailto:${INFO.email}" style="color:inherit">${INFO.email}</a>`,
  `Gọi/Zalo <a href="tel:${INFO.phone}" style="color:inherit">${INFO.phone.replace(/(\d{4})(\d{3})(\d{3})/, "$1 $2 $3")}</a>`,
  `<a href="chinh-sach.html" style="color:inherit">Chính sách</a>`].filter(Boolean);
f.innerHTML = it.join(" · ") + `<div style="margin-top:4px">Web không phải trang chính thức của chủ đầu tư Vinhomes.</div>` +
  (INFO.bct ? `<a href="${INFO.bct}" target="_blank" rel="noopener"><img src="bct.png" alt="Đã đăng ký Bộ Công Thương" style="height:44px;margin-top:8px;background:#fff;border-radius:6px"></a>` : "");
document.body.appendChild(f);
