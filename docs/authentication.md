# M1 账号、会话与管理后台

## 交付范围

用户已确认不开放自助注册，邮箱密码登录；账号由站点管理员通过网页后台创建。创建操作同时建立用户、密码凭据、个人工作空间和 owner 成员关系，整个过程使用一个数据库事务。

目前支持账号列表、分页及创建普通用户或站点管理员；不包含账号编辑、禁用、删除、密码修改/找回、邮件验证和成员邀请。没有默认管理员或固定初始密码。

## 首次使用

1. 配置根 `.env` 的 `DATABASE_URL`、`WEB_ORIGIN`，启动 PostgreSQL。
2. 执行 `pnpm db:migrate`，包含 `0000` 基础迁移和 `0001` 账号迁移。
3. 在交互终端执行 `pnpm auth:bootstrap`，输入管理员邮箱、姓名和密码并确认。密码不回显、不写入参数和输出；不支持通过管道提供密码。
4. `pnpm dev` 后访问配置的前端地址（默认 `http://localhost:5173`），登录进入“账号管理”。

引导命令通过事务级 advisory lock 和管理员存在检查防止重复初始化。已有管理员时请使用网页后台创建后续账号。失败不会覆盖现有账号或重置密码。

本次按用户选择不安装本机数据库。完整迁移与账号流程由内存 PGlite 隔离测试覆盖，真实 PostgreSQL 部署和首次账号创建留待数据库配置后验证。

## 两种独立权限

| 范围 | 角色          | 行为                                               |
| ---- | ------------- | -------------------------------------------------- |
| 站点 | user          | 登录、访问自己的成员空间                           |
| 站点 | admin         | 额外允许查询账号列表和创建账号，包括其他站点管理员 |
| 空间 | member        | 读取所属空间                                       |
| 空间 | admin / owner | 额外允许修改空间名称                               |

站点管理员没有其他用户私有空间的隐式访问权。普通用户即使是自己空间的 owner 也不能创建账号。用户身份取自数据库会话，空间权限取自成员表，不能通过请求体传入身份或角色获得授权。

`SessionGuard` 全局保护已注册业务路由；`Public()` 仅用于登录和健康检查。`SiteRoles` 限制管理后台；`WorkspaceGuard` 检查当前用户与目标空间的关系。未知和不可访问空间统一返回 404，非法 UUID 同样处理。名称更新在 UPDATE 条件中再次检查修改权限，避免只依赖先前 Guard 的结果。

## 密码和会话

Node 22 使用内置异步 scrypt，参数 N=32768、r=8、p=3、16 字节随机盐、64 字节派生密钥，参数及盐与哈希共同编码；比较使用 `timingSafeEqual`。选择内置实现避免另加本机编译依赖，参数对应 [OWASP 的 scrypt 配置](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)。未知账号仍执行同等密码派生成本，并与错误密码返回相同提示。

邮箱在输入校验时 trim 并转为小写，唯一约束处理并发重复创建。新密码要求 12—128 个字符，不 trim、不静默截断；新账号列表和响应均不包含密码哈希。

会话为 32 字节安全随机 token，数据库只存其 SHA-256 哈希。CSRF token 另行随机生成，随会话响应进入浏览器内存；会话 token 只进入 HttpOnly Cookie，不进入 localStorage / sessionStorage 或响应正文。

会话绝对有效期由 `SESSION_TTL_HOURS` 控制，默认 168 小时、可配置 1—720 小时，不做滑动续期。重新登录会替换并撤销当前浏览器携带的旧 token，不影响其他浏览器的会话。退出删除服务端会话并清除同名 Cookie；过期会话在每次请求时拒绝，并在后续成功登录时清理。

开发 Cookie 为 `pagegrove_session`；生产使用 `__Host-pagegrove_session`，配置 Secure、HttpOnly、SameSite=Lax、Path=/ 且不设置 Domain。生产的 `WEB_ORIGIN` 必须为 HTTPS。生产 Cookie 需要实际 HTTPS 部署，不可用普通 HTTP 页面验证登录。

## CSRF 与登录限流

所有已注册写入接口要求精确匹配 `WEB_ORIGIN` 的 Origin、`X-PageGrove-Client: web` 和 JSON Content-Type；已登录写入额外要求匹配当前会话的 `X-CSRF-Token`。登录本身也检查来源和自定义头，防止登录 CSRF。缺失来源、`Origin: null` 和外站请求均拒绝。该设计结合来源验证、自定义头和会话 token，参照 [OWASP CSRF 防护说明](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)。

登录次数存储在 PostgreSQL，以哈希后的来源 IP 和规范化邮箱分别计数，固定 15 分钟窗口：每 IP 最多 60 次，每邮箱最多 10 次；成功登录也计数。计数用原子 UPSERT，超过限制返回 429、`LOGIN_RATE_LIMITED` 和 `Retry-After: 900`，不通过重启 API 清零。历史窗口在后续登录时清理。

当前不信任客户端提供的 `X-Forwarded-For`，IP 按实际连接统计。开发代理或生产反向代理后的用户会共享代理 IP 计数；M5 部署时需显式配置受信代理及其覆盖转发头的行为，再实现真实客户端 IP 的可靠传递，不能直接信任任意转发头。

## API

所有路径以 `/api/v1` 开头：

| 方法与路径                       | 权限               | 说明                                                    |
| -------------------------------- | ------------------ | ------------------------------------------------------- |
| `POST /auth/login`               | 来源校验           | 邮箱、密码；返回用户、CSRF token、过期时间并设置 Cookie |
| `GET /auth/session`              | 有效会话           | 当前用户与会话信息                                      |
| `POST /auth/logout`              | 会话 + CSRF        | 撤销当前会话，204                                       |
| `GET /admin/users?page=1`        | 站点 admin         | 每页 20 个账号及总数                                    |
| `POST /admin/users`              | 站点 admin + CSRF  | 邮箱、姓名、密码、站点角色，默认 user                   |
| `GET /workspaces`                | 有效会话           | 当前用户的空间，不接受查询其他用户                      |
| `GET /workspaces/:workspaceId`   | 空间成员           | 空间详情和当前成员角色                                  |
| `PATCH /workspaces/:workspaceId` | owner/admin + CSRF | 修改名称，1—80 个字符                                   |

没有公开注册接口。业务错误使用统一 envelope；常见 code 为 `AUTH_REQUIRED`、`INVALID_CREDENTIALS`、`FORBIDDEN`、`WORKSPACE_NOT_FOUND`、`EMAIL_IN_USE`、`VALIDATION_ERROR`、`CSRF_REJECTED`、`LOGIN_RATE_LIMITED`。

## 前端与验证

会话和远端数据使用 TanStack Query，空间选择属于内存 UI 状态。登录与退出会取消旧查询并清空缓存，避免跨账号残留；受保护请求返回 401 时进入登录页并提示失效。回跳地址仅接受站内路径。网络故障提供重试，不将其显示为密码错误。

`pnpm test` 验证真实迁移 SQL、哈希凭据登录、数据库事务、并发重复邮箱、跨空间与站点角色、撤权、CSRF、Cookie、安全限流和会话撤销。`pnpm test:e2e` 用隔离 API/PGlite 和真实浏览器验证完整管理员/用户流程及窄屏状态，不需要 Docker，不写入真实数据库。CI 会运行两组测试；本次只报告本机实际执行的结果。
