export async function proxyEngineRequest(path: string, init?: RequestInit) {
  const apiUrl = process.env.SIG2_DEMO_API_URL ?? "http://127.0.0.1:5001";
  let upstream: Response;

  try {
    upstream = await fetch(`${apiUrl}${path}`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
  } catch (error) {
    console.error("Fairy engine demo API request failed.", error);
    return Response.json(
      { error: "Local Fairy engine demo API is unavailable." },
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
