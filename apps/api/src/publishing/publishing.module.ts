import { Module } from '@nestjs/common';
import { PublicWidgetsController } from './public-widgets.controller';
import { PublishingController } from './publishing.controller';
import { PublishingService } from './publishing.service';

@Module({
  controllers: [PublishingController, PublicWidgetsController],
  providers: [PublishingService],
  exports: [PublishingService],
})
export class PublishingModule {}
