import { PrivateUploadStore } from "./private-upload.store";
import { DocumentJobsService } from "./document-jobs.service";
import { Module } from "@nestjs/common";
import { WidgetsModule } from "../widgets/widgets.module";
import { AiProviderAdapter } from "./ai-provider.adapter";
import { AuthoringController } from "./authoring.controller";
import { AuthoringService } from "./authoring.service";

@Module({
  imports: [WidgetsModule],
  controllers: [AuthoringController],
  providers: [
    AiProviderAdapter,
    AuthoringService,
    PrivateUploadStore,
    DocumentJobsService,
  ],
  exports: [AuthoringService],
})
export class AuthoringModule {}
