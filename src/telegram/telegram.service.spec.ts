import { Test, TestingModule } from '@nestjs/testing';
import { TelegramService } from './telegram.service';
import { TelegramWebhookDto } from './dto/telegram-webhook.dto';
import { TelegramWebhookCommandDto } from './dto/telegram-webhook-command.dto';
import { BookmarksService } from '../bookmarks/bookmarks.service';

describe('TelegramService', () => {
  let service: TelegramService;
  let bookmarksService: BookmarksService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TelegramService,
        {
          provide: BookmarksService,
          useValue: {
            createBookmark: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<TelegramService>(TelegramService);
    bookmarksService = module.get<BookmarksService>(BookmarksService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('extractTelegramId', () => {
    it('should extract user ID and chat ID from webhook data', () => {
      const webhookData: TelegramWebhookDto = {
        update_id: 123456789,
        message: {
          message_id: 1,
          from: {
            id: 987654321,
            is_bot: false,
            first_name: 'John',
            username: 'john_doe',
          },
          chat: {
            id: 987654321,
            first_name: 'John',
            type: 'private',
          },
          date: 1640995200,
          text: 'Hello',
        },
      };

      const result = service.extractTelegramId(webhookData);

      expect(result).toEqual({
        userId: 987654321,
        chatId: 987654321,
      });
    });

    it('should throw error when message is missing', () => {
      const webhookData: TelegramWebhookDto = {
        update_id: 123456789,
      };

      expect(() => service.extractTelegramId(webhookData)).toThrow(
        '缺少訊息資料',
      );
    });
  });

  describe('handleWebhookCommand', () => {
    it('should handle /gettelegramuserid command', async () => {
      const webhookData: TelegramWebhookCommandDto = {
        update_id: 74423423,
        message: {
          message_id: 35,
          from: {
            id: 123456789,
            is_bot: false,
            first_name: 'John',
            last_name: 'Doe',
            language_code: 'en',
          },
          chat: {
            id: 123456789,
            first_name: 'John',
            last_name: 'Doe',
            type: 'private',
          },
          date: 1750569964,
          text: '/gettelegramuserid',
        },
      };

      const result = await service.handleWebhookCommand(webhookData);

      expect(result).toEqual({
        userId: 123456789,
        chatId: 123456789,
      });
    });

    it('should handle URL command', async () => {
      const webhookData: TelegramWebhookCommandDto = {
        update_id: 74423423,
        message: {
          message_id: 35,
          from: {
            id: 123456789,
            is_bot: false,
            first_name: 'John',
            last_name: 'Doe',
            language_code: 'en',
          },
          chat: {
            id: 123456789,
            first_name: 'John',
            last_name: 'Doe',
            type: 'private',
          },
          date: 1750569964,
          text: 'https://ynews.page.link/XUS1V',
          link_preview_options: {
            url: 'https://ynews.page.link/XUS1V',
          },
        },
      };

      jest.spyOn(bookmarksService, 'createBookmark').mockResolvedValue({
        id: '1',
        url: 'https://ynews.page.link/XUS1V',
      });

      const result = await service.handleWebhookCommand(webhookData);

      expect(result).toEqual({
        id: '1',
        url: 'https://ynews.page.link/XUS1V',
      });

      expect(bookmarksService.createBookmark).toHaveBeenCalledWith({
        url: 'https://ynews.page.link/XUS1V',
        telegramMessage: webhookData.message,
      });
    });

    it('should handle unsupported command', async () => {
      const webhookData: TelegramWebhookCommandDto = {
        update_id: 74423423,
        message: {
          message_id: 35,
          from: {
            id: 123456789,
            is_bot: false,
            first_name: 'John',
            last_name: 'Doe',
            language_code: 'en',
          },
          chat: {
            id: 123456789,
            first_name: 'John',
            last_name: 'Doe',
            type: 'private',
          },
          date: 1750569964,
          text: 'unsupported command',
        },
      };

      const result = await service.handleWebhookCommand(webhookData);

      expect(result).toEqual({
        message: '不支援的命令類型',
      });
    });

    it('should throw error when message is missing', async () => {
      const webhookData: TelegramWebhookCommandDto = {
        update_id: 74423423,
      };

      await expect(service.handleWebhookCommand(webhookData)).rejects.toThrow(
        '缺少訊息資料',
      );
    });
  });
});
