# M1 账号与工作空间

Mode: Operate。沿用现有 PageGrove 界面，扩展登录表单、空间选择与账号管理，不重设计编辑器。

## Direction contract

THESIS: 让用户完成登录，让站点管理员明确地创建账号；权限不足和连接失败必须有可恢复的状态。

OWN-WORLD: 继承浅色背景、深绿操作色、系统中文字体、左侧导航和简洁表单。没有新增营销资产。

STORY: 未登录访问受保护页面时进入登录；登录后进入个人空间；只有站点管理员能看到和使用账号管理入口。

FIRST VIEWPORT: 登录页为单列表单，邮箱与密码在提交按钮之前，错误紧邻表单。账号管理页为创建表单与可分页账号列表，窄屏按阅读顺序堆叠。

FORM: seed: none (unavailable)。上下文引擎不可用，按用户明确的 M1 功能范围继承现有应用结构。

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
