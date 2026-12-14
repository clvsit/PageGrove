---
name: PageGrove
description: 现有 Web 应用的界面样式与交互记录
colors:
  action-green: '#28664c'
  body-text: '#263b32'
  canvas: '#fbfcf8'
  surface: '#fff'
  sidebar: '#f0f3ec'
  brand-green: '#254b35'
  secondary-text: '#345646'
  secondary-border: '#ccd8cf'
  input-border: '#a4b49f'
  divider: '#dce5d5'
  navigation-active: '#dfe8d8'
  button-pressed: '#dcebdd'
  muted-text: '#687665'
  lead-text: '#627365'
  field-invalid: '#a03629'
  error-text: '#9c3024'
  success-text: '#246044'
  notice-text: '#765723'
  notice-background: '#fcf3df'
  notice-border: '#e8dbb7'
  focus-outline: '#a16d32'
  selection-background: '#d2e4cb'
  selection-text: '#1c3d29'
typography:
  body:
    fontFamily: "Inter, 'Segoe UI', 'Microsoft YaHei', sans-serif"
    lineHeight: 1.7
  page-heading:
    fontSize: 'clamp(26px, 3vw, 38px)'
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: '-0.03em'
  auth-heading:
    fontSize: '28px'
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: '-0.03em'
  section-heading:
    fontSize: '18px'
    fontWeight: 600
  brand:
    fontSize: '24px'
    fontWeight: 700
  field-label:
    fontSize: '14px'
    fontWeight: 600
  feedback:
    fontSize: '14px'
  muted:
    fontSize: '13px'
  eyebrow:
    fontSize: '12px'
    letterSpacing: '0.12em'
rounded:
  navigation: '6px'
  control: '7px'
  notice: '8px'
  editor: '10px'
  card: '12px'
spacing:
  field-gap: '7px'
  navigation-gap: '8px'
  form-gap: '20px'
  card-padding: '24px'
  account-columns-gap: '48px'
components:
  button-primary:
    backgroundColor: '{colors.action-green}'
    textColor: 'white'
    rounded: '{rounded.control}'
    padding: '7px 13px'
  button-secondary:
    backgroundColor: 'transparent'
    textColor: '{colors.secondary-text}'
    rounded: '{rounded.control}'
    padding: '7px 13px'
  button-pressed:
    backgroundColor: '{colors.button-pressed}'
  input:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.body-text}'
    rounded: '{rounded.control}'
    padding: '10px 12px'
    width: '100%'
  select:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.body-text}'
    rounded: '{rounded.control}'
    padding: '10px 12px'
    width: '100%'
  navigation-link:
    textColor: '{colors.action-green}'
    rounded: '{rounded.navigation}'
    padding: '8px 12px'
  navigation-link-active:
    backgroundColor: '{colors.navigation-active}'
  notice:
    backgroundColor: '{colors.notice-background}'
    textColor: '{colors.notice-text}'
    rounded: '{rounded.notice}'
    padding: '12px 16px'
  card:
    backgroundColor: '{colors.surface}'
    rounded: '{rounded.card}'
    padding: '{spacing.card-padding}'
  editor:
    backgroundColor: '{colors.surface}'
    rounded: '{rounded.editor}'
---

# Design System: PageGrove

## Overview

本记录从现有 Vue 模板和全局 CSS 提取，覆盖应用外壳、登录、工作空间、账号管理、错误页面及编辑器预览。M1 沿用现有浅色页面、绿色操作控件、左侧导航和表单结构。

主要事实来源为 `apps/web/src/styles.css`、`apps/web/src/App.vue` 和 `apps/web/src/views/*.vue`；范围依据 `PRODUCT.md` 与 `.impeccable/surfaces/auth.md`。审阅截图中的账号、空间和邮箱均为测试数据，不代表生产内容。未确认的品牌隐喻、审美偏好及颜色命名主张不在本记录中。

## Colors

### Primary

- `action-green` 用于主要按钮、链接、复选框强调色与输入光标；`brand-green` 用于 PageGrove 品牌字样。
- 次要按钮使用透明底、`secondary-text` 文字和 `secondary-border` 边框。
- 选中的导航项使用 `navigation-active`；工具栏的 `aria-pressed="true"` 按钮使用 `button-pressed`。

### Neutral

- `canvas` 为页面底色，`sidebar` 为侧栏底色，`surface` 为输入框、卡片和编辑器底色。
- `body-text` 为默认文字，`lead-text` 用于引导段落，`muted-text` 用于 `.muted` 辅助文字。表头、邮箱与品牌副标题各保留源样式中的独立灰绿色，未合并为统一色阶。
- `input-border` 标识输入框边界，`divider` 用于表格行、设置分区、卡片和编辑器边界。

### Feedback

- 无效输入框使用 `field-invalid` 边框；字段与表单错误使用 `error-text`，成功反馈使用 `success-text`。
- 提示块组合 `notice-text`、`notice-background` 和 `notice-border`；用于会话失效、角色说明和编辑器预览提醒。
- 键盘焦点使用 `focus-outline`；文本选择使用 `selection-background` 与 `selection-text`。

## Typography

全局字体栈、行高及各层级值以 frontmatter 为准。按钮、输入框与下拉框继承字体；没有 `@font-face` 或独立中文字体下载。正文未声明 `font-size`，保留浏览器默认值，不把它记录成显式项目 token。

- **Page heading**：页面主标题使用响应式字号；登录和连接错误页的主标题使用固定的 `auth-heading` 字号。
- **Section heading**：设置项、创建账号及账号列表标题使用 `section-heading`。
- **Brand**：PageGrove 名称使用 `brand`；侧栏副标题另用 12px、400 字重。
- **Field label / Feedback**：字段标签使用 `field-label`，错误、成功和提示正文使用 `feedback`。
- **Muted / Eyebrow**：辅助说明使用 `muted`；编辑器预览的眉题使用 `eyebrow`。
- 表格正文为 14px，表头与账号邮箱为 13px；顶栏和分页为 13px。

## Layout

应用外壳为两列网格：侧栏 236px，内容区 `minmax(0, 1fr)`；收起侧栏后为单列。侧栏内边距为 `32px 22px`，顶栏为可换行的 flex 行，间距 18px、内边距 `16px 28px`。

常规页面宽度为 `min(960px, 100%)`，居中，内边距 `64px 40px`。账号管理页宽度为 `min(1180px, 100%)`，创建表单与列表采用 `minmax(240px, 340px) minmax(0, 1fr)` 两列，列间距使用 `account-columns-gap`，上边距 36px。

登录与连接错误页最小高度为 `100dvh`，内边距 `64px 24px`，内容垂直居中；表单宽度为 `min(420px, 100%)`。表单使用网格和 `form-gap`，标签与字段使用 `field-gap`。空间重命名采用可换行 flex 表单，间距 14px，字段基宽 240px、最大宽度 480px，提交按钮最小高度 46px。

在 `max-width: 1050px`，账号管理改为单列，创建表单在列表之前，间距 40px。在 `max-width: 720px`，应用外壳改为单列，侧栏位于内容上方，导航改为横向 flex，侧栏说明隐藏；页面内边距改为 `36px 20px`，顶栏改为 `12px 20px`。现有双列 `.cards` 网格也在此断点改为单列。

表格外层允许横向滚动；工作空间标题、邮箱、错误文本和用户标签允许长文本折行。网格与字段通过 `min-width: 0` 避免内容撑开容器。

## Elevation & Depth

现有样式没有 `box-shadow`、渐变、模糊或浮层阴影。层级由页面、侧栏和白色表面的底色差异，以及 1px 边框与分隔线表达。没有显式 `transition` 或动画 token；按钮悬停直接应用 `filter: brightness(0.94)`。

## Shapes

圆角用途以 frontmatter 为准：导航和代码块使用 `navigation`，按钮及输入控件使用 `control`，提示块使用 `notice`，编辑器使用 `editor`，卡片使用 `card`。控件、卡片、提示块和编辑器边框为 1px 实线；编辑器外层裁切溢出内容。引用块另以 3px 左边框和 18px 左内边距区分。

## Components

- **Buttons**：主要动作采用实底按钮，次要动作采用透明底边框按钮；按钮式链接复用 `.button`。可用按钮和按钮式链接悬停时降低亮度。禁用按钮透明度为 0.5，光标为 `default`；提交期间显示对应“正在…”文本并禁用相关控件。没有单独的 `:active` 视觉覆盖；编辑器切换按钮通过 `aria-pressed` 表达选中态。
- **Inputs and selects**：白色底、全宽、1px 边框，使用明确可见的标签。无效字段通过 `aria-invalid` 边框与紧邻的错误文字表达；有关联说明时使用 `aria-describedby`。复选框尺寸为 18px，标签行间距 8px；登录提供“显示密码”复选框。
- **Navigation**：侧栏包含品牌、工作空间下拉框与导航。当前路由使用选中背景；账号管理入口按站点角色显示。顶栏提供可收起导航和退出登录按钮，收起按钮使用 `aria-expanded` 与 `aria-controls`。
- **Feedback**：错误使用紧邻操作的文字及 `role="alert"`，成功和加载反馈使用状态文字及相应 `role="status"`；可恢复的加载失败提供重试按钮。提示块保留文字、底色和边框三种区分方式。
- **Account table and pagination**：表格含用户与站点角色两列，姓名与邮箱在同一格内纵向排列。单元格内边距为 `14px 10px`，第一列去掉左内边距；行底边框作分隔。表格有供辅助技术读取的 caption；分页按钮在边界或请求中禁用。
- **Cards**：已有 `.card` 基础样式为白底、边框和内边距，标题去掉上外边距；本次 M1 表单与账号列表直接放置于页面分区，未增加卡片包裹。
- **Editor preview**：编辑器由带边框的外层、可换行工具栏和正文区域组成。工具栏间距 8px、内边距 12px；正文内边距 24px、最小高度 340px。代码块使用 `#edf1e8` 底色与 16px 内边距，引用块使用 `#a6b8a0` 左边框。预览提醒明确说明内容不会保存。
- **Keyboard focus**：所有 `:focus-visible` 元素使用 3px 实线轮廓，偏移 3px。状态变化与表单错误沿用现有语义标签及可见文本约定。

## Do's and Don'ts

### Do:

- **Do** 复用全局字体栈、`action-green` 操作色和 `canvas` 页面底色。
- **Do** 保留 3px、偏移 3px 的 `focus-outline` 键盘焦点轮廓。
- **Do** 在 1050px 与 720px 断点沿用已有列堆叠与内边距变化。
- **Do** 将错误文字放在相应字段或操作附近，并保留重试、禁用与加载文字。

### Don't:

- **Don't** 用固定内容区宽度替换现有 `min(..., 100%)` 与 `minmax(0, 1fr)` 布局。
- **Don't** 为现有表面加入来源中不存在的阴影或动画 token。
- **Don't** 把审阅截图中的测试账号、邮箱和空间名写成生产内容。
