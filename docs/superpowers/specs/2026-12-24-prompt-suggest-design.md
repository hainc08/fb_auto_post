# Spec — AI gợi ý prompt cho lĩnh vực

- Ngày: 2026-12-24
- Trạng thái: **đã duyệt** (2026-12-24)

## 1. Mục tiêu

Thành viên trả lời vài câu ngắn, app soạn trọn bộ prompt cho lĩnh vực, cho xem bài viết thử, rồi mới áp dụng.

**Thành công khi:**
1. Người chưa biết viết prompt có được một bộ dùng được, không phải tự gõ prompt.
2. Bấm "Áp dụng" xong, bài mới, lịch đang chạy và trang tạo bài đều dùng bộ mới.
3. Không ưng thì bấm "Hoàn tác" là về đúng bộ cũ.
4. AI không tự thêm kiến thức chuyên môn vào prompt.

**Ngoài phạm vi:** tự học từ bài đã đăng, nhiều phiên bản prompt, chia sẻ prompt giữa các thành viên, soạn hướng dẫn riêng cho Reel và trả lời bình luận, viết lại các bài đã có.

## 2. Bài học từ lần chỉnh prompt thật

Thử 14 lượt với `gemini-3.5-flash-lite` trên một lĩnh vực nông nghiệp:

| Quan sát | Quyết định |
|---|---|
| Model nhỏ chép nguyên câu ví dụ nằm trong phần luật | Khung luật do app giữ cố định, không có câu ví dụ để chép |
| Có bố cục đánh số và bài mẫu: 9/9 bài đúng bố cục. Trước đó: 2/5 | Bộ gợi ý luôn có bố cục; có bài mẫu khi đủ dữ liệu |
| Chủ đề có kiến thức thì viết đúng, chủ đề thiếu thì vẫn bịa dù đã cấm | Có ô kiến thức riêng, app chép nguyên văn; thiếu thì cảnh báo |
| Lịch và trang tạo bài trỏ thẳng vào một định dạng | Áp dụng là ghi đè định dạng mặc định, không tạo thêm |

## 3. Cách hoạt động

Nút **"AI gợi ý prompt"** nằm đầu màn Lĩnh vực, dùng được cho lĩnh vực mới và lĩnh vực đang có.

### Bước 1 — Trả lời

| Câu hỏi | Bắt buộc | Giới hạn |
|---|---|---|
| Fanpage làm gì, bán gì? | Có | 500 ký tự |
| Ai đọc? | Có | 300 |
| Xưng hô thế nào? (tự xưng, gọi người đọc) | Có | 2 ô, mỗi ô 40 |
| Kiểu bài chính: **Tư vấn – hướng dẫn**, **Kể chuyện**, **Giới thiệu sản phẩm** | Có | Chọn 1 |
| Điều không được nói | Không | 1.000 |
| Kiến thức đã kiểm chứng, mỗi dòng một ý | Không | 5.000 |
| Một bài bạn ưng ý | Không | 4.000 |

Ô **"Lĩnh vực cần chính xác (sức khoẻ, nông nghiệp, tài chính, pháp lý)"** bật sẵn. Khi bật, prompt có thêm luật: không chắc thì không nêu nguyên nhân, hướng dẫn người đọc hỏi người có chuyên môn.

Câu trả lời được lưu khi áp dụng, để lần sau chỉ cần bổ sung kiến thức rồi gợi ý lại.

### Bước 2 — Xem và thử

- Hiện bộ mới cạnh bộ đang dùng. Mọi ô đều sửa được.
- **"Còn thiếu"**: tối đa 5 câu hỏi về kiến thức AI thấy cần, ví dụ "Dấu hiệu phân biệt A và B là gì?". AI chỉ hỏi, không tự trả lời.
- Chưa có kiến thức nào: hiện "AI có thể viết sai chuyên môn. Hãy bổ sung kiến thức hoặc đọc kỹ từng bài trước khi đăng."
- **"Viết thử"**: nhập một ý tưởng, xem bài theo bộ mới. Có thể tích "So với bộ đang dùng".

Số lượt Gemini ghi ngay cạnh nút: gợi ý 1 lượt, viết thử 1 lượt, có so sánh 2 lượt. Không bước nào tạo bài hay đăng bài.

### Bước 3 — Áp dụng

- **Lĩnh vực đang có:** thay prompt viết bài, prompt tạo ảnh, hashtag mặc định và **định dạng mặc định**. Các định dạng khác giữ nguyên. Hộp xác nhận nêu tên định dạng sẽ bị thay và số lịch đang dùng nó.
- **Lĩnh vực mới:** tạo lĩnh vực kèm định dạng "Bài chung".
- Bài đã viết sẵn không đổi. App báo số bài chờ đăng còn theo prompt cũ.
- Sau đó màn Lĩnh vực hiện **"Hoàn tác về bộ trước (ngày giờ)"**.

## 4. Bộ prompt được ghép thế nào

AI chỉ viết phần riêng của lĩnh vực. App ghép phần đó vào khung cố định.

| Phần | Ai viết | Lưu ở |
|---|---|---|
| Vai trò, người đọc, giọng văn, từ ngữ của ngành | AI, từ câu trả lời | Prompt viết bài |
| Xưng hô, luật chính xác, luật sản phẩm | App, cố định | Prompt viết bài |
| Điều không được nói, kiến thức | **Nguyên văn của thành viên** | Prompt viết bài |
| Bố cục theo kiểu bài, hashtag cuối bài | App, cố định | **Định dạng** |
| Bài mẫu | Bài thành viên dán; nếu không có thì AI viết từ kiến thức đã nhập | Định dạng |
| Phong cách ảnh (tiếng Anh) | AI | Prompt tạo ảnh |
| 2 hashtag mặc định | AI | Hashtag mặc định |

- **Bố cục chỉ nằm ở Định dạng.** Prompt viết bài còn được dùng khi trả lời bình luận, viết kịch bản Reel và gợi ý ý tưởng; để bố cục ở đó sẽ làm sai các phần này và xung đột với định dạng khác.
- Không có bài dán và không có kiến thức: **không có bài mẫu**, vì AI sẽ phải bịa nội dung.
- Bài mẫu do AI viết phải đúng bố cục từng dòng; sai thì bỏ, vì model bắt chước bài mẫu hơn là làm theo luật.
- Bài mẫu do AI viết có nhãn "AI viết, hãy đọc lại".
- Mục kiến thức mang tên "KIẾN THỨC ĐƯỢC PHÉP DÙNG". App không tự gọi là "đã duyệt".
- Gợi ý lại dùng câu trả lời đã lưu, không lấy prompt cũ làm đầu vào.

## 5. Kỹ thuật

### Dữ liệu
Thêm hai cột có thể rỗng vào `content_domains`, không đổi cột cũ:
- `promptBrief Json?`: câu trả lời ở Bước 1.
- `promptBackup Json?`: bộ trước khi áp dụng, gồm giá trị gốc (kể cả `null`) của `writingPrompt`, `imageGuide`, `defaultHashtags`, và định dạng bị thay (`id`, `name`, `instructions`, `example`, `length`, `legacyPrompt`), kèm thời điểm. Chỉ giữ một bộ gần nhất.

API danh sách lĩnh vực trả `promptBrief` và `promptBackupAt`, không trả nội dung bộ sao lưu. Cập nhật cả `prisma/hostinger-schema.sql`.

### API

| Route | Việc |
|---|---|
| `POST /api/domains/prompt-suggestion` | Nhận câu trả lời, gọi Gemini 1 lần, trả bộ đã ghép và danh sách "Còn thiếu". Không lưu |
| `POST /api/domains/prompt-trial` | Nhận bộ đang xem và một ý tưởng, trả bài thử. Không lưu |
| `POST /api/domains/:id/prompt-apply` | Sao lưu rồi ghi bộ mới, trong một transaction |
| `POST /api/domains/:id/prompt-restore` | Trả lại bộ sao lưu rồi xoá bản sao lưu |

- Lĩnh vực mới dùng `POST /api/domains` có sẵn, thêm trường `promptBrief`.
- Bài thử của bộ đang dùng gọi `POST /api/formats/:id/preview` có sẵn.
- Khi ghi đè định dạng, đặt `legacyPrompt = false`; nếu không, định dạng "Prompt cũ" sẽ bỏ qua prompt mới.
- Định dạng đổi tên thành "Bài chung"; nếu tên đã có thì giữ tên cũ.

### Mã nguồn
- `src/lib/prompt-suggest.ts` (thuần, có unit test): ba bố cục, khung luật, prompt gửi Gemini, hàm ghép, cắt theo giới hạn.
- `src/services/prompt-suggest.service.ts`: gọi `GeminiClient.generateJson`, sao lưu, áp dụng, hoàn tác.
- `client/src/components/PromptSuggest.tsx`: hộp thoại 3 bước, mở từ `DomainsPage.tsx`.

Khung luật được viết riêng cho app; không chép nội dung skill prompt-master.

## 6. Trường hợp lỗi

| Tình huống | App làm gì |
|---|---|
| Chưa có Gemini key | Báo và dẫn tới Cài đặt, giữ câu trả lời |
| Gemini lỗi, hết hạn mức, trả sai định dạng | Báo lỗi tiếng Việt, giữ câu trả lời, cho thử lại |
| Bộ ghép vượt 10.000 ký tự | Báo cần rút gọn ô nào. Không âm thầm cắt kiến thức |
| Màn Lĩnh vực có thay đổi chưa lưu | Yêu cầu lưu hoặc bỏ trước khi mở gợi ý |
| Prompt bị sửa sau khi áp dụng, rồi bấm hoàn tác | Cảnh báo các sửa đổi đó sẽ mất |
| Định dạng đã sao lưu không còn | Hoàn tác phần lĩnh vực, báo định dạng không khôi phục được |
| Lưu từ một tab mở trước khi prompt được đổi | Từ chối (409 `STALE`), không ghi đè. Lỗi này đã xảy ra thật trong lúc thử |
| Lĩnh vực của người khác | 404 |

## 7. Kiểm thử và nghiệm thu

- **Unit:** ghép đủ phần; kiến thức và điều cấm giữ nguyên văn; bố cục không lọt vào prompt viết bài; không có dữ liệu thì không có bài mẫu.
- **DB:** áp dụng rồi hoàn tác trả lại đúng từng giá trị; định dạng `legacyPrompt` dùng prompt mới sau khi áp dụng; lịch vẫn trỏ đúng định dạng; gợi ý và viết thử không ghi gì; thêm 4 route vào `tests/isolation.db.test.ts`.
- **Gemini thật, trước khi phát hành:** 3 lĩnh vực, mỗi kiểu bài một lĩnh vực, mỗi lĩnh vực 5 ý tưởng, trong đó 1 ý nằm ngoài kiến thức đã nhập. Đạt khi ít nhất 14/15 bài đúng bố cục và xưng hô, và không bài nào nêu sai kiến thức đã nhập. Bài ngoài kiến thức được đọc riêng và ghi lại kết quả. Kết quả 2026-12-24 (`gemini-3.5-flash-lite`): Tư vấn và Giới thiệu sản phẩm đúng bố cục 10/10 ở vòng 2; **Kể chuyện không đạt qua 3 vòng nên tạm ẩn trên màn hình**, code vẫn giữ để thử lại với model mạnh hơn.

## 8. Giới hạn

Luật cấm bịa làm giảm lỗi nhưng không chặn hết, nhất là với model nhỏ. Tính năng này không thay cho việc người có chuyên môn đọc bài trước khi đăng.

## 9. Phụ thuộc

Bản sửa khoảng cách dòng 👉 trong `src/lib/format-post.ts` cần lên production trước hoặc cùng lúc. Nếu không, bố cục Tư vấn vẫn có dòng trống giữa các ý.
