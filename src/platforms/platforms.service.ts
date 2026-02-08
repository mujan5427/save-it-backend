import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BindingUrlDto } from './dto/binding-url.dto';

@Injectable()
export class PlatformsService {
  constructor(private readonly configService: ConfigService) {}

  /**
   * 生成第三方帳號綁定網址
   * @param bindingUrlDto 包含平台類型和用戶 ID 的資料
   * @returns 綁定網址
   */
  generateBindingUrl(bindingUrlDto: BindingUrlDto): { bindingUrl: string } {
    const baseUrl = this.configService.get<string>('FRONTEND_URL');

    if (!baseUrl) {
      throw new Error('環境變數 FRONTEND_URL 未設定');
    }

    const bindingUrl = `${baseUrl}?platform=${bindingUrlDto.platform}&platform_id=${bindingUrlDto.platformId}`;

    return {
      bindingUrl,
    };
  }
}
