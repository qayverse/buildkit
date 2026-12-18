export type Role = "owner" | "admin" | "editor" | "viewer";
export type Member = {
  id: string;
  email: string;
  name: string;
  role: Role;
  state: "active" | "invited";
};
export type Configuration = {
  legalName: string;
  email: string;
  phone: string;
  address: string;
  country: string;
  currency: string;
  timezone: string;
  tax: string;
  logo: string;
  color: string;
  facts: string;
  personalName: string;
  personalEmail: string;
  language: string;
  appearance: string;
  notifications: boolean;
  digest: boolean;
  whatsapp: string;
  sender: string;
  webhook: string;
  members: Member[];
  activity: { id: string; at: string; action: string }[];
};
export function initialConfiguration(name: string): Configuration {
  return {
    legalName: name,
    email: "",
    phone: "",
    address: "",
    country: "PK",
    currency: "PKR",
    timezone: "Asia/Karachi",
    tax: "0",
    logo: "",
    color: "#6143d9",
    facts: "",
    personalName: "Workspace owner",
    personalEmail: "",
    language: "en",
    appearance: "light",
    notifications: true,
    digest: false,
    whatsapp: "",
    sender: "",
    webhook: "",
    members: [
      {
        id: "local-owner",
        email: "",
        name: "Workspace owner",
        role: "owner",
        state: "active",
      },
    ],
    activity: [],
  };
}
export function changeMember(
  members: Member[],
  id: string,
  role?: Role,
): Member[] {
  const member = members.find((item) => item.id === id);
  if (!member) throw Error("Member no longer exists.");
  if (
    member.role === "owner" &&
    members.filter((item) => item.role === "owner" && item.state === "active")
      .length === 1 &&
    role !== "owner"
  )
    throw Error("Keep at least one active owner in this workspace.");
  return role
    ? members.map((item) => (item.id === id ? { ...item, role } : item))
    : members.filter((item) => item.id !== id);
}
export function validateConfiguration(value: Configuration): string {
  if (!value.legalName.trim() || value.legalName.length > 80)
    return "Enter a business name of up to 80 characters.";
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(value.tax) || Number(value.tax) > 99.99)
    return "Tax must be between 0 and 99.99%.";
  if (value.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email))
    return "Enter a valid business email.";
  if (value.whatsapp && !/^\+[1-9]\d{6,14}$/.test(value.whatsapp))
    return "Use an international WhatsApp number, including +.";
  if (value.webhook) {
    try {
      const url = new URL(value.webhook);
      if (url.protocol !== "https:" || url.username || url.password)
        return "Use an HTTPS webhook URL without credentials.";
    } catch {
      return "Enter a valid webhook URL.";
    }
  }
  return "";
}
