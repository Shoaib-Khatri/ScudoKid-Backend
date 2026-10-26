const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

const base64 = fs.readFileSync(path.join(__dirname, 'firebase_base64.txt'), 'utf-8').trim();
const rawServiceAccount = JSON.parse(Buffer.from(base64, 'base64').toString('utf-8'));

const serviceAccount = {
  projectId: rawServiceAccount.project_id,
  clientEmail: rawServiceAccount.client_email,
  privateKey: rawServiceAccount.private_key,
};

const app = admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  projectId: serviceAccount.projectId,
});

const messaging = app.messaging();
console.log('Firebase App initialized successfully! Project ID:', app.options.projectId);
console.log('Messaging service ready:', !!messaging);
process.exit(0);
