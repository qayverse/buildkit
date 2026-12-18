export async function POST() {
  return Response.json(
    { message: "Publishing service is awaiting connection." },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}
