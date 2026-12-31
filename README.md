# Thiệp cưới 3D

Ứng dụng React dùng Vite. Dữ liệu ban đầu nằm trong [data/invitation.json](data/invitation.json). Hình trang trí và phông chữ nằm trong `public/`.

## Bản Cloudflare Workers

Mở [thiệp dành cho khách](https://thiep-cuoi-thuy-dat.thiep-cuoi-thuy-dat.workers.dev/) hoặc [trang quản trị](https://thiep-cuoi-thuy-dat.thiep-cuoi-thuy-dat.workers.dev/admin). Đăng nhập bằng mã quản trị và chọn **Lưu thay đổi**. Khách sẽ nhận nội dung mới khi tải lại hoặc quay lại thẻ đang mở thiệp. Phiên đăng nhập có thời hạn 72 giờ.

Nội dung thiệp trên Cloudflare nằm trong bảng SQLite `invitations` của Durable Object `wedding`. Trang khách, bản xem trước khi chia sẻ, trang quản trị và [JSON công khai](https://thiep-cuoi-thuy-dat.thiep-cuoi-thuy-dat.workers.dev/data/invitation.json) cùng đọc dòng `id = 'wedding'`.

### Xem và sửa dữ liệu trong Cloudflare

1. Vào **Compute → Durable Objects → thiep-cuoi-thuy-dat_Invitation → Data Studio**.
2. Chọn tìm theo tên, nhập `wedding` rồi mở bảng **invitations**.
3. Chỉnh ô cần đổi và lưu. Giữ nguyên `id` và dùng chuỗi rỗng `''` cho các mục tùy chọn cần bỏ trống. Tải lại thiệp để xem thay đổi.

Mỗi trường có một cột, ví dụ `bride.name` tương ứng `bride_name`, `invitation.envelopeDate` tương ứng `invitation_envelope_date`. Có thể xem nhanh trong thẻ **Query** bằng câu lệnh sau.

```sql
SELECT id, bride_name, groom_name, ceremony_date, reception_date, reception_venue
FROM invitations WHERE id = 'wedding';
```

Các thay đổi trong Data Studio áp dụng trực tiếp cho trang đang chạy. Nhập ngày dạng `YYYY-MM-DD` và giờ dạng `HH:MM`. Muốn tự tính ngày âm lịch khi đổi ngày đãi tiệc, hãy sửa qua `/admin`. Nếu đang mở bản nháp cũ, hãy tải bản nháp xuống rồi tải lại trang quản trị trước khi sửa tiếp.

[Mã khởi tạo bảng](cloudflare/invitations.js) ưu tiên nội dung đã lưu ở khóa KV `invitation` khi tạo dòng lần đầu. Nếu chưa từng lưu, Worker lấy dữ liệu ban đầu từ `data/invitation.json`. Bản KV cũ được giữ để dự phòng tại thời điểm chuyển đổi. Sau đó mọi lần đọc và ghi trên Cloudflare đều dùng SQL. Triển khai mã mới hoặc sửa tệp JSON trong Git không ghi đè dòng đã lưu. Hai bảng `sessions` và `attempts` dành cho đăng nhập.

### Triển khai lại

Mỗi lần đẩy mã lên `main` của [techman99/thiep-cuoi-thuy-dat](https://github.com/techman99/thiep-cuoi-thuy-dat), Cloudflare Workers Builds chạy `npm run build` rồi `npx wrangler deploy` từ thư mục gốc. Có thể xem tiến trình trong **Workers & Pages → thiep-cuoi-thuy-dat → Deployments**. [GitHub Actions](.github/workflows/checks.yml) chỉ chạy kiểm thử. Khi chỉ sửa nội dung trong trang quản trị Cloudflare, bạn chỉ cần bấm **Lưu thay đổi**.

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

- Trong khung sửa bên phải, chọn **Nội dung thiệp** để chỉnh thông tin in trên thiệp hoặc **Chức năng** để cài âm thanh và quản lý thư viện nhạc. Bạn có thể chuyển nhóm mà vẫn giữ bản nháp và các mục đang mở.
- Chọn mặt thiệp bằng hàng nút phía trên bản xem trước. Thẻ **Thiệp 3D** hiển thị cả bộ gồm thiệp gấp, bao ngoài và tờ hôn lễ. Trên máy tính, nhấn **Ẩn khung sửa** để mở rộng bản xem trước và **Hiện khung sửa** để tiếp tục. Trên điện thoại, chuyển giữa hai thẻ **Xem trước** và **Chỉnh sửa**.
- Trang khách bắt đầu với phong bì đóng. Sau 3 giây chờ, gợi ý xuất hiện bên cạnh nút **Mở thiệp**. Nhấn nút hoặc chạm vào bao thiệp để xem thiệp trượt ra khỏi bao rồi bung lên cùng đôi hạc. Chọn **Mở ngay** để bỏ qua phần còn lại. Nút **Mở lại thiệp** gấp thiệp và thu vào bao trong khoảng 5 giây. Trong lúc gấp, nhấn **Gấp ngay** để đưa thiệp thẳng vào bao. Thiệp nằm yên trong bao cho tới khi khách nhấn **Mở thiệp**.
- Chọn một mặt thiệp để rút tờ đó ra xem. Chọn **Thiệp 3D** để đặt tờ giấy về vị trí cũ. Nếu thiết bị bật chế độ giảm chuyển động, các thao tác mở, gấp và đổi mặt thiệp diễn ra ngay lập tức.
- Khi nhấn **Mở thiệp** hoặc **Mở lại thiệp**, góc nhìn tự về giữa và mức thu phóng trở về 100% trước khi thiệp chuyển động. Nếu đã ở góc nhìn chuẩn, thiệp mở hoặc gấp ngay.
- Kéo để xoay ngay cả khi thiệp đang mở. Sau khi chọn vùng xem thiệp, nhấn phím cách để tạm dừng hoặc tiếp tục, nhấn **End** để mở ngay. Khi quay lại **Thiệp 3D** từ mặt thiệp khác, góc nhìn và tiến độ được giữ nguyên. Nút **Đặt lại góc nhìn** và phím **Home** đưa thiệp về giữa.
- Trong trang quản trị, nút đỏ bên cạnh bộ thu phóng cho phép mở và gấp thiệp như trên trang khách. Khi ẩn hoặc hiện khung sửa, khung trượt từ cạnh phải và bản xem trước tự điều chỉnh kích thước.
- Chọn thẻ, mở mục chỉnh sửa, đổi cách ghi tên hoặc chọn ô nhập đều dùng cùng hiệu ứng khi chuyển mặt thiệp. Phần đang sửa được khoanh nhẹ trên bản xem trước. Trên điện thoại, phần này hiện ngay phía trên biểu mẫu. Viền chỉ xuất hiện trong trang quản trị và đứng yên nếu thiết bị bật chế độ giảm chuyển động.
- Nhập **Họ và tên đệm** cùng **Tên** để in họ tên đầy đủ trên tờ hôn lễ. Ví dụ, nhập `Nguyễn Thị` và `Thuỷ`. Với mỗi người, chọn **Tên đã nhập** (Thuỷ), **Đệm + tên** (Thị Thuỷ) hoặc **Họ + tên** (Nguyễn Thuỷ) để hiển thị trên tiêu đề, bao thiệp và thiệp 3D.
- Lựa chọn được lưu trong `bride.nameStyle` và `groom.nameStyle` với các giá trị `name`, `middle` hoặc `family`. Tệp cũ mặc định dùng `name`. Tên ngắn trên bìa và chữ viết tắt vẫn lấy từ tiếng cuối của tên.
- Trong **Tiệc cưới**, chọn **Ngày đãi tiệc** để tự điền ngày âm lịch Việt Nam, kể cả tháng nhuận. Bạn có thể sửa tay hoặc xóa ngày âm sau khi chọn ngày dương. Chọn ngày dương khác sẽ tính lại ngày âm. Bỏ trống cả hai ô ngày sẽ dùng ngày của hôn lễ.
- Trong **Bao thiệp & lời mời**, đặt **Ngày trên bao và vòng tròn 3D** để cập nhật cả ngày trên tiêu đề và bản xem trước liên kết. Giá trị `invitation.envelopeDate` trong JSON có dạng `YYYY-MM-DD`. Nếu bỏ trống hoặc dùng tệp cũ, thiệp lấy ngày lễ. Ngày đãi tiệc và ngày cử hành lễ vẫn độc lập.
- Dòng tùy chọn để trống sẽ được bỏ qua khi dàn trang. Khi chọn ô trống, bản xem trước tạm chừa chỗ để chỉ vị trí có thể nhập thêm.
- `{le}` chèn tên buổi lễ vào lời báo tin. `{coDau}` và `{chuRe}` chèn tên ngắn vào lời cảm ơn.
- Tệp JSON là dữ liệu công khai. Tên khách mời nếu có sẽ hiện với mọi người cùng mở đường dẫn thiệp.
- Trên Cloudflare, chọn **Lưu thay đổi** để cập nhật nội dung. Khi có xung đột giữa hai phiên, hãy sao chép phần vừa sửa trước khi mở lại bản mới nhất. Môi trường phát triển `npm run dev` có thêm nút **Tải JSON** để xuất bản nháp.

### Nhạc nền và âm thanh giấy

Trong **Chức năng → Thư viện nhạc**, chọn một hoặc nhiều tệp MP3, M4A, OGG hoặc WAV, tối đa 16 MB mỗi bài và 24 bài. Có thể nghe thử, đổi tên, đổi thứ tự và xoá từng bài. Các thao tác này lưu ngay, độc lập với nút lưu nội dung thiệp. Ưu tiên MP3 để khách dễ nghe trên nhiều thiết bị. Chỉ tải lên nhạc có quyền chia sẻ công khai.

Vào **Điều khiển chức năng**, chọn cách phát cho khách rồi bấm **Lưu thay đổi**. Chế độ nhạc nền và tiếng giấy được lưu trong `audio.music` và `audio.effects` của JSON, tương ứng với hai cột `audio_music` và `audio_effects` trong bảng `invitations`. Cloudflare chỉ đọc lựa chọn từ JSON khi thêm cột mới. Các lần triển khai sau giữ nguyên lựa chọn đã lưu trên trang quản trị.

- **Tự phát** (`auto`) yêu cầu phát ngay khi vào trang. Cloudflare gửi sẵn mã và tên bài cùng trang thiệp. Nếu trình duyệt chặn phát có tiếng, lần chạm hoặc nhấn phím đầu tiên sẽ phát bài đã chọn.
- **Khách tự bật** (`manual`) chỉ phát khi khách nhấn phát hoặc đổi bài.
- **Tắt hẳn** (`off`) ẩn thanh nhạc và ngừng tải nhạc ở trang khách. Thư viện trong admin vẫn được giữ nguyên.

**Âm thanh thao tác thiệp** áp dụng cho tiếng giấy khi mở, gấp và chuyển mặt thiệp. Chọn **Luôn bật** (`always`) để nghe cả khi phát nhạc, **Khi tắt nhạc** (`alone`) để nghe khi nhạc nền im lặng hoặc **Tắt** (`off`) để bỏ tiếng giấy.

Thanh nhạc nằm ở góc dưới bên phải trên màn hình lớn và ngay dưới tiêu đề trên điện thoại. Bấm tên bài để tạm dừng hoặc nghe tiếp. Nút **Phát ngẫu nhiên bài khác** hiện khi có ít nhất hai bài. Mỗi lần tải trang, thiệp chọn ngẫu nhiên một bài, tránh lặp bài vừa phát trong cùng thẻ trình duyệt nếu có thể. Các bài tiếp theo phát theo thứ tự đã sắp xếp và lặp lại khi hết danh sách.

Cloudflare lưu thứ tự và tên bài trong `music_tracks`, dữ liệu nhị phân trong `music_chunks` của cùng Durable Object. Máy chủ Node lưu riêng ở `data/.music.sqlite`. Các bài nhạc không nằm trong JSON hoặc Git. Cả hai máy chủ trả về danh sách qua `GET /api/music` và hỗ trợ yêu cầu từng đoạn âm thanh qua `GET /api/music/:id`. Chỉ phiên quản trị hợp lệ mới được thêm, sửa, xoá. Bản tĩnh không có kho nhạc.

## Chạy bản có máy chủ

```sh
npm run build:start
```

Lệnh này chạy `npm run build` rồi khởi động máy chủ nếu build thành công. Để chạy lại bản đã build, dùng `npm start`.

Mặc định thiệp ở [trang chủ](http://127.0.0.1:3000/) và trang quản trị ở [/admin](http://127.0.0.1:3000/admin). Chạy một tiến trình Node.js với quyền đọc và ghi thư mục `data/`. Dùng ổ đĩa lưu trữ lâu dài để giữ các thay đổi khi triển khai lại.

Phiên quản trị kéo dài **3 ngày (72 giờ)** kể từ lúc đăng nhập. Tải lại trang, mở lại trình duyệt hoặc khởi động lại máy chủ vẫn giữ phiên và không gia hạn thêm. Nút **Đăng xuất** kết thúc phiên ngay. Nếu hết giờ khi đang sửa, bạn có thể nhập lại mã để tiếp tục với bản nháp trong thẻ đang mở.

Trình duyệt giữ cookie HttpOnly. Máy chủ lưu mã băm của phiên và thời điểm hết hạn trong `data/.admin-sessions.json`, tách khỏi JSON công khai. Để đổi mã của máy chủ, đặt biến môi trường `ADMIN_KEY` gồm đúng 6 chữ số hoặc khai báo trong `.env` tại thư mục gốc. Không đưa `.env` lên Git. Khi đưa trang quản trị lên Internet, dùng HTTPS và đặt mã riêng.

Các biến tùy chọn gồm `HOST` (mặc định `127.0.0.1`), `PORT` (mặc định `3000`) và `SITE_URL` (địa chỉ công khai của thiệp để tạo liên kết chia sẻ).

## Xuất bản tĩnh trên máy

GitHub Pages đã ngừng triển khai. Nếu cần một bản tĩnh để kiểm tra trên máy, chạy `npm run build:pages` để tạo thư mục `dist-pages/`. Bản tĩnh dùng `data/invitation.json` trong dự án. Trang quản trị của bản này chỉ hỗ trợ chỉnh sửa, xem trước và tải JSON về máy.

Đường dẫn gốc mặc định là `/thiep-cuoi-thuy-dat/`. Đặt `PAGES_BASE` nếu cần dùng đường dẫn khác, ví dụ `/` cho tên miền riêng.

## Kiểm tra

Chạy `npm test` để kiểm tra liên kết giữa ô nhập và mặt thiệp, chuyển động của hai cánh hạc, dữ liệu, đăng nhập, ghi tệp tạm, ngăn ghi đè bản mới và đăng xuất.
