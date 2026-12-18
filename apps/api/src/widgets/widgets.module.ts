import { Module } from '@nestjs/common';
import { SchemasController, WidgetsController } from './widgets.controller';
import { WidgetsService } from './widgets.service';

@Module({
  controllers: [WidgetsController, SchemasController],
  providers: [WidgetsService],
  exports: [WidgetsService],
})
export class WidgetsModule {}
