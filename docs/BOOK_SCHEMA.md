# 教材数据包格式规范（支持“无课后题 PDF”自动命题）

本应用支持任意多本教材共用同一套前端与云端同步系统（`server/index.mjs` + `node:sqlite`）。

## 1. 两种题源模型

同一本书的 `questions[]` 支持两类题目，通过 `source` 字段区分：

- `source: "official"`（或省略）：**教材课后原题**。
- `source: "ai"`：**PDF 原文智能预测出题**（当某本新教材 PDF 完全没有选择题/多选题/判断题时，所有题目均可标为 `"ai"`，无需修改前端或数据库结构）。

前端会自动识别：
- 当 `officialCount > 0 && aiCount > 0`：`刷题` 页展示 **`课后原题 | 预测出题`** 双模式切换，模拟考支持选择 `仅课后原题 / 仅预测出题 / 混合`。
- 当 `officialCount === 0 && aiCount > 0`：**完全无原题的教材**会自动隐藏“课后原题”页签，直接进入 `预测出题` 工作台，并在首页提示“无课后原题 · 已由原文智能命题”。

## 2. 预测出题（`source: "ai"`）字段要求

```json
{
  "id": "ai-s01-q01",
  "sectionId": "s01",
  "source": "ai",
  "difficulty": 3,
  "examPointTag": "大额现金复核起点",
  "type": "single",
  "number": 1,
  "page": 4,
  "stem": "题干文字（必须严格依据教材原文）",
  "options": [
    { "key": "A", "text": "..." },
    { "key": "B", "text": "..." },
    { "key": "C", "text": "..." },
    { "key": "D", "text": "..." }
  ],
  "answer": "B",
  "explanation": "1–2 句直击要害的核心结论。",
  "optionAnalysis": {
    "A": "说明为何错误（不要重复写“错误”前缀）",
    "B": "说明为何正确",
    "C": "说明为何错误",
    "D": "说明为何错误"
  },
  "relatedPoint": {
    "title": "对应知识点小标题",
    "quote": "直接引用教材原文或要点",
    "page": 4
  }
}
```

- `difficulty`: `1` 基础概念 / `2` 重点常考 / `3` 易错高难。
- `type`: `"single"` | `"multi"` | `"judge"` | `"essay"`。
- `judge` 题的 `options` 固定为 `[{"key":"T","text":"正确"},{"key":"F","text":"错误"}]`，`answer` 为 `"T"` 或 `"F"`。
- **质量准则**：所有数字、期限、限制词、判断结论必须能在对应 PDF 原文中溯源；避免与已有课后原题重复；每个选项都必须给出清晰辨析。

## 3. 新增未来教材的导入方式

生成符合规范的 `<book-id>.json` 后，可在线上 `我的 → 设置 → 导入新教材数据包（管理员）` 直接上传（最大 15 MB），无需重新构建或部署。内部教材 JSON 必须只保存在服务器 `/opt/ccb-exam/data/books/`（`chmod 600`），严禁提交至公开 Git 仓库。
