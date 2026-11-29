# short · Tencent EdgeOne Pages / Makers 专版

> **原作者：[x-dr](https://github.com/x-dr)**
> **原项目：[x-dr/short](https://github.com/x-dr/short) — 一个使用 Cloudflare Pages 创建的 URL 缩短器**
>
> 本项目是对原项目的平台迁移与加固版本，**不是原创作品**。原项目以 MIT 许可证开源，Copyright (c) 2023 x-dr，原始 [LICENSE](./LICENSE) 完整保留。
> 向原作者致敬：感谢 x-dr 开源了这套简洁好用的短链方案，才有了这个 EdgeOne 专版。规矩不能坏——引用必须写明出处，作者的署名必须留在最显眼的地方。

把 Cloudflare Pages Functions + D1 的短链服务，改造成可直接部署在 **Tencent EdgeOne Pages / Makers** 上的版本：前端保持原样，后端函数迁到 `cloud-functions/`，数据层改用 EdgeOne Blob（强一致）。

---

## 与原版的差异

| 项目 | 原版（x-dr/short） | 本专版 |
| --- | --- | --- |
| 前端 | `index.html` + Alpine.js | 原样保留，页脚增加出处链接 |
| 函数目录 | `functions/` | `cloud-functions/`（Makers Cloud Functions，Node.js 20） |
| 数据库 | Cloudflare D1 SQL（`env.DB.prepare`） | EdgeOne Blob 对象存储，`getStore({ consistency: 'strong' })` |
| 404 页面 | `import page404 from './404.html'` | 内联 HTML 字符串，去掉打包器依赖 |
| 本地开发 | `wrangler pages dev` | `edgeone makers dev` |
| SQL 注入风险 | SQL 由字符串拼接 | 已消除（无 SQL，键名由校验后的 slug / hash 生成） |
| slug 校验 | 长度 2–10 且非文件后缀 | 收紧为 2–10 位字母或数字，避免路径穿越 |
| 相同 URL 去重 | `SELECT ... WHERE url = ?` | `url-index/<sha256>.json` 索引键 |
| 访问日志 | `logs` SQL 表 | `logs/<时间戳>-<随机数>.json`，一次点击一个文件 |

## 目录结构

```text
short-edgeone/
├── index.html                  # 原版前端（仅页脚加出处）
├── asset/                      # 原版静态资源（favicon / Alpine.js）
├── cloud-functions/
│   ├── create.js               # POST /create 生成短链
│   └── [id].js                 # GET /:slug 跳转 + 记录访问日志
├── package.json
├── LICENSE                     # 原作者 MIT 许可证，未改动
└── README.md
```

## 数据模型（Blob 键设计）

所有键都在同一个 `short-links` 存储中，统一使用**强一致**：

| 键 | 内容 | 说明 |
| --- | --- | --- |
| `links/<slug>.json` | `{ slug, url, ip, ua, status, create_time, createdAt }` | 一条短链，相当于原版 `links` 表的一行 |
| `url-index/<sha256(url)>.json` | `{ slug, url }` | 同 URL 去重，防止重复生成短链 |
| `logs/<timestamp>-<random>.json` | `{ url, slug, referer, ua, ip, create_time, createdAt }` | 一次点击一条，相当于原版 `logs` 表 |

首次调用 `getStore` 会自动创建命名空间，无需在控制台预先申请 KV 或数据库。

## API

与原版保持一致：

```bash
# 生成随机 slug
curl -X POST -H "Content-Type: application/json" \
  -d '{"url":"https://example.com/some/long/path"}' \
  https://<你的域名>/create

# 指定 slug
curl -X POST -H "Content-Type: application/json" \
  -d '{"url":"https://example.com/some/long/path","slug":"hello"}' \
  https://<你的域名>/create
```

响应：

```json
{ "slug": "aB3d", "link": "https://<你的域名>/aB3d" }
```

访问 `https://<你的域名>/aB3d` 即 302 跳转到目标地址。OPTIONS 预检与跨域响应头已保留。

## 本地开发与部署

依赖 EdgeOne CLI（建议 1.6.0 以上）。因为使用了 Blob，本地开发和部署都需要先登录/关联 EdgeOne 账号。

```bash
npm install

# 本地预览（会自动关联/创建名为 short-edgeone 的项目）
npm run dev

# 部署到 EdgeOne Makers
npm run deploy
```

部署完成后在 EdgeOne 控制台查看项目与访问地址。首次部署会自动构建并上传；无需配置 D1、KV 或环境变量。

## 已知限制

- Blob 免费额度为 1 GB；短链与日志会持续累积，请按需要清理 `logs/` 前缀。
- 强一致读已覆盖所有读写路径，但极限并发下仍存在极小概率的竞态（与 Blob 的语义有关）。
- slug 区分大小写；原 D1 数据库中的历史短链不会自动迁移，本项目从空数据开始。
- 与原版一样，禁止缩短指向本站同源域名的链接。

## 致谢与许可

再次感谢原作者 [x-dr](https://github.com/x-dr) 的 [x-dr/short](https://github.com/x-dr/short)。本项目基于其 MIT 许可证进行改编，原始版权声明见 [LICENSE](./LICENSE)。EdgeOne 适配部分的改动同样以 MIT 许可证提供。
