import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { PlatformsService } from './platforms.service';
import { BindingUrlDto } from './dto/binding-url.dto';

describe('PlatformsService', () => {
  let service: PlatformsService;
  let configService: ConfigService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlatformsService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<PlatformsService>(PlatformsService);
    configService = module.get<ConfigService>(ConfigService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('generateBindingUrl', () => {
    it('should generate binding URL with platform and user ID', () => {
      const bindingUrlDto: BindingUrlDto = {
        platform: 'telegram',
        platformId: 987654321,
      };

      jest
        .spyOn(configService, 'get')
        .mockReturnValue('https://example.com/binding');

      const result = service.generateBindingUrl(bindingUrlDto);

      expect(result).toEqual({
        bindingUrl:
          'https://example.com/binding?platform=telegram&platform_id=987654321',
      });
    });

    it('should generate binding URL for discord platform', () => {
      const bindingUrlDto: BindingUrlDto = {
        platform: 'discord',
        platformId: 123456789,
      };

      jest
        .spyOn(configService, 'get')
        .mockReturnValue('https://example.com/binding');

      const result = service.generateBindingUrl(bindingUrlDto);

      expect(result).toEqual({
        bindingUrl:
          'https://example.com/binding?platform=discord&platform_id=123456789',
      });
    });

    it('should throw error when FRONTEND_URL is not set', () => {
      const bindingUrlDto: BindingUrlDto = {
        platform: 'telegram',
        platformId: 987654321,
      };

      jest.spyOn(configService, 'get').mockReturnValue(undefined);

      expect(() => service.generateBindingUrl(bindingUrlDto)).toThrow(
        '環境變數 FRONTEND_URL 未設定',
      );
    });
  });
});
