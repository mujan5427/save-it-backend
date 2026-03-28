import { ApiProperty } from '@nestjs/swagger';

/** POST /internal/notes/:identifier/participants 成功時回傳的參與者一筆。 */
export class ParticipantResponseDto {
  @ApiProperty({ description: '參與者列 id（字串化 bigint）' })
  id: string;

  @ApiProperty({ description: '所屬紙條 id（字串化 bigint）' })
  note_id: string;

  @ApiProperty({ description: '參與者 email' })
  email: string;

  @ApiProperty({ description: '建立時間', type: String, format: 'date-time' })
  created_at: string;
}
