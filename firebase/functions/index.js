/**
 * Firebase Cloud Function — Hazardous Gas Push Notifications
 *
 * Deploy:
 *   cd firebase/functions
 *   npm install
 *   firebase deploy --only functions
 *
 * Watches air_purifier/current_stats and sends Expo push notifications
 * when NH₃ or CO crosses danger thresholds, even if the app is closed.
 */

const { onDocumentUpdated } = require('firebase-functions/v2/firestore');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

initializeApp();
const db = getFirestore();

const NH3_DANGER_PPM = 50;
const CO_DANGER_PPM = 35;

function isDangerous(data) {
  const nh3 = typeof data.nh3 === 'number' ? data.nh3 : 0;
  const co = typeof data.co === 'number' ? data.co : 0;

  if (nh3 >= NH3_DANGER_PPM) {
    return {
      hazardous: true,
      gasType: 'NH3',
      message: `Hazardous ammonia level detected: ${nh3.toFixed(1)} ppm`,
    };
  }

  if (co >= CO_DANGER_PPM) {
    return {
      hazardous: true,
      gasType: 'CO',
      message: `Hazardous carbon monoxide level detected: ${co.toFixed(1)} ppm`,
    };
  }

  return { hazardous: false };
}

async function fetchPushTokens() {
  const snapshot = await db.collection('user_push_tokens').get();
  return snapshot.docs
    .map((doc) => doc.data()?.token)
    .filter((token) => typeof token === 'string');
}

async function sendExpoPushNotifications(tokens, title, body) {
  if (tokens.length === 0) return;

  const messages = tokens.map((token) => ({
    to: token,
    sound: 'default',
    title,
    body,
    priority: 'high',
    data: { type: 'hazard' },
  }));

  await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Accept-Encoding': 'gzip, deflate',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(messages),
  });
}

exports.onCurrentStatsHazardAlert = onDocumentUpdated(
  'air_purifier/current_stats',
  async (event) => {
    const after = event.data?.after?.data();
    if (!after) return;

    const hazard = isDangerous(after);
    if (!hazard.hazardous) return;

    const tokens = await fetchPushTokens();
    await sendExpoPushNotifications(
      tokens,
      `⚠️ Hazardous ${hazard.gasType} Detected`,
      hazard.message,
    );

    await db.collection('air_purifier_alerts').add({
      id: `hazard-${Date.now()}`,
      timestamp: new Date(),
      gasType: hazard.gasType,
      severity: 'Danger',
      message: hazard.message,
    });
  },
);
