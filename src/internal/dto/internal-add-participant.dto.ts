import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty } from 'class-validator';

export class InternalAddParticipantDto {
  @ApiProperty({
    description: '紙條建立者 email（須與該紙條 creator 一致）',
    example: 'owner@example.com',
  })
  @IsEmail()
  @IsNotEmpty()
  creator_email: string;

  @ApiProperty({
    description: '要加入為參與者的 email',
    example: 'friend@example.com',
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;
}
