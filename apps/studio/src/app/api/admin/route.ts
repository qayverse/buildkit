function unavailable() {
  return Response.json(
    { message: "Administration service is awaiting connection." },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}
export const GET = unavailable;
export const POST = unavailable;
