import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { uploadToR2, isR2Configured } from "@/lib/r2";
import { sendCustomCakeRequestEmail } from "@/lib/email";
import { rateLimit } from "@/lib/rate-limit";
import { CustomCakeType } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

function normalizeCustomType(raw: string | null | undefined): CustomCakeType {
  const val = (raw || "").toUpperCase().trim();
  if (val === "WEDDING" || val === "WEDDING_CAKE" || val === "WEDDING-CAKES") {
    return CustomCakeType.WEDDING;
  }
  if (val === "FIRST_BIRTHDAY" || val === "1ST_BIRTHDAY" || val === "FIRST-BIRTHDAY") {
    return CustomCakeType.FIRST_BIRTHDAY;
  }
  return CustomCakeType.CUSTOMIZED;
}

export async function POST(req: NextRequest) {
  const limiter = rateLimit(req, { limit: 10, windowMs: 900000, endpointKey: "custom-cake-request" });
  if (!limiter.allowed && limiter.response) {
    return limiter.response;
  }

  try {
    const contentType = req.headers.get("content-type") || "";

    let customerName = "";
    let customerPhone = "";
    let customerEmail = "";
    let customTypeRaw = "CUSTOMIZED";
    let flavorPreference = "Belgian Chocolate";
    let isEggless = false;
    let tierOrWeight = "To be discussed";
    let description = "";
    let cakeName = "";
    let requestedDateStr = "";
    let addressOrSlot = "";
    let referenceImageUrl = "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      customerName = String(formData.get("customerName") || "").trim();
      customerPhone = String(formData.get("customerPhone") || "").trim();
      customerEmail = String(formData.get("customerEmail") || "").trim();
      customTypeRaw = String(formData.get("customType") || "CUSTOMIZED");
      flavorPreference = String(formData.get("flavorPreference") || "Belgian Chocolate").trim();
      isEggless = String(formData.get("isEggless") || "false") === "true";
      tierOrWeight = String(formData.get("tierOrWeight") || "To be discussed").trim();
      description = String(formData.get("description") || "").trim();
      cakeName = String(formData.get("cakeName") || "").trim();
      requestedDateStr = String(formData.get("requestedDate") || "").trim();
      addressOrSlot = String(formData.get("addressOrSlot") || "").trim();
      referenceImageUrl = String(formData.get("referenceImageUrl") || "").trim();

      const file = formData.get("file") as File | null;
      if (file && file.size > 0) {
        if (file.size > MAX_FILE_SIZE) {
          return NextResponse.json(
            { success: false, error: "Reference image must be smaller than 5 MB." },
            { status: 400 }
          );
        }
        const ext = path.extname(file.name || "").toLowerCase() || ".jpg";
        if (!ALLOWED_EXTENSIONS.includes(ext)) {
          return NextResponse.json(
            { success: false, error: "Only JPG, JPEG, PNG, and WEBP images are allowed." },
            { status: 400 }
          );
        }

        const buffer = Buffer.from(await file.arrayBuffer());
        const safeBase = path
          .basename(file.name || "cake", ext)
          .replace(/[^a-zA-Z0-9_-]/g, "-")
          .slice(0, 40);
        const filename = `${safeBase}-${Date.now()}${ext}`;

        if (isR2Configured()) {
          const uploadRes = await uploadToR2({
            buffer,
            key: `custom-requests/${filename}`,
            contentType: file.type || "image/jpeg",
          });
          if (uploadRes.success && uploadRes.url) {
            referenceImageUrl = uploadRes.url;
          }
        }

        if (!referenceImageUrl) {
          const dir = path.resolve(process.cwd(), "public/PRODUCT_IMAGES/custom-requests");
          fs.mkdirSync(dir, { recursive: true });
          const dest = path.join(dir, filename);
          fs.writeFileSync(dest, buffer);
          referenceImageUrl = `/PRODUCT_IMAGES/custom-requests/${filename}`;
        }
      }
    } else {
      const body = await req.json();
      customerName = String(body.customerName || "").trim();
      customerPhone = String(body.customerPhone || "").trim();
      customerEmail = String(body.customerEmail || "").trim();
      customTypeRaw = String(body.customType || "CUSTOMIZED");
      flavorPreference = String(body.flavorPreference || "Belgian Chocolate").trim();
      isEggless = Boolean(body.isEggless);
      tierOrWeight = String(body.tierOrWeight || "To be discussed").trim();
      description = String(body.description || "").trim();
      cakeName = String(body.cakeName || "").trim();
      requestedDateStr = String(body.requestedDate || "").trim();
      addressOrSlot = String(body.addressOrSlot || "").trim();
      referenceImageUrl = String(body.referenceImageUrl || "").trim();
    }

    if (!customerName || customerName.length < 2) {
      return NextResponse.json(
        { success: false, error: "Please enter your name." },
        { status: 400 }
      );
    }

    const digits = customerPhone.replace(/\D/g, "");
    if (digits.length < 10) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid 10-digit mobile number." },
        { status: 400 }
      );
    }

    if (!customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const customType = normalizeCustomType(customTypeRaw);
    const parsedDate = requestedDateStr ? new Date(requestedDateStr) : new Date();
    const validDate = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const created = await prisma.customCakeRequest.create({
      data: {
        customerName: customerName.slice(0, 120),
        customerPhone: customerPhone.slice(0, 20),
        customerEmail: (customerEmail || "not-provided@lollipopcakeshop.in").slice(0, 150),
        customType,
        flavorPreference: (flavorPreference || "Belgian Chocolate").slice(0, 100),
        isEggless,
        tierOrWeight: (tierOrWeight || "To be discussed").slice(0, 50),
        description: description || null,
        referenceImageUrl: referenceImageUrl ? referenceImageUrl.slice(0, 500) : null,
        cakeMessage: cakeName ? cakeName.slice(0, 150) : null,
        requestedDate: validDate,
        requestedTimeSlot: (addressOrSlot || "Flexible").slice(0, 50),
        status: "PENDING_QUOTE",
      },
    });

    // Send notification email to trichylollipop@gmail.com
    const emailResult = await sendCustomCakeRequestEmail({
      requestId: created.id.toString(),
      customType,
      customerName,
      customerPhone,
      customerEmail: customerEmail || undefined,
      cakeName: cakeName || undefined,
      flavorPreference,
      isEggless,
      tierOrWeight,
      description: description || undefined,
      referenceImageUrl: referenceImageUrl || undefined,
      requestedDate: requestedDateStr || "Flexible",
      addressOrSlot: addressOrSlot || undefined,
    });

    return NextResponse.json({
      success: true,
      requestId: created.id.toString(),
      referenceImageUrl: referenceImageUrl || null,
      emailSent: emailResult.success,
    });
  } catch (error: any) {
    console.error("[POST /api/custom-cake-requests] Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to submit request." },
      { status: 500 }
    );
  }
}
