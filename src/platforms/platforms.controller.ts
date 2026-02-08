import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { PlatformsService } from './platforms.service';
import { BindingUrlDto } from './dto/binding-url.dto';

@ApiTags('platforms')
@Controller('platforms')
export class PlatformsController {
  constructor(private readonly platformsService: PlatformsService) {}

  @ApiOperation({
    summary: '取得第三方帳號綁定網址',
    description: '根據平台類型和用戶 ID 生成綁定網址',
  })
  @ApiQuery({
    name: 'platform',
    description: '第三方平台類型',
    type: String,
    example: 'telegram',
    enum: ['telegram', 'discord', 'slack', 'line', 'whatsapp'],
  })
  @ApiQuery({
    name: 'platformId',
    description: '第三方平台用戶 ID',
    type: Number,
    example: 987654321,
  })
  @ApiResponse({
    status: 200,
    description: '成功生成綁定網址',
    schema: {
      example: {
        bindingUrl:
          'https://example.com/binding?platform=telegram&platform_id=987654321',
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: '缺少必要參數或環境變數未設定',
  })
  @Get('binding-url')
  getBindingUrl(@Query() bindingUrlDto: BindingUrlDto) {
    return this.platformsService.generateBindingUrl(bindingUrlDto);
  }
}
