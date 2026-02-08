import {
  Controller,
  Get,
  Query,
  Post,
  Body,
  Headers,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiQuery,
  ApiBody,
  ApiHeader,
} from '@nestjs/swagger';
import { TelegramService } from './telegram.service';
import { TelegramWebhookDto } from './dto/telegram-webhook.dto';
import { TelegramWebhookCommandDto } from './dto/telegram-webhook-command.dto';

@ApiTags('telegram')
@Controller('telegram')
export class TelegramController {
  constructor(private readonly telegramService: TelegramService) {}

  @ApiOperation({
    summary: '回傳 Telegram User Id',
    description: '回傳 Telegram User Id',
  })
  @ApiQuery({
    name: 'data',
    description: 'Telegram Webhook 資料（JSON 字串）',
    type: String,
    example:
      '{"update_id":123456789,"message":{"message_id":1,"from":{"id":987654321,"is_bot":false,"first_name":"John","username":"john_doe"},"chat":{"id":987654321,"first_name":"John","type":"private"},"date":1640995200,"text":"Hello"}}',
  })
  @ApiResponse({
    status: 200,
    description: '成功解析 Telegram ID',
    schema: {
      example: {
        userId: 987654321,
        chatId: 987654321,
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: '資料格式錯誤或缺少訊息資料',
  })
  @Get('id')
  extractTelegramId(@Query('data') webhookDataString: string) {
    try {
      const webhookData: TelegramWebhookDto = JSON.parse(webhookDataString);
      return this.telegramService.extractTelegramId(webhookData);
    } catch (error) {
      throw new Error('無效的 JSON 格式');
    }
  }

  @ApiOperation({
    summary: '處理 Telegram Webhook 命令',
    description:
      '根據 message.text 判斷命令類型並執行相應邏輯：網址會執行書籤儲存，/gettelegramuserid 會回傳用戶 ID',
  })
  @ApiHeader({
    name: 'X-Telegram-Bot-Api-Secret-Token',
    description: 'Telegram Bot API Secret Token 用於驗證 webhook 請求',
    required: true,
  })
  @ApiBody({
    type: TelegramWebhookCommandDto,
    description: 'Telegram Webhook 資料',
    examples: {
      urlCommand: {
        summary: '網址命令',
        description: '傳送網址來儲存書籤',
        value: {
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
        },
      },
      getUserIdCommand: {
        summary: '取得用戶 ID 命令',
        description: '傳送 /gettelegramuserid 來取得用戶 ID',
        value: {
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
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: '命令處理成功',
    schema: {
      example: {
        userId: 123456789,
        chatId: 123456789,
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: '資料格式錯誤或缺少訊息資料',
  })
  @ApiResponse({
    status: 401,
    description: '未授權 - X-Telegram-Bot-Api-Secret-Token 驗證失敗',
  })
  @Post('webhook')
  async handleWebhookCommand(
    @Body() data: TelegramWebhookCommandDto,
    @Headers('x-telegram-bot-api-secret-token') secretToken: string,
  ) {
    const expectedToken = process.env.TELEGRAM_BOT_SECRET_TOKEN;

    if (!expectedToken) {
      console.error(
        '[Error] TELEGRAM_BOT_SECRET_TOKEN environment variable is not set',
      );
      throw new UnauthorizedException('Webhook secret token not configured');
    }

    // 驗證 X-Telegram-Bot-Api-Secret-Token header
    if (!secretToken || secretToken !== expectedToken) {
      console.error('[Error] Invalid X-Telegram-Bot-Api-Secret-Token header');
      throw new UnauthorizedException('Invalid webhook secret token');
    }

    return await this.telegramService.handleWebhookCommand(data);
  }
}
