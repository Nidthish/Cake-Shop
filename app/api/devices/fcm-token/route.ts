import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAdmin, getAuthenticatedRider } from "@/lib/auth";
import { isValidFcmToken } from "@/lib/firebase-notification";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Accept, X-Requested-With",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

export async function POST(req: NextRequest) {
  // Rate limiting: 20 requests per minute per IP
  const limiter = rateLimit(req, { limit: 20, windowMs: 60000, endpointKey: "device-fcm-register" });
  if (!limiter.allowed && limiter.response) {
    return limiter.response;
  }

  try {
    // 1. Authenticate user: Check for authenticated Rider or Admin
    const user = (await getAuthenticatedRider(req)) || (await getAuthenticatedAdmin(req));
    if (!user || !user.userId) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Valid Bearer JWT token required to register device." },
        { status: 401, headers: corsHeaders }
      );
    }

    const body = await req.json().catch(() => ({}));
    const token = body.token?.toString().trim();
    const platform = (body.platform || "ANDROID").toString().trim().toUpperCase();
    const deviceId = body.deviceId ? String(body.deviceId).trim() : null;

    if (!isValidFcmToken(token)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid FCM token format. Token must be between 80 and 500 characters and contain valid characters.",
        },
        { status: 400, headers: corsHeaders }
      );
    }

    const userIdBigInt = BigInt(user.userId);

    // 2. Upsert token record
    const record = await prisma.adminDeviceToken.upsert({
      where: { token },
      update: {
        adminId: userIdBigInt,
        platform: ["ANDROID", "IOS", "WEB"].includes(platform) ? platform : "ANDROID",
        deviceId: deviceId || undefined,
        isActive: true,
      },
      create: {
        token,
        adminId: userIdBigInt,
        platform: ["ANDROID", "IOS", "WEB"].includes(platform) ? platform : "ANDROID",
        deviceId,
        isActive: true,
      },
    });

    console.log(
      `📱 [FCM Device Registration] Token registered for ${user.role} ${user.email} (ID: ${user.userId}, Platform: ${record.platform})`
    );

    return NextResponse.json(
      {
        success: true,
        message: "Device registered for push notifications.",
        tokenId: record.id,
      },
      { status: 200, headers: corsHeaders }
    );
  } catch (error: any) {
    console.error("❌ [Device FCM Register Exception]:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to register device token." },
      { status: 500, headers: corsHeaders }
    );
  }
}
