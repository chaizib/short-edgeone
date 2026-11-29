# short · EdgeOne Pages 专版

> [!IMPORTANT]
> **原作者：[x-dr](https://github.com/x-dr)**
> **原项目：[x-dr/short](https://github.com/x-dr/short) —— 用 Cloudflare Pages 搭建的 URL 缩短器**
>
> 本项目只是原项目的**平台迁移与加固版**，**不是原创作品**。原项目以 MIT 许可证开源，Copyright (c) 2023 x-dr，原始 [LICENSE](./LICENSE) 完整保留。
>
> 向原作者致敬：感谢 x-dr 开源了这套简洁好用的短链方案，才有了这个 EdgeOne 专版。

![部署](https://img.shields.io/badge/部署-Fork%20即可-7c8cff)
![平台](https://img.shields.io/badge/平台-EdgeOne%20Pages%20%2F%20Makers-46d6b0)
![许可证](https://img.shields.io/badge/许可证-MIT-blue)

---

## 这是什么

把原来跑在 **Cloudflare Pages + D1** 上的短链服务，搬到了 **Tencent EdgeOne Pages / Makers**：前端原样保留，后端函数迁到云函数，数据改用 EdgeOne Blob（免费额度内即开即用），并补上了带密码的管理后台，方便删除冷门短链、清理日志、节约命名空间。

**适合谁**：想白嫖一个属于自己的短链服务、又不想装编程环境的人。下面整篇教程**全程在浏览器里点鼠标完成**，不需要装 Node、不需要敲命令。

| 能力 | 说明 |
| --- | --- |
| 🔗 生成短链 | 首页填网址即得短链；可自定义 2–10 位字母数字后缀 |
| 🔁 自动跳转 | 访问短链 302 跳到目标网址，并记录访问次数 |
| 🛡️ 管理后台 | `/admin` 密码登录，看列表、删短链、批量清理 |
| 🧹 空间回收 | 按天数 / 访问数预览并清理，白嫖 1 GB 不爆仓 |
| ⚡ 自动部署 | 关联 GitHub 后，推送代码 EdgeOne 自动重建 |

---

## 保姆级部署教程（全程浏览器，不用装软件）

> [!NOTE]
> 全程只需要两样东西：**一个 GitHub 账号** + **一个腾讯云账号**（EdgeOne Pages 用）。
> 不用装 Node、不用装 Git、不用打开命令行。跟着点就行。

### 第 0 步：准备账号

1. 注册 / 登录 [GitHub](https://github.com)。
2. 注册 / 登录 [腾讯云](https://console.cloud.tencent.com/)，账号需完成实名认证（EdgeOne Pages 要求）。

### 第 1 步：Fork 这个仓库

1. 打开本仓库：<https://github.com/chaizib/short-edgeone>
2. 点右上角 **`Fork`** 按钮。
3. 保持默认选项，点 **`Create fork`**。
4. 等待几秒，你会跳到自己的仓库，地址形如 `https://github.com/你的用户名/short-edgeone`。

> 这一步就是把项目复制到你自己的 GitHub，以后你改什么都不会影响别人。

### 第 2 步：用浏览器生成后台密码

后台需要一个密码，密码要算成特殊格式才能用。**不用装 Node，直接用网页生成**：

1. 打开生成器页面（下面两个地址任选其一）：
   - 项目官方托管：<https://chaizib.github.io/short-edgeone/env-generator.html>
   - 或你部署成功后：**`https://你的域名/env-generator.html`**
2. 在输入框里填一个**至少 12 位**的强密码（字母 + 数字 + 符号混合）。
3. 点 **`生成环境变量`**，页面会算出三个值。
4. 记下这三个值（每个旁边都有「复制」按钮）：

   | Key | Value 长什么样 |
   | --- | --- |
   | `ADMIN_PASSWORD_RECORD` | 一串 `数字字母:一长串字符` |
   | `ADMIN_SESSION_SECRET` | 一长串 64 位字符 |
   | `PUBLIC_BASE_URL` | `https://你的域名`（页面会自动填，不对就手改） |

> [!TIP]
> 这个生成器**完全在你自己的浏览器里计算**，密码不会上传到任何地方，断网也能用。

### 第 3 步：在 EdgeOne 导入你的仓库

1. 打开腾讯云 EdgeOne Makers 控制台：<https://console.cloud.tencent.com/edgeone/makers/>。
2. 点 **`新建项目`** / **`Import`**（导入）。
3. 选择 **GitHub** 作为代码来源，按提示授权 EdgeOne 访问你的 GitHub。
4. 在仓库列表里选中刚才 Fork 的 **`short-edgeone`**。
5. 构建配置保持默认即可（本项目是纯静态 + 云函数，**不需要填构建命令**）：
   - 框架预设：无 / Other
   - 构建命令：留空
   - 输出目录：留空（或填 `/`）
6. **选择加速区域（这一项和域名备案有关，务必看清楚）**：

   | 你的域名情况 | 加速区域该怎么选 |
   | --- | --- |
   | 域名**已完成 ICP 备案**（大陆备案） | 可以选**包含中国大陆**的选项，如「全球」或「中国大陆」，国内访问更快 |
   | 域名**没有备案**，或你用的是 EdgeOne 送的 `*.edgeone.cool` 预览域名 | **必须选「全球（不含中国大陆）」**；选了含大陆的选项会部署失败或域名无法访问 |

   > [!WARNING]
   > 没有备案的域名千万别选「中国大陆 / 全球（含大陆）」。拿不准就先选**「全球（不含中国大陆）」**，等功能跑通、域名备案下来后再回来改。
7. 点 **`开始部署` / `Deploy`**。

稍等 1–2 分钟，部署完成后 EdgeOne 会给你一个预览域名，形如 `https://short-edgeone-xxxx.edgeone.cool`。打开它，应该能看到短链首页 —— 到这里，网站已经能用了。

### 第 4 步：在 EdgeOne 项目里填入三个环境变量

> [!IMPORTANT]
> **变量是填在 EdgeOne，不是 GitHub！这是最容易搞混的地方。**
>
> - ✅ **正确位置**：EdgeOne 控制台 → 你的项目 `short-edgeone` → 左侧菜单 **`设置`** → 设置页里的 **`环境变量`**
> - ❌ **不要去 GitHub**：GitHub 仓库里的 **`Settings`** 不用填任何东西，和这里的密码、密钥**没有关系**
>
> 一句话记住：**GitHub 只负责存代码，密码和密钥全部在 EdgeOne 项目的「设置」里设置。**

1. 打开腾讯云 EdgeOne Makers 控制台 <https://console.cloud.tencent.com/edgeone/makers/>，进入你刚才创建的项目 **`short-edgeone`**。
2. 在项目页面**左侧菜单最下方**点 **`设置`**（英文界面叫 **Settings**），在打开的设置页里往下找到 **`环境变量`** 区块（英文界面叫 **Environment Variables**）。
   - 注意：环境变量**不在左侧菜单里**，它藏在「设置」页面里面；而且这是 **EdgeOne 项目的设置**，不是 GitHub 仓库的 Settings。
3. 在「环境变量」区块里逐个点 **`+新增环境变量`**，把第 2 步记下的三个值填进去（**变量名**填 Key，**变量值**填对应的那串值）：
   - `ADMIN_PASSWORD_RECORD`
   - `ADMIN_SESSION_SECRET`
   - `PUBLIC_BASE_URL` ← 填你的实际域名，比如 `https://short-edgeone-xxxx.edgeone.cool`，或你绑定的自定义域名。**结尾不要带斜杠 `/`**。
4. 点 **`保存`**。

### 第 5 步：重新部署，让密码生效

> [!WARNING]
> 环境变量是在「部署」时写进程序的，**添加完必须重新部署一次**，否则后台还是旧的（没密码）状态。

到项目的 **`部署`** 页，点 **`重新部署`**；或者在 GitHub 里随便改一下文件（比如 README 加个空格），EdgeOne 关联了 GitHub 会自动重建。

### 第 6 步：验证

部署成功后：

| 检查项 | 怎么做 | 预期结果 |
| --- | --- | --- |
| 首页 | 打开 `https://你的域名` | 显示短链首页 |
| 生成短链 | 首页填个网址提交 | 得到 `https://你的域名/xxxx` |
| 跳转 | 打开刚生成的短链 | 跳到目标网址 |
| 后台登录 | 打开 `https://你的域名/admin`，输入第 2 步的密码 | 进入管理后台 |

全部通过，你就拥有了一个完全属于自己的短链服务。🎉

> [!NOTE]
> **以后改了 GitHub 代码会自动部署**：因为第 3 步导入时关联了 GitHub，你只要把改动推送到 `main` 分支，EdgeOne 就会自动重建，不用再手动操作。

---

## 日常使用

### 生成短链

直接在首页输入框填网址即可。也可以用浏览器地址栏访问下面的接口（了解即可）：

```text
POST https://你的域名/create
Content-Type: application/json

{"url":"https://example.com/very/long/path"}
```

返回：

```json
{ "slug": "aB3d", "link": "https://你的域名/aB3d" }
```

想自定义后缀就多传一个字段：`{"url":"...","slug":"hello"}`（2–10 位字母数字）。访问 `https://你的域名/aB3d` 即跳转。

### 管理后台

访问 `https://你的域名/admin`，输入你在第 2 步设置的密码。

- **列表**：短链、目标地址、创建时间、最近访问、访问次数，按最近活动排序（最多 500 条）。
- **删除**：单条删除会同时清掉去重索引，不留垃圾。
- **清理**：设「天数」和「最少访问数」，默认**只预览不删除**；确认后再真正执行。规则：
  - 创建超过 N 天，且「访问数 < 阈值」或「最近访问超过 N 天」→ 删除短链及索引；
  - 超过 N 天的访问日志 → 删除；
  - 已过期的限流键 → 删除。
  - 单次最多删 300 条短链 / 1500 条日志 / 300 个限流键，防止函数超时。

> [!TIP]
> 白嫖姿势：每月进后台点一次「预览」，看看数字，再决定要不要「执行清理」，日志就不会无限吃 1 GB 免费额度。

---

## 安全设计

**公开接口**
- `/create` 按 IP 每小时最多 10 次，超限返回 429 + `Retry-After`；URL 限 2048 字符、仅 http/https；slug 只允许 2–10 位字母数字。
- 内部异常只写控制台日志，不把错误信息回传给客户端；UA / Referer 写日志前截断。
- 短链跳转是设计上的开放重定向，不做额外限制。

**管理后台**
- 密码**不明文存储**：用 `ADMIN_PASSWORD_RECORD`（scrypt 加盐哈希）校验，恒定时间比较；明文密码不进仓库、不进日志。
- 会话是 HMAC-SHA256 签名的无状态 token，放在 `HttpOnly; Secure; SameSite=Strict` Cookie 里，12 小时过期；篡改 token 会因签名校验失败被拒。
- 登录失败 5 次锁定该 IP 15 分钟（按 IP 哈希存键，不落明文 IP）。
- 管理接口全部校验会话，写操作额外校验 `Origin`，防止 CSRF；自定义域名也在放行列表内。
- 后台页面设置 `Cache-Control: no-store`、CSP 等响应头；渲染用户数据用 `textContent`，避免 XSS。

> 若三个环境变量没配全，后台接口一律返回 500/401，**不会降级成无密码访问**。密码丢失只能重新生成并重新部署；旧会话随密钥更换立即失效。

---

## 为什么用 Blob，不用 KV？

| 维度 | EdgeOne KV | EdgeOne Blob（本版采用） |
| --- | --- | --- |
| 运行时 | 仅边缘函数（V8） | 云函数（Node.js 20，可用 npm 与 `node:crypto`） |
| 一致性 | 最终一致，最长 60 秒同步 | 可选**强一致**，写入后立刻可读 |
| 开通门槛 | 需在控制台**申请开通**，未批用不了 | 首次 `getStore` 自动建命名空间，**即开即用** |
| 容量 | 每账号 1 GB，10 个命名空间 | 免费 1 GB，按对象存储计费 |
| 适合场景 | 计数器、配置、低价值缓存 | 结构化记录、需要删除与列表的持久化数据 |

**选 Blob 的三个硬理由：**

1. **白嫖优先**：KV 要申请开通，原作者 README 卡住的原因就是这个；Blob 零审批，部署即可用。
2. **正确性**：创建短链要做「slug 唯一性 + 同 URL 去重」，KV 的最终一致会让刚写入的键读不到，容易重复占空间；Blob 强一致能避免浪费。
3. **安全后台需要 Node 能力**：scrypt 哈希、HMAC 签名、恒定时间比较都依赖 `node:crypto`，边缘 V8 不具备；后台还要 `list()` + `delete()` 回收空间，Blob 更契合。

代价是 Blob 读延迟略高、读-改-写有极小并发竞态，但对个人短链服务完全可接受，清理机制正好补上免费额度的后顾之忧。

---

## 数据存在哪

所有数据都在同一个 `short-links` Blob 命名空间，统一使用**强一致**。首次调用 `getStore` 自动创建，无需手动申请。

| 键 | 内容 | 说明 |
| --- | --- | --- |
| `links/<slug>.json` | 短链的 URL、IP、UA、创建时间、访问数等 | 一条短链，相当于原版 `links` 表的一行 |
| `url-index/<sha256(url)>.json` | `{ slug, url }` | 同 URL 去重；删除短链时同步删除 |
| `logs/<时间戳>-<随机数>.json` | 单次访问的 URL / slug / UA / IP / 时间 | 一次点击一条，可按时间批量清理 |
| `ratelimit/create/<ipHash>:<小时>.json` | `{ count, resetAt }` | `/create` 限流，过期键由清理任务回收 |
| `admin/fail-<ipHash>.json` | `{ count, last, until }` | 后台登录失败锁定计数 |

---

## 与原版的差异

| 项目 | 原版（x-dr/short） | 本专版 |
| --- | --- | --- |
| 前端 | `index.html` + Alpine.js | 原样保留，页脚恢复为原版 `service` |
| 函数目录 | `functions/` | `cloud-functions/`（Makers 云函数，Node.js 20） |
| 数据库 | Cloudflare D1 SQL | EdgeOne Blob，`getStore({ consistency: 'strong' })` |
| 404 页面 | `import page404 from './404.html'` | 内联 HTML 字符串，去掉打包器依赖 |
| SQL 注入风险 | SQL 字符串拼接 | 已消除（无 SQL，键名由校验后的 slug / hash 生成） |
| slug 校验 | 长度 2–10 且非文件后缀 | 收紧为 2–10 位字母或数字，避免路径穿越 |
| 相同 URL 去重 | `SELECT ... WHERE url = ?` | `url-index/<sha256>.json` 索引键 |
| 访问日志 | `logs` SQL 表 | `logs/<时间戳>-<随机数>.json`，一次点击一个文件 |
| 滥用防护 | 无 | `/create` 每 IP 每小时 10 次；URL 最长 2048 字符 |
| 管理后台 | 无 | `/admin`：密码登录 + 列表 + 删除 + 清理 |

---

## 目录结构

```text
short-edgeone/
├── index.html                  # 原版前端（页脚为原版 service）
├── admin.html                  # 管理后台页面
├── env-generator.html          # 浏览器端环境变量生成器（小白用，无需 Node）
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
├── scripts/gen-admin-env.mjs   # 命令行版密钥生成（给有 Node 环境的人备选）
├── package.json
├── LICENSE                     # 原作者 MIT 许可证，未改动
└── README.md
```

> `env-generator.html` 和 `scripts/gen-admin-env.mjs` 生成的值完全等价（同一套 scrypt 参数），前者给浏览器用，后者给命令行用。

---

## 已知限制

- Blob 免费额度 1 GB；日志会持续累积，请用后台清理定期回收。
- 强一致读已覆盖所有读写路径，但极限并发下仍有极小概率竞态（Blob 语义所致）。
- slug 区分大小写；原 D1 数据库中的历史短链不会自动迁移，本项目从空数据开始。
- 限流按 IP 哈希统计，共享出口 IP（公司 / NAT）的用户会共用额度。
- 与原版一样，禁止缩短指向本站同源域名的链接。

---

## 致谢与许可

再次感谢原作者 [x-dr](https://github.com/x-dr) 的 [x-dr/short](https://github.com/x-dr/short)。本项目基于其 MIT 许可证改编，原始版权声明见 [LICENSE](./LICENSE)。EdgeOne 适配部分的改动同样以 MIT 许可证提供。
