import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  console.log('PORT', process.env.PORT);

  const app = await NestFactory.create(AppModule);

  const config = new DocumentBuilder()
    .setTitle('Lynx API')
    .setDescription('The Lynx API documentation')
    .setVersion('1.0')
    .addTag('bookmarks')
    .addTag('email')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);

  await app.listen(process.env.PORT || 3000, '0.0.0.0');
}
bootstrap();
