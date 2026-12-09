import { NextResponse } from "next/server";
import { getCapabilities } from "@/lib/worker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const capabilities = await getCapabilities();
  return NextResponse.json(
    { available: Boolean(capabilities), capabilities },
    { headers: { "Cache-Control": "no-store" } },
  );
}
