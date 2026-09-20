import admin from 'firebase-admin';

// FIREBASE-CREDENTIALS holds a full service-account JSON, base64-encoded,
// so it can be stored as a single-line env var instead of a mounted file.
const credentialsBase64 = process.env['FIREBASE-CREDENTIALS'];

if (!credentialsBase64) {
    throw new Error('FIREBASE-CREDENTIALS env var is required to initialize Firebase Admin');
}

// The decoded JSON is the raw Firebase console export (snake_case keys), but
// admin.credential.cert() expects the camelCase ServiceAccount shape.
const rawServiceAccount = JSON.parse(Buffer.from(credentialsBase64, 'base64').toString('utf-8'));

const serviceAccount: admin.ServiceAccount = {
    projectId: rawServiceAccount.project_id,
    clientEmail: rawServiceAccount.client_email,
    privateKey: rawServiceAccount.private_key,
};

export const firebaseApp = admin.apps.length
    ? (admin.app() as admin.app.App)
    : admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId: serviceAccount.projectId,
    });

export const firebaseAuth = firebaseApp.auth();
export const firebaseMessaging = firebaseApp.messaging();

export default firebaseApp;
