import fs from "fs";
import { createClient } from "@ably/pubsub-device";

// Load ABLY_API_KEY from .env (kept out of source control)
for (const line of fs.readFileSync(".env", "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
}

const key = process.env.ABLY_API_KEY;
if (!key) {
  throw new Error("ABLY_API_KEY is missing in .env");
}

async function main() {
  // DEMO ONLY: never ship an API key in browser/device code; switch to token auth (authUrl) before production.
  const client = createClient({ key, clientId: "your-app" });
  await client.connection.once("connected");
  const channel = client.channels.get("my-first-channel");
  await channel.publish("greeting", "hi from my app");
  console.log("Published 'hi from my app' to 'my-first-channel' as clientId 'your-app'");
  client.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
