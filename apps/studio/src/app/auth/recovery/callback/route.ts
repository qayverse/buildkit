import { completeEmailLink } from "../../email-link";
export function GET(request: Request) {
  return completeEmailLink(request, "recovery");
}
