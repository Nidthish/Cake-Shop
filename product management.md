# Product Management Tab — Complete Architectural & Operational Specification

> **Document Version:** 1.0.0  
> **Target Audience:** Engineering, Full-Stack Developers, DevOps, Store Administrators  
> **Source Component:** [`app/admin/page.tsx`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/admin/page.tsx)  
> **Backend APIs:**  
> - [`GET, POST /api/admin/products`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/api/admin/products/route.ts)  
> - [`GET, PUT, DELETE /api/admin/products/[id]`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/api/admin/products/[id]/route.ts)  
> - [`POST, DELETE /api/admin/upload`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/api/admin/upload/route.ts)  
> **Database:** Neon Serverless PostgreSQL with Prisma ORM  
> **CDN & Object Storage:** Cloudflare R2 (`https://images.lollipopcakeshop.in`)

---

## 1. Executive Summary & High-Level Architecture

The **Product Management Tab** is the central catalog governance system of the Lollipop Cakeshop platform. It allows bakery administrators and super administrators to manage the complete lifecycle of bakery goods—including artisan cakes, wedding tier cakes, dry cakes, bento cakes, snacks, and seasonal pastries.

The system is designed with a **zero split-brain, offline-resilient, and cloud-synchronized architecture**:
1. **Frontend Client Layer:** A responsive React 19 Client Component (`"use client"`) providing instant optimistic updates, responsive table/card layouts, canvas-based WebP image downscaling, and browser `localStorage` catalog backups.
2. **API & Security Layer:** Route handlers in Next.js App Router protected by JWT cookie authentication and Role-Based Access Control (RBAC). Super-sensitive operations (e.g., cake deletion) are shielded by a secondary master security password.
3. **Database Layer:** Neon Serverless PostgreSQL managed via Prisma Client, structured with relational constraints across categories, products, variants, offers, and orders.
4. **Cloudflare R2 Object Storage:** S3-compatible cloud storage delivering sub-second CDN image delivery via a custom domain (`images.lollipopcakeshop.in`) with automated garbage collection that deletes deprecated images upon replacement or product deletion.
5. **In-Memory Cache Invalidation Engine:** An in-memory catalog cache (`lib/products.ts`) with automatic invalidation hooks that ensure the live customer storefront, search bars, and checkout recalculate immediately when any product changes.

```mermaid
flowchart TD
    subgraph Client ["Client Browser (Admin Dashboard)"]
        UI["Product Management Tab UI"]
        Canvas["HTML5 Canvas (WebP 85% Auto-Scaler)"]
        LocalStore[("localStorage ('cakes')")]
    end

    subgraph API ["Next.js Server API Routes"]
        AuthGuard{"RBAC Auth Guard (JWT Cookie)"}
        UploadAPI["/api/admin/upload"]
        ProductsAPI["/api/admin/products"]
        ProductItemAPI["/api/admin/products/:id"]
        CacheHook["invalidateProductCache()"]
    end

    subgraph Storage ["Cloud Infrastructure"]
        R2[("Cloudflare R2 Bucket (lollipopcakeshop-image)")]
        CDN["Edge CDN (images.lollipopcakeshop.in)"]
        DB[("Neon PostgreSQL Database")]
        MemCache[("Server In-Memory Catalog Cache")]
    end

    UI -->|1. Select / Compress Image| Canvas
    Canvas -->|2. Optimized WebP Blob| UI
    UI -->|3. Optimistic Update| LocalStore
    UI -->|4. Upload Image File| UploadAPI
    UploadAPI -->|5. PutObjectCommand| R2
    R2 -.->|Serve Fast CDN Images| CDN
    UploadAPI -->|6. Delete Deprecated Image| R2
    
    UI -->|7. POST / PUT / DELETE| ProductsAPI
    ProductsAPI --> AuthGuard
    AuthGuard -->|Validated Mutation| DB
    ProductItemAPI --> DB
    ProductsAPI -->|8. Clear Catalog Cache| CacheHook
    ProductItemAPI -->|Clear Catalog Cache| CacheHook
    CacheHook -->|Purge Stale Entries| MemCache
```

---

## 2. Role-Based Access Control (RBAC) & Security Boundaries

The system enforces strict permission tiering between `ADMIN` and `SUPERADMIN` roles across both the client-side UI and server-side endpoints.

| Feature / Action | `ADMIN` Role | `SUPERADMIN` Role | Server Guard Verification |
| :--- | :---: | :---: | :--- |
| **View Catalog, Search & Filter** | Allowed | Allowed | `getAuthenticatedAdmin(req)` |
| **Pause / Resume Sales Switch** | Allowed | Allowed | `PUT /api/admin/products/[id]` allows `{ isActive: boolean }` for both roles |
| **Add New Product Button** | Hidden in UI | Visible (`+ Add Product`) | `POST /api/admin/products` checks `admin.role === "SUPERADMIN"` (returns `403` otherwise) |
| **Edit Product Details (Form/Variants)** | Hidden in UI | Visible (`Edit Item`) | `PUT /api/admin/products/[id]` checks `admin.role === "SUPERADMIN"` (returns `403` otherwise) |
| **Delete Product Button** | Hidden in UI | Visible (Trash Icon) | `DELETE /api/admin/products/[id]` checks `admin.role === "SUPERADMIN"` (returns `403` otherwise) |
| **Deletion Password Gate** | N/A | Mandatory (`"LollipopDLT"`) | Requires header `x-delete-password` or JSON `{ password: "LollipopDLT" }` |

---

## 3. Client-Side Data Structures & State Management

All state for the Product Management tab is managed in [`app/admin/page.tsx`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/admin/page.tsx).

### 3.1 TypeScript Interfaces

```typescript
// Structure of an individual variant
interface VariantInput {
  id?: string;
  name: string;             // e.g. "0.5kg", "1kg", "1.5kg", "Pack of 4"
  price: number;            // Price in INR (₹)
  weightValue: number;      // Numeric weight (e.g. 0.5, 1.0)
  weightUnit: string;       // "kg" or "g"
  isEggless: boolean;       // True if this variant applies to eggless preparations
  serves: string;           // e.g. "4-6 Servings", "8-10 Servings"
  offer?: string;           // Custom offer string (e.g. "Step 1: Get 1kg Free!")
  isOffer1kgFree?: boolean; // Offer flag for buy-1-get-1 promotions
}

// Structure of a product in the admin state
interface ProductAdmin {
  id: string;
  slug: string;             // Unique URL slug (e.g. "royal-black-forest-cake")
  productCode: string;      // Unique SKU code (e.g. "LOL-4821")
  name: string;             // Display title
  category: string;         // Primary category slug (e.g. "cakes", "snacks", "dry-cakes")
  categoryName: string;     // Display category title (e.g. "Cakes (Normal & Flavored)")
  subCategory: string;      // Sub-category grouping (e.g. "Choco Cakes", "Normal Flavors")
  description: string;      // Marketing & culinary description
  imageName: string;        // Storage identifier or full CDN URL
  image?: string;           // Local preview or high-res base64 representation
  price?: number;           // Starting / base variant price
  badge?: string;           // Optional highlight badge (e.g. "Bestseller", "1kg Free Offer")
  rating: number;           // Default 5.0
  reviewCount: number;      // Default 1
  productType: string;      // "CAKE" or "SNACK"
  isActive: boolean;        // True = Available for sale; False = Sales paused
  isOfferProduct?: boolean; // Promotional indicator
  isEggless?: boolean;      // Default eggless flag
  egglessAvailable?: boolean; // True if customer can toggle between Eggless and With Egg
  variants: VariantInput[]; // Array of weight/size options
  offers: any[];            // Associated promotional bundle records
}
```

### 3.2 Primary Categories & Dynamic Subcategories

The application ships with 7 canonical primary categories and pre-configured subcategories:

```typescript
const PRIMARY_CATEGORIES = [
  { slug: "cakes", name: "Cakes (Normal & Flavored)" },
  { slug: "dry-cakes", name: "Dry Cakes" },
  { slug: "snacks", name: "Snacks & Pastries" },
  { slug: "bento-cake", name: "Bento Cakes" },
  { slug: "wedding-cakes", name: "Wedding Cakes" },
  { slug: "first-birthday", name: "1st Birthday Cakes" },
  { slug: "custom-cake", name: "Customized Cakes" },
];
```

#### Dynamic Category & Subcategory Resolution
- `allCategories` (`useMemo`): Merges `PRIMARY_CATEGORIES` with any unique custom categories dynamically discovered inside `products`.
- `availableSubcategories` (`useMemo`): Combines hardcoded defaults for the chosen `categorySlug` with any existing subcategory names in `products`. Admins can also select `+ Add New Sub-Category...` to create arbitrary sub-groupings on the fly.

### 3.3 State Variables in Product Management

| State Hook | Type | Purpose |
| :--- | :--- | :--- |
| `products` | `ProductAdmin[]` | Master catalog loaded from `/api/admin/products` + merged `localStorage`. |
| `searchTerm` | `string` | Live search input filtering across product name, slug, or product code. |
| `selectedCategoryFilter` | `string` | Filter dropdown value (`"all"` or category slug). |
| `filteredProducts` | `ProductAdmin[]` | Computed list via `useMemo` matching search term and category. |
| `showAddModal` | `boolean` | Modal visibility toggle for Create / Edit dialog. |
| `editingProduct` | `ProductAdmin \| null` | `null` for new product creation; populated object for editing. |
| `saving` | `boolean` | Button disabled state and spinner toggle during API submit. |
| `name` | `string` | Form input for cake/snack title. |
| `categorySlug` | `string` | Selected category or `"__NEW_CAT__"`. |
| `customCategoryName` | `string` | Text input when creating a brand-new primary category. |
| `customCategorySlug` | `string` | Auto-slugified input for the new primary category URL. |
| `subCategory` | `string` | Selected subcategory or `"__NEW__"`. |
| `customSubCategory` | `string` | Text input when creating a brand-new subcategory. |
| `description` | `string` | Product narrative description. |
| `imagePreview` | `string` | WebP preview DataURL or remote CDN URL. |
| `selectedFile` | `File \| null` | The processed WebP `File` blob queued for Cloudflare R2 upload. |
| `imageMeta` | `object \| null` | Stores `{ width, height, originalSizeKb, webpSizeKb }`. |
| `imageError` | `string \| null` | Validation error message for invalid format or excessive size. |
| `egglessAvailable` | `boolean` | Toggle allowing customers to switch between Eggless and With Egg. |
| `variants` | `VariantInput[]` | Dynamic array of size rows (Name, Price, Offer, Eggless flag). |

---

## 4. Catalog Display & Interactive Controls

The catalog interface is divided into search/filtering controls, mobile card views, and desktop table views.

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ [Search products by name or code...]   [All Categories (133) ▼]   [Refresh Button]    │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ DESKTOP TABLE VIEW (≥ 768px):                                                          │
│ Code     | Product Name         | Category     | Variants & Pricing | Status   | Actions│
│ LOL-1042 | Royal Belgian Truffle| Cakes        | 0.5kg: ₹450        | Active   | [Pause]│
│          | [32x32 Thumbnail]    | • Choco Spec | 1kg: ₹850          |          | [Edit] │
│          |                      |              |                    |          | [Del]  │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ MOBILE CARD VIEW (< 768px):                                                            │
│ ┌────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ LOL-1042                                                     ● Active for Sales    │ │
│ │ [Thumbnail] Royal Belgian Truffle Cake                                             │ │
│ │             Cakes (Normal & Flavored) • Choco Special                              │ │
│ │ Variants: [0.5kg: ₹450] [1kg: ₹850]                                                │ │
│ │ [ Pause Sales Button ]                                     [ Edit ] [ Delete 🗑 ]   │ │
│ └────────────────────────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 4.1 Filter & Search Logic

Filtering runs synchronously inside a memoized function:
```typescript
const filteredProducts = useMemo(() => {
  return products.filter((p) => {
    const pName = (p.name || "").toLowerCase();
    const pSlug = (p.slug || "").toLowerCase();
    const pCode = (p.productCode || "").toLowerCase();
    const q = searchTerm.toLowerCase();

    const matchesSearch = pName.includes(q) || pSlug.includes(q) || pCode.includes(q);
    const matchesCat =
      selectedCategoryFilter === "all" ||
      p.category === selectedCategoryFilter ||
      p.subCategory === selectedCategoryFilter;

    return matchesSearch && matchesCat;
  });
}, [products, searchTerm, selectedCategoryFilter]);
```

---

## 5. Client-Side Image Processing Engine (A to Z)

To guarantee high storefront performance and minimize Cloudflare R2 storage costs, images are processed in-browser before hitting the server.

```mermaid
sequenceDiagram
    actor Admin as Super Admin
    participant Input as HTML File Input
    participant Canvas as HTML5 Canvas API
    participant Preview as Modal Image Preview
    participant UploadAPI as POST /api/admin/upload
    participant R2 as Cloudflare R2 Bucket

    Admin->>Input: Selects image file (JPG / PNG / WEBP)
    Input->>Input: Validate MIME type & file size (≤ 5MB)
    Input->>Canvas: Read as DataURL & load into new Image()
    Canvas->>Canvas: Auto-downscale to max 1000px preserving aspect ratio
    Canvas->>Canvas: Draw to canvas with imageSmoothingQuality = "high"
    Canvas->>Canvas: canvas.toDataURL("image/webp", 0.85)
    Canvas->>Canvas: canvas.toBlob(..., "image/webp", 0.85) -> File Object
    Canvas->>Preview: Display WebP preview & show size reduction (e.g. 3.2MB -> 180KB)
    Admin->>UploadAPI: Submit form with FormData(file, category, previousImageUrl, productId)
    UploadAPI->>R2: PutObjectCommand(cakes/product-timestamp.webp)
    UploadAPI->>R2: DeleteObjectCommand(previousImageUrl) [Garbage Collection]
    UploadAPI-->>Admin: Returns public URL: https://images.lollipopcakeshop.in/...
```

### 5.1 Step-by-Step Image Optimization Algorithm
1. **Validation Checks:**
   - Allowed MIME types: `image/jpeg`, `image/png`, `image/webp`, `image/jpg`.
   - File size verification: rejects empty files (`size === 0`) and files exceeding `5 * 1024 * 1024` bytes (5 MB).
2. **Proportional Dimension Scaling (Max 1000px):**
   ```typescript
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
   ```
3. **Canvas Compression & WebP File Synthesis:**
   - Draws scaled image onto `<canvas width={width} height={height}>`.
   - Exports data URL via `canvas.toDataURL("image/webp", 0.85)` for snappy preview rendering.
   - Generates binary `File` blob:
     ```typescript
     canvas.toBlob((blob) => {
       const webpFile = new File([blob], `${safeBase}-${Date.now()}.webp`, {
         type: "image/webp",
       });
       setSelectedFile(webpFile);
     }, "image/webp", 0.85);
     ```
4. **Metadata Reporting:**
   Calculates and renders an interactive indicator:
   - Green pill: `✓ WebP Format`
   - Dimension chip: `1000 × 750 px`
   - Compression savings: `Pixel Optimized: 3420 KB → 145 KB`

---

## 6. End-to-End Workflow: Adding a New Product

Adding a new product creates relational rows in PostgreSQL, uploads optimized WebP imagery to Cloudflare R2, updates browser localStorage, and purges the server catalog cache.

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Super Admin
    participant UI as Admin Page Modal
    participant UploadAPI as /api/admin/upload
    participant R2 as Cloudflare R2 Storage
    participant ProdAPI as /api/admin/products
    participant DB as Neon PostgreSQL DB
    participant Cache as In-Memory Cache

    Admin->>UI: Clicks "+ Add Product" button
    UI->>UI: Resets form to defaults (0.5kg @ ₹450, 1kg @ ₹850)
    Admin->>UI: Enters Name, Category, SubCategory, Image, Description, Variants
    Admin->>UI: Clicks "Save Product"
    UI->>UI: Set saving = true
    
    opt If image was selected
        UI->>UploadAPI: POST FormData (file, category="cakes")
        UploadAPI->>R2: PutObjectCommand (key: "cakes/cake-173000.webp")
        R2-->>UploadAPI: Upload confirmed
        UploadAPI-->>UI: Returns { success: true, imageUrl: "https://images.lollipopcakeshop.in/..." }
    end

    UI->>ProdAPI: POST /api/admin/products (JSON Payload)
    ProdAPI->>ProdAPI: Verify JWT (role === "SUPERADMIN")
    ProdAPI->>ProdAPI: Validate Zod schema (createProductSchema)
    ProdAPI->>DB: Check or create Category (slug, name)
    ProdAPI->>DB: INSERT into products (name, slug, product_code, image_name, etc.)
    ProdAPI->>DB: INSERT into product_variants (1 to N rows)
    opt If promotional offer enabled
        ProdAPI->>DB: INSERT into product_offers (buyVariantId, freeVariantId)
    end
    ProdAPI->>Cache: invalidateProductCache()
    ProdAPI-->>UI: Returns { success: true, productId, slug }
    
    UI->>UI: saveCakeToLocalStorage(cakeRecord)
    UI->>UI: Close modal, show "Product saved successfully."
    UI->>ProdAPI: GET /api/admin/products (Refresh catalog)
    ProdAPI-->>UI: Updated catalog array
```

### 6.1 Database Operations for Product Creation
1. **Category Resolution / Creation:**
   ```sql
   SELECT * FROM categories WHERE slug = $1 OR name = $2 LIMIT 1;
   -- If not found:
   INSERT INTO categories (name, slug, description, created_at, updated_at)
   VALUES ($1, $2, $3, NOW(), NOW()) RETURNING id;
   ```
2. **Product Record Creation:**
   ```sql
   INSERT INTO products (
     product_code, name, slug, category_id, description, image_name,
     badge, product_type, is_active, eggless_available, rating, review_count, created_at, updated_at
   ) VALUES (
     'LOL-4912', 'Biscoff Caramel Crunch', 'biscoff-caramel-crunch', 12,
     'Freshly baked artisan cake...', 'https://images.lollipopcakeshop.in/cakes/biscoff-1730.webp',
     NULL, 'CAKE', true, true, 5.0, 1, NOW(), NOW()
   ) RETURNING id;
   ```
3. **Variants Creation:**
   ```sql
   INSERT INTO product_variants (product_id, name, price, weight_value, weight_unit, is_eggless, is_available, serves, offer, created_at, updated_at)
   VALUES 
     (54, '0.5kg', 450.00, 0.500, 'kg', true, true, '4-6 Servings', NULL, NOW(), NOW()),
     (54, '1kg', 850.00, 1.000, 'kg', true, true, '8-10 Servings', NULL, NOW(), NOW());
   ```
4. **Cache Invalidation:**
   `invalidateProductCache()` is executed immediately, setting `catalogCache.data = null`.

---

## 7. End-to-End Workflow: Editing an Existing Product

Editing a product updates metadata, handles image replacement with automatic Cloudflare R2 garbage collection, and re-synchronizes variant pricing.

### 7.1 Image Replacement & Automated R2 Cleanup
When an admin replaces an existing product image:
1. The client sends `previousImageUrl` and `productId` along with the new file blob to `POST /api/admin/upload`.
2. The server extracts the R2 key from `previousImageUrl` using `extractR2Key()`:
   ```typescript
   export function extractR2Key(keyOrUrl: string): string | null {
     const parsedUrl = new URL(keyOrUrl);
     let pathname = decodeURIComponent(parsedUrl.pathname).replace(/^\/+/, "");
     if (pathname.startsWith("cakes/") || pathname.startsWith("snacks/")) {
       return pathname;
     }
     return null;
   }
   ```
3. The server executes `DeleteObjectCommand` on Cloudflare R2 to delete the deprecated image:
   ```typescript
   await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
   ```
4. The server automatically updates `imageName` on the database record for `productId` immediately.

### 7.2 Database Operations for Product Update
1. **Updating Product Master Attributes:**
   ```sql
   UPDATE products SET
     name = $1,
     category_id = $2,
     description = $3,
     image_name = $4,
     badge = $5,
     eggless_available = $6,
     updated_at = NOW()
   WHERE id = $7;
   ```
2. **Synchronizing Variants & Offers (Transaction-Safe Cascade):**
   To prevent foreign-key reference constraint violations when variants change:
   - First: Delete associated promotional offers:
     ```sql
     DELETE FROM product_offers WHERE product_id = $1;
     ```
   - Second: Delete existing variants:
     ```sql
     DELETE FROM product_variants WHERE product_id = $1;
     ```
   - Third: Re-create the updated variants array in PostgreSQL.
   - Fourth: Re-link promotional offers (`buyVariantId`, `freeVariantId`) if applicable.
3. **Invalidating Catalog Cache:**
   `invalidateProductCache()` is triggered so all customer storefront views reflect the new details instantly.

---

## 8. End-to-End Workflow: The "Pause / Resume Sales" Emergency Switch

When bakery ingredients run out or daily baking capacity is reached, administrators need an instant kill-switch to prevent incoming orders for a specific cake without deleting its data.

```mermaid
sequenceDiagram
    actor Admin as Admin or Super Admin
    participant UI as Admin Dashboard Table
    participant LocalStore as localStorage ('cakes')
    participant API as PUT /api/admin/products/:id
    participant DB as Neon PostgreSQL
    participant Cache as In-Memory Cache
    participant Storefront as Customer Storefront & Checkout

    Admin->>UI: Clicks "Pause Sales" on Product
    UI->>UI: Optimistically flip p.isActive = false
    UI->>LocalStore: updateCakeInLocalStorage(id, { isActive: false })
    UI->>API: PUT /api/admin/products/:id with body: { isActive: false }
    
    API->>API: Verify admin role (ADMIN or SUPERADMIN allowed)
    API->>DB: UPDATE products SET is_active = false WHERE id = $id
    API->>Cache: invalidateProductCache()
    API-->>UI: { success: true, message: "Product sales paused..." }
    
    Storefront->>Cache: Customer views catalog or adds to cart
    Cache-->>Storefront: Cache invalidated -> fresh query WHERE is_active = true
    Storefront-->>Storefront: Cake hidden from catalog or blocked at checkout
```

### 8.1 Server-Side Partial Update Route Logic
The endpoint [`app/api/admin/products/[id]/route.ts`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/api/admin/products/[id]/route.ts) inspects payload keys:
```typescript
if (typeof body.isActive === "boolean" && Object.keys(body).length === 1) {
  const updated = await prisma.product.update({
    where: { id: productId },
    data: { isActive: body.isActive },
  });

  invalidateProductCache();

  return NextResponse.json({
    success: true,
    message: `Product sales ${updated.isActive ? "resumed" : "paused"} in Neon PostgreSQL database!`,
    product: {
      id: updated.id.toString(),
      isActive: updated.isActive,
    },
  });
}
```

---

## 9. End-to-End Workflow: Deleting a Product (Master Password Shielded)

Product deletion is irreversible. The platform implements a **two-layer protection mechanism**:
1. Only users with role `SUPERADMIN` have the delete action rendered in their UI.
2. Clicking delete opens a mandatory browser security prompt requiring the secret master deletion code: `"LollipopDLT"`.

```mermaid
sequenceDiagram
    actor Admin as Super Admin
    participant Prompt as window.prompt()
    participant UI as Admin Page State
    participant API as DELETE /api/admin/products/:id
    participant R2 as Cloudflare R2 Storage
    participant DB as Neon PostgreSQL
    participant Cache as In-Memory Cache

    Admin->>UI: Clicks Trash Icon (Delete)
    UI->>Prompt: Prompt: "To confirm deleting cake, enter the security password:"
    Admin->>Prompt: Enters "LollipopDLT"
    alt Incorrect Password
        Prompt-->>Admin: "Incorrect deletion password! Cake deletion cancelled." (ABORT)
    else Correct Password
        UI->>UI: Optimistically remove product from UI array
        UI->>UI: deleteCakeFromLocalStorage(id)
        UI->>API: DELETE /api/admin/products/:id (Header: x-delete-password, Body: { password: "LollipopDLT" })
        API->>API: Verify admin.role === "SUPERADMIN"
        API->>API: Verify password === "LollipopDLT"
        
        API->>DB: SELECT image_name FROM products WHERE id = $id
        opt If image is on Cloudflare R2
            API->>R2: DeleteObjectCommand(image_name)
        end

        API->>DB: DELETE FROM product_offers WHERE product_id = $id
        API->>DB: DELETE FROM order_items WHERE product_id = $id
        API->>DB: DELETE FROM product_variants WHERE product_id = $id
        API->>DB: DELETE FROM products WHERE id = $id
        
        API->>Cache: invalidateProductCache()
        API-->>UI: { success: true, message: "Product deleted successfully..." }
        UI->>API: fetchProducts() (Re-sync)
    end
```

---

## 10. Database Schema Mapping (Neon PostgreSQL & Prisma)

The relational architecture governing products is defined in [`prisma/schema.prisma`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/prisma/schema.prisma):

```
┌─────────────────────────────────┐
│           Category              │
├─────────────────────────────────┤
│ id: BigInt [PK]                 │
│ name: VarChar(100) [UNIQUE]     │
│ slug: VarChar(120) [UNIQUE]     │
│ description: Text?              │
│ imageName: VarChar(255)?        │
│ createdAt / updatedAt           │
└───────────────┬─────────────────┘
                │ 1
                │
                │ N
┌───────────────▼─────────────────┐       1       N ┌─────────────────────────────────┐
│            Product              ├─────────────────►         ProductVariant          │
├─────────────────────────────────┤                 ├─────────────────────────────────┤
│ id: BigInt [PK]                 │                 │ id: BigInt [PK]                 │
│ categoryId: BigInt [FK]         │                 │ productId: BigInt [FK]          │
│ productCode: VarChar(100)[UNIQ] │                 │ name: VarChar(50)               │
│ name: VarChar(255)              │                 │ weightValue: Decimal(8, 3)?     │
│ slug: VarChar(255) [UNIQUE]     │                 │ weightUnit: VarChar(10)?        │
│ description: Text?              │                 │ price: Decimal(10, 2)           │
│ imageName: VarChar(500)?        │                 │ isEggless: Boolean              │
│ badge: VarChar(100)?            │                 │ serves: VarChar(50)?            │
│ rating: Decimal(3, 2)           │                 │ offer: VarChar(255)?            │
│ reviewCount: Int                │                 │ isAvailable: Boolean            │
│ isActive: Boolean               │                 │ createdAt / updatedAt           │
│ egglessAvailable: Boolean?      │                 └───────────────┬─────────────────┘
│ productType: ProductType (ENUM) │                                 │
│ createdAt / updatedAt           │                                 │ (BuyVariant / FreeVariant)
└───────────────┬─────────────────┘                                 │
                │ 1                                                 │
                │                                                   │
                │ N                                                 ▼
┌───────────────▼─────────────────┐                 ┌─────────────────────────────────┐
│          ProductOffer           │◄────────────────┤    buyVariantId / freeVariantId │
├─────────────────────────────────┤                 └─────────────────────────────────┘
│ id: BigInt [PK]                 │
│ productId: BigInt [FK]          │
│ buyVariantId: BigInt [FK]       │
│ freeVariantId: BigInt [FK]      │
│ buyQuantity: Int (default: 1)   │
│ freeQuantity: Int (default: 1)  │
│ isActive: Boolean               │
└─────────────────────────────────┘
```

### Table Specifications & Constraints
- **`products`**:
  - `product_code`: Indexed, unique string generated as `LOL-XXXX`.
  - `slug`: Indexed, unique URL path segment.
  - `eggless_available`: Boolean flag controlling whether the customer-facing PDP shows the Eggless toggle.
  - `product_type`: Enum with values `CAKE` or `SNACK`.
  - Indexes: `[category_id]`, `[product_type]`, `[is_active]`.
- **`product_variants`**:
  - `price`: Fixed-point currency (`Decimal(10, 2)`).
  - Unique composite index: `@@unique([productId, name, isEggless])` preventing duplicate variants for the same size and dietary preference.
  - Cascade rule: `onDelete: Cascade` ensures variants are automatically purged if a product is deleted.
- **`product_offers`**:
  - Links a purchased variant (`buyVariantId`) with a complimentary variant (`freeVariantId`).
  - Cascade rule: `onDelete: Cascade` on product relation.

---

## 11. Zero Split-Brain Cache Architecture

To prevent discrepancy between the admin dashboard and public storefront, Lollipop utilizes a 60-second in-memory server cache in [`lib/products.ts`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/lib/products.ts).

```typescript
interface CatalogCache {
  data: Product[] | null;
  timestamp: number;
}
const CACHE_TTL_MS = 60 * 1000; // 60s TTL

const globalForCatalog = globalThis as unknown as {
  __lollipopCatalogCache?: CatalogCache;
};

export function invalidateProductCache(): void {
  catalogCache.data = null;
  catalogCache.timestamp = 0;
  console.log("🔄 [Catalog Cache] In-memory catalog cache invalidated.");
}
```

### Cache Invalidation Execution Points
Whenever an administrative change occurs:
1. `POST /api/admin/products` -> Calls `invalidateProductCache()`.
2. `PUT /api/admin/products/[id]` (Full edit or Pause toggle) -> Calls `invalidateProductCache()`.
3. `DELETE /api/admin/products/[id]` -> Calls `invalidateProductCache()`.

This guarantees that:
- Customers browsing catalog category pages (`/cakes`, `/dry-cakes`, `/snacks`) immediately see new cakes or paused statuses.
- The checkout pricing engine queries the authoritative in-memory cache and prevents customers from submitting orders for products that were paused or deleted a second ago.

---

## 12. Complete Master Action Reference Table

| Action | UI Trigger | Permitted Roles | Client-Side Behaviour | Network Call | Database Effect | Cloudflare R2 Effect | Storefront Impact |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Catalog Initial Load** | Page mount / Tab click | `ADMIN`, `SUPERADMIN` | Reads `localStorage`, shows spinner, renders cards/table | `GET /api/admin/products` | `SELECT` query joining categories, variants, and offers | None | None |
| **Search Products** | Search input change | All | Live client filter on name, slug, code | None | None | None | None |
| **Filter Category** | Dropdown select | All | Live client filter on category slug | None | None | None | None |
| **Open Add Modal** | Click `+ Add Product` | `SUPERADMIN` only | Resets form state, opens dialog | None | None | None | None |
| **Select / Crop Image** | File input change | `SUPERADMIN` only | Validates size, scales to 1000px, encodes WebP blob | None | None | None | None |
| **Save New Product** | Click `Save Product` | `SUPERADMIN` only | Sends upload formData, sends JSON, saves to `localStorage` | `POST /api/admin/upload`<br>`POST /api/admin/products` | `INSERT` Category, Product, Variants, Offers | Stores new WebP object under `cakes/` or `snacks/` | In-memory cache purged; product immediately live |
| **Open Edit Modal** | Click `Edit` / `Edit Item` | `SUPERADMIN` only | Populates form with existing cake fields | None | None | None | None |
| **Save Edited Product** | Click `Save Product` | `SUPERADMIN` only | Uploads new image (if changed), sends PUT, updates `localStorage` | `POST /api/admin/upload`<br>`PUT /api/admin/products/:id` | `UPDATE` Product, cascade delete & re-insert variants | Deletes old image from R2; stores new WebP | In-memory cache purged; changes live instantly |
| **Pause / Resume Sales** | Click `Pause / Resume Sales` | `ADMIN`, `SUPERADMIN` | Optimistically flips status badge in state & `localStorage` | `PUT /api/admin/products/:id` `{ isActive: boolean }` | `UPDATE products SET is_active = !current` | None | Cache purged; paused cake cannot be purchased |
| **Delete Product** | Click Trash icon | `SUPERADMIN` only | Prompts for `"LollipopDLT"`, removes from state & `localStorage` | `DELETE /api/admin/products/:id` | `DELETE` cascading offers, order items, variants, product | Deletes image file from Cloudflare R2 | Cache purged; cake removed permanently |

---

## 13. Summary & Developer Verification

To inspect or extend this module safely without breaking adjacent modules:
- **Admin UI:** Edit [`app/admin/page.tsx`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/admin/page.tsx) around line 1968 (`activeTab === "products"`).
- **Products API:** Modify [`app/api/admin/products/route.ts`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/api/admin/products/route.ts) or [`app/api/admin/products/[id]/route.ts`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/api/admin/products/[id]/route.ts). Always maintain the call to `invalidateProductCache()`.
- **R2 Storage API:** Check [`lib/r2.ts`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/lib/r2.ts) and [`app/api/admin/upload/route.ts`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/app/api/admin/upload/route.ts). Ensure `extractR2Key()` remains compatible with your CDN domain.
- **Database Schema:** Check [`prisma/schema.prisma`](file:///e:/FreeLancing/REAL-CLIENTS/Lollipop/lollipop-nextjs/prisma/schema.prisma) and run `npx prisma db push` or `npx prisma migrate dev` when altering column definitions.
