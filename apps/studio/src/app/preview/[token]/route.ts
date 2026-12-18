import { serveWidget } from "../../public-runtime/serve";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  return serveWidget((await params).token, true);
}
