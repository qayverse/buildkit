export type Fact = {
  key: string;
  value: string | number | boolean;
  confirmed: boolean;
  source?: string;
  version?: number;
};
export type Profile = {
  id: string;
  legalName: string;
  industryId: string | null;
  countryCode: string | null;
  timezone: string;
  revision: number;
  profile: Record<string, unknown> & { facts?: Fact[] };
};
export type Personal = {
  email: string;
  displayName: string;
  revision: number;
  preferences: { language: string; appearance: string };
};
export type Bootstrap = {
  workspace: { name: string };
  profile: Profile;
  role: string;
  userId: string;
  permissions: {
    editBusiness: boolean;
    manageTeam: boolean;
    manageIntegrations: boolean;
    exportData: boolean;
    deleteWorkspace: boolean;
  };
};
export type Action = (
  task: () => Promise<void>,
  message?: string,
) => Promise<void>;
export type Context = {
  base: string;
  workspace: string;
  data: Bootstrap;
  busy: boolean;
  act: Action;
};
export const stamp = (date: string) => new Date(date).toLocaleString();
