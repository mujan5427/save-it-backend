import { ApiProperty } from '@nestjs/swagger';

/** POST /notes 建立成功回傳（JSON 中日期為 ISO 字串）。GET /notes 列表請見 NoteListItemDto。 */
export class NoteResponseDto {
  @ApiProperty({ description: '內部 ID（字串化 bigint）', example: '42' })
  id: string;

  @ApiProperty({ description: '對外辨識碼（6 字元）', example: 'aB3xY9' })
  identifier: string;

  @ApiProperty({ description: '建立者 email' })
  creator_email: string;

  @ApiProperty({ description: '書籤連結或內容' })
  content_url: string;

  @ApiProperty({ description: '達標人數門檻', minimum: 1, maximum: 30, example: 3 })
  threshold: number;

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
