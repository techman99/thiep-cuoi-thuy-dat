# Thiệp cưới 3D

Ứng dụng React dùng Vite. Dữ liệu ban đầu nằm trong [data/invitation.json](data/invitation.json). Hình trang trí và phông chữ nằm trong `public/`.

## Bản Cloudflare Workers

Mở [thiệp dành cho khách](https://thiep-cuoi-thuy-dat.thiep-cuoi-thuy-dat.workers.dev/) hoặc [trang quản trị](https://thiep-cuoi-thuy-dat.thiep-cuoi-thuy-dat.workers.dev/admin). Đăng nhập bằng mã quản trị và chọn **Lưu thay đổi**. Khách sẽ nhận nội dung mới khi tải lại hoặc quay lại thẻ đang mở thiệp. Phiên đăng nhập có thời hạn 72 giờ.

Cloudflare dùng JSON trong Git cho đến khi quản trị viên lưu thay đổi đầu tiên. Sau đó, bản đã lưu trong Durable Object `INVITATION` được giữ qua các lần triển khai mã mới. Trang khách, bản xem trước khi chia sẻ và đường dẫn `/data/invitation.json` cùng đọc dữ liệu này. Chọn **Tải JSON** để sao lưu. GitHub Pages và tệp trên máy vẫn dùng dữ liệu riêng.

### Triển khai lại

Mỗi lần đẩy mã lên `main` của [techman99/thiep-cuoi-thuy-dat](https://github.com/techman99/thiep-cuoi-thuy-dat), Cloudflare Workers Builds chạy `npm run build` rồi `npx wrangler deploy` từ thư mục gốc. Có thể xem tiến trình trong **Workers & Pages → thiep-cuoi-thuy-dat → Deployments**. GitHub Pages vẫn triển khai độc lập qua GitHub Actions. Khi chỉ sửa nội dung trong trang quản trị Cloudflare, bạn chỉ cần bấm **Lưu thay đổi**.

Để triển khai thủ công từ máy, dùng Node.js 24 và chạy các lệnh sau tại thư mục gốc của dự án. Nếu đã đăng nhập Wrangler trên máy thì có thể bỏ qua bước đăng nhập.

```sh
npm ci
npx wrangler login
npm test
npm run test:cloudflare
npm run deploy:cloudflare
```

Lệnh triển khai dùng [wrangler.jsonc](wrangler.jsonc) và bản Vite trong `dist/`. Giữ nguyên tên Worker, lớp `Invitation` và lịch sử migration để tiếp tục dùng dữ liệu cũ. Mã quản trị nằm trong secret `ADMIN_KEY` của Worker. Để đặt hoặc thay mã, chạy `npx wrangler secret put ADMIN_KEY` rồi nhập đúng 6 chữ số khi được hỏi. Việc đổi mã sẽ làm mất hiệu lực của phiên cũ.

Để thử trên máy, tạo `.dev.vars` chứa `ADMIN_KEY` với một mã thử riêng, rồi chạy `npm run dev:cloudflare`. Lệnh `npm run test:cloudflare` kiểm tra API trên bộ nhớ tạm cục bộ. Không đưa mã quản trị hay tệp chứa thông tin đăng nhập vào Git.

## Chạy trên máy

Dùng Node.js từ 22.13 trở lên. Mở terminal tại thư mục dự án và chạy

```sh
npm ci
npm run dev
```

Mở địa chỉ Vite in ra để xem thiệp. Thêm `/admin` vào địa chỉ đó, nhập mã 6 chữ số và chọn **Đăng nhập**. Khi chọn **Lưu thay đổi**, máy chủ cập nhật trực tiếp `data/invitation.json`. Khách mở lại trang hoặc chuyển về thẻ trình duyệt đang xem thiệp sẽ nhận nội dung mới.

## Chỉnh nội dung

- Chọn mặt thiệp bằng hàng nút phía trên bản xem trước. Thẻ **Thiệp 3D** hiển thị cả bộ gồm thiệp gấp, bao ngoài và tờ hôn lễ. Trên máy tính, nhấn **Ẩn khung sửa** để mở rộng bản xem trước và **Hiện khung sửa** để tiếp tục. Trên điện thoại, chuyển giữa hai thẻ **Xem trước** và **Chỉnh sửa**.
- Thiệp tự mở khi tải trang khách hoặc chọn **Thiệp 3D**. Nút **Đặt lại góc nhìn** và phím Home đưa thiệp về giữa mà không làm gián đoạn chuyển động mở thiệp. Nếu thiết bị bật chế độ giảm chuyển động, thiệp hiện ngay ở trạng thái mở.
- Khi chọn một ô nhập, bản xem trước tự mở mặt thiệp tương ứng và khoanh nhẹ phần đang sửa. Trên điện thoại, phần này hiện ngay phía trên biểu mẫu. Viền chỉ xuất hiện trong trang quản trị và đứng yên nếu thiết bị bật chế độ giảm chuyển động.
- Nhập **Họ và tên đệm** cùng **Tên** để in họ tên đầy đủ trên tờ hôn lễ. Ví dụ, nhập `Nguyễn Thị` và `Thuỷ`. Với mỗi người, chọn **Tên đã nhập** (Thuỷ), **Đệm + tên** (Thị Thuỷ) hoặc **Họ + tên** (Nguyễn Thuỷ) để hiển thị trên tiêu đề, bao thiệp và thiệp 3D.
- Lựa chọn được lưu trong `bride.nameStyle` và `groom.nameStyle` với các giá trị `name`, `middle` hoặc `family`. Tệp cũ mặc định dùng `name`. Tên ngắn trên bìa và chữ viết tắt vẫn lấy từ tiếng cuối của tên.
- Trong **Tiệc cưới**, chọn **Ngày đãi tiệc** để tự điền ngày âm lịch Việt Nam, kể cả tháng nhuận. Bạn có thể sửa tay hoặc xóa ngày âm sau khi chọn ngày dương. Chọn ngày dương khác sẽ tính lại ngày âm. Bỏ trống cả hai ô ngày sẽ dùng ngày của hôn lễ.
- Trong **Bao thiệp & lời mời**, đặt **Ngày trên bao và vòng tròn 3D** để cập nhật cả ngày trên tiêu đề và bản xem trước liên kết. Giá trị `invitation.envelopeDate` trong JSON có dạng `YYYY-MM-DD`. Nếu bỏ trống hoặc dùng tệp cũ, thiệp lấy ngày lễ. Ngày đãi tiệc và ngày cử hành lễ vẫn độc lập.
- Dòng tùy chọn để trống sẽ được bỏ qua khi dàn trang. Khi chọn ô trống, bản xem trước tạm chừa chỗ để chỉ vị trí có thể nhập thêm.
- `{le}` chèn tên buổi lễ vào lời báo tin. `{coDau}` và `{chuRe}` chèn tên ngắn vào lời cảm ơn.
- Tệp JSON là dữ liệu công khai. Tên khách mời nếu có sẽ hiện với mọi người cùng mở đường dẫn thiệp.
- Nút **Tải JSON** xuất bản đang chỉnh sửa. Khi có xung đột giữa hai phiên, hãy tải bản nháp về trước khi mở lại bản mới nhất.

## Chạy bản có máy chủ

```sh
npm run build
npm start
```

Mặc định thiệp ở [trang chủ](http://127.0.0.1:3000/) và trang quản trị ở [/admin](http://127.0.0.1:3000/admin). Chạy một tiến trình Node.js với quyền đọc và ghi thư mục `data/`. Dùng ổ đĩa lưu trữ lâu dài để giữ các thay đổi khi triển khai lại.

Phiên quản trị kéo dài **3 ngày (72 giờ)** kể từ lúc đăng nhập. Tải lại trang, mở lại trình duyệt hoặc khởi động lại máy chủ vẫn giữ phiên và không gia hạn thêm. Nút **Đăng xuất** kết thúc phiên ngay. Nếu hết giờ khi đang sửa, bạn có thể nhập lại mã để tiếp tục với bản nháp trong thẻ đang mở.

Trình duyệt giữ cookie HttpOnly. Máy chủ lưu mã băm của phiên và thời điểm hết hạn trong `data/.admin-sessions.json`, tách khỏi JSON công khai. Để đổi mã của máy chủ, đặt biến môi trường `ADMIN_KEY` gồm đúng 6 chữ số hoặc khai báo trong `.env` tại thư mục gốc. Không đưa `.env` lên Git. Khi đưa trang quản trị lên Internet, dùng HTTPS và đặt mã riêng.

Các biến tùy chọn gồm `HOST` (mặc định `127.0.0.1`), `PORT` (mặc định `3000`) và `SITE_URL` (địa chỉ công khai của thiệp để tạo liên kết chia sẻ).

## Bản tĩnh cho GitHub Pages

Mở [thiệp cưới](https://techman99.github.io/thiep-cuoi-thuy-dat/) hoặc [trang quản trị](https://techman99.github.io/thiep-cuoi-thuy-dat/admin/). Trong **Settings → Pages**, chọn nguồn **GitHub Actions**. Khi có thay đổi trên `main`, [quy trình triển khai](.github/workflows/pages.yml) kiểm thử, chạy `npm run build:pages` và chỉ xuất bản **nội dung thư mục `dist-pages/`**. Có thể chạy lại trong **Actions → Deploy invitation to GitHub Pages → Run workflow** trên `main`.

Trên Pages, trang quản trị cho phép chỉnh sửa, xem trước và tải JSON bằng mã mặc định. Trình duyệt chỉ lưu thời điểm hết hạn 72 giờ trong `localStorage`. Việc kiểm tra mã ở trình duyệt chỉ giới hạn giao diện. Pages không có máy chủ ghi tệp. Để cập nhật thiệp, thay `data/invitation.json` bằng tệp đã tải hoặc chỉnh sửa bằng `npm run dev` trên máy, sau đó commit và đẩy thay đổi lên `main`.

Đường dẫn gốc mặc định là `/thiep-cuoi-thuy-dat/`. Đặt `PAGES_BASE` nếu cần dùng đường dẫn khác, ví dụ `/` cho tên miền riêng.

## Kiểm tra

Chạy `npm test` để kiểm tra liên kết giữa ô nhập và mặt thiệp, chuyển động của hai cánh hạc, dữ liệu, đăng nhập, ghi tệp tạm, ngăn ghi đè bản mới và đăng xuất.
