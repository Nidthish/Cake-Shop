import { initializeApp, getApps, cert, App } from "firebase-admin/app";
import { getMessaging, Messaging } from "firebase-admin/messaging";
import { JWT } from "google-auth-library";
import { prisma } from "./prisma";

let appInstance: App | null = null;
let cachedCredentials: { projectId: string; clientEmail: string; privateKey: string } | null = null;

const FIREBASE_ADMIN_SCOPES = [
  "https://www.googleapis.com/auth/cloud-platform",
  "https://www.googleapis.com/auth/firebase.messaging",
];

export function sanitizePrivateKey(rawKey?: string): string | null {
  if (!rawKey) return null;
  let key = rawKey.trim();

  // If user pasted the whole service-account.json into FIREBASE_PRIVATE_KEY
  if (key.startsWith("{") && key.endsWith("}")) {
    try {
      const parsed = JSON.parse(key);
      if (parsed.private_key) key = parsed.private_key.trim();
    } catch {}
  }

  // Strip wrapping double or single quotes
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
    key = key.substring(1, key.length - 1);
  }

  // Handle base64 encoded private key if provided
  if (!key.includes("BEGIN PRIVATE KEY") && key.length > 500 && !key.includes(" ")) {
    try {
      const decoded = Buffer.from(key, "base64").toString("utf8");
      if (decoded.includes("BEGIN PRIVATE KEY")) key = decoded;
    } catch {}
  }

  // Normalize Windows \r\n and escaped literal \n commonly passed by Vercel env vars
  key = key.replace(/\\r\\n/g, "\n").replace(/\\n/g, "\n");
  return key;
}

export function maskString(str?: string | null, visibleChars = 4): string {
  if (!str) return "[EMPTY]";
  if (str.length <= visibleChars * 2) return "***";
  return `${str.substring(0, visibleChars)}...${str.substring(str.length - visibleChars)}`;
}

export async function resolveFirebaseCredentials(): Promise<{
  projectId: string;
  clientEmail: string;
  privateKey: string;
} | null> {
  if (cachedCredentials) return cachedCredentials;

  // 1. Check full service account JSON in process.env (e.g. Vercel single variable FIREBASE_SERVICE_ACCOUNT)
  const fullJson = process.env.FIREBASE_SERVICE_ACCOUNT || process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (fullJson) {
    try {
      let jsonString = fullJson.trim();
      if (!jsonString.startsWith("{") && jsonString.length > 100) {
        jsonString = Buffer.from(jsonString, "base64").toString("utf8");
      }
      const parsed = JSON.parse(jsonString);
      const projectId = parsed.project_id || parsed.projectId;
      const clientEmail = parsed.client_email || parsed.clientEmail;
      const privateKey = sanitizePrivateKey(parsed.private_key || parsed.privateKey);
      if (projectId && clientEmail && privateKey) {
        cachedCredentials = { projectId, clientEmail, privateKey };
        return cachedCredentials;
      }
    } catch (parseErr) {
      console.warn("⚠️ Failed to parse FIREBASE_SERVICE_ACCOUNT JSON:", parseErr);
    }
  }

  // 2. Check process.env discrete variables
  const envProjectId = process.env.FIREBASE_PROJECT_ID;
  const envClientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const envPrivateKey = sanitizePrivateKey(process.env.FIREBASE_PRIVATE_KEY);

  if (envProjectId && envClientEmail && envPrivateKey?.includes("BEGIN PRIVATE KEY")) {
    cachedCredentials = { projectId: envProjectId, clientEmail: envClientEmail, privateKey: envPrivateKey };
    return cachedCredentials;
  }

  // 3. Fallback to Database (system_settings table)
  try {
    const setting = await prisma.systemSetting.findUnique({
      where: { key: "firebase_service_account" },
    });
    if (setting?.value) {
      const parsed = JSON.parse(setting.value);
      const projectId = parsed.project_id || parsed.projectId;
      const clientEmail = parsed.client_email || parsed.clientEmail;
      const privateKey = sanitizePrivateKey(parsed.private_key || parsed.privateKey);
      if (projectId && clientEmail && privateKey) {
        cachedCredentials = { projectId, clientEmail, privateKey };
        return cachedCredentials;
      }
    }
  } catch (dbErr) {
    // Database fallback lookup error - non fatal if env vars are present
  }

  return null;
}

export function isFirebaseConfigured(): boolean {
  return Boolean(
    (process.env.FIREBASE_SERVICE_ACCOUNT && process.env.FIREBASE_SERVICE_ACCOUNT.trim().length > 10) ||
      (process.env.FIREBASE_PROJECT_ID &&
        process.env.FIREBASE_CLIENT_EMAIL &&
        process.env.FIREBASE_PRIVATE_KEY)
  );
}

export async function ensureFirebaseInitialized(): Promise<App> {
  if (appInstance) return appInstance;
  const existingApps = getApps();
  if (existingApps.length > 0 && existingApps[0]) {
    appInstance = existingApps[0];
    return appInstance;
  }

  const creds = await resolveFirebaseCredentials();
  if (!creds) {
    throw new Error(
      "Firebase credentials missing. Provide FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY (or FIREBASE_SERVICE_ACCOUNT in env/system_settings)."
    );
  }

  try {
    appInstance = initializeApp({
      credential: cert({
        projectId: creds.projectId,
        clientEmail: creds.clientEmail,
        privateKey: creds.privateKey,
      }),
      projectId: creds.projectId,
    });
  } catch {
    const jwtClient = new JWT({
      email: creds.clientEmail,
      key: creds.privateKey,
      scopes: FIREBASE_ADMIN_SCOPES,
    });

    appInstance = initializeApp({
      credential: {
        getAccessToken: async () => {
          const tokenResponse = await jwtClient.getAccessToken();
          if (!tokenResponse.token) {
            throw new Error("Failed to acquire access token from Google Cloud credentials.");
          }
          return { access_token: tokenResponse.token, expires_in: 3600 };
        },
      },
      projectId: creds.projectId,
    });
  }

  return appInstance;
}

export function getFirebaseMessaging(): Messaging {
  const existing = getApps();
  const app = existing.length > 0 ? existing[0] : appInstance;
  if (!app) {
    throw new Error("Firebase Admin app is not initialized. Call ensureFirebaseInitialized() first.");
  }
  return getMessaging(app);
}
