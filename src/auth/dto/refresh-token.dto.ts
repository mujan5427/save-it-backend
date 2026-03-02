import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({
    description: 'Supabase refresh token，用於換取新的 access_token 與 refresh_token',
    example: 'v1.MRlZ...',
  })
  @IsString()
  @IsNotEmpty()
  refresh_token: string;
}
