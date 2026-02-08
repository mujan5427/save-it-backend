import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import { CreateBookmarkDto } from './dto/create-bookmark.dto';

@Injectable()
export class BookmarksService {
  constructor(private readonly supabaseService: SupabaseService) {}

  private isValidUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }

  private extractUrlFromText(text: string): string | null {
    // URL 正則表達式
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const matches = text.match(urlRegex);

    if (matches && matches.length > 0) {
      // 返回第一個匹配的 URL
      return matches[0];
    }
    return null;
  }

  async createCategory(name: string) {
    const { data, error } = await this.supabaseService
      .getClient()
      .from('categories')
      .insert([{ name }])
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getCategories() {
    const { data, error } = await this.supabaseService
      .getClient()
      .from('categories')
      .select('*')
      .order('name');

    if (error) throw error;
    return data;
  }

  async createBookmark(createBookmarkDto: CreateBookmarkDto) {
    // 將資料轉換成物件
    const data = JSON.parse(JSON.stringify(createBookmarkDto));
    console.log('[Log] createBookmarkDto', data);

    // 檢查是否有 telegramMessage 或直接有 message
    const message = data.telegramMessage || data.message;
    const chatId = message?.chat?.id || null;
    const text = data.text || message?.text;

    // 檢查 text 是否為有效的 URL
    if (!text || !this.isValidUrl(text)) {
      return { message: 'No valid URL found' };
    }

    // 如果是有效的 URL，儲存到資料庫
    const { data: bookmarkData, error } = await this.supabaseService
      .getClient()
      .from('bookmarks')
      .insert([{ url: text }])
      .select()
      .single();

    console.log('[Log] Bookmark created:', bookmarkData);

    if (error) throw error;
    else if (chatId) {
      // 回傳訊息到指定 chat id 的聊天室
      const telegramToken = process.env.TELEGRAM_BOT_TOKEN;
      if (telegramToken) {
        const sendMessageUrl = `https://api.telegram.org/bot${telegramToken}/sendMessage`;
        await fetch(sendMessageUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: `已成功儲存書籤！\n${text}`,
          }),
        });
      }
    }
    return bookmarkData;
  }

  async removeBookmark(id: string) {
    const { error } = await this.supabaseService
      .getClient()
      .from('bookmarks')
      .delete()
      .eq('id', id);

    if (error) throw error;
    return { message: 'Bookmark removed successfully' };
  }
}
