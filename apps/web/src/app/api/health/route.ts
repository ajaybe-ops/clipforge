import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { getCapabilities } from "@/lib/worker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  let database = "error";
  try {
    await queryOne<{ ok: number }>("SELECT 1 AS ok");
    database = "ok";
  } catch {
    database = "unavailable";
  }
  const capabilities = await getCapabilities();
  const worker = capabilities ? "ok" : "unavailable";

  return NextResponse.json(
    {
      status: database === "ok" ? "ok" : "degraded",
      components: { database, worker },
      capabilities,
      version: "0.1.0",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
