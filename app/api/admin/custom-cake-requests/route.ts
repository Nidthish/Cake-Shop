import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const admin = await getAuthenticatedAdmin(req);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized access." },
        { status: 401 }
      );
    }

    const requests = await prisma.customCakeRequest.findMany({
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      success: true,
      count: requests.length,
      requests: requests.map((r) => ({
        id: r.id.toString(),
        customerName: r.customerName,
        customerPhone: r.customerPhone,
        customerEmail:
          r.customerEmail === "not-provided@lollipopcakeshop.in" ? "" : r.customerEmail,
        customType: r.customType,
        flavorPreference: r.flavorPreference,
        isEggless: r.isEggless,
        tierOrWeight: r.tierOrWeight,
        description: r.description || "",
        referenceImageUrl: r.referenceImageUrl || "",
        cakeMessage: r.cakeMessage || "",
        requestedDate: r.requestedDate.toISOString(),
        requestedTimeSlot: r.requestedTimeSlot,
        status: r.status,
        quotedPrice: r.quotedPrice !== null ? Number(r.quotedPrice) : null,
        adminNotes: r.adminNotes || "",
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (error: any) {
    console.error("[GET /api/admin/custom-cake-requests] Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to load custom cake requests." },
      { status: 500 }
    );
  }
}
