export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const apiUrl = process.env.SIG2_DEMO_API_URL ?? "http://127.0.0.1:5001";
  let upstream: Response;

  try {
    upstream = await fetch(`${apiUrl}/api/v1/demo/flow`, {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
  } catch (error) {
    console.error("NFC demo signing API request failed.", error);
    return Response.json(
      { error: "Local demo signing API is unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return new Response(await upstream.text(), {
    status: upstream.status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": upstream.headers.get("content-type") ?? "application/json",
    },
  });
}
