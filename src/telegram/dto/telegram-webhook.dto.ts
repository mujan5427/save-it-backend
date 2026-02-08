import { ApiProperty } from '@nestjs/swagger';
import { IsObject, IsOptional } from 'class-validator';

export class TelegramWebhookDto {
  @ApiProperty({
    description: 'Telegram 更新資料',
    example: {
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
      username?: string;
    };
    chat: {
      id: number;
      first_name: string;
      type: string;
    };
    date: number;
    text: string;
  };
}
