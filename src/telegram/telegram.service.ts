import { Injectable } from '@nestjs/common';
import { TelegramWebhookDto } from './dto/telegram-webhook.dto';
import { TelegramWebhookCommandDto } from './dto/telegram-webhook-command.dto';
import { BookmarksService } from '../bookmarks/bookmarks.service';

@Injectable()
export class TelegramService {
  constructor(private readonly bookmarksService: BookmarksService) {}

  /**
   * 從 Telegram Bot 傳遞過來的資料中解析出用戶 ID
   * @param webhookData Telegram Webhook 資料
   * @returns 解析出的用戶 ID
   */
  async extractTelegramId(webhookData: TelegramWebhookDto): Promise<{
    userId: number;
    chatId: number;
  }> {
    if (!webhookData.message) {
      throw new Error('沒有找到訊息資料');
    }

    const userId = webhookData.message.from.id;
    const chatId = webhookData.message.chat.id;
    const telegramToken = process.env.TELEGRAM_BOT_TOKEN;

    if (telegramToken) {
      const sendMessageUrl = `https://api.telegram.org/bot${telegramToken}/sendMessage`;
      await fetch(sendMessageUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: `您的 Telegram User Id 是 : ${userId}`,
        }),
      });
    }

    return {
      userId,
      chatId,
    };
  }

  /**
   * 處理 Telegram webhook 命令
   * @param webhookData Telegram Webhook 資料
   * @returns 處理結果
   */
  async handleWebhookCommand(webhookData: TelegramWebhookCommandDto) {
    if (!webhookData.message) {
      throw new Error('沒有找到訊息資料');
    }

    const { text } = webhookData.message;

    // 判斷命令類型
    if (text === '/gettelegramuserid') {
      // 執行 /gettelegramuserid 邏輯
      return await this.extractTelegramId(webhookData as TelegramWebhookDto);
    } else if (this.isValidUrl(text)) {
      const fromId = webhookData.message.from?.id ?? 0;
      return await this.bookmarksService.createBookmark({
        url: text,
        creator_email: `telegram-${fromId}@telegram.user`,
      });
    } else {
      return { message: '不支援的命令類型' };
    }
  }

  /**
   * 檢查是否為有效的 URL
   * @param url 要檢查的 URL
   * @returns 是否為有效 URL
   */
  private isValidUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }
}
