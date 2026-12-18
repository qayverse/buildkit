import { Module } from '@nestjs/common';
import { WidgetsModule } from '../widgets/widgets.module';
import { AiProviderAdapter } from './ai-provider.adapter';
import { AuthoringController } from './authoring.controller';
import { AuthoringService } from './authoring.service';

@Module({
  imports: [WidgetsModule],
  controllers: [AuthoringController],
  providers: [AiProviderAdapter, AuthoringService],
  exports: [AuthoringService],
})
export class AuthoringModule {}
