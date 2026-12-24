# Bản cập nhật ổn định 1.0.1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đưa lên https://autopost.manabihub.me một bản vá: lịch đăng chạy đúng giờ và báo khi cron ngừng, lỗi AI không thử lại vô ích, vá thư viện có lỗ hổng, dọn chỗ lệch spec.

**Architecture:** Không đổi schema, không thêm tính năng nội dung. Mỗi task là một commit độc lập trên nhánh `release/1.0.1` tách từ `main`. Deploy qua nhánh `deploy` như hiện nay.

**Tech Stack:** Express + zod 3 + Prisma (MariaDB), Vitest, React 19 + Vite 8, Hostinger Node.js 22.

**Spec:** `docs/superpowers/specs/2026-09-28-multi-user-domains-design.md`, `PROJECT_SPEC.md`, `claude-code-prompt-fb-autopost.md`, `ROADMAP.md`, `docs/STORY_VIDEO_PLAN.md`.

## Kết quả đối chiếu spec (2026-12-24, `main@a46d425`)

**Chưa làm:**

| Nguồn | Hạng mục |
|---|---|
| ROADMAP 1c, `STORY_VIDEO_PLAN.md` | Facebook Story ảnh + video. FFmpeg, giọng đọc, phụ đề đã có từ tính năng Reel; còn thiếu API Story, dữ liệu, job, giao diện |
| ROADMAP 3 | Brand Profile theo Page (USP, từ cấm, CTA, mức emoji), content pillars, 3 phương án caption + chấm hook, kế hoạch 30 ngày, kiểm tra rủi ro chính sách. Lĩnh vực + định dạng đã thay được một phần (giọng văn, quy tắc) |
| ROADMAP 4 | Insights (reach), dashboard theo pillar + khung giờ vàng, dùng bài tốt làm ví dụ cho AI. `getPostInsights` có trong code nhưng không nơi nào gọi |
| ROADMAP 5 | OpenAI / Claude / DALL-E, chọn nhà cung cấp trong Cài đặt |

**Khác spec gốc:**

| Spec gốc | Hiện tại |
|---|---|
| Timeline `PostStep`, "Chạy lại từ bước lỗi" | Bảng `post_steps` có trong schema nhưng code không dùng; app ghi `PostLog` và có nút "Đăng lại" từng Page |
| Ô `tone`, `language`, `extraNotes` | Thay bằng Lĩnh vực + Định dạng |
| Trang `/posts/[id]` | Thay bằng khung chi tiết trong trang Bài đăng |

**Lệch nhỏ, sửa trong bản này:** thông báo API tiếng Anh; breadcrumb thiếu Sản phẩm, Bình luận, Reel; tab trình duyệt tên "client"; `TemplatesPage.tsx` không có route; ROADMAP Phase 6 ghi "chưa làm" dù đã xong; `PROJECT_SPEC.md` còn ghi BullMQ + Redis; README ghi Node 18.

**Chủ động để ngoài phạm vi trong các plan cũ (không phải thiếu sót):** lịch dạng calendar, hiệu ứng chuyển cảnh Reel, ẩn/xoá bình luận, bình luận của bài không do app đăng, bình luận đầu riêng cho từng bài.

## Global Constraints

- Nhánh `release/1.0.1` từ `main`; stage file theo tên; không commit `.env*`; không commit trên `deploy`.
- Repo công khai: không ghi secret, id thành viên hay tên Page vào code, tài liệu, commit.
- Không đổi `prisma/schema.prisma` trong bản này.
- UI, thông báo API và tài liệu: tiếng Việt. Code và comment: tiếng Anh.
- Test không gọi Gemini, Cloudflare, Facebook, Telegram thật. Tắt dev server trước khi chạy DB test.
- Route mới phải có trong `ROUTE_CASES` của `tests/isolation.db.test.ts`.

## Review Focus

1. **App vừa thức dậy**: chưa có lượt cron nào không có nghĩa là cron hỏng; không báo trong 3 phút đầu. → Task 2.
2. **Gemini 429/5xx/timeout**: vẫn phải thử lại, chỉ lỗi vĩnh viễn mới dừng ngay. → Task 1.
3. **`next` độc hại ở trang đăng nhập**: `/\evil.com`, `/<tab>/evil.com` phải về `/`. → Task 3.
4. **Validation lỗi**: người dùng vẫn thấy câu tiếng Việt của trường sai, không phải câu chung. → Task 4.
5. **Database trống**: bộ test phải xanh trên máy mới, không dựa vào cấu hình có sẵn trong DB dev. → Task 5.

---

### Task 0: Cấu hình production (hPanel, làm trước, không cần code)

Log production cho thấy app bị tắt sau 300 giây không có request và có lần ngủ hơn 13 giờ liền (từ 12:57 UTC 23/12 đến 02:19 UTC 24/12). Nếu cron `/cron/tick` chạy mỗi phút thì điều này không xảy ra. Hệ quả: bài hẹn giờ, lịch và bản tin Telegram bị trễ.

- [ ] **Step 1:** hPanel → Advanced → Cron Jobs: tạo hoặc sửa job `* * * * *` theo mục 4.1 của `docs/DEPLOY_HOSTINGER.md`, tên miền `autopost.manabihub.me`, key trùng `CRON_SECRET`.
- [ ] **Step 2:** Kiểm tra biến môi trường. `API_URL` đang là `auto_post.manabihub.me` (có gạch dưới). Đặt `API_URL`, `CLIENT_URL` và `PUBLIC_URL` (nếu có) là `https://autopost.manabihub.me`. `CLIENT_URL` sai thì webhook Telegram không nhận được tin.
- [ ] **Step 3:** Nếu `CLIENT_URL`/`PUBLIC_URL` vừa đổi: thành viên đã nối bot vào Cài đặt → Telegram và dán lại token, vì webhook cũ trỏ sai địa chỉ.
- [ ] **Step 4:** Có tài khoản đang bị Gemini báo key không hợp lệ và có một Page bị chặn đăng. Nhắc các thành viên mở Cài đặt → Gemini → Kiểm tra, và Kênh Facebook → Đồng bộ Page.
- [ ] **Step 5:** Kiểm tra: đóng mọi tab của app, chờ 10 phút, mở `/health`. Đạt khi `worker.startedAt` cũ hơn 9 phút và `dueJobs` là 0 hoặc giảm về 0.

### Task 1: Lỗi AI vĩnh viễn không thử lại, thông báo thuần tiếng Việt

`ai.service.ts` bọc `GeminiError` thành `Error` thường, nên `classifyFailure` luôn coi là thử lại được và người dùng thấy tiền tố "AI content generation failed:".

**Files:**
- Modify: `src/services/ai.service.ts:97,172`, `src/lib/clients/gemini.ts`, `src/lib/job-failure.ts`
- Test: `tests/job-failure.test.ts` (mới), `tests/schedule-runner.db.test.ts`

**Interfaces:**
- Produces: `get retryable(): boolean` trên `GeminiError`; `classifyFailure` giữ nguyên chữ ký.

- [ ] **Step 1: Viết test fail** trong `tests/job-failure.test.ts`

```ts
it.each([400, 401, 403, 404])('Gemini HTTP %i is final', (status) => {
  expect(classifyFailure(new GeminiError('x', status), 'generate_content')).toEqual({ message: 'x', retryable: false, code: `HTTP ${status}` });
});
it.each([429, 500, 503, undefined])('Gemini %s is retried', (status) => {
  expect(classifyFailure(new GeminiError('x', status), 'generate_content').retryable).toBe(true);
});
it('content Gemini refuses is final', () => {
  expect(classifyFailure(new GeminiError('x', undefined, 'raw', true), 'generate_content').retryable).toBe(false);
});
```

- [ ] **Step 2:** Thêm vào `tests/schedule-runner.db.test.ts` test `an invalid Gemini key fails the post at once`: `generateJson` ném `new GeminiError('Gemini API key không hợp lệ.', 400)`, gọi handler `prepare_post` với lượt đầu. Kỳ vọng ném `UnrecoverableJobError`, `generateJson` được gọi 1 lần, bài `FAILED`, `errorMessage === 'AI chưa viết được bài: Gemini API key không hợp lệ.'`.
- [ ] **Step 3:** Chạy hai file, thấy FAIL.
- [ ] **Step 4:** `retryable` = `!contentRejected && ![400, 401, 403, 404].includes(status)`. `classifyFailure` thêm nhánh `GeminiError` trả `error.errorCode` làm `code`. Hai `catch` trong `ai.service.ts` giữ dòng log và ném lại chính `error`.
- [ ] **Step 5:** Chạy lại hai file và `tests/gemini.test.ts`: PASS. Commit `fix(ai): permanent Gemini errors are not retried`.

### Task 2: Báo cho admin khi cron ngừng gọi

**Files:**
- Create: `src/lib/cron-status.ts`, `tests/cron-status.test.ts`
- Modify: `src/app.ts` (`/cron/tick`), `src/routes/admin.routes.ts`, `tests/isolation.db.test.ts`, `tests/admin.db.test.ts`, `client/src/api.ts`, `client/src/pages/DashboardPage.tsx`

**Interfaces:**
- Produces: `cronStatus: { lastTickAt: Date | null }`; `cronMissing(now: Date, startedAt: Date | null, lastTickAt: Date | null): boolean`; `GET /api/admin/system` → `{ success: true, data: { cronMissing: boolean, lastTickAt: string | null } }`.

- [ ] **Step 1: Viết test fail** cho `cronMissing`, `now` = 10:00:

| startedAt | lastTickAt | Kết quả |
|---|---|---|
| null | null | false |
| 09:58 | null | false |
| 09:56 | null | true |
| 09:00 | 09:56 | false |
| 09:00 | 09:54 | true |

- [ ] **Step 2:** Cài đặt: true khi process đã chạy hơn 3 phút và không có lượt cron nào trong 5 phút gần nhất (hoặc chưa có lượt nào).
- [ ] **Step 3:** `/cron/tick` ghi `cronStatus.lastTickAt = new Date()` ngay sau `assertCronKey`, trước `drain`. Sai key thì không ghi.
- [ ] **Step 4:** Thêm route sau `requireAdmin`; khai báo `'GET /api/admin/system': { kind: 'admin-only' }`. Test trong `admin.db.test.ts`: USER nhận 403, ADMIN nhận 200 với hai trường trên.
- [ ] **Step 5:** Dashboard, chỉ khi `user.role === 'ADMIN'`: gọi route lúc mở trang; `cronMissing` thì thêm mục "Cần xử lý" tone `bad`, tiêu đề `Cron Job không gọi app`, mô tả `Bài hẹn giờ và lịch có thể trễ. Kiểm tra Cron Jobs trong hPanel (DEPLOY_HOSTINGER mục 4).` Lỗi khi gọi route thì bỏ qua.
- [ ] **Step 6:** Chạy test liên quan + `tsc -b` client: PASS. Commit `feat(admin): warn when the cron job stops calling the app`.

### Task 3: Vá thư viện

Đã chạy thử trên bản sao ngày 2026-12-24: typecheck backend và client, build client đều đạt, 287/287 unit test xanh. DB test chạy song song còn 7 lỗi: 3 do Task 5; 4 còn lại xanh khi chạy riêng. Chưa kiểm tra giao diện trên trình duyệt.

**Files:**
- Create: `client/src/lib/safe-next.ts`, `tests/safe-next.test.ts`
- Modify: `package.json`, `package-lock.json`, `client/package.json`, `client/package-lock.json`, `client/src/pages/LoginPage.tsx`

**Interfaces:**
- Produces: `safeNext(next: string | null): string`

- [ ] **Step 1:** `npm audit fix`; `npm uninstall @google/generative-ai uuid @types/uuid` (không file nào import); `npm install nodemailer@^11.1.0 multer@^2.5.0`. Giữ `zod@^3`.
- [ ] **Step 2:** `npm --prefix client install react-router-dom@^7`.
- [ ] **Step 3: Viết test fail** cho `safeNext`: `'/posts?status=READY'` giữ nguyên; `null`, `''`, `'https://evil.com'`, `'//evil.com'`, `'/\\evil.com'`, `'/\t/evil.com'` đều trả `'/'`.
- [ ] **Step 4:** Chuyển hàm khỏi `LoginPage.tsx`. Cách làm: từ chối chuỗi chứa `\` hoặc ký tự điều khiển, rồi áp quy tắc cũ.
- [ ] **Step 5:** `npm audit --omit=dev` ở gốc: chỉ còn `zod`. Ở `client`: 0. Chạy toàn bộ test, hai typecheck, build client.
- [ ] **Step 6:** Mở trên trình duyệt: đăng nhập với `?next=/posts`, chuyển qua mọi mục menu, nút Back, mở thẳng `/posts?selected=<id>`, tải lên một ảnh. Console không có lỗi.
- [ ] **Step 7:** Commit `chore(deps): patch vulnerable packages, react-router 7`. Nhánh `fix/patch-vulnerabilities-*` của Hostinger chỉ nâng `multer`; bản này đã gồm nên có thể xoá nhánh đó sau khi deploy.

`zod` 3 chưa có bản vá. Zod 4 làm hỏng typecheck ở 6 file và 5 DB test, nên để bản sau (mục "Bản tiếp theo").

### Task 4: Dọn chỗ lệch spec trên giao diện và API

**Files:**
- Modify: các file có `createError(…, '<tiếng Anh>')` trong `src/routes/` và `src/lib/ownership.ts`; `src/middleware/error.middleware.ts`; `client/src/components/Topbar.tsx`; `client/index.html`
- Delete: `client/src/pages/TemplatesPage.tsx` (không route nào dùng; API `/api/templates` giữ nguyên)
- Test: `tests/error-messages.test.ts` (mới), `tests/app.test.ts`

- [ ] **Step 1: Viết test fail**: quét `src/routes/**/*.ts` và `src/lib/ownership.ts`; thông báo dạng chuỗi của mỗi `createError(` phải có ít nhất một ký tự tiếng Việt có dấu. Thêm vào `tests/app.test.ts`: `/api/khong-co` trả 404 với `error` là `Không tìm thấy nội dung này.`
- [ ] **Step 2:** Thay thông báo:

| Cũ | Mới |
|---|---|
| Post not found | Không tìm thấy bài viết. |
| Page not found | Không tìm thấy Page. |
| Image not found / Video not found | Không tìm thấy ảnh. / Không tìm thấy video. |
| Template not found | Không tìm thấy mẫu nội dung. |
| Post has no caption to improve | Bài chưa có nội dung để viết lại. |
| Post must have caption or template before publishing | Bài cần có nội dung trước khi đăng. |
| Cannot delete a post that is currently being published | Bài đang được đăng nên chưa xoá được. |
| Monthly post limit reached… | `Đã đạt giới hạn ${n} bài trong tháng. Liên hệ quản trị viên.` |
| Your … plan allows max… | `Tài khoản chỉ kết nối được tối đa ${n} Page (đang có ${m}).` |
| Validation failed | Dữ liệu gửi lên chưa hợp lệ. |
| Resource not found | Không tìm thấy nội dung này. |

`details` của lỗi zod giữ nguyên: client hiển thị câu của trường sai trước. Thông báo của `/cron/*` giữ tiếng Anh (chỉ máy đọc).

- [ ] **Step 3:** `CRUMBS` thêm, đặt trước dòng `/^\/posts/`: `/^\/posts\/[^/]+\/reel/` → `Nội dung, Bài đăng, Tạo Reel`; thêm `/^\/products/` → `Nội dung, Sản phẩm affiliate`; `/^\/comments/` → `Nội dung, Bình luận`.
- [ ] **Step 4:** `client/index.html`: `lang="vi"`, `<title>Auto Post</title>`.
- [ ] **Step 5:** Test, typecheck, lint, build: PASS. Commit `fix: Vietnamese API messages, breadcrumbs and page title`.

### Task 5: Bộ test xanh trên database trống

**Files:** Modify `tests/page-sync.db.test.ts`

Ba test ở file này lấy "user đầu tiên" và cần Facebook App ID có sẵn trong DB dev, nên fail trên DB mới. Khi chạy song song trên MariaDB 10.11 còn gặp deadlock (P2034) ở vài file khác nhau giữa các lần chạy; chạy riêng thì xanh.

- [ ] **Step 1:** `beforeAll` dùng `createTestUser()`, rồi `saveSettings(userId, { fbAppId: '999', fbAppSecret: 'test-secret' })` và `appId = '999'`. `afterAll` gọi `cleanupTestUsers()`.
- [ ] **Step 2:** Tạo DB trống bằng `mariadb:11.4` (bản dùng trong `docker-compose.yml`), chạy `RUN_DB_TESTS=1 npx vitest run` 2 lần. Đạt khi cả hai lần không có test fail.
- [ ] **Step 3:** Nếu vẫn có P2034 trên 11.4: chạy DB test với `--maxWorkers=2`, ghi lệnh đó vào mục Commands của `CLAUDE.md`. Không thêm retry vào code production chỉ để qua test.
- [ ] **Step 4:** Commit `test: page sync no longer needs a configured dev database`.

### Task 6: Tài liệu

**Files:** Modify `ROADMAP.md`, `PROJECT_SPEC.md`, `README.md`, `CLAUDE.md`, `docs/DEPLOY_HOSTINGER.md`, `package.json`

- [ ] **Step 1:** ROADMAP: Phase 1 và 1b thành ✅; Phase 6 thành ✅ (mã hoá token, đăng nhập Facebook, tài khoản, deploy); Phase 1c ghi phần đã có nhờ Reel; thêm dòng bản 1.0.1.
- [ ] **Step 2:** `PROJECT_SPEC.md`: thay BullMQ + Redis bằng bảng `jobs`; thêm mục "Khác spec gốc" từ bảng đầu plan này. README: Node ≥ 22.12, bỏ "SaaS multi-tenant có thể bán".
- [ ] **Step 3:** `DEPLOY_HOSTINGER.md` mục 5: thêm bước lấy nhánh `deploy` về máy mới và cách quay lại bản cũ (Task 7). Mục 4.2: thêm cách kiểm tra cron ở Task 0 Step 5.
- [ ] **Step 4:** `CLAUDE.md`: một câu về `/api/admin/system`. `package.json` version `1.0.1`; `/health` và `/api` đọc version từ `package.json` thay cho chuỗi `'1.0.0'`.
- [ ] **Step 5:** Commit `docs: roadmap and guides match the running app`.

### Task 7: Phát hành

- [ ] **Step 1:** Trên `release/1.0.1`: typecheck hai phía, lint, build client, toàn bộ test có `RUN_DB_TESTS=1`. Tất cả phải đạt.
- [ ] **Step 2:** hPanel → Databases → phpMyAdmin → Export database (bản sao lưu).
- [ ] **Step 3:** Merge vào `main`, push `main`.
- [ ] **Step 4:** `git fetch origin deploy:deploy`. Bắt buộc trên máy chưa có nhánh `deploy` cục bộ: thiếu nó, script tạo nhánh mới không có lịch sử và push bị từ chối.
- [ ] **Step 5:** `npm run deploy:branch -- --push`. Auto-deploy đang bật, Hostinger tự build. Chọn lúc không có Reel đang dựng và không sát giờ bài hẹn.
- [ ] **Step 6: Kiểm tra sau deploy**
  - `/health`: `version` là `1.0.1`, `worker.startedAt` mới.
  - Đăng nhập admin; bài, Page, lĩnh vực cũ còn đủ; Dashboard không báo cron sau 5 phút.
  - `/cron/reel-check?key=…`: `"ok": true`.
  - Tạo một bài, hẹn giờ sau 5 phút lên Page thử, đóng tab: bài lên đúng giờ, lệch không quá 1–2 phút.
  - Telegram: bấm "Gửi thử" trong Cài đặt.
  - Sau 24 giờ: runtime log không còn dòng `no request in 300 seconds`.
- [ ] **Step 7: Quay lại nếu hỏng:** `git checkout --detach a46d425`, `npm run deploy:branch -- --push`, `git checkout main`. Bản này không đổi schema nên không cần khôi phục database.

---

## Bản tiếp theo (mỗi mục cần spec và plan riêng)

Thứ tự đề xuất:

1. **Zod 4**: vá cảnh báo còn lại. Sửa `gemini.ts`, `error.middleware.ts` (`errors` → `issues`), `posts.routes.ts`, `ai.service.ts`, `reel-draft.service.ts`, `reply-drafts.ts`.
2. **Đo lường (Phase 4)**: reach, bài hiệu quả, khung giờ tốt. Làm trước Phase 3 vì "bộ não marketing" cần số liệu này. Phải tra lại metric Meta còn hỗ trợ trước khi viết spec.
3. **Marketing (Phase 3)**: 3 phương án caption và kiểm tra chính sách trước; pillars và kế hoạch 30 ngày sau.
4. **Facebook Story (1c)**: dùng lại phần dựng video của Reel.
5. **Nhiều nhà cung cấp AI (Phase 5)**: chỉ làm khi Gemini hoặc Cloudflare không đáp ứng.
