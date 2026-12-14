# PageGrove

<!-- impeccable:product-schema 1 -->

## Platform

web

## Product Purpose

构建本地优先的个人 Markdown 知识库，支持文件夹管理、块编辑、源码编辑和可靠保存。

## Users

主要用户是用本机文件夹记录和整理知识的个人。已有账号模式另由站点管理员管理账号。

## Capabilities and Constraints

- M2 起优先开发个人模式，直接打开本地目录，无需账号或 PostgreSQL。
- Markdown 与附件可独立使用，SQLite 索引可重建。外部编辑冲突时保留双方内容。

以下约束适用于已有 M1 账号模式。

- 用户已确认：不开放自助注册，采用邮箱密码登录。
- 用户已确认：需要站点管理员角色与网页账号管理入口。
- 站点管理员与工作空间 owner 是不同权限。
- M1 创建账号时同时创建个人空间和 owner 成员关系。
- 首个管理员通过服务器上的交互式引导命令创建。
- 邮件验证、密码找回、邀请和页面业务不属于 M1。

## Evidence on Hand

产品讨论、架构与开发计划位于 docs；现有 Vue 界面定义了 PageGrove 品牌和基础布局。没有真实用户数据，测试数据不得冒充生产内容。

## Product Principles

- 数据可靠性优先。
- 工作空间数据必须经过服务端授权。
- 账号及身份凭据不保存在浏览器持久存储。
