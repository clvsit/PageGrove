# PageGrove

基于 Vue 3、Tiptap、NestJS 和 PostgreSQL 的知识笔记应用。先完成页面树、块编辑和可靠保存，再扩展双向链接、搜索、协作与多维表格。

当前交付的是**可开发的基础工程**：前后端启动入口、编辑器预览、共享契约、数据库 schema 与迁移、检查脚本及 CI。登录、页面业务接口、自动保存和文件上传尚未实现；编辑器预览内容不会保存。

## 技术与目录

采用 pnpm workspace 和模块化单体。

```text
PageGrove/
├── apps/
│   ├── web/                 # Vue + Vite + Router + Pinia + TanStack Query
│   │   └── src/features/    # 按业务组织，当前有 editor、health
│   └── api/                 # NestJS + Drizzle + node-postgres
│       ├── src/             # 配置、数据库、健康检查和公共 HTTP 能力
│       ├── drizzle/         # 提交到 Git 的 SQL 迁移及快照
│       └── test/            # HTTP 集成、配置校验和数据库迁移测试
├── packages/contracts/     # 共享 DTO、Zod 校验和文档传输类型
├── scripts/                # 跨平台开发辅助脚本
├── docs/                   # 架构、计划和最初讨论
├── compose.yaml            # 本地 PostgreSQL 18，持久化数据卷
└── .github/workflows/      # 安装、检查、测试和构建
```

## 本地启动

需要 pnpm 10.6.3、Docker Desktop（或可访问的 PostgreSQL）。推荐 Node 22.24.0；Vite 要求 Node 至少 22.12。`.npmrc` 让 pnpm 自动下载并使用项目指定的 Node，不修改系统 Node。[Vite 运行环境要求](https://vite.dev/guide/)

```sh
pnpm install
pnpm env:init
pnpm db:up
pnpm db:migrate
pnpm dev
```

首次迁移前等待数据库启动。`pnpm env:init` 仅在 `.env` 不存在时复制模板，不覆盖已有配置。

没有 Docker 时可以直接使用现有 PostgreSQL，调整根目录 `.env` 中的 `DATABASE_URL`，跳过 `pnpm db:up`。若修改容器用户名、密码、数据库名或映射端口，请同步调整 `DATABASE_URL`；这些初始化变量不会修改已有数据卷中的数据库配置。

- 前端：[http://localhost:5173](http://localhost:5173)
- 编辑器预览：[http://localhost:5173/playground](http://localhost:5173/playground)
- API 存活检查：[http://localhost:3000/api/v1/health/live](http://localhost:3000/api/v1/health/live)
- 数据库就绪检查：[http://localhost:3000/api/v1/health/ready](http://localhost:3000/api/v1/health/ready)

`pnpm dev` 会先构建共享包，然后同时监听共享包、API 和 Web。单独启动某个应用前，先执行一次 `pnpm --filter @pagegrove/contracts build`。API 无数据库连接也可以通过存活检查，数据库不可用时就绪检查返回 503。

开发服务器和数据库端口默认仅监听本机。根 `.env` 不提交；前端构建只暴露 `VITE_*` 变量。开发代理将 `/api` 转发至 `API_PORT`，浏览器通过相对路径调用后端。

## 常用命令

| 命令                                 | 用途                                    |
| ------------------------------------ | --------------------------------------- |
| `pnpm check`                         | 代码规范、格式、类型、测试及生产构建    |
| `pnpm dev:web` / `pnpm dev:api`      | 单独启动前端 / 后端                     |
| `pnpm build`                         | 按依赖顺序构建共享包及应用              |
| `pnpm --filter @pagegrove/api start` | 启动已构建的 API                        |
| `pnpm format`                        | 格式化源码及文档                        |
| `pnpm db:generate`                   | 修改 schema 后生成待审核迁移            |
| `pnpm db:migrate`                    | 执行已提交迁移，不在 API 启动时自动迁移 |
| `pnpm db:studio`                     | 打开 Drizzle 数据浏览工具               |
| `pnpm db:down`                       | 停止数据库容器，保留数据卷              |

`pnpm test` 不需要 Docker：迁移测试使用 PGlite 执行已提交 SQL；HTTP 测试模拟数据库故障，检查就绪状态与错误响应。上线前仍需对真实 PostgreSQL、备份恢复及并发事务进行验证。

生产部署需补充 HTTPS、反向代理、静态站点 history 路由回退及 `/api` 转发。当前 Compose 只用于本地数据库，尚未提供生产部署模板。

## 项目文档

- [架构与数据约定](docs/architecture.md)
- [后续开发计划与验收条件](docs/development-plan.md)
- [最初会话与技术选型](docs/product-context.md)：完整保留原 README 内容。
