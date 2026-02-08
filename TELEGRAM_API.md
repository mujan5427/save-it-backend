# Telegram 和第三方平台 API 使用說明

## 環境變數設定

在 `.env` 檔案中設定以下環境變數：

```env
FRONTEND_URL=https://your-domain.com/binding
TELEGRAM_BOT_TOKEN=your_telegram_bot_token
TELEGRAM_WEBHOOK_SECRET_TOKEN=your_webhook_secret_token
```

## API 端點

### 1. 處理 Telegram Webhook 命令

**端點：** `POST /telegram/webhook`

**描述：** 根據 message.text 判斷命令類型並執行相應邏輯

**安全驗證：**

- 必須在請求 header 中包含 `X-Telegram-Bot-Api-Secret-Token`
- Token 值必須與環境變數 `TELEGRAM_WEBHOOK_SECRET_TOKEN` 相符

**支援的命令類型：**

- **網址：** 會執行和 `[POST] /bookmarks` 一模一樣的邏輯
- **/gettelegramuserid：** 會執行 `[GET] /telegram/id` 一模一樣的邏輯

**請求 Headers：**

```
X-Telegram-Bot-Api-Secret-Token: your_webhook_secret_token
Content-Type: application/json
```

**請求參數：**

- `data` (object): Telegram Webhook 資料

**請求範例：**

```bash
curl -X POST http://localhost:3000/telegram/webhook \
  -H "Content-Type: application/json" \
  -H "X-Telegram-Bot-Api-Secret-Token: your_webhook_secret_token" \
  -d '{
    "update_id": 74423423,
    "message": {
      "message_id": 35,
      "from": {
        "id": 123456789,
        "is_bot": false,
        "first_name": "John",
        "last_name": "Doe",
        "language_code": "en"
      },
      "chat": {
        "id": 123456789,
        "first_name": "John",
        "last_name": "Doe",
        "type": "private"
      },
      "date": 1750569964,
      "text": "https://ynews.page.link/XUS1V",
      "link_preview_options": {
        "url": "https://ynews.page.link/XUS1V"
      }
    }
  }'
```

**回應範例（網址命令）：**

```json
{
  "id": "1",
  "url": "https://ynews.page.link/XUS1V"
}
```

**回應範例（/gettelegramuserid 命令）：**

```json
{
  "userId": 123456789,
  "chatId": 123456789
}
```

**錯誤回應（401 Unauthorized）：**

```json
{
  "statusCode": 401,
  "message": "Invalid webhook secret token",
  "error": "Unauthorized"
}
```

### 2. 回傳 telegram user id

**端點：** `GET /telegram/id?data={JSON_STRING}`

**描述：** 回傳 telegram user id

**請求參數：**

- `data` (string): Telegram Webhook 資料的 JSON 字串

**請求範例：**

```
GET /telegram/id?data={"update_id":123456789,"message":{"message_id":1,"from":{"id":987654321,"is_bot":false,"first_name":"John","username":"john_doe"},"chat":{"id":987654321,"first_name":"John","type":"private"},"date":1640995200,"text":"Hello"}}
```

**回應範例：**

```json
{
  "userId": 987654321,
  "chatId": 987654321
}
```

### 3. 取得第三方帳號綁定網址

**端點：** `GET /platforms/binding-url?platform=telegram&platformId=987654321`

**描述：** 根據平台類型和用戶 ID 生成綁定網址

**請求參數：**

- `platform` (string): 第三方平台類型，支援：telegram, discord, slack, line, whatsapp
- `platformId` (number): 第三方平台用戶 ID

**支援的平台：**

- `telegram` - Telegram 平台
- `discord` - Discord 平台
- `slack` - Slack 平台
- `line` - LINE 平台
- `whatsapp` - WhatsApp 平台

**請求範例：**

```
GET /platforms/binding-url?platform=telegram&platformId=987654321
GET /platforms/binding-url?platform=discord&platformId=123456789
GET /platforms/binding-url?platform=slack&platformId=456789123
```

**回應範例：**

```json
{
  "bindingUrl": "https://your-domain.com/binding?platform=telegram&platform_id=987654321"
}
```

## 使用方式

1. 確保環境變數 `FRONTEND_URL` 已正確設定
2. 啟動應用程式：`npm run start:dev`
3. 訪問 Swagger 文檔：`http://localhost:3000/api` 查看完整的 API 文檔
4. 使用上述端點進行測試

## 錯誤處理

- 如果缺少 `FRONTEND_URL` 環境變數，會回傳 400 錯誤
- 如果缺少 `TELEGRAM_WEBHOOK_SECRET_TOKEN` 環境變數，會回傳 401 錯誤
- 如果 `X-Telegram-Bot-Api-Secret-Token` header 缺失或無效，會回傳 401 錯誤
- 如果 `data` 參數不是有效的 JSON 格式，會回傳 400 錯誤
- 如果 Telegram Webhook 資料格式不正確或缺少訊息資料，會回傳 400 錯誤
- 如果 `platform` 或 `platformId` 參數無效，會回傳 400 錯誤
- 如果 `platform` 不在支援的列表中，會回傳 400 錯誤
- 如果收到不支援的命令類型，會回傳 `{ "message": "不支援的命令類型" }`

## 架構說明

- `/telegram/*` - Telegram 專用 API（解析 Telegram 資料）
- `/platforms/*` - 通用平台 API（支援多個第三方平台）
