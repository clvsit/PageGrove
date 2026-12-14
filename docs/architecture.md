# PageGrove 架构与约定

## 个人版目标架构（M2 起计划实施）

一个本地文件夹对应一个知识库。Markdown 保存正文与页面属性，文件夹决定层级，附件保留原文件。Tiptap JSON 只用于编辑过程。SQLite 保存可重建的索引，丢失索引不应影响笔记、排序和链接。

```mermaid
flowchart LR
  Web[Vue + Tiptap] -->|本机 HTTP| API[NestJS 本地服务]
  Web --> Drafts[(IndexedDB 草稿)]
  API -->|读写| Files[Markdown 和附件]
  Files -->|扫描和变更通知| Index[索引服务]
  Index --> DB[(SQLite)]
  API -->|查询| DB
```

### 启动和目录边界

个人模式由本机用户启动，Web 与 API 在同一台电脑运行。第一版通过启动参数选择根目录，切换目录时重新启动。只监听回环地址，校验 Host、Origin 和本机会话，避免其他网页操作文件。浏览器只能访问已选库，不能通过 HTTP 自行指定任意根目录。检查路径穿越、符号链接和 Windows 目录联接，禁止越界读写。

个人模式独立装配文件服务和就绪检查，无需启动 PostgreSQL、执行迁移或登录。账号模式沿用 M1 的认证和成员检查，不向远程账号开放本机目录。现有迁移和账号数据保留，个人版不向 `page_documents` 写入正文。

### 知识库约定

```text
我的知识库/
├── 首页.md
├── 技术学习/
│   ├── 技术学习.md
│   └── Vue.md
├── assets/
│   └── images/
│       └── example.png
└── .pagegrove/
    ├── config.json
    ├── index.sqlite
    ├── trash/
    └── history/
```

- 普通文件夹可直接展开。同名文件如 `技术学习/技术学习.md` 作为父页正文，只在树中显示一次。叶子页首次添加子页时移入同名目录，保留页面 ID。扫描排除内部目录和附件目录，已有同名目录先检查冲突。
- 新建页使用 YAML Frontmatter 保存稳定的 `id`、`title`、`order`、`tags`、`created`、`updated`。无标题时显示文件名，同级按顺序值和相对路径稳定排序。外部改名保留显式标题。应用内改名同步维护标题、文件名和父页目录。
- 已有 Markdown 无需预处理。缺少 ID 时暂用相对路径定位，新建及改名、排序写入元数据时补充 ID，单独编辑正文时保留源文件的元数据。重复 ID 提示用户处理，禁止按歧义 ID 写入。保留未知字段和语法，无法安全转换时提供源码模式。
- 附件按相对路径引用，例如 `Vue.md` 中的 `../assets/images/example.png`。移动前计算路径变化并检查重名，记录操作步骤和原始内容，支持中断后继续或回滚。回收站保留原路径和子树。
- 页面引用和块标识需能从文件恢复。SQLite 缓存路径、ID、内容哈希、标签、链接和全文索引。启动扫描、文件监听和手动重扫共同维护索引。索引失败时允许按文件浏览并提示重建。
- 备份前先确认草稿已落盘并暂停写入。复制正文、附件、配置、回收站和历史，索引可省略。浏览器草稿不随目录迁移，未提交内容应先单独导出。

### 保存与冲突处理

1. 读取时返回 Markdown 原文及原始字节哈希。编辑器按需解析为 Tiptap JSON。未修改时不重新序列化。
2. 本地草稿按库和页面隔离。每页至多一个保存请求在途，只排队最新编辑。提交 Markdown 与基准哈希，服务端校验路径、大小和文件状态。
3. 本地服务串行处理同一文件的写入，与移动、删除互斥。写入同目录临时文件并刷盘，替换前复核目标内容。基准变化时返回冲突，保留双方内容。替换成功后返回新哈希，旧响应不能清除较新的草稿。
4. 外部编辑器不受服务内部锁约束。哈希检查与替换之间仍有竞争窗口，需保留可恢复副本，结合变更通知与重新读取检测异常。超时后先核对磁盘内容。原文件消失时禁止自动重建。
5. 多文件操作不能依靠 SQLite 事务回滚。重启先检查未完成的操作记录，再重建索引。发现用户在中断后修改过文件时，暂停恢复并提供比较、另存选项。

## 当前实现（M0—M3）

个人模式由 `apps/api/src/personal.ts` 独立启动并提供构建后的 Vue 页面，`vault/` 负责目录扫描、元数据与日志回退。M2 提供只读原文和页面管理，前台每 3 秒轮询一次，手动刷新时强制重读。结构变更请求携带目录版本，路径按当前扫描结果解析。SQLite 索引由扫描结果写入，读取页面时仍以本机文件为准。M3 通过 `GET /api/page` 返回 UTF-8 原文与 SHA-256，`POST /api/page` 提交页面路径、原始哈希和完整正文。保存复用 M2 日志回退，返回新哈希与最新树。单次 JSON 请求上限 8 MiB。自动保存、草稿、历史和链接重写按后续里程碑实施。

个人版 `MarkdownEditor.vue` 保留 BOM、YAML 前缀和换行风格。块模式打开时比较 GFM 渲染结果，写入前再次解析并比较编辑器节点。无法安全解析的文档进入源码模式。顶层块仅在标记后使用独立的 `<!-- pg:block UUID -->` 行。切页销毁当前编辑器，未保存时暂停目录刷新并提醒用户。

以下记录账号模式与工程边界。

## 工程边界

`apps/web` 负责视图、路由、交互和浏览器状态。`features/editor` 封装 Tiptap，接收首次装载的文档并发出 `change` 事件。账号模式的 DocumentEditor 仍仅用于预览。

`apps/api` 负责配置校验、数据库连接、健康检查和业务 HTTP 行为。业务 API 统一进入 `/api/v1`。已有 JSON 请求体上限、Helmet、固定 Web Origin 的 CORS、请求 ID、错误格式和关闭时连接池回收。M1 已实现 auth、accounts 和 workspaces 模块；健康检查与登录显式公开，其他已注册业务路由默认要求有效会话。

`packages/contracts` 只包含浏览器和服务器可共用的类型、常量与 Zod schema，不依赖 Nest、Vue、数据库或环境变量。同时生成 ESM 和 CommonJS，工作空间按依赖顺序构建。`EditorDocument` 只是传输类型，服务端仍需运行时校验节点、属性、深度、块数和大小。

按业务组织模块，尚未实现的业务在落地时创建：

| 业务     | 前端位置                             | 后端模块           | 职责                         |
| -------- | ------------------------------------ | ------------------ | ---------------------------- |
| 账号会话 | `features/auth`                      | `auth`、`accounts` | 登录、会话、管理员创建账号   |
| 工作空间 | `features/workspaces`                | `workspaces`       | 成员、角色、空间切换         |
| 页面     | `features/pages`                     | `pages`            | 页面树、元数据、移动、回收站 |
| 正文     | `features/editor`、`features/drafts` | `documents`        | schema、草稿、版本和保存     |
| 附件     | `features/attachments`               | `attachments`      | 上传、访问鉴权和文件生命周期 |
| 知识连接 | `features/links`、`features/search`  | `links`、`search`  | 引用解析、索引与权限过滤     |

控制器做身份提取、输入校验和响应转换；服务负责权限、业务规则和事务；数据库访问归所属模块。前端不导入 Drizzle schema，远端业务实体不放在全局 Pinia store。

## 现有 PostgreSQL 模型

首个迁移包含用户、工作空间、成员关系及预留的 `pages`、`page_documents` 表。页面表限制父子页面同空间且不能直接自引用，正文表预留 JSONB、revision 和 schema_version。当前没有正式的页面写入接口。

M1 迁移增加 `users.site_role`、`password_credentials`、`sessions`、`auth_rate_limits`。站点角色 admin/user 与空间角色 owner/admin/member 独立，站点管理员不能默认访问其他用户的私有空间。账号创建事务同时写入用户、密码凭据、空间和 owner 成员关系，任一步失败全部回滚。详见 [账号与会话设计](authentication.md)。

## HTTP 与运行约定

成功响应直接返回 DTO；错误统一为：

```json
{
  "error": { "code": "SERVICE_UNAVAILABLE", "message": "Database unavailable" },
  "requestId": "..."
}
```

响应头包含 `x-request-id`，合法传入 ID 继续传播，否则生成 UUID。M1 已提供认证、权限、冲突和校验语义错误码，校验失败可包含 `error.fieldErrors`。内部错误不向客户端暴露堆栈、SQL 或数据库连接串。API 响应使用 `Cache-Control: no-store`。

`GET /api/v1/health/live` 只检查 API 进程；`GET /api/v1/health/ready` 查询真实数据库，失败返回 503。两者均公开，不返回用户数据；前端工作台通过受保护接口加载实际工作空间。

依赖由 lockfile 固定实际版本。Node 固定 22.24.0，pnpm 固定 10.6.3，后续升级独立评审。根 `.env` 不提交，前端只暴露 `VITE_*` 变量。生产通过部署平台注入配置，不使用示例密码。

Drizzle schema、SQL 迁移和快照一并提交。修改 schema 后运行 `pnpm db:generate`，审阅后执行 `pnpm db:migrate`。API 启动不自动改表；已应用迁移不修改，以新迁移修正。

当前 API 和开发服务器绑定本机地址。后续容器部署需增加监听地址配置、反向代理、HTTPS、静态资源和独立迁移任务。Compose 目前只提供本地 PostgreSQL。

## 验证边界

`pnpm check` 覆盖代码规范、格式、类型、HTTP 集成、PGlite 迁移和约束测试，以及生产构建。PGlite 验证迁移 SQL；真实 PostgreSQL 的网络、连接池、生产版本和并发锁需独立验证。

`pnpm test:e2e` 在隔离的内存数据库上启动真实 Nest API 和 Vite，通过桌面及窄屏浏览器验证管理员创建账号、用户登录、空间切换、重命名、越权页面、退出、失效会话及网络错误。测试账号不进入开发或生产数据库。

个人版新增的文件系统与浏览器验收见[开发计划](development-plan.md)。真实 PostgreSQL 验收仅针对账号模式。
