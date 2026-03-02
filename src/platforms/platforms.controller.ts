import { Controller } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { PlatformsService } from './platforms.service';

@ApiTags('platforms')
@ApiBearerAuth('bearer')
@ApiHeader({
  name: 'Authorization',
  description: 'Bearer <access_token>，請填入 Supabase Auth 的 access token',
  required: true,
})
@Controller('platforms')
export class PlatformsController {
  constructor(private readonly platformsService: PlatformsService) {}
}
