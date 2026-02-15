import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  console.log('PORT', process.env.PORT);

  const app = await NestFactory.create(AppModule);

  const config = new DocumentBuilder()
    .setTitle('Save It API')
    .setDescription('The Save It API documentation')
    .setVersion('1.0')
    .addTag('bookmarks')
    .addTag('email')
    .addTag('internal')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);

  await app.listen(process.env.PORT || 3000, '0.0.0.0');
}
bootstrap();
