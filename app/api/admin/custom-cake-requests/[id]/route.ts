import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { sendCustomCakeStatusEmail } from "@/lib/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getAuthenticatedAdmin(req);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized access." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const requestId = BigInt(id);
    const body = await req.json();

    const data: Record<string, any> = {};
    if (typeof body.status === "string" && body.status.trim()) {
      data.status = body.status.trim().slice(0, 30);
    }
    if (body.quotedPrice !== undefined) {
      data.quotedPrice =
        body.quotedPrice === null || body.quotedPrice === ""
          ? null
          : Number(body.quotedPrice);
    }
    if (typeof body.adminNotes === "string") {
      data.adminNotes = body.adminNotes.trim() || null;
    }

    const updated = await prisma.customCakeRequest.update({
      where: { id: requestId },
      data,
    });

    const emailRes = await sendCustomCakeStatusEmail({
      requestId: updated.id.toString(),
      customType: updated.customType,
      customerName: updated.customerName,
      customerEmail: updated.customerEmail,
      cakeName: updated.cakeMessage || undefined,
      flavorPreference: updated.flavorPreference,
      isEggless: updated.isEggless,
      customerBudget: updated.tierOrWeight,
      status: updated.status,
      quotedPrice: updated.quotedPrice !== null ? Number(updated.quotedPrice) : null,
      adminNotes: updated.adminNotes || undefined,
    });

    return NextResponse.json({
      success: true,
      emailSent: emailRes.success,
      request: {
        id: updated.id.toString(),
        status: updated.status,
        quotedPrice: updated.quotedPrice !== null ? Number(updated.quotedPrice) : null,
        adminNotes: updated.adminNotes || "",
      },
    });
  } catch (error: any) {
    console.error("[PATCH /api/admin/custom-cake-requests/[id]] Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to update request." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getAuthenticatedAdmin(req);
    if (!admin || admin.role !== "SUPERADMIN") {
      return NextResponse.json(
        { success: false, error: "Only Super Admins can delete requests." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    await prisma.customCakeRequest.delete({
      where: { id: BigInt(id) },
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("[DELETE /api/admin/custom-cake-requests/[id]] Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to delete request." },
      { status: 500 }
    );
  }
}
