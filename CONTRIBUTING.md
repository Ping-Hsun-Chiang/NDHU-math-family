# Contributing Guide

## Commit 規範

本專案採用 [Conventional Commits](https://www.conventionalcommits.org/) 格式，所有 commit 必須風格一致。

```
<type>(<scope>): <summary>
```

- `summary`：英文、祈使句、全小寫開頭、結尾不加句點、50 字元以內為佳。
- `scope`：選填，使用模組名稱，例如 `db`、`rls`、`tree`、`auth`、`admin`、`portal`、`ci`、`ui`。資料庫 migration 使用 `feat(db)` 或 `fix(db)`。
- 每一個獨立改動都必須是一個獨立 commit，不混合不相關的修改。
- Commit message 不加入任何 AI 工具署名或 `Co-Authored-By` trailer。

### type 一覽

| type       | 用途                         |
| ---------- | ---------------------------- |
| `feat`     | 新功能                       |
| `fix`      | 錯誤修正                     |
| `docs`     | 文件                         |
| `style`    | 格式調整（不影響邏輯）       |
| `refactor` | 重構（不新增功能、不修錯誤） |
| `perf`     | 效能改善                     |
| `test`     | 新增或修改測試               |
| `build`    | 建置系統或相依套件           |
| `ci`       | CI/CD 設定                   |
| `chore`    | 其他雜項維護                 |

### 範例

```
feat(tree): add elk layered layout with year alignment
feat(rls): restrict members table to admin writes
fix(auth): use base path in magic link redirect
docs: add backup and restore guide
```

## 分支

- `main`：正式分支，push 後自動部署至 GitHub Pages。
- 功能開發使用 `feat/<name>`、修正使用 `fix/<name>`。
