import { ApiProperty } from '@nestjs/swagger';
import { IsObject, IsOptional } from 'class-validator';

export class TelegramWebhookCommandDto {
  @ApiProperty({
    description: 'Telegram 更新資料',
    example: {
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
  })
  @IsObject()
  update_id: number;

  @ApiProperty({
    description: 'Telegram 訊息資料',
    required: false,
  })
  @IsOptional()
  @IsObject()
  message?: {
    message_id: number;
    from: {
      id: number;
      is_bot: boolean;
      first_name: string;
      last_name?: string;
      language_code?: string;
    };
    chat: {
      id: number;
      first_name: string;
      last_name?: string;
      type: string;
    };
    date: number;
    text: string;
    link_preview_options?: {
      url: string;
    };
  };
}
