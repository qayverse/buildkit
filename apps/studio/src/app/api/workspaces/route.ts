import { forward } from "../backend/forward";

// Retain the existing public Studio route using the same bounded transport.
const context = { params: Promise.resolve({ path: ["workspaces"] }) };
export function GET(request: Request) {
  return forward(request, context);
}
export function POST(request: Request) {
  return forward(request, context);
}
