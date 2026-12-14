# PageGrove

PageGrove 是面向个人的本地 Markdown 知识库。**M3 支持块编辑、Markdown 源码编辑和手动保存**。使用 Ctrl+S 或 Cmd+S 保存到本地文件，自动保存和草稿恢复将在 M4 实现。

## 启动个人版

使用 pnpm 10.6.3 和项目指定的 Node 22.24.0。在仓库根目录执行以下命令，将示例路径替换为自己的笔记目录。个人版无需登录、配置 .env、安装 Docker 或启动 PostgreSQL。

```sh
pnpm install
pnpm personal "D:/Notes"
```

打开 [http://127.0.0.1:4311](http://127.0.0.1:4311)。目录不存在时自动创建。按 Ctrl+C 停止服务，切换目录时重新启动。代码未变时可用 `pnpm personal:start "D:/Notes"` 跳过构建。Node 22 可能打印 SQLite 实验性功能提示。

- 打开已有目录时会创建 `.pagegrove/` 存放索引、回收站和操作记录，不改写已有 Markdown。根目录的 `assets/` 留给附件。可在停服后删除 `.pagegrove/index.sqlite`，下次扫描会重建。
- 页面树将 `工作/工作.md` 显示为父页。添加首个子页会把 `工作.md` 移到这个位置。移动、改名和删除文件夹会带上其中所有文件，包含未显示的文件。M2 尚不会自动改写正文中的相对链接。
- 重命名和排序会修改 YAML 元数据，缺少 ID 时会补上。排序值相同时可能更新相邻页面。普通文件夹需要记录顺序时会创建同名 Markdown。外部修改在网页可见时每 3 秒检查一次，也可点击重新扫描。
- 回收站按原路径恢复，父目录必须存在且目标不能被占用。异常中断后重启会尝试回退。若提示恢复冲突，请先备份整个目录并检查 `.pagegrove/pending` 和冲突文件，保留操作记录。

## 编辑笔记

- 在空段落输入 `/` 选择块类型，或使用工具栏编辑标题、列表、任务、引用、代码、分割线和简单表格。点击目标块后，拖动「拖动当前块」到另一块的上半部或下半部进行排序。嵌套列表作为整个顶层块移动。
- 「标记引用块」给选定的顶层块加上唯一标识，移动时保留，复制时重新生成。普通块不会自动添加标识。
- 「源码」可编辑完整文件，包括 YAML。图片、原始 HTML 和无法安全往返转换的内容会优先用源码打开。块编辑可能规范化 Markdown 排版，未修改时切换模式不会写文件。
- 看到「未保存」时请手动保存。编辑期间暂停目录刷新，切页或离开时提醒。若磁盘文件已变化，先用「下载」保留当前副本，再重新打开原页对照处理。关闭浏览器前请确认已保存。

## 当前技术与目录

采用 pnpm workspace 和模块化单体。

```text
PageGrove/
├── apps/
│   ├── web/                 # Vue + Vite + Router + Pinia + TanStack Query
│   │   └── src/features/    # auth、workspaces、editor 等业务功能
│   └── api/                 # NestJS + Drizzle + node-postgres
│       ├── src/             # personal、vault、auth、accounts、workspaces
│       ├── drizzle/         # 提交到 Git 的 SQL 迁移及快照
│       └── test/            # HTTP 集成、配置校验和数据库迁移测试
├── packages/contracts/     # 共享 DTO、Zod 校验和文档传输类型
├── scripts/                # 跨平台开发辅助脚本
├── docs/                   # 架构、计划和最初讨论
├── compose.yaml            # 本地 PostgreSQL 18，持久化数据卷
└── .github/workflows/      # 安装、检查、测试和构建
```

## 本地启动（当前 M1 账号模式）

需要 pnpm 10.6.3、Docker Desktop（或可访问的 PostgreSQL）。推荐 Node 22.24.0；Vite 要求 Node 至少 22.12。`.npmrc` 让 pnpm 自动下载并使用项目指定的 Node，不修改系统 Node。[Vite 运行环境要求](https://vite.dev/guide/)

```sh
pnpm install
pnpm env:init
pnpm db:up
pnpm db:migrate
pnpm auth:bootstrap
pnpm dev
```

首次迁移前等待数据库启动。`pnpm env:init` 仅在 `.env` 不存在时复制模板，不覆盖已有配置。

首次启动通过 `pnpm auth:bootstrap` 在交互终端创建站点管理员，密码输入不回显，且不接受密码命令行参数。已有管理员时此命令会拒绝重复引导。之后使用网页“账号管理”创建其他账号，每个账号自动获得个人空间。没有默认管理员账号或默认密码。

没有 Docker 时可以直接使用现有 PostgreSQL，调整根目录 `.env` 中的 `DATABASE_URL`，跳过 `pnpm db:up`。若修改容器用户名、密码、数据库名或映射端口，请同步调整 `DATABASE_URL`；这些初始化变量不会修改已有数据卷中的数据库配置。

- 前端：[http://localhost:5173](http://localhost:5173)
- 管理后台：[http://localhost:5173/admin/users](http://localhost:5173/admin/users)，仅站点管理员可访问。
- 编辑器预览：[http://localhost:5173/playground](http://localhost:5173/playground)
- API 存活检查：[http://localhost:3000/api/v1/health/live](http://localhost:3000/api/v1/health/live)
- 数据库就绪检查：[http://localhost:3000/api/v1/health/ready](http://localhost:3000/api/v1/health/ready)

`pnpm dev` 会先构建共享包，然后同时监听共享包、API 和 Web。单独启动某个应用前，先执行一次 `pnpm --filter @pagegrove/contracts build`。API 无数据库连接也可以通过存活检查，数据库不可用时就绪检查返回 503。

开发服务器和数据库端口默认仅监听本机。根 `.env` 不提交；前端构建只暴露 `VITE_*` 变量。开发代理将 `/api` 转发至 `API_PORT`，浏览器通过相对路径调用后端。

请使用 `WEB_ORIGIN` 中配置的前端地址访问（默认 `http://localhost:5173`）。修改主机名、协议或端口时同步修改配置，登录等写入请求会严格验证来源。`SESSION_TTL_HOURS` 默认 168 小时，生产的 `WEB_ORIGIN` 必须为 HTTPS。

## 常用命令

| 命令                                 | 用途                                                 |
| ------------------------------------ | ---------------------------------------------------- |
| `pnpm check`                         | 代码规范、格式、类型、测试及生产构建                 |
| `pnpm test:e2e`                      | 桌面与窄屏个人版及账号流程，使用临时目录和隔离数据库 |
| `pnpm auth:bootstrap`                | 创建首个站点管理员，无默认凭据                       |
| `pnpm dev:web` / `pnpm dev:api`      | 单独启动前端 / 后端                                  |
| `pnpm build`                         | 按依赖顺序构建共享包及应用                           |
| `pnpm --filter @pagegrove/api start` | 启动已构建的 API                                     |
| `pnpm format`                        | 格式化源码及文档                                     |
| `pnpm db:generate`                   | 修改 schema 后生成待审核迁移                         |
| `pnpm db:migrate`                    | 执行已提交迁移，不在 API 启动时自动迁移              |
| `pnpm db:studio`                     | 打开 Drizzle 数据浏览工具                            |
| `pnpm db:down`                       | 停止数据库容器，保留数据卷                           |

`pnpm test` 不需要 Docker：使用 PGlite 执行真实迁移和账号事务，覆盖重复创建、完整回滚、跨空间权限、CSRF、会话过期与限流；健康检查另覆盖数据库故障。上线前仍需对真实 PostgreSQL、备份恢复及并发事务进行验证。

浏览器测试在 Windows 默认使用已安装的 Edge；没有 Edge 或在其他系统上，先执行 `pnpm --filter @pagegrove/web exec playwright install chromium`，Windows 再设置 `PLAYWRIGHT_CHANNEL=chromium`。CI 自动安装 Chromium。测试会启动 4300 / 4173 / 4312 端口的临时服务，不使用 `.env` 中的真实数据库，测试账号只存在于内存中。

生产部署需补充 HTTPS、反向代理、静态站点 history 路由回退及 `/api` 转发。当前 Compose 只用于本地数据库，尚未提供生产部署模板。

## 项目文档

- [架构与数据约定](docs/architecture.md)
- [后续开发计划与验收条件](docs/development-plan.md)
- [M1 账号、会话与管理后台](docs/authentication.md)
- [最初会话与技术选型](docs/product-context.md)：完整保留原 README 内容。
