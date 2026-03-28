import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty } from 'class-validator';

export class InternalAddParticipantDto {
  @ApiProperty({
    description: '要加入為參與者的 email',
    example: 'friend@example.com',
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;
}
