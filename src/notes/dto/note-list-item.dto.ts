import { ApiProperty } from '@nestjs/swagger';

/** GET /notes 列表單筆：建立者任何狀態皆有 content_url；參與者僅在 completed 時有 content_url。 */
export class NoteListItemDto {
  @ApiProperty({ description: '內部 ID（字串化 bigint）', example: '42' })
  id: string;

  @ApiProperty({ description: '對外辨識碼（6 字元）', example: 'aB3xY9' })
  identifier: string;

  @ApiProperty({ description: '建立者 email' })
  creator_email: string;

  @ApiProperty({
    description:
      '書籤連結或內容。建立者任何狀態皆有值；參與者僅在 status 為 completed 時有值，否則為 null。',
    nullable: true,
    example: 'https://example.com/article',
  })
  content_url: string | null;

  @ApiProperty({ description: '達標人數門檻', minimum: 1, maximum: 30, example: 3 })
  threshold: number;

  @ApiProperty({
    description:
      '目前參與者人數（participants 表內該紙條筆數；不含建立者）。',
    minimum: 0,
    example: 2,
  })
  participant_count: number;

  @ApiProperty({
    description: '狀態',
    enum: ['pending', 'completed'],
    example: 'pending',
  })
  status: string;

  @ApiProperty({ description: '是否已發信（防止重複寄信）', example: false })
  is_notified: boolean;

  @ApiProperty({ description: '建立時間', type: String, format: 'date-time' })
  created_at: string;

  @ApiProperty({
    description: '達標解鎖時間（未達標為 null）',
    type: String,
    format: 'date-time',
    nullable: true,
  })
  unlocked_at: string | null;
}
