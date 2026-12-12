如果你打算自己做一款类似 wolai、Notion 的产品，我建议从 **“块编辑器＋页面树＋双向链接＋可靠保存”** 起步，等这套体验稳定后，再加多人协作和多维表格。

结合你之前使用过的 Vue 3，优先推荐：

**Vue 3＋TypeScript＋Tiptap＋NestJS＋PostgreSQL＋对象存储；多人协作阶段增加 Yjs＋Hocuspocus。**

这里最关键的技术选择是**编辑器和文档数据模型**，它们会影响后续几乎所有功能。

**1．先把产品拆成几部分**

| 模块 | 具体功能 | 实现重点 |
|---|---|---|
| 块编辑器 | 段落、标题、列表、图片、代码、表格 | 光标、选区、撤销、粘贴、中文输入 |
| 页面管理 | 页面嵌套、移动、收藏、回收站 | 页面树、排序、权限继承 |
| 知识连接 | `[[页面]]`、块引用、双向链接 | 稳定 ID、引用关系索引 |
| 数据保存 | 自动保存、版本历史、多端访问 | 冲突检测、恢复、持久化确认 |
| 多人协作 | 同时编辑、光标、评论 | 文档合并、连接管理、权限校验 |
| 多维表格 | 属性、筛选、排序、看板 | 数据模型和查询系统 |

**多维表格应当作为一个独立子系统规划。** 它涉及属性类型、记录、视图、关联和公式，工作量会明显超过普通笔记中的表格块。

**2．编辑器怎么选**

我的判断如下：

| 方案 | 适合什么情况 | 需要承担的工作 |
|---|---|---|
| **Tiptap** | 希望深入定制，或者使用 Vue | 自己组织块操作、菜单和产品交互 |
| **BlockNote** | 使用 React，希望快速做出 Notion 式编辑体验 | 适配其块模型与扩展方式 |
| **Lexical** | 团队愿意长期投入编辑器研发 | 自己组装更多编辑和 UI 能力 |
| 直接使用 ProseMirror | 有明确的底层编辑器需求 | 学习和开发成本更高 |

Tiptap 基于 ProseMirror，采用 headless 方式，支持 Vue 和 React，适合在成熟编辑能力上定制产品。它的开源部分采用 MIT 许可，部分高级扩展和服务需要付费。[Tiptap Editor Docs](https://tiptap.dev/docs/editor/getting-started/overview?utm_source=chatgpt.com)

BlockNote 主要面向 React，提供现成的块编辑体验，包含拖拽、斜杠菜单等能力。部分 XL 功能有单独的许可要求，选型时需要按实际用到的包核查。[Introduction](https://www.blocknotejs.org/docs?utm_source=chatgpt.com)

**如果你继续使用 Vue，我会选 Tiptap；如果是全新 React 项目、优先验证产品，我会先试 BlockNote。**

不要从裸 `contenteditable` 开始自研。中文输入法、跨块选择、复制粘贴、撤销和移动端输入，会消耗大量时间。

**3．文档怎么存：区分页面树和正文树**

这里有两种不同的结构：

- **页面树**：工作空间 → 项目 → 某篇笔记，用于侧边栏和页面管理。
- **正文树**：段落、标题、列表及其嵌套内容，由编辑器管理。

第一版建议采用：**页面元数据存关系表，正文按页存编辑器 JSON。**

例如，Tiptap 正文可以类似：

```json
{
  "type": "doc",
  "content": [
    {
      "type": "paragraph",
      "attrs": {
        "blockId": "block_001"
      },
      "content": [
        {
          "type": "text",
          "text": "这是一段笔记"
        }
      ]
    }
  ]
}
```

`blockId` 是需要你通过扩展维护的业务属性。它用于块链接、评论定位和引用，不能使用数组下标，也不能在每次保存时重新生成。

数据库可以从这些实体起步：

| 实体 | 主要字段 |
|---|---|
| `workspaces` | 工作空间信息 |
| `memberships` | 用户、工作空间、角色 |
| `pages` | ID、父页面、标题、排序、删除时间 |
| `page_documents` | 页面 ID、正文 JSON、版本、schema 版本 |
| `page_links` | 来源页面、来源块、目标页面、目标块 |
| `page_versions` | 历史快照、创建时间 |
| `attachments` | 文件归属、对象存储 key、类型、大小 |

PostgreSQL 的 `jsonb` 能保存结构化正文并支持索引，因此这里不必为了“内容是 JSON”再引入一个文档数据库。[postgresql.org](https://www.postgresql.org/docs/18/datatype-json.html?utm_source=chatgpt.com)

只有当你明确需要全局块查询、跨页面复用块或块级权限时，再考虑更复杂的独立块存储。第一版同时维护“正文 JSON”和“一整套独立块表”，容易产生两份数据不一致的问题。

**4．自动保存和多人协作，分两种实现**

**如果第一版主要是个人使用：**

采用普通 HTTP 保存即可：

1. 编辑时立即更新本地状态，并保存本地草稿。
2. 停止输入一小段时间后，发送正文和当前版本号。
3. 服务端通过版本号做原子条件更新。
4. 版本冲突时提示处理，保留用户草稿。
5. 收到持久化成功响应后，显示“已保存”。

即使是个人笔记，也可能同时打开两个标签页，因此版本检测有必要。还要处理请求乱序，防止旧的保存请求覆盖新的内容。

**如果多人协作是核心需求：**

建议从第一天就使用：

**Tiptap ↔ Yjs ↔ WebSocket ↔ Hocuspocus**

Yjs 负责并发编辑的合并，Hocuspocus 负责协同连接和文档加载、保存等服务端集成；持久化仍需要你接入数据库。[Hocuspocus Docs](https://tiptap.dev/docs/hocuspocus/guides/collaborative-editing?utm_source=chatgpt.com)

这时有一个关键原则：

> **Yjs 二进制状态作为正文的权威数据，JSON 和纯文本作为派生数据。**

不能每次连接时都从 JSON 重新创建 Yjs 文档，否则可能破坏合并关系并产生重复内容。Hocuspocus 官方文档明确提醒了这一点。[Hocuspocus Docs](https://tiptap.dev/docs/hocuspocus/guides/persistence?utm_source=chatgpt.com)

建议每个页面对应一个 Yjs 文档；页面移动、权限修改等仍通过业务 API 处理，并由服务端检查循环引用、访问权限等约束。

浏览器端可以通过 `y-indexeddb` 保存 Yjs 文档，支持已缓存正文的离线编辑。但完整离线产品还需要额外处理页面列表、附件、离线新建和权限变化。[docs.yjs.dev](https://docs.yjs.dev/getting-started/allowing-offline-editing?utm_source=chatgpt.com)

**5．双向链接、搜索怎么实现**

**双向链接本身不需要图数据库。**

用户输入 `[[` 时搜索页面，选中后插入包含目标页面 ID 的引用节点。保存正文后提取引用关系，写入 `page_links`：

- 正向链接：查询当前页指向谁。
- 反向链接：查询谁指向当前页。
- 页面重命名：通过 ID 解析当前标题，链接仍然有效。

这类链接索引可以从正文重建，属于派生数据。

**搜索建议分阶段做：**

- 第一版：页面标题和正文的基础查询。
- 正文搜索变重要后：接入 Meilisearch，验证中文分词和中英混排效果。
- 后续再增加语义检索、混合召回和重排。

Meilisearch 提供多语言分词机制，但你的实际笔记中可能包含代码、型号、缩写，仍应拿真实内容评测。[meilisearch.com](https://www.meilisearch.com/docs/capabilities/indexing/advanced/tokenization?utm_source=chatgpt.com)

搜索结果、摘要和反向链接都需要经过权限过滤，避免通过这些入口暴露无权访问的页面。

**6．具体推荐的技术栈**

| 层次 | 推荐 | 选择理由 |
|---|---|---|
| 前端 | Vue 3＋TypeScript＋Vite | 沿用你已有的技术经验 |
| 编辑器 | Tiptap | 支持 Vue，便于扩展文档节点 |
| UI | Tailwind CSS＋按需组件库 | 方便定制编辑器交互 |
| 状态管理 | Pinia＋TanStack Query | 分别管理界面状态与服务端数据缓存 |
| 业务后端 | NestJS＋TypeScript | 组织页面、用户、权限和附件模块 |
| 数据库 | PostgreSQL | 同时处理关系数据与 JSON 正文 |
| 数据访问 | Drizzle | 用 TypeScript 定义 schema 和管理迁移 |
| 附件 | 阿里云 OSS 或其他对象存储 | 存图片、PDF 等文件 |
| 协作 | Yjs＋Hocuspocus，按需求加入 | 处理正文实时同步 |
| 搜索 | Meilisearch，后续加入 | 支撑更好的全文检索体验 |
| 部署 | Docker Compose 起步 | 初期减少运维组件数量 |

NestJS 和 Drizzle 的官方文档分别覆盖模块化后端能力，以及 TypeScript schema、查询和迁移能力。[NestJS - A progressive Node.js framework](https://docs.nestjs.com/?utm_source=chatgpt.com)

第一版采用**模块化单体**即可。Redis、消息队列、微服务等，等出现明确需求再加入。即使你后面要做 AI 笔记，也可以先由现有后端调用模型，等出现独立的模型推理或数据处理任务，再增加 Python 服务。

**7．建议的开发顺序**

| 阶段 | 交付内容 | 验收重点 |
|---|---|---|
| 第一阶段 | 页面树、基础块编辑、图片、自动保存、回收站 | 刷新、断网、切换页面后内容可靠 |
| 第二阶段 | 双向链接、搜索、历史版本、Markdown 导入导出 | 内容可查找、可恢复、可迁出 |
| 第三阶段 | 多人协作、评论、页面分享 | 并发编辑及权限行为正确 |
| 第四阶段 | 多维表格、看板、关联、公式 | 数据模型和查询能力稳定 |

Markdown 适合作为交换格式；自定义块、复杂布局和数据库视图通常还需要额外的导出格式来完整保留。

对你而言，我会先做 **Vue 3＋Tiptap＋NestJS＋PostgreSQL 的 Web 版本**，把中文输入、块操作和保存恢复打磨好。如果“多人同时编辑”是产品的核心卖点，就把 Yjs 同步纳入第一阶段。