import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { TelegramController } from './telegram.controller';
import { TelegramService } from './telegram.service';
import { BookmarksService } from '../bookmarks/bookmarks.service';

describe('TelegramController', () => {
  let controller: TelegramController;
  let service: TelegramService;
  let bookmarksService: BookmarksService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TelegramController],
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

    controller = module.get<TelegramController>(TelegramController);
    service = module.get<TelegramService>(TelegramService);
    bookmarksService = module.get<BookmarksService>(BookmarksService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('extractTelegramId', () => {
    it('should extract telegram ID from valid JSON string', async () => {
      const webhookDataString = JSON.stringify({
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
      });

      const result = await controller.extractTelegramId(webhookDataString);

      expect(result).toEqual({
        userId: 987654321,
        chatId: 987654321,
      });
    });

    it('should throw error for invalid JSON string', () => {
      const invalidJsonString = 'invalid json';

      expect(() => controller.extractTelegramId(invalidJsonString)).toThrow(
        '無效的 JSON 格式',
      );
    });
  });

  describe('handleWebhookCommand', () => {
    const mockWebhookData = {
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

    beforeEach(() => {
      // 設定環境變數
      process.env.TELEGRAM_WEBHOOK_SECRET_TOKEN = 'test-secret-token';
    });

    afterEach(() => {
      // 清理環境變數
      delete process.env.TELEGRAM_WEBHOOK_SECRET_TOKEN;
    });

    it('should handle webhook command with valid secret token', async () => {
      const validSecretToken = 'test-secret-token';

      jest.spyOn(service, 'handleWebhookCommand').mockResolvedValue({
        id: '1',
        url: 'https://ynews.page.link/XUS1V',
      });

      const result = await controller.handleWebhookCommand(
        mockWebhookData,
        validSecretToken,
      );

      expect(result).toEqual({
        id: '1',
        url: 'https://ynews.page.link/XUS1V',
      });
      expect(service.handleWebhookCommand).toHaveBeenCalledWith(
        mockWebhookData,
      );
    });

    it('should throw UnauthorizedException when secret token is missing', async () => {
      await expect(
        controller.handleWebhookCommand(mockWebhookData, ''),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException when secret token is invalid', async () => {
      const invalidSecretToken = 'wrong-token';

      await expect(
        controller.handleWebhookCommand(mockWebhookData, invalidSecretToken),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException when TELEGRAM_WEBHOOK_SECRET_TOKEN is not set', async () => {
      delete process.env.TELEGRAM_WEBHOOK_SECRET_TOKEN;

      await expect(
        controller.handleWebhookCommand(mockWebhookData, 'any-token'),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
