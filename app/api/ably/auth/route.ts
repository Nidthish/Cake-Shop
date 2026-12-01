import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { createAdminAblyTokenRequest } from "@/lib/ably";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const tokenRequest = await createAdminAblyTokenRequest(`admin-${admin.userId}`);
    return NextResponse.json(tokenRequest, {
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch (err) {
    console.error("[GET /api/ably/auth] Token error:", err);
    return NextResponse.json({ error: "Ably is not configured." }, { status: 503 });
  }
}
