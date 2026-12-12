# PageGrove 架构与约定

## 范围与核心决策

首期面向个人使用，数据库从第一天区分用户、工作空间和成员。首期通过 HTTP 和版本号保存正文，多人同时编辑安排在后续阶段。如果协作被确定为首期核心需求，应在实现保存协议前重新评审正文权威格式。

| 决策     | 当前方案                               | 原因与调整时机                                     |
| -------- | -------------------------------------- | -------------------------------------------------- |
| 工程组织 | pnpm monorepo                          | 前后端共用契约，保持独立构建与运行边界             |
| 服务架构 | NestJS 模块化单体                      | 页面、权限、附件在同一服务中，以模块和事务划分职责 |
| 页面结构 | PostgreSQL 关系表                      | 父页面、工作空间、排序和软删除独立于正文           |
| 正文存储 | 每页一份 Tiptap JSONB                  | 避免同时维护正文树和独立块表                       |
| 正文写入 | HTTP + 乐观版本控制，待实现            | 多个标签页也必须检测覆盖冲突                       |
| 状态管理 | Pinia 管 UI，TanStack Query 管远端数据 | 编辑器维护当前文档，草稿层负责本地恢复             |
| 运行组件 | Web、API、PostgreSQL                   | 对象存储、搜索和协作按里程碑加入                   |

```mermaid
flowchart LR
  Web[Vue Web] -->|共享 DTO 和响应校验| Contracts[contracts]
  API[NestJS API] -->|共享 DTO 和文档类型| Contracts
  Web -->|HTTP /api/v1| API
  Editor[Tiptap 编辑器] -->|正文 JSON| Web
  API -->|Drizzle / pg| DB[(PostgreSQL)]
```

## 工程边界

`apps/web` 负责视图、路由、交互和浏览器状态。`features/editor` 封装 Tiptap，接收首次装载的文档并发出 `change` 事件。当前仅用于预览，没有块 ID 扩展、草稿、保存、页面切换保护或完整正文校验，不能作为正式文档存储入口。

`apps/api` 负责配置校验、数据库连接、健康检查和公共 HTTP 行为。业务 API 统一进入 `/api/v1`。已有 JSON 请求体上限、Helmet、固定 Web Origin 的 CORS、请求 ID、错误格式和关闭时连接池回收。当前只提供健康检查，没有未鉴权的页面读写接口。

`packages/contracts` 只包含浏览器和服务器可共用的类型、常量与 Zod schema，不依赖 Nest、Vue、数据库或环境变量。同时生成 ESM 和 CommonJS，工作空间按依赖顺序构建。`EditorDocument` 只是传输类型，服务端仍需运行时校验节点、属性、深度、块数和大小。

新增业务时再创建以下模块，不提前生成空控制器：

| 业务     | 前端位置                             | 后端模块          | 职责                         |
| -------- | ------------------------------------ | ----------------- | ---------------------------- |
| 账号会话 | `features/auth`                      | `auth`、`users`   | 登录、会话、当前用户         |
| 工作空间 | `features/workspaces`                | `workspaces`      | 成员、角色、空间切换         |
| 页面     | `features/pages`                     | `pages`           | 页面树、元数据、移动、回收站 |
| 正文     | `features/editor`、`features/drafts` | `documents`       | schema、草稿、版本和保存     |
| 附件     | `features/attachments`               | `attachments`     | 上传、访问鉴权和文件生命周期 |
| 知识连接 | `features/links`、`features/search`  | `links`、`search` | 引用解析、索引与权限过滤     |

控制器做身份提取、输入校验和响应转换；服务负责权限、业务规则和事务；数据库访问归所属模块。前端不导入 Drizzle schema，远端业务实体不放在全局 Pinia store。

## 数据模型

首个迁移包含五张表：

| 表               | 作用               | 已有约束                                               |
| ---------------- | ------------------ | ------------------------------------------------------ |
| `users`          | 用户身份基础       | UUID 主键、唯一 email                                  |
| `workspaces`     | 工作空间           | UUID 主键                                              |
| `memberships`    | 用户在空间内的角色 | 空间与用户联合主键、角色枚举                           |
| `pages`          | 页面元数据与树     | 父子页面同空间，禁止直接以自己为父节点                 |
| `page_documents` | 正文权威副本       | 每页一份、非负 revision、正 schema_version、JSONB 对象 |

页面树索引为 `(workspace_id, parent_id, sort_order, id)`。首期使用整数排序，以事务重排同级节点，前端按 `sort_order, id` 稳定排序；规模扩大后再评估 fractional indexing。

`created_at`、`updated_at` 初始值由数据库填充，业务更新必须显式维护 `updated_at`，没有自动触发器。页面删除使用 `deleted_at`，子树行为由服务处理。重命名和移动等元数据写入将在后续迁移中增加版本字段。收藏属于用户与页面的关系。

数据库只防止直接自引用，**不能防止多层循环**。移动页面需要事务内检查祖先，并统一锁定工作空间内的树修改。目标删除状态、成员授权、最后一个 owner、邮箱规范化，以及创建页面与正文的原子性需要业务层实现。

后续按功能增加 `page_links`、`page_versions`、`attachments` 和会话表。JSON 正文是唯一权威数据，搜索、引用和历史索引不能反向覆盖它。

## 可靠保存协议（待实现）

1. 正文块使用稳定 `blockId`：创建、复制、粘贴生成新 ID，移动保留 ID，保存不重新编号。
2. IndexedDB 草稿按用户、工作空间、页面隔离。输入先更新编辑器和本地草稿，再防抖提交。
3. 计划提供 `GET /pages/:id/document` 返回正文、`revision`、`schemaVersion`；`PUT /pages/:id/document` 提交正文与 `expectedRevision`。实施时再加入契约包。
4. 服务端校验权限、删除状态和正文 schema，执行 `UPDATE ... SET content = ..., revision = revision + 1 WHERE page_id = ... AND revision = expectedRevision`，事务提交后才响应成功。
5. 更新零行时区分无权限、页面不存在和版本冲突。冲突返回 409，客户端保留草稿，不自动覆盖远端。
6. 客户端每页至多一个保存请求在途，队列保留最新内容。响应关联编辑序号；存在新编辑时旧响应不能将状态标为“已保存”。
7. 网络超时也可能意味着服务器已提交，必须设计确定的恢复方式，必要时引入请求幂等键和提交记录。
8. 页面切换、关闭标签页和离线依赖本地草稿恢复，不依赖卸载回调完成网络写入。删除或撤权后停止上传，未提交内容可导出。

这些是后续设计，当前没有实现保存。编辑器 schema 升级必须有迁移规则，不能直接用新 schema 解析旧正文后静默丢弃节点。

## HTTP 与运行约定

成功响应直接返回 DTO；错误统一为：

```json
{
  "error": { "code": "SERVICE_UNAVAILABLE", "message": "Database unavailable" },
  "requestId": "..."
}
```

响应头包含 `x-request-id`，合法传入 ID 继续传播，否则生成 UUID。业务落地后增加语义错误码和字段校验信息。内部错误不向客户端暴露堆栈、SQL 或数据库连接串。

`GET /api/v1/health/live` 只检查 API 进程；`GET /api/v1/health/ready` 查询真实数据库，失败返回 503。前端工作台显示存活状态，不能据此判断数据库或迁移已就绪。

依赖由 lockfile 固定实际版本。Node 固定 22.24.0，pnpm 固定 10.6.3，后续升级独立评审。根 `.env` 不提交，前端只暴露 `VITE_*` 变量。生产通过部署平台注入配置，不使用示例密码。

Drizzle schema、SQL 迁移和快照一并提交。修改 schema 后运行 `pnpm db:generate`，审阅后执行 `pnpm db:migrate`。API 启动不自动改表；已应用迁移不修改，以新迁移修正。数据库保存正文和关系，附件字节由对象存储承载。

当前 API 和开发服务器绑定本机地址。后续容器部署需增加监听地址配置、反向代理、HTTPS、静态资源和独立迁移任务。Compose 目前只提供本地 PostgreSQL。

## 权限和协作演进

业务入口从会话获取当前用户，通过成员关系限制工作空间，不能依赖客户端传入 `userId` 或仅凭页面 UUID 授权。搜索、反向链接、附件、导出和历史版本执行同等授权。

协作阶段按页持久化 Yjs 二进制状态，使其成为权威正文，JSON 和纯文本改为派生数据。需要一次性迁移、停用旧 HTTP 写入和回退策略，不能在每次连接时由 JSON 重建 Yjs 文档。[Hocuspocus 持久化说明](https://tiptap.dev/docs/hocuspocus/guides/persistence)

## 验证边界

`pnpm check` 覆盖代码规范、格式、类型、HTTP 集成、PGlite 迁移和约束测试，以及生产构建。PGlite 验证迁移 SQL；真实 PostgreSQL 的网络、连接池、生产版本和并发锁需独立验证。

保存功能加入浏览器断网、刷新、中文输入、标签页冲突和草稿恢复测试。上线前增加真实数据库集成与备份恢复演练，不能用静态构建通过替代。
