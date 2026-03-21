import { Global, Module } from '@nestjs/common';
import { RawDbService } from './raw-db.service';

@Global()
@Module({
  providers: [RawDbService],
  exports: [RawDbService],
})
export class PgDriverModule {}
