export async function POST() {
  return Response.json(
    { message: "Assistant provider has not been configured." },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}
