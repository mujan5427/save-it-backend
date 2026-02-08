# Semantic Release 自動化版本管理

這個專案使用 [semantic-release](https://github.com/semantic-release/semantic-release) 來自動化版本管理和發布流程。

## 什麼是 Semantic Release？

Semantic Release 是一個完全自動化的版本管理和包發布工具。它會：

- 分析你的 commit 訊息
- 決定下一個版本號
- 更新 package.json
- 創建 Git tag
- 發布到 npm (如果需要的話)
- 創建 GitHub Release
- 生成 changelog

## 安裝的套件

```bash
npm install --save-dev semantic-release @semantic-release/git @semantic-release/npm @semantic-release/github
```

## Commit 訊息規範

Semantic Release 使用 [Conventional Commits](https://www.conventionalcommits.org/) 規範來分析 commit 訊息：

### 版本號規則

| Commit 類型        | 版本號變化            | 範例                                    |
| ------------------ | --------------------- | --------------------------------------- |
| `feat:`            | MINOR (1.0.0 → 1.1.0) | `feat: add user authentication`         |
| `fix:`             | PATCH (1.0.0 → 1.0.1) | `fix: resolve login bug`                |
| `docs:`            | PATCH (1.0.0 → 1.0.1) | `docs: update README`                   |
| `style:`           | PATCH (1.0.0 → 1.0.1) | `style: format code`                    |
| `refactor:`        | PATCH (1.0.0 → 1.0.1) | `refactor: improve code structure`      |
| `perf:`            | PATCH (1.0.0 → 1.0.1) | `perf: optimize performance`            |
| `test:`            | PATCH (1.0.0 → 1.0.1) | `test: add unit tests`                  |
| `chore:`           | PATCH (1.0.0 → 1.0.1) | `chore: update dependencies`            |
| `ci:`              | PATCH (1.0.0 → 1.0.1) | `ci: update workflow`                   |
| `build:`           | PATCH (1.0.0 → 1.0.1) | `build: update build config`            |
| `revert:`          | PATCH (1.0.0 → 1.0.1) | `revert: revert previous change`        |
| `BREAKING CHANGE:` | MAJOR (1.0.0 → 2.0.0) | `feat!: BREAKING CHANGE - redesign API` |

### Commit 訊息格式

```
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

### 範例

```bash
# 新功能 (增加 MINOR 版本)
git commit -m "feat: add user authentication system"

# 錯誤修復 (增加 PATCH 版本)
git commit -m "fix: resolve login validation issue"

# 重大變更 (增加 MAJOR 版本)
git commit -m "feat!: BREAKING CHANGE - completely redesign API"

# 文檔更新 (增加 PATCH 版本)
git commit -m "docs: update API documentation"

# 程式碼格式 (增加 PATCH 版本)
git commit -m "style: format code according to standards"

# 重構 (增加 PATCH 版本)
git commit -m "refactor: improve error handling"

# 效能優化 (增加 PATCH 版本)
git commit -m "perf: optimize database queries"

# 測試更新 (增加 PATCH 版本)
git commit -m "test: add unit tests for auth module"

# 維護任務 (增加 PATCH 版本)
git commit -m "chore: update dependencies"

# CI 配置 (增加 PATCH 版本)
git commit -m "ci: update GitHub Actions workflow"

# 建置配置 (增加 PATCH 版本)
git commit -m "build: update webpack configuration"

# 回滾變更 (增加 PATCH 版本)
git commit -m "revert: revert previous breaking change"
```

## 配置

### .releaserc.json

```json
{
  "branches": ["master"],
  "plugins": [
    [
      "@semantic-release/commit-analyzer",
      {
        "preset": "angular",
        "releaseRules": [
          { "type": "feat", "release": "minor" },
          { "type": "fix", "release": "patch" },
          { "type": "docs", "release": "patch" },
          { "type": "style", "release": "patch" },
          { "type": "refactor", "release": "patch" },
          { "type": "perf", "release": "patch" },
          { "type": "test", "release": "patch" },
          { "type": "chore", "release": "patch" },
          { "type": "ci", "release": "patch" },
          { "type": "build", "release": "patch" },
          { "type": "revert", "release": "patch" },
          { "message": "BREAKING CHANGE", "release": "major" }
        ]
      }
    ],
    "@semantic-release/release-notes-generator",
    "@semantic-release/changelog",
    "@semantic-release/npm",
    "@semantic-release/git"
  ]
}
```

### package.json 腳本

```json
{
  "scripts": {
    "release": "semantic-release",
    "release:dry-run": "semantic-release --dry-run"
  }
}
```

## 工作流程

### 自動化流程

1. 推送程式碼到 `master` 分支
2. GitHub Actions 觸發 release 工作流程
3. 執行測試和建置
4. Semantic Release 分析 commit 訊息
5. 決定是否需要發布新版本
6. 如果需要發布：
   - 更新 package.json 版本號
   - 創建 Git tag
   - 發布 GitHub Release
   - 生成 changelog
7. 觸發 Docker 映像建置和部署

### 手動測試

```bash
# 測試版本發布 (不會實際發布)
npm run release:dry-run

# 實際發布
npm run release
```

## 優勢

### 相比自定義腳本的優勢

1. **成熟穩定** - 經過大量專案驗證
2. **功能完整** - 支援多種發布平台
3. **配置靈活** - 豐富的插件生態系統
4. **自動化程度高** - 完全自動化版本管理
5. **社群支援** - 活躍的開發社群
6. **文檔完善** - 詳細的使用文檔

### 支援的功能

- ✅ 自動版本號管理
- ✅ 自動生成 changelog
- ✅ 自動發布到 GitHub
- ✅ 自動發布到 npm (可選)
- ✅ 自動創建 Git tags
- ✅ 支援多分支發布
- ✅ 支援預發布版本
- ✅ 豐富的插件生態

## 其他可選套件

如果你想要更多功能，可以考慮這些套件：

### 1. **standard-version**

```bash
npm install --save-dev standard-version
```

- 更簡單的配置
- 適合小型專案

### 2. **release-it**

```bash
npm install --save-dev release-it
```

- 更靈活的配置
- 支援互動式發布

### 3. **lerna**

```bash
npm install --save-dev lerna
```

- 適合 monorepo
- 管理多個套件

## 注意事項

1. **權限要求** - 需要 `GITHUB_TOKEN` 具有寫入權限
2. **Commit 規範** - 必須遵循 Conventional Commits 規範
3. **分支保護** - 建議設置分支保護規則
4. **測試覆蓋** - 確保有足夠的測試覆蓋率

## 故障排除

### 常見問題

1. **版本不更新**

   - 檢查 commit 訊息格式
   - 確認沒有 `[skip ci]` 標記

2. **權限錯誤**

   - 檢查 GitHub Token 權限
   - 確認倉庫設置

3. **發布失敗**
   - 檢查網路連接
   - 確認套件名稱唯一性
