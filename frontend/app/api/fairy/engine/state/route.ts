import { proxyEngineRequest } from "../proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return proxyEngineRequest("/api/v1/demo/engine/state");
}
