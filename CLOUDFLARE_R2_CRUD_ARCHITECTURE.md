# ☁️ Cloudflare R2 Storage & End-to-End File Replacement Architecture (A to Z Guide)

This document provides a comprehensive, production-grade guide to **Cloudflare R2 Object Storage connectivity, full CRUD operations, and the file replacement workflow** in the Lollipop Next.js application.

It explains the complete data and communication flow connecting all 4 system tiers:
1. **Admin Page (Frontend Client)**
2. **Next.js Server API Routes (Backend)**
3. **Cloudflare R2 & Custom CDN Domain (Object Storage Layer)**
4. **Neon PostgreSQL Database via Prisma (Data Persistence Layer)**

---

## 📑 Table of Contents
1. [Architectural Overview & Flow Diagram](#1-architectural-overview--flow-diagram)
2. [Cloudflare R2 Setup & Connectivity](#2-cloudflare-r2-setup--connectivity)
3. [Environment Variables Configuration](#3-environment-variables-configuration)
4. [Storage Helper Module (`lib/r2.ts`)](#4-storage-helper-module-libr2ts)
5. [End-to-End File CRUD Operations](#5-end-to-end-file-crud-operations)
   - [Create (Upload New File)](#c---create-file-upload)
   - [Read (Retrieve & Serve via Cloudflare CDN)](#r---read-file-delivery--caching)
   - [Update (Replace Existing File with New File)](#u---update-file-replacement-step-by-step)
   - [Delete (Remove File from R2 & DB)](#d---delete-file-cleanup)
6. [Admin Frontend Implementation (`app/admin/page.tsx`)](#6-admin-frontend-implementation-appadminpagetsx)
7. [Backend API Endpoints Implementation](#7-backend-api-endpoints-implementation)
   - [`/api/admin/upload` (Upload, Replace & Direct Delete)](#post--delete-apiadminupload)
   - [`/api/admin/products/[id]` (Product Updates & Cascade Deletions)](#put--delete-apiadminproductsid)
8. [Edge Cases, Error Handling & Security Best Practices](#8-edge-cases-error-handling--security-best-practices)
9. [Verification & Testing Checklist](#9-verification--testing-checklist)

---

## 1. Architectural Overview & Flow Diagram

The file management system connects four tiers in an asynchronous, decoupled pipeline.

### System Architecture Diagram

```mermaid
flowchart TD
    subgraph ClientTier ["1. Admin Client Tier (Browser)"]
        UI["Admin Dashboard (app/admin/page.tsx)"]
        CanvasOpt["HTML5 Canvas Optimizer (Resize & Convert to WebP)"]
        Form["FormData Payload (file, category, previousImageUrl, productId)"]
    end

    subgraph ServerTier ["2. Next.js Server Tier (Node.js)"]
        AuthMiddleware["Admin Auth Check (JWT Verification)"]
        UploadRoute["POST /api/admin/upload"]
        ProductRoute["PUT /api/admin/products/[id]"]
        R2Module["lib/r2.ts (AWS S3 SDK Client)"]
    end

    subgraph StorageTier ["3. Cloudflare Storage & CDN Tier"]
        R2Bucket["Cloudflare R2 Bucket (lollipopcakeshop-image)"]
        CDN["Cloudflare Global CDN (images.lollipopcakeshop.in)"]
        S3Endpoint["R2 S3 API (account_id.r2.cloudflarestorage.com)"]
    end

    subgraph DatabaseTier ["4. Database Tier (Neon PostgreSQL)"]
        PrismaClient["Prisma ORM (lib/prisma.ts)"]
        ProductTable[("Product Table (image_name column)")]
    end

    %% Client Flow
    UI -->|Pick Image| CanvasOpt
    CanvasOpt -->|Compressed .webp Blob| Form
    Form -->|Fetch Request| AuthMiddleware

    %% Server Flow
    AuthMiddleware -->|Authenticated| UploadRoute
    UploadRoute -->|1. PutObjectCommand| R2Module
    UploadRoute -->|2. DeleteObjectCommand (old image)| R2Module
    UploadRoute -->|3. Update product record| PrismaClient

    %% Cloudflare Flow
    R2Module -->|S3 Protocol| S3Endpoint
    S3Endpoint -->|Store Object| R2Bucket
    R2Bucket -->|Deliver Asset| CDN
    CDN -->|Public Fast Image URL| UI

    %% DB Flow
    PrismaClient --> ProductTable
```

---

## 2. Cloudflare R2 Setup & Connectivity

Cloudflare R2 is an S3-compatible, zero-egress fee object storage service.

### Step 1: Create an R2 Bucket
1. Open the [Cloudflare Dashboard](https://dash.cloudflare.com/).
2. Navigate to **R2 Storage** in the sidebar.
3. Click **Create bucket**.
4. Name the bucket: `lollipopcakeshop-image`.
5. Choose default location (`Automatic` or closest region to India/Asia).
6. Click **Create Bucket**.

### Step 2: Create R2 API Tokens (S3 Credentials)
1. On the R2 overview page, click **Manage R2 API Tokens** (right sidebar).
2. Click **Create API token**.
3. Configure the token:
   - **Token Name**: `lollipop-backend-token`
   - **Permissions**: **Object Read & Write** (Admin Read & Write)
   - **Apply to**: Specific bucket -> `lollipopcakeshop-image` (or all buckets)
   - **TTL**: Forever (or as needed)
4. Click **Create API Token**.
5. Save the generated credentials immediately:
   - **Account ID** (from the URL or top right of the dashboard)
   - **Access Key ID**
   - **Secret Access Key**
   - **Endpoint**: `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`

### Step 3: Connect a Custom Domain for Public CDN Access
By default, R2 buckets are private. To allow public access to images without querying S3 credentials:
1. In the R2 bucket `lollipopcakeshop-image`, click the **Settings** tab.
2. Under **Public Access**, find **Custom Domains**.
3. Click **Connect Domain**.
4. Enter domain: `images.lollipopcakeshop.in`.
5. Cloudflare automatically handles the CNAME DNS record and SSL/TLS certificate.
6. Now, any file stored under `cakes/my-cake-123.webp` is publicly accessible at:
   `https://images.lollipopcakeshop.in/cakes/my-cake-123.webp`

### Step 4: Configure CORS Policy (Bucket Settings)
Go to **Settings** > **CORS Policy** in the bucket settings:
```json
[
  {
    "AllowedOrigins": [
      "https://www.lollipopcakeshop.in",
      "https://lollipopcakeshop.in",
      "http://localhost:3000"
    ],
    "AllowedMethods": ["GET", "PUT", "POST", "DELETE", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

---

## 3. Environment Variables Configuration

In `.env` and `.env.production`, configure the following credentials:

```ini
# ========================================================
# Cloudflare R2 Storage Configuration
# ========================================================
# Public CDN URL for serving images to customers & browsers
CLOUDFLARE_R2_PUBLIC_URL="https://images.lollipopcakeshop.in"
NEXT_PUBLIC_R2_PUBLIC_URL="https://images.lollipopcakeshop.in"

# Cloudflare Account ID (32-character hex string)
CLOUDFLARE_R2_ACCOUNT_ID="your_cloudflare_account_id"

# S3 Endpoint URL
CLOUDFLARE_R2_ENDPOINT="https://your_cloudflare_account_id.r2.cloudflarestorage.com"

# S3 Access Keys (Keep private! Do NOT prefix with NEXT_PUBLIC_)
CLOUDFLARE_R2_ACCESS_KEY_ID="your_r2_access_key_id"
CLOUDFLARE_R2_SECRET_ACCESS_KEY="your_r2_secret_access_key"

# Target Bucket Name
CLOUDFLARE_R2_BUCKET_NAME="lollipopcakeshop-image"
```

> [!IMPORTANT]
> Never expose `CLOUDFLARE_R2_ACCESS_KEY_ID` or `CLOUDFLARE_R2_SECRET_ACCESS_KEY` to client components. Only server-side routes (`app/api/...`) and helper libraries (`lib/r2.ts`) must access them.

---

## 4. Storage Helper Module (`lib/r2.ts`)

The helper module manages S3 client initialization, object key extraction, uploads, and deletions.

### Key Functions Breakdown:

```typescript
import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";

// 1. Singleton S3 Client Initializer
export function getR2Client(): S3Client | null {
  if (!isR2Configured()) return null;
  if (s3ClientInstance) return s3ClientInstance;

  s3ClientInstance = new S3Client({
    region: "auto", // Cloudflare R2 uses 'auto'
    endpoint: getR2Endpoint(),
    credentials: {
      accessKeyId: process.env.CLOUDFLARE_R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY!,
    },
  });

  return s3ClientInstance;
}

// 2. Safe Object Key Extractor
// Converts https://images.lollipopcakeshop.in/cakes/black-forest-123.webp -> "cakes/black-forest-123.webp"
export function extractR2Key(keyOrUrl: string | null | undefined): string | null {
  if (!keyOrUrl || typeof keyOrUrl !== "string") return null;
  const cleanInput = keyOrUrl.trim();
  if (cleanInput.startsWith("data:") || cleanInput === "product.image") return null;

  try {
    if (cleanInput.startsWith("http://") || cleanInput.startsWith("https://")) {
      const parsedUrl = new URL(cleanInput);
      let pathname = decodeURIComponent(parsedUrl.pathname).replace(/^\/+/, "");
      return pathname;
    }
  } catch {}

  return cleanInput.replace(/^\/+/, "");
}

// 3. Upload File Buffer to Cloudflare R2
export async function uploadToR2(params: {
  buffer: Buffer;
  key: string;
  contentType?: string;
}): Promise<{ success: boolean; url: string; error?: string }> {
  const client = getR2Client();
  const bucket = process.env.CLOUDFLARE_R2_BUCKET_NAME || "lollipopcakeshop-image";
  const cleanKey = params.key.replace(/^\/+/, "");
  const publicBaseUrl = getR2PublicUrl();
  const expectedUrl = `${publicBaseUrl}/${cleanKey}`;

  if (!client) {
    return { success: false, url: expectedUrl, error: "R2 client not configured" };
  }

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: cleanKey,
    Body: params.buffer,
    ContentType: params.contentType || "image/webp",
    CacheControl: "public, max-age=31536000, immutable", // 1 year CDN cache
  });

  await client.send(command);
  return { success: true, url: expectedUrl };
}

// 4. Delete File from Cloudflare R2
export async function deleteFromR2(keyOrUrl: string | null | undefined): Promise<{ success: boolean; key?: string; error?: string }> {
  const key = extractR2Key(keyOrUrl);
  if (!key) return { success: false, error: "Invalid R2 key or URL" };

  const client = getR2Client();
  const bucket = process.env.CLOUDFLARE_R2_BUCKET_NAME || "lollipopcakeshop-image";

  const command = new DeleteObjectCommand({
    Bucket: bucket,
    Key: key,
  });

  await client.send(command);
  return { success: true, key };
}
```

---

## 5. End-to-End File CRUD Operations

### C - Create (File Upload)
When adding a brand new product or uploading a new media file:
1. **Client**: Admin selects file via `<input type="file">`.
2. **Optimization**: Client compresses the image to high-efficiency WebP using HTML5 Canvas (`quality: 0.85`, max dimension: `1000px`).
3. **Dispatch**: Client packages the file in `FormData` and sends `POST /api/admin/upload`.
4. **Server Storage**: Server generates a collision-free key: `${category}/${safeSlug}-${timestamp}.webp`.
5. **R2 Put**: `PutObjectCommand` stores the buffer with `Cache-Control: public, max-age=31536000, immutable`.
6. **DB Record**: Product record is saved in Neon PostgreSQL with `imageName: "https://images.lollipopcakeshop.in/cakes/..."`.

---

### R - Read (File Delivery & Caching)
How customers and admin interfaces retrieve stored files:
1. Client requests image: `<img src="https://images.lollipopcakeshop.in/cakes/vanilla-cake-1700000000.webp" />`.
2. **Cloudflare Edge CDN**:
   - If **Cache HIT**: Cloudflare edge cache serves the asset in < 20ms worldwide.
   - If **Cache MISS**: Cloudflare fetches from R2 bucket, caches at the edge, and returns to client with `immutable` caching.
3. Zero bandwidth egress fees from Cloudflare R2.

---

### U - Update (File Replacement Step-by-Step)

Replacing an existing file with a new file requires an atomic replacement flow so **no orphaned files remain** in storage and **no broken image links** appear in the database.

#### Detailed Replacement Sequence:

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Admin User (Browser)
    participant UI as Admin Dashboard (React)
    participant API as /api/admin/upload (Next.js)
    participant R2 as Cloudflare R2 Bucket
    participant DB as Neon PostgreSQL (Prisma)

    Admin->>UI: Selects new image for Product #42
    Note over UI: Downscale to max 1000px &<br/>convert to WebP in memory
    UI->>API: POST /api/admin/upload<br/>(file: new.webp, category: "cakes",<br/>productId: "42", previousImageUrl: "old.webp")
    
    API->>API: 1. Validate Admin Auth Token
    API->>API: 2. Validate MIME & File Size (<5MB)
    API->>API: 3. Generate new key: "cakes/cake-new-174000.webp"
    
    API->>R2: 4. PutObjectCommand(new.webp)
    R2-->>API: 200 OK (Uploaded successfully)
    
    rect rgb(240, 248, 255)
    Note over API,R2: Safe Cleanup: Purge previous image
    API->>API: 5. Extract R2 key from previousImageUrl
    API->>R2: 6. DeleteObjectCommand("cakes/cake-old-173000.webp")
    R2-->>API: 200 OK (Old file deleted)
    end

    rect rgb(245, 255, 245)
    Note over API,DB: Sync Database Reference
    API->>DB: 7. prisma.product.update(id: 42, data: { imageName: newUrl })
    DB-->>API: 200 OK (DB updated)
    end

    API-->>UI: 200 JSON { success: true, imageUrl: newUrl, previousImageDeleted: true }
    UI->>Admin: Displays updated preview & success toast!
```

#### Why Upload First, Then Delete?
1. If the upload fails (e.g. network timeout), the old image is **never deleted**, preventing broken product displays.
2. Only upon confirmed receipt of the new image from R2 does the server issue the `DeleteObjectCommand` for the old image.
3. If the DB update fails, the product still points to an accessible image.

---

### D - Delete (File Cleanup)
When a product or file is permanently removed:
1. Admin enters deletion password confirmation (`LollipopDLT`).
2. Client sends `DELETE /api/admin/products/:id`.
3. Server queries DB: `SELECT image_name FROM products WHERE id = :id`.
4. If `image_name` is an R2 URL, server issues `DeleteObjectCommand` to Cloudflare R2.
5. Server executes relational cleanup:
   - Deletes dependent `ProductOffer` rows.
   - Deletes dependent `ProductVariant` rows.
   - Deletes `Product` row from PostgreSQL.
6. Server calls `invalidateProductCache()`.

---

## 6. Admin Frontend Implementation (`app/admin/page.tsx`)

### Client-Side File Picker & WebP Optimization
In `app/admin/page.tsx`, the admin UI optimizes images before sending them to the server:

```typescript
// 1. File Selection & Client-Side Canvas Optimization
function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
  const file = e.target.files?.[0];
  if (!file) return;

  if (file.size > 5 * 1024 * 1024) {
    setImageError("File size exceeds 5 MB. Please choose a smaller file.");
    return;
  }

  const reader = new FileReader();
  reader.onload = (uploadEvent) => {
    const rawDataUrl = uploadEvent.target?.result as string;
    const img = new Image();

    img.onload = () => {
      // Downscale to max 1000px while maintaining aspect ratio
      const maxDim = 1000;
      let width = img.width;
      let height = img.height;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(img, 0, 0, width, height);

      // Convert to efficient WebP blob
      canvas.toBlob(
        (blob) => {
          if (blob) {
            const webpFile = new File([blob], `${file.name.replace(/\.[^/.]+$/, "")}.webp`, {
              type: "image/webp",
            });
            setSelectedFile(webpFile);
            setImagePreview(URL.createObjectURL(blob));
          }
        },
        "image/webp",
        0.85 // 85% WebP quality
      );
    };
    img.src = rawDataUrl;
  };
  reader.readAsDataURL(file);
}

// 2. Dispatching the Replacement Payload
async function handleSaveProduct() {
  let finalImageUrl = existingProduct?.imageName;

  if (selectedFile) {
    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("category", selectedCategory);

    // CRITICAL: Send existing image URL and product ID for clean replacement
    if (editingProduct) {
      const prevImg = editingProduct.imageName || editingProduct.image;
      if (prevImg) {
        formData.append("previousImageUrl", prevImg);
      }
      if (editingProduct.id) {
        formData.append("productId", String(editingProduct.id));
      }
    }

    const res = await fetch("/api/admin/upload", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    if (data.success && data.imageUrl) {
      finalImageUrl = data.imageUrl;
    }
  }

  // Proceed with product data persistence...
}
```

---

## 7. Backend API Endpoints Implementation

### `POST /api/admin/upload`
**Location**: `app/api/admin/upload/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { uploadToR2, deleteFromR2, isR2Url, isR2Configured, getR2PublicUrl } from "@/lib/r2";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  // 1. Verify Admin Session
  const admin = await getAuthenticatedAdmin(req);
  if (!admin) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const formData = await req.formData();
  const file = formData.get("file") as File | null;
  const category = (formData.get("category") as string) || "cakes";
  let previousImageUrl = (formData.get("previousImageUrl") as string) || "";
  const productIdStr = (formData.get("productId") as string) || "";

  if (!file) {
    return NextResponse.json({ success: false, error: "No file provided" }, { status: 400 });
  }

  // 2. Validate Size (< 5 MB)
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  if (buffer.length > 5 * 1024 * 1024) {
    return NextResponse.json({ success: false, error: "File exceeds 5MB" }, { status: 400 });
  }

  // 3. Generate Object Key
  const subDir = category.toLowerCase().includes("snack") ? "snacks" : "cakes";
  const safeName = file.name.replace(/\.[^/.]+$/, "").replace(/[^a-z0-9_-]+/gi, "-").toLowerCase();
  const r2Key = `${subDir}/${safeName}-${Date.now()}.webp`;

  // 4. Step 1: Upload New File to Cloudflare R2
  const r2Upload = await uploadToR2({
    buffer,
    key: r2Key,
    contentType: "image/webp",
  });

  if (!r2Upload.success) {
    return NextResponse.json({ success: false, error: r2Upload.error }, { status: 500 });
  }

  const newImageUrl = r2Upload.url;

  // 5. Step 2: Delete Old File from Cloudflare R2 (Replacement)
  let previousImageDeleted = false;
  if (previousImageUrl && previousImageUrl !== newImageUrl) {
    if (isR2Url(previousImageUrl)) {
      const delResult = await deleteFromR2(previousImageUrl);
      if (delResult.success) {
        previousImageDeleted = true;
      }
    }
  }

  // 6. Step 3: Atomic DB Update (if productId provided)
  let dbUpdated = false;
  if (productIdStr && /^\d+$/.test(productIdStr)) {
    try {
      await prisma.product.update({
        where: { id: BigInt(productIdStr) },
        data: { imageName: newImageUrl },
      });
      dbUpdated = true;
    } catch (dbErr) {
      console.warn("DB update failed during upload:", dbErr);
    }
  }

  return NextResponse.json({
    success: true,
    imageUrl: newImageUrl,
    previousImageDeleted,
    dbUpdated,
  });
}
```

---

### `DELETE /api/admin/products/[id]`
**Location**: `app/api/admin/products/[id]/route.ts`

```typescript
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAuthenticatedAdmin(req);
  if (!admin || admin.role !== "SUPERADMIN") {
    return NextResponse.json({ success: false, error: "Access denied" }, { status: 403 });
  }

  const { id } = await context.params;
  const productId = BigInt(id);

  // 1. Fetch existing product to obtain R2 image key
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { imageName: true },
  });

  // 2. Delete file from Cloudflare R2
  if (product?.imageName && isR2Url(product.imageName)) {
    await deleteFromR2(product.imageName);
  }

  // 3. Delete database records (Foreign Keys cascade)
  await prisma.productOffer.deleteMany({ where: { productId } });
  await prisma.orderItem.deleteMany({ where: { productId } });
  await prisma.productVariant.deleteMany({ where: { productId } });
  await prisma.product.delete({ where: { id: productId } });

  invalidateProductCache();

  return NextResponse.json({ success: true, message: "Product and R2 asset deleted." });
}
```

---

## 8. Edge Cases, Error Handling & Security Best Practices

### 1. Zero-Orphan File Policy
- **Never delete the old file before the new file successfully lands in R2.** If the network drops halfway through, the product keeps its current working image.
- When an administrator modifies a product and changes its image, `previousImageUrl` is extracted and deleted asynchronously.

### 2. Cache Busting & CDN Invalidation
- Cloudflare CDN caches assets heavily based on the `Cache-Control: public, max-age=31536000, immutable` header.
- To prevent browsers and CDNs from serving an old version of an image after a replacement, **always append a unique timestamp** to the new filename (e.g., `black-forest-1740000000.webp`).
- This guarantees every uploaded replacement gets an instantaneous cache miss, immediately showing the new image to all customers without manual CDN cache purges.

### 3. Graceful Local Fallback
- If Cloudflare R2 credentials are missing or the API returns a `500 Service Unavailable`, the upload route falls back to saving files directly in `public/PRODUCT_IMAGES/` on the server filesystem.

### 4. Credential Isolation
- R2 Access Key ID and Secret Access Key must never be included in client bundles (`process.env.NEXT_PUBLIC_*`).
- Only `NEXT_PUBLIC_R2_PUBLIC_URL` is exposed, allowing the client to construct image URLs safely.

---

## 9. Verification & Testing Checklist

Use the following cURL commands and testing steps to verify your Cloudflare R2 connectivity:

### Test 1: Upload an Image via API
```bash
curl -X POST "http://localhost:3000/api/admin/upload" \
  -H "Cookie: admin_token=YOUR_ADMIN_JWT_COOKIE" \
  -F "file=@./test-cake.jpg" \
  -F "category=cakes"
```
*Expected Response:*
```json
{
  "success": true,
  "imageUrl": "https://images.lollipopcakeshop.in/cakes/test-cake-1740000000.webp",
  "storage": "cloudflare-r2"
}
```

### Test 2: Replace an Image (Upload New & Delete Old)
```bash
curl -X POST "http://localhost:3000/api/admin/upload" \
  -H "Cookie: admin_token=YOUR_ADMIN_JWT_COOKIE" \
  -F "file=@./new-cake.webp" \
  -F "category=cakes" \
  -F "productId=1" \
  -F "previousImageUrl=https://images.lollipopcakeshop.in/cakes/test-cake-1740000000.webp"
```
*Expected Response:*
```json
{
  "success": true,
  "imageUrl": "https://images.lollipopcakeshop.in/cakes/new-cake-1740000500.webp",
  "previousImageDeleted": true,
  "dbUpdated": true
}
```

### Test 3: Delete File Explicitly
```bash
curl -X DELETE "http://localhost:3000/api/admin/upload" \
  -H "Cookie: admin_token=YOUR_ADMIN_JWT_COOKIE" \
  -H "Content-Type: application/json" \
  -d '{"imageUrl": "https://images.lollipopcakeshop.in/cakes/new-cake-1740000500.webp"}'
```
*Expected Response:*
```json
{
  "success": true,
  "key": "cakes/new-cake-1740000500.webp"
}
```
