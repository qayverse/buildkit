import { DataService } from "./data.service";
import {
  WorkspaceDataController,
  AccountDataController,
} from "./data.controller";
import { PrivateUploadStore } from "../authoring/private-upload.store";
import { Module } from "@nestjs/common";
import { WorkspacesModule } from "../workspaces/workspaces.module";
import { WidgetsModule } from "../widgets/widgets.module";
import { BusinessProfileService } from "./profile.service";
import { TeamService } from "./team.service";
import { WebhookService } from "./webhook.service";
import {
  BusinessController,
  InvitationsController,
  PersonalSettingsController,
} from "./business.controller";
@Module({
  imports: [WorkspacesModule, WidgetsModule],
  providers: [
    BusinessProfileService,
    TeamService,
    WebhookService,
    DataService,
    PrivateUploadStore,
  ],
  controllers: [
    WorkspaceDataController,
    AccountDataController,
    BusinessController,
    InvitationsController,
    PersonalSettingsController,
  ],
})
export class BusinessModule {}
