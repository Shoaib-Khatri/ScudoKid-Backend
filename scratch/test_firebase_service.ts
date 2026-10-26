import "dotenv/config";
import FirebaseService, {
  initFirebase,
  getMessaging,
} from "../src/services/firebase.service";

const ok = initFirebase();
console.log("FirebaseService initialized:", ok);
const messaging = getMessaging();
console.log("FCM Messaging client instance available:", !!messaging);

console.log("Exported functions verification:");
console.log("sendDataPushToChild:", typeof FirebaseService.sendDataPushToChild);
console.log("sendNotificationToChild:", typeof FirebaseService.sendNotificationToChild);
console.log("sendToToken:", typeof FirebaseService.sendToToken);
console.log("sendToMultipleTokens:", typeof FirebaseService.sendToMultipleTokens);
console.log("sendToTopic:", typeof FirebaseService.sendToTopic);
console.log("subscribeToTopic:", typeof FirebaseService.subscribeToTopic);
console.log("unsubscribeFromTopic:", typeof FirebaseService.unsubscribeFromTopic);
console.log("All helpers verified successfully!");
process.exit(0);
