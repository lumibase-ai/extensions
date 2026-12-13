# Đưa extension lên LumiBase Marketplace — hiện trạng & flow đề xuất

> Bản đánh giá ngày 2026-11-09, đối chiếu mã nguồn `khuepm/Lumibase` (main),
> `lumibase-ai/extensions` và `lumibase-ai/marketplace`. Đây là bản nháp làm việc.

## 1. Hiện trạng — cái gì đã có trong base

| Lớp | Có sẵn | Ghi chú |
|---|---|---|
| Bảng `extensions` (global row `site_id IS NULL`) | ✅ | Catalog = các row global có `published_at`. Mỗi site cài = copy row sang `site_id` của site. |
| Ký bundle Ed25519 + `lumibase_publisher_keys` + `MARKETPLACE_PUBLIC_KEYS` | ✅ | `packages/extension-cli`: `keygen` / `sign` / `verify`. Verifier fetch `bundle_url` để so SHA-256. |
| `POST /marketplace/submit` (community) | ✅ | Tạo row global `pending`. **Chặn namespace `lumibase-*`**. |
| `POST /submissions/:id/review` | ✅ | Cần quyền `extensions:configure`. |
| `POST /marketplace/publish` | ✅ | Cần `extensions:configure`. **Chỉ UPDATE row global đã tồn tại** (theo `extensionId`), không tạo mới. |
| `GET /marketplace/extensions[/:slug]` | ✅ code | **Trên prod yêu cầu `X-Lumi-Site` + auth** (curl trả `TENANT_REQUIRED` → `UNAUTHENTICATED`). Không có catalog ẩn danh. |
| Auto-install extension official (`OFFICIAL_EXTENSIONS`) | ✅ | Chỉ `lumibase-pageview-counter`. Reconciler fail-soft: không có row published → im lặng bỏ qua. |
| Studio: trang Marketplace + Publish dialog | ✅ | Dialog chỉ dán kết quả ký (signature, keyId, sha) — ký vẫn offline. |
| Marketplace FE (`lumibase-ai/marketplace`, Next static → CF Pages) | ✅ | Workflow deploy **không set** `NEXT_PUBLIC_USE_REAL_API` → prod `marketplace.lumibase.dev` đang hiển thị **mock data** (SEO Toolkit, Media Optimizer, Analytics Hub). |
| `@lumibase/extension-sdk` trên npm | ✅ 1.0.1 | |
| `@lumibase/extension-cli`, `create-extension` trên npm | ❌ | CLI là `private: true`; docs nhắc `npm create @lumibase/extension` và `lumibase extension publish` nhưng chưa tồn tại. |
| Thu phí / pricing / entitlement | ❌ | Schema không có cột giá. Docs ghi rõ "free-first", backlog thương mại riêng. |

## 2. Các lỗ hổng chặn flow end-to-end

1. **Extension official không có đường lên catalog qua API.** `/submit` từ chối
   `lumibase-*`, `/publish` đòi row global có sẵn. Hôm nay muốn publish
   `lumibase-pageview-counter` phải INSERT thẳng vào DB prod. Hệ quả: auto-install
   trên mọi site mới đang chạy "rỗng".
2. **Không có version mới qua API.** `/publish` update tại chỗ một row, trong khi
   docs/`/updates` giả định mỗi version là một row global. Publish v1.1.0 = ghi đè v1.0.0.
3. **Catalog không public.** FE tĩnh gọi `GET /marketplace/extensions` không kèm
   header → bị chặn tenant/auth. Vì vậy FE chưa thể bật real API.
4. **`lumibase-ai/extensions` chưa build độc lập.** Mọi `package.json` dùng
   `"@lumibase/extension-sdk": "workspace:*"` → chỉ cài được khi nằm trong monorepo.
   Repo không có `LICENSE`, không có CI, không có root workspace.
5. **Không có `publish` CLI.** Flow hiện tại: build → `lumibase-ext sign` → tự upload
   bundle ở đâu đó → gọi API bằng tay / Studio dialog.

## 3. Trả lời ba câu hỏi

### 3.1 Có mã nguồn extension → đẩy lên marketplace thế nào?

Flow mục tiêu (phần in đậm là việc cần làm):

```
dev repo (bất kỳ)                      LumiBase CMS (prod)                 marketplace.lumibase.dev
──────────────────                     ───────────────────                 ────────────────────────
pnpm build  → dist/index.js
lumibase-ext sign → .sig.json
upload bundle → GitHub Release / R2
**lumibase-ext publish**  ───────────▶ POST /marketplace/submit  (hoặc
   --api, --token, --bundle-url        **/publish upsert** cho official)
                                       moderator review (Studio)
                                       verify SHA + chữ ký, publishedAt   ──▶ GET **/public/marketplace/…**
                                                                             (anon, cache 60s)
                                       reconciler auto-install `lumibase-*`
```

Bundle được host **ở đâu cũng được**: `bundle_url` chỉ cần là URL HTTPS qua
`validateOutboundUrl`; verifier so SHA-256 nên host không cần tin cậy. Khuyến nghị
mặc định: **GitHub Release asset** của repo extension (immutable theo tag), R2 là tuỳ chọn.

### 3.2 Có thu phí được không?

**Hiện tại: không qua marketplace.** Base không có pricing, checkout, entitlement, payout.

Hai mức để mở thương mại:

| Mức | Việc cần làm | Ai giữ tiền |
|---|---|---|
| **A. "Bring your own license" (nhanh, ~1 PR)** | Thêm vào `manifest.marketplace`: `pricing: { model: 'free'|'one-time'|'subscription', price, currency, checkoutUrl }`, `licenseType: 'Commercial'`. FE hiển thị giá + nút "Buy license" trỏ ra Lemon Squeezy/Stripe/Gumroad của publisher. Extension tự kiểm license key qua `ctx.config`. | Publisher 100%, LumiBase không chạm tiền. |
| **B. Marketplace thương mại đầy đủ (backlog đã ghi trong `docs/en/features/marketplace.md`)** | Publisher account + payout profile, checkout provider, `extension_entitlements` theo site, gate `/install` theo entitlement, ledger/refund/tax, hoa hồng %. | LumiBase thu hoa hồng. |

Đề xuất: làm **A** ngay trong case study (vì chỉ là metadata + FE), coi **B** là
milestone riêng sau v1.

### 3.3 Đẩy extension từ bất cứ đâu — base có hỗ trợ không?

**Về thiết kế: có.** Catalog nằm trong DB, bundle là URL ngoài, chữ ký tách khỏi nơi
host. CMS không đọc thư mục `extensions/`, không fetch GitHub. **Về thực thi: chưa**,
vì 5 lỗ hổng ở mục 2 (quan trọng nhất là 1, 3, 4).

## 4. Case study chọn: `lumibase-pageview-counter`

Lý do: là extension official **duy nhất** được đánh `autoInstall`, nên nếu nó không lên
được catalog thì tính năng auto-install của mọi site mới là vô nghĩa. Nó cũng đi qua đủ
các bước khó: namespace reserved, chữ ký official, panel UI load trong Studio.

Definition of done cho case study:

- [ ] Repo `lumibase-ai/extensions`: `LICENSE` MIT, mỗi extension có `license: "MIT"`,
      SDK từ npm (`^1.0.1`) thay `workspace:*`, build được bằng `pnpm i && pnpm build`
      ngoài monorepo.
- [ ] CI `release.yml` ở repo extensions: tag `pageview-counter@1.0.1` → build → sign bằng
      secret `LUMIBASE_OFFICIAL_SIGNING_KEY` → upload asset lên GitHub Release →
      `lumibase-ext publish` vào prod.
- [ ] CMS: `POST /marketplace/publish` **upsert theo (slug, version)**, cho phép tạo row
      global mới; `lumibase-*` vẫn bắt buộc chữ ký official.
- [ ] CMS: catalog ẩn danh `GET /api/v1/public/marketplace/extensions[/:slug]`
      (cache edge 60s) để FE tĩnh gọi được.
- [ ] CLI: `lumibase-ext publish --api --token --bundle-url --sig` ; publish
      `@lumibase/extension-cli` lên npm (bỏ `private`).
- [ ] Marketplace FE: deploy với `NEXT_PUBLIC_USE_REAL_API=true` +
      `NEXT_PUBLIC_CMS_API_URL`, trỏ sang endpoint public; thêm hiển thị
      `licenseType` + `pricing` (mức A).
- [ ] Monorepo: gỡ submodule `extensions/` (xem mục 5).
- [ ] Smoke: site mới trên prod tự có panel Pageviews; trang
      `marketplace.lumibase.dev/extensions/lumibase-pageview-counter/` hiện badge Verified.

## 5. Tách `extensions/` khỏi monorepo — an toàn không?

`extensions/` **đã là git submodule** (`.gitmodules` → `lumibase-ai/extensions`), nên
source của monorepo chỉ chứa một con trỏ SHA, không chứa code extension. Cái "nặng" thực
ra là: (a) dev phải `submodule update`, (b) workflow `sync-extensions-submodule.yml`
tạo commit bump trên `main` mỗi ngày.

Rà soát toàn bộ monorepo: **không có build/CI/deploy/runtime nào phụ thuộc thư mục này**.
Chỉ hai chỗ chạm:

- `apps/studio/vite.config.ts` → `devExtensionsPlugin({ extensionsRoot: repoRoot/extensions })`
  — chỉ chạy ở `vite dev`, thiếu thư mục thì trả `[]`. Production build luôn trả `[]`.
- `.github/workflows/sync-extensions-submodule.yml` — sẽ fail nếu gỡ submodule → xoá cùng.

Các bước gỡ (một PR nhỏ, không đụng prod):

1. `git rm extensions` + xoá block trong `.gitmodules`.
2. Xoá `sync-extensions-submodule.yml`.
3. `devExtensionsPlugin`: đọc root từ env `LUMIBASE_DEV_EXTENSIONS_ROOT` (mặc định
   `../lumibase-extensions` cạnh repo), để dev vẫn HMR được khi clone repo extensions bên cạnh.
4. Cập nhật comment/docs: `.kiro/steering/structure.md:13`, `setup-impact.md` #17 & #66,
   `ci.yml:344`, `packages/extensions/src/discovery.ts`.
5. Không có migration, không có env prod nào đổi.

## 6. Chạy local nhanh

```bash
# repo extensions (sau khi đổi sang SDK npm)
cd extensions
pnpm install && pnpm -r build

# marketplace FE
cd ../marketplace
pnpm install
NEXT_PUBLIC_USE_REAL_API=true NEXT_PUBLIC_CMS_API_URL=http://localhost:1989 pnpm dev   # :3002
```
