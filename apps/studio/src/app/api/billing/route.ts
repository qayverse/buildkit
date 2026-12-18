function unavailable() {
  return Response.json(
    { message: "Billing service is awaiting connection." },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}
export const GET = unavailable;
export const POST = unavailable;
