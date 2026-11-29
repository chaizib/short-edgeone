# short · Tencent EdgeOne Pages / Makers 专版

> **原作者：[x-dr](https://github.com/x-dr)**
> **原项目：[x-dr/short](https://github.com/x-dr/short) — 一个使用 Cloudflare Pages 创建的 URL 缩短器**
>
> 本项目是对原项目的平台迁移与加固版本，**不是原创作品**。原项目以 MIT 许可证开源，Copyright (c) 2023 x-dr，原始 [LICENSE](./LICENSE) 完整保留。
> 向原作者致敬：感谢 x-dr 开源了这套简洁好用的短链方案，才有了这个 EdgeOne 专版。规矩不能坏——引用必须写明出处，作者的署名必须留在最显眼的地方。

把 Cloudflare Pages Functions + D1 的短链服务，改造成可直接部署在 **Tencent EdgeOne Pages / Makers** 上的版本：前端保持原样，后端函数迁到 `cloud-functions/`，数据层改用 EdgeOne Blob（强一致），并补上带密码的管理后台与空间清理能力。目标是**在免费额度内长期白嫖**：能限制滥用，也能回收空间。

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
| 滥用防护 | 无 | `/create` 每 IP 每小时 10 次；URL 最长 2048 字符 |
| 管理后台 | 无 | `/admin`：密码登录 + 列表 + 删除 + 清理 |

## 目录结构

```text
short-edgeone/
├── index.html                  # 原版前端（仅页脚加出处）
├── admin.html                  # 管理后台页面（无敏感信息）
├── asset/                      # 原版静态资源（favicon / Alpine.js）
├── cloud-functions/
│   ├── _shared/                # 公共工具（存储、鉴权、限流）
│   ├── create.js               # POST /create 生成短链
│   ├── [id].js                 # GET /:slug 跳转 + 统计
│   └── admin/
│       ├── index.js            # /admin → /admin.html
│       ├── login.js            # POST /admin/login
│       ├── logout.js           # POST /admin/logout
│       └── api/                # links / delete / cleanup
├── scripts/gen-admin-env.mjs   # 生成密码哈希与会话密钥
├── package.json
├── LICENSE                     # 原作者 MIT 许可证，未改动
└── README.md
```

## 数据模型（Blob 键设计）

所有键都在同一个 `short-links` 存储中，统一使用**强一致**：

| 键 | 内容 | 说明 |
| --- | --- | --- |
| `links/<slug>.json` | `{ slug, url, urlHash, ip, ua, createdAt, visits, lastAccessed, ... }` | 一条短链，相当于原版 `links` 表的一行 |
| `url-index/<sha256(url)>.json` | `{ slug, url }` | 同 URL 去重；删除短链时同步删除 |
| `logs/<timestamp>-<random>.json` | 单次访问的 url / slug / UA / IP / 时间 | 一次点击一条，可按时间批量清理 |
| `ratelimit/create/<ipHash>:<hour>.json` | `{ count, resetAt }` | `/create` 限流，过期键由清理任务回收 |
| `admin/fail-<ipHash>.json` | `{ count, last, until }` | 后台登录失败锁定计数 |

首次调用 `getStore` 会自动创建命名空间，无需在控制台预先申请 KV 或数据库。

## 安全设计（重点）

**公开 API**
- `/create` 按 IP 每小时最多 10 次，超限返回 429 + `Retry-After`；URL 限制 2048 字符、仅 http/https；slug 只允许 2–10 位字母数字；禁止缩短同源链接。
- 内部异常只写控制台日志，不把 `error.message` 返回给客户端；UA / Referer 写日志前截断。
- 短链跳转是设计上的开放重定向，不做额外限制。

**管理后台**
- 密码**不明文存储**：用 `ADMIN_PASSWORD_RECORD`（`scrypt` 加盐哈希）校验，比较用恒定时间算法；明文密码不进仓库、不进日志。
- 会话是 HMAC-SHA256 签名的无状态 token，放在 `HttpOnly; Secure; SameSite=Strict` Cookie 中，12 小时过期；篡改 token 会因签名校验失败被拒。
- 登录失败 5 次锁定该 IP 15 分钟（按 IP 哈希存键，不落明文 IP）；管理接口全部校验会话，写操作额外校验 `Origin`，防止 CSRF。
- 后台页面设置 `Cache-Control: no-store`、CSP 等响应头；页面渲染用户数据用 `textContent`，避免 XSS。

**部署前必须配置三个环境变量**（在 EdgeOne 控制台 → 项目 → 环境变量）：

```bash
ADMIN_PASSWORD='一个至少 12 位的强密码' node scripts/gen-admin-env.mjs
```

脚本只输出 `ADMIN_PASSWORD_RECORD` 和 `ADMIN_SESSION_SECRET` 两行值，**不会输出明文密码**。把它们填入控制台即可。若未配置，后台接口一律返回 500/401，不会降级成无密码访问。

第三个变量 `PUBLIC_BASE_URL` 填部署后的公开域名（例如 `https://xxxx.edgeone.cool`，不带查询参数），用于生成短链时返回公开地址；EdgeOne 预览网关会把函数内部 URL 改写成内部域名，不配置时返回的链接会带内部主机名。

> 密码丢失只能重新生成环境变量；旧会话随密钥更换立即失效。

## 管理后台

访问 `https://<你的域名>/admin`，输入上面设置的密码。

- **列表**：显示短链、目标地址、创建时间、最近访问、访问次数，按最近活动排序（最多 500 条）。
- **删除**：单条删除会同时删掉 `links/<slug>.json` 和对应的 `url-index`，防止残留索引占空间。
- **清理**：可设「天数」和「最少访问数」。默认**只预览不删除**；确认后才真正执行。判定规则：
  - 创建时间超过 N 天，且「访问数 < 阈值」或「最近访问超过 N 天」→ 删除短链及其索引；
  - 超过 N 天的访问日志 → 删除；
  - 已过期的限流键 → 删除。
  - 单次运行最多删 300 条短链 / 1500 条日志 / 300 个限流键，避免函数超时；结果里会报告是否截断。

建议白嫖姿势：每月跑一次「预览」，确认数字后再「执行清理」，日志就不会无限吃 1 GB 免费额度。

## KV 还是 Blob？为什么选 Blob

| 维度 | EdgeOne KV | EdgeOne Blob（本版采用） |
| --- | --- | --- |
| 运行时 | 仅边缘函数（V8） | 云函数（Node.js 20，可用 npm 与 `node:crypto`） |
| 一致性 | 最终一致，最长 60 秒同步 | 可选**强一致**，写入后立刻可读 |
| 开通门槛 | 需在控制台**申请开通**，未批就用不了 | 首次 `getStore` 自动建命名空间，**即开即用** |
| 容量 / 限制 | 每账号 1 GB，10 个命名空间，键 ≤512 B，值 ≤25 MB | 免费 1 GB，按对象存储计费模型 |
| 查询能力 | `get/put/delete/list(prefix)` | `get/setJSON/delete/list(prefix)`，同样够用 |
| 适合场景 | 计数器、配置、低价值缓存 | 结构化记录、需要删除与列表的持久化数据 |

**选择 Blob 的三个硬理由：**
1. **白嫖优先**：KV 要申请开通，作者原 README 卡住的原因就是这个；Blob 零审批，部署即可用。
2. **正确性**：短链创建要做「slug 唯一性 + 同 URL 去重」，KV 的最终一致会让刚写入的键读不到，容易重复占空间；Blob 强一致能避免这种浪费。
3. **安全后台需要 Node 能力**：scrypt 密码哈希、HMAC 签名、恒定时间比较都依赖 `node:crypto`，边缘 V8 环境不具备；后台还要 `list()` + `delete()` 做空间回收，Blob 的语义更契合。

代价是 Blob 读延迟略高、读-改-写有极小并发竞态，但对个人短链服务完全可以接受，而且清理机制正好补上免费额度的后顾之忧。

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

依赖 EdgeOne CLI（建议 1.6.7 以上）。因为使用了 Blob，本地开发和部署都需要先登录/关联 EdgeOne 账号。

```bash
npm install

# 生成本地测试用的环境变量值（填进控制台或本地 env）
ADMIN_PASSWORD='你的强密码' node scripts/gen-admin-env.mjs

# 本地预览（使用已关联的 EdgeOne 项目 short-edgeone-live）
npm run dev

# 手动部署到 EdgeOne Makers
npm run deploy
```

**自动部署**：仓库已配置 `.github/workflows/deploy.yml`，推送到 `main` 分支会自动部署到 EdgeOne 项目 `short-edgeone-live`。需在 GitHub 仓库的 Actions secrets 中配置 `EDGEONE_PAGES_API_TOKEN`（EdgeOne 账户级 API Token，不要提交到仓库）。也可在 Actions 页面手动触发 `workflow_dispatch`。

公开短链功能不配置环境变量也能工作；管理后台必须先配好 `ADMIN_PASSWORD_RECORD`、`ADMIN_SESSION_SECRET`，正确的对外短链需要 `PUBLIC_BASE_URL`。

## 已知限制

- Blob 免费额度为 1 GB；日志会持续累积，请用后台清理定期回收。
- 强一致读已覆盖所有读写路径，但极限并发下仍存在极小概率的竞态（与 Blob 的语义有关）。
- slug 区分大小写；原 D1 数据库中的历史短链不会自动迁移，本项目从空数据开始。
- 限流按 IP 哈希统计，共享出口 IP（公司/NAT）的用户会共用额度；必要时可调 `CREATE_LIMIT_PER_HOUR`。
- 与原版一样，禁止缩短指向本站同源域名的链接。

## 致谢与许可

再次感谢原作者 [x-dr](https://github.com/x-dr) 的 [x-dr/short](https://github.com/x-dr/short)。本项目基于其 MIT 许可证进行改编，原始版权声明见 [LICENSE](./LICENSE)。EdgeOne 适配部分的改动同样以 MIT 许可证提供。
