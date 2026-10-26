import "dotenv/config";
import FirebaseService from "../src/services/firebase.service";

/**
 * Usage:
 * npx ts-node scratch/send_test_push.ts <FCM_DEVICE_TOKEN> [notification|silent]
 */
async function main() {
  const token = process.argv[2];
  const mode = process.argv[3] || "notification";

  if (!token) {
    console.error("\n❌ Error: Please provide an FCM device token!");
    console.log("\nUsage:");
    console.log("  npx ts-node scratch/send_test_push.ts <FCM_TOKEN>");
    console.log("  npx ts-node scratch/send_test_push.ts <FCM_TOKEN> silent\n");
    process.exit(1);
  }

  console.log("Initializing Firebase...");
  FirebaseService.initFirebase();

  console.log(`\n🚀 Sending ${mode} push notification to token:`);
  console.log(`Token: ${token.substring(0, 20)}...${token.substring(token.length - 10)}\n`);

  if (mode === "silent") {
    // 1. Silent Background Remote Command
    const result = await FirebaseService.sendToToken(token, {
      data: {
        type: "DEVICE_LOCK",
        payload: JSON.stringify({
          durationMinutes: 30,
          reason: "Test lock from backend",
        }),
        timestamp: Date.now().toString(),
      },
    });

    if (result.success) {
      console.log("✅ Silent command push delivered successfully!");
      console.log("Message ID:", result.messageId);
    } else {
      console.error("❌ Failed to send silent push:", result.error);
    }
  } else {
    // 2. Visible User Alert Notification
    const result = await FirebaseService.sendToToken(token, {
      title: "ScudoKid Alert 🛡️",
      body: "Test notification sent successfully from ScudoKid Backend!",
      data: {
        type: "TEST_ALERT",
        sentAt: new Date().toISOString(),
      },
    });

    if (result.success) {
      console.log("✅ Visible push notification delivered successfully!");
      console.log("Message ID:", result.messageId);
      console.log("👉 Check your phone/emulator screen!");
    } else {
      console.error("❌ Failed to send notification:", result.error);
    }
  }

  process.exit(0);
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});
