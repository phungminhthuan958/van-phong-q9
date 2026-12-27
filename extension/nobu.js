// 2.0.61: chặn hộp "Rời khỏi trang web?" của trình duyệt trên Facebook (trợ lý chuyển trang tự động bị kẹt khi FB còn ô bình luận dở)
window.addEventListener("beforeunload", e => { e.stopImmediatePropagation(); }, true);
