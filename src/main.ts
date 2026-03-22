import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  console.log('PORT', process.env.PORT);

  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.enableCors({
    origin: process.env.FRONTEND_URL,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
    credentials: true,
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const config = new DocumentBuilder()
      .setTitle('Save It API')
      .setDescription(
        'The Save It API documentation。需驗證的 API 請在 **Request Header** 帶入：`Authorization: Bearer <access_token>`（Supabase Auth 的 access_token）。',
      )
      .setVersion('1.0')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          name: 'Authorization',
          description:
            '請在 Request Header 帶入 Supabase Access Token，格式：Authorization: Bearer <access_token>',
        },
        'bearer',
      )
      .addTag('bookmarks', '書籤 API')
      .addTag('email', 'Email Webhook')
      .addTag('internal', '內部 API')
      .addTag('uploads', '上傳 API')
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api', app, document, {
      jsonDocumentUrl: 'openapi.json',
    });
  }

  await app.listen(process.env.PORT || 3000, '0.0.0.0');
}
bootstrap();
