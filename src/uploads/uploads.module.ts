import { Module } from '@nestjs/common';
import { InternalModule } from '../internal/internal.module';
import { UploadsController } from './uploads.controller';
import { UploadsService } from './uploads.service';

@Module({
  imports: [InternalModule],
  controllers: [UploadsController],
  providers: [UploadsService],
})
export class UploadsModule {}
