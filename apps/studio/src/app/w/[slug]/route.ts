import { serveWidget } from "../../public-runtime/serve";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  return serveWidget((await params).slug);
}
