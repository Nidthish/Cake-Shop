import { NextRequest, NextResponse } from "next/server";
import { processNotificationOutbox } from "@/lib/firebase-notification";
import { getAuthenticatedAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleProcessOutbox(req: NextRequest) {
  try {
    // 1. Check authorization: Vercel Cron Header, Bearer CRON_SECRET, or Admin Session
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = req.headers.get("authorization");
    const isVercelCron = req.headers.get("x-vercel-cron") === "1";

    let isAuthorized = false;

    if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
      isAuthorized = true;
    } else if (isVercelCron) {
      isAuthorized = true;
    } else {
      const admin = await getAuthenticatedAdmin(req);
      if (admin) {
        isAuthorized = true;
      }
    }

    if (!isAuthorized) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Cron secret or Admin authentication required." },
        { status: 401 }
      );
    }

    // 2. Process outbox items
    const result = await processNotificationOutbox(50);

    return NextResponse.json({
      success: true,
      message: `Outbox processing complete. Processed: ${result.processed}, Success: ${result.successes}, Failures: ${result.failures}`,
      data: result,
    });
  } catch (error: any) {
    console.error("❌ [Process Outbox Exception]:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Outbox processing failed." },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleProcessOutbox(req);
}

export async function POST(req: NextRequest) {
  return handleProcessOutbox(req);
}
