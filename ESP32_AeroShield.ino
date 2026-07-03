/**
 * ESP32_AeroShield.ino  —  Revised with BLE WiFi Provisioning
 *
 * First-boot / unconfigured behaviour:
 *   • Reads WiFi credentials from NVS (Preferences).
 *   • If no credentials are stored, starts a BLE GATT server ("AeroShield").
 *   • The mobile app writes SSID → PASS characteristics.
 *   • On both writes received, saves credentials to NVS, sends "OK" on STATUS
 *     characteristic, then reboots.
 *
 * Subsequent boots:
 *   • Reads credentials from NVS and connects to WiFi normally.
 *   • All sensor, MQTT, and Firebase code runs exactly as before.
 *
 * BLE UUIDs must match bleProvisioningService.ts:
 *   Service  : 12345678-1234-1234-1234-123456789abc
 *   SSID     : 12345678-1234-1234-1234-123456789abd
 *   Password : 12345678-1234-1234-1234-123456789abe
 *   Status   : 12345678-1234-1234-1234-123456789abf
 */

#include <stdio.h>
#include <WiFiClientSecure.h>
#include <math.h>
#include <Arduino.h>
#include <WiFi.h>
#include <time.h>
#include <Firebase_ESP_Client.h>
#include <addons/TokenHelper.h>
#include "esp_adc/adc_oneshot.h"
#include "DHT22.h"
#include <PubSubClient.h>

// BLE provisioning headers
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <Preferences.h>

// =========================================================================
// 1. Firebase and MQTT configuration (WiFi credentials now come from NVS)
// =========================================================================
#define API_KEY           "AIzaSyCmolbgW0nqvzYlp7CyFVYlj9YNAsqapC0"
#define FIREBASE_PROJECT_ID "intelligent-air-system"
#define USER_EMAIL        "heshanchanuka7@gmail.com"
#define USER_PASSWORD     "Heshan123"

const char* mqtt_server = "30f2c3f54a4d45baa8487f882948e7a5.s1.eu.hivemq.cloud";
const int   mqtt_port   = 8883;
const char* mqtt_user   = "Heshan";
const char* mqtt_pass   = "Heshan123";

// =========================================================================
// 2. BLE provisioning UUIDs and constants
// =========================================================================
#define BLE_DEVICE_NAME      "AeroShield"
#define BLE_SERVICE_UUID     "12345678-1234-1234-1234-123456789abc"
#define BLE_SSID_CHAR_UUID   "12345678-1234-1234-1234-123456789abd"
#define BLE_PASS_CHAR_UUID   "12345678-1234-1234-1234-123456789abe"
#define BLE_STATUS_CHAR_UUID "12345678-1234-1234-1234-123456789abf"

#define NVS_NAMESPACE "aeroshield"
#define NVS_KEY_SSID  "ssid"
#define NVS_KEY_PASS  "pass"

// =========================================================================
// 3. Sensor configuration (unchanged)
// =========================================================================
#define ADC_VREF 3.1f
#define ADC_MAX  4095.0f
#define RL_VAL   10.0f
#define SENSOR_VCC 5.0f

const float DIVIDER_RATIO = 1.666667f;

#define DHT_PIN 11
DHT22 dht(DHT_PIN);

#define DUST_MEASURE_PIN 32
#define DUST_LED_PIN     33

typedef struct {
  const char* name;
  const char* firebaseName;
  adc_channel_t channel;
  float r0;
  float a;
  float b;
} mq_sensor_t;

static const mq_sensor_t sensors[] = {
  { "MQ-2 Before  (LPG)", "LPG_Before", ADC_CHANNEL_0, 7.07f,  574.25f, -2.222f },
  { "MQ-7 Before  (CO) ", "CO_Before",  ADC_CHANNEL_1, 1.87f,  99.042f, -1.518f },
  { "MQ-8 Before  (H2) ", "H2_Before",  ADC_CHANNEL_3, 1.80f,  976.97f, -2.113f },
  { "MQ-135 Before(CO2)", "CO2_Before", ADC_CHANNEL_4, 2.17f,  110.47f, -2.862f },
  { "MQ-2 After   (LPG)", "LPG_After",  ADC_CHANNEL_5, 9.34f,  574.25f, -2.222f },
  { "MQ-7 After   (CO) ", "CO_After",   ADC_CHANNEL_6, 1.35f,  99.042f, -1.518f },
  { "MQ-8 After   (H2) ", "H2_After",   ADC_CHANNEL_7, 0.45f,  976.97f, -2.113f },
  { "MQ-135 After (CO2)", "CO2_After",  ADC_CHANNEL_8, 2.54f,  110.47f, -2.862f }
};

#define SENSOR_COUNT 8
static adc_oneshot_unit_handle_t adc1_handle;

// =========================================================================
// 4. Global objects
// =========================================================================
WiFiClientSecure espClient;
PubSubClient     mqttClient(espClient);
FirebaseData     fbdo;
FirebaseAuth     auth;
FirebaseConfig   config;
Preferences      prefs;

// BLE globals
BLEServer*         pServer         = nullptr;
BLECharacteristic* pStatusChar     = nullptr;
volatile bool      bleProvComplete = false;
String             receivedSSID    = "";
String             receivedPASS    = "";
volatile bool      gotSSID         = false;
volatile bool      gotPASS         = false;

// =========================================================================
// 5. Utility functions (unchanged)
// =========================================================================
String generateDocId() {
  struct tm timeinfo;
  if (!getLocalTime(&timeinfo)) return "reading_" + String(millis());
  char buf[40];
  strftime(buf, sizeof(buf), "reading_%Y%m%d_%H%M%S", &timeinfo);
  return String(buf) + "_" + String(random(1000, 9999));
}

float calculate_ppm(int raw_adc, float r0, float a, float b) {
  if (raw_adc <= 15) return 0.0f;
  float v_esp    = ((float)raw_adc / ADC_MAX) * ADC_VREF;
  float v_sensor = v_esp * DIVIDER_RATIO;
  if (v_sensor >= (SENSOR_VCC - 0.05f)) v_sensor = SENSOR_VCC - 0.05f;
  if (v_sensor <= 0.05f)                v_sensor = 0.05f;
  float rs    = ((SENSOR_VCC - v_sensor) * RL_VAL) / v_sensor;
  if (r0 <= 0.0f) return 0.0f;
  float ratio = rs / r0;
  return a * pow(ratio, b);
}

void initNTP() {
  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  Serial.print("NTP time syncing...");
  time_t now = time(nullptr);
  while (now < 24 * 3600) { delay(500); Serial.print("."); now = time(nullptr); }
  Serial.println("\n✅ Time synced!");
}

String getTimestamp() {
  struct tm timeinfo;
  if (!getLocalTime(&timeinfo)) return "";
  char buf[50];
  strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &timeinfo);
  return String(buf);
}

void reconnectMQTT() {
  while (!mqttClient.connected()) {
    Serial.print("Attempting MQTT connection...");
    String clientId = "SensorNodeESP32-" + String(random(0xffff), HEX);
    if (mqttClient.connect(clientId.c_str(), mqtt_user, mqtt_pass)) {
      Serial.println("✅ MQTT Connected!");
    } else {
      Serial.print("❌ failed rc="); Serial.print(mqttClient.state());
      Serial.println(" — retrying in 5s"); delay(5000);
    }
  }
}

// =========================================================================
// 6. BLE GATT callbacks
// =========================================================================
class ProvisioningCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* pChar) override {
    std::string uuid = pChar->getUUID().toString();
    std::string val  = pChar->getValue();
    String value     = String(val.c_str());

    if (uuid == BLE_SSID_CHAR_UUID) {
      receivedSSID = value;
      gotSSID      = true;
      Serial.println("📶 SSID received: " + receivedSSID);
    } else if (uuid == BLE_PASS_CHAR_UUID) {
      receivedPASS = value;
      gotPASS      = true;
      Serial.println("🔑 Password received.");
    }

    // Once both are written, save and signal "OK"
    if (gotSSID && gotPASS) {
      prefs.begin(NVS_NAMESPACE, false);
      prefs.putString(NVS_KEY_SSID, receivedSSID);
      prefs.putString(NVS_KEY_PASS, receivedPASS);
      prefs.end();

      // Notify the app
      if (pStatusChar) {
        pStatusChar->setValue("OK");
        pStatusChar->notify();
      }

      Serial.println("✅ Credentials saved to NVS. Rebooting in 2s...");
      bleProvComplete = true;
    }
  }
};

class ServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer* pSrv) override {
    Serial.println("📱 App connected via BLE.");
  }
  void onDisconnect(BLEServer* pSrv) override {
    Serial.println("📱 App disconnected from BLE.");
    // Restart advertising so the app can reconnect if needed
    if (!bleProvComplete) {
      BLEDevice::startAdvertising();
    }
  }
};

// =========================================================================
// 7. BLE provisioning mode  (called from setup() when no credentials found)
// =========================================================================
void startBLEProvisioning() {
  Serial.println("🔵 Starting BLE provisioning mode...");

  BLEDevice::init(BLE_DEVICE_NAME);
  pServer = BLEDevice::createServer();
  pServer->setCallbacks(new ServerCallbacks());

  BLEService* pService = pServer->createService(BLE_SERVICE_UUID);

  // SSID characteristic — writable
  BLECharacteristic* pSSIDChar = pService->createCharacteristic(
    BLE_SSID_CHAR_UUID,
    BLECharacteristic::PROPERTY_WRITE
  );
  pSSIDChar->setCallbacks(new ProvisioningCallbacks());

  // Password characteristic — writable
  BLECharacteristic* pPASSChar = pService->createCharacteristic(
    BLE_PASS_CHAR_UUID,
    BLECharacteristic::PROPERTY_WRITE
  );
  pPASSChar->setCallbacks(new ProvisioningCallbacks());

  // Status characteristic — notifiable (app reads the result)
  pStatusChar = pService->createCharacteristic(
    BLE_STATUS_CHAR_UUID,
    BLECharacteristic::PROPERTY_NOTIFY | BLECharacteristic::PROPERTY_READ
  );
  pStatusChar->addDescriptor(new BLE2902());

  pService->start();

  BLEAdvertising* pAdvertising = BLEDevice::getAdvertising();
  pAdvertising->addServiceUUID(BLE_SERVICE_UUID);
  pAdvertising->setScanResponse(true);
  pAdvertising->setMinPreferred(0x06);
  pAdvertising->setMinPreferred(0x12);
  BLEDevice::startAdvertising();

  Serial.println("🔵 BLE advertising as \"" + String(BLE_DEVICE_NAME) + "\" — waiting for app...");

  // Block here until provisioning is complete, then reboot
  while (!bleProvComplete) {
    delay(100);
  }
  delay(2000);
  ESP.restart();
}

// =========================================================================
// 8. Setup
// =========================================================================
void setup() {
  Serial.begin(115200);
  delay(2000);
  randomSeed(analogRead(0));

  pinMode(DUST_LED_PIN, OUTPUT);

  // ── Read WiFi credentials from NVS ──────────────────────────────────────
  prefs.begin(NVS_NAMESPACE, true);  // read-only
  String storedSSID = prefs.getString(NVS_KEY_SSID, "");
  String storedPASS = prefs.getString(NVS_KEY_PASS, "");
  prefs.end();

  if (storedSSID.isEmpty()) {
    // No credentials — enter BLE provisioning (never returns; reboots when done)
    startBLEProvisioning();
    return;
  }

  // ── Normal WiFi connection using stored credentials ──────────────────────
  Serial.println("✅ Credentials found in NVS. Connecting to WiFi: " + storedSSID);
  WiFi.begin(storedSSID.c_str(), storedPASS.c_str());
  Serial.print("Connecting to WiFi...");
  int retries = 0;
  while (WiFi.status() != WL_CONNECTED && retries < 40) {
    Serial.print(".");
    delay(500);
    retries++;
  }

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("\n❌ WiFi connection failed. Clearing credentials and rebooting for re-provisioning...");
    prefs.begin(NVS_NAMESPACE, false);
    prefs.remove(NVS_KEY_SSID);
    prefs.remove(NVS_KEY_PASS);
    prefs.end();
    delay(1000);
    ESP.restart();
    return;
  }
  Serial.println("\n✅ WiFi Connected!");

  initNTP();

  // MQTT
  espClient.setInsecure();
  mqttClient.setServer(mqtt_server, mqtt_port);

  // Firebase
  config.api_key               = API_KEY;
  auth.user.email              = USER_EMAIL;
  auth.user.password           = USER_PASSWORD;
  config.token_status_callback = tokenStatusCallback;
  Firebase.begin(&config, &auth);
  Firebase.reconnectWiFi(true);
  Serial.println("✅ Firebase Connected!");

  // ADC
  adc_oneshot_unit_init_cfg_t init_config1 = { .unit_id = ADC_UNIT_1 };
  adc_oneshot_new_unit(&init_config1, &adc1_handle);
  adc_oneshot_chan_cfg_t config_adc = { .atten = ADC_ATTEN_DB_12, .bitwidth = ADC_BITWIDTH_12 };
  for (int i = 0; i < SENSOR_COUNT; i++) {
    adc_oneshot_config_channel(adc1_handle, sensors[i].channel, &config_adc);
  }
}

// =========================================================================
// 9. Main Loop  (unchanged — only runs after WiFi is connected)
// =========================================================================
void loop() {
  Serial.println("\n================================================");

  if (!mqttClient.connected()) reconnectMQTT();
  mqttClient.loop();

  FirebaseJson historyContent;
  FirebaseJson historyDoc;
  FirebaseJson currentStats;

  historyContent.set("fields/deviceId/stringValue", "DEVICE001");

  String timestamp = getTimestamp();
  if (timestamp != "") {
    historyContent.set("fields/timestamp/timestampValue", timestamp);
    historyDoc.set("fields/timestamp/timestampValue",     timestamp);
    currentStats.set("fields/lastUpdated/timestampValue", timestamp);
  }

  // ── Sharp Dust Sensor ────────────────────────────────────────────────────
  digitalWrite(DUST_LED_PIN, LOW);
  delayMicroseconds(280);
  int dustRaw = analogRead(DUST_MEASURE_PIN);
  delayMicroseconds(40);
  digitalWrite(DUST_LED_PIN, HIGH);
  delayMicroseconds(9680);

  float calcVoltage = dustRaw * (3.3 / 4095.0);
  float dustDensity = 170 * calcVoltage - 0.1;
  if (dustDensity < 0) dustDensity = 0.0;

  Serial.print("🌫️ Dust Density : "); Serial.print(dustDensity); Serial.println(" ug/m3");
  mqttClient.publish("purifier/sensors/dust", String(dustDensity).c_str());

  historyContent.set("fields/dustIntensity/doubleValue", dustDensity);
  historyDoc.set("fields/dustIntensity/doubleValue",     dustDensity);
  currentStats.set("fields/dustIntensity/doubleValue",   dustDensity);

  // ── DHT22 ────────────────────────────────────────────────────────────────
  float temp = dht.getTemperature();
  float hum  = dht.getHumidity();
  Serial.print("🌡️ Temperature : "); Serial.print(temp, 1); Serial.println(" °C");
  Serial.print("💧 Humidity    : "); Serial.print(hum,  1); Serial.println(" %");

  String envPayload = "{\"temperature\":" + String(temp) + ",\"humidity\":" + String(hum) + "}";
  mqttClient.publish("purifier/sensors/environment", envPayload.c_str());

  historyContent.set("fields/temperature/doubleValue", temp);
  historyContent.set("fields/humidity/doubleValue",    hum);
  historyDoc.set("fields/temperature/doubleValue",     temp);
  historyDoc.set("fields/humidity/doubleValue",        hum);
  currentStats.set("fields/temperature/doubleValue",   temp);
  currentStats.set("fields/humidity/doubleValue",      hum);

  Serial.println("------------------------------------------------");

  // ── MQ Gas Sensors ───────────────────────────────────────────────────────
  float co_val = 0, co2_val = 0, h2_val = 0, nh3_val = 0;
  String inletPayload  = "{";
  String outletPayload = "{";

  for (int i = 0; i < SENSOR_COUNT; i++) {
    int sample_sum = 0, temp_raw = 0;
    for (int s = 0; s < 5; s++) {
      adc_oneshot_read(adc1_handle, sensors[i].channel, &temp_raw);
      sample_sum += temp_raw;
      delay(5);
    }
    int   avg_raw = sample_sum / 5;
    float ppm     = calculate_ppm(avg_raw, sensors[i].r0, sensors[i].a, sensors[i].b);
    String fName  = String(sensors[i].firebaseName);

    String path = "fields/" + fName + "/doubleValue";
    historyContent.set(path.c_str(), ppm);

    if (fName.endsWith("_Before")) {
      if (fName == "CO_Before")  { co_val  = ppm; inletPayload += "\"CO\":"  + String(ppm) + ","; }
      if (fName == "CO2_Before") { co2_val = ppm; inletPayload += "\"CO2\":" + String(ppm) + ","; }
      if (fName == "H2_Before")  { h2_val  = ppm; inletPayload += "\"H2\":"  + String(ppm) + ","; }
      if (fName == "LPG_Before") { nh3_val = ppm; inletPayload += "\"NH3\":" + String(ppm) + ","; }

      if (fName == "CO_Before")  historyDoc.set("fields/co/doubleValue",  ppm);
      if (fName == "CO2_Before") historyDoc.set("fields/co2/doubleValue", ppm);
      if (fName == "H2_Before")  historyDoc.set("fields/h2/doubleValue",  ppm);
      if (fName == "LPG_Before") historyDoc.set("fields/nh3/doubleValue", ppm);
    }
    else if (fName.endsWith("_After")) {
      if (fName == "CO_After")  outletPayload += "\"CO\":"  + String(ppm) + ",";
      if (fName == "CO2_After") outletPayload += "\"CO2\":" + String(ppm) + ",";
      if (fName == "H2_After")  outletPayload += "\"H2\":"  + String(ppm) + ",";
      if (fName == "LPG_After") outletPayload += "\"NH3\":" + String(ppm) + ",";
    }

    float v_esp    = ((float)avg_raw / ADC_MAX) * ADC_VREF;
    float v_sensor = v_esp * DIVIDER_RATIO;
    Serial.printf("%s | Raw: %4d | V_Sens: %.2fV | PPM: %.2f\n", sensors[i].name, avg_raw, v_sensor, ppm);
  }

  inletPayload[inletPayload.length()   - 1] = '}';
  outletPayload[outletPayload.length() - 1] = '}';

  mqttClient.publish("purifier/sensors/gases/inlet",  inletPayload.c_str());
  mqttClient.publish("purifier/sensors/gases/outlet", outletPayload.c_str());
  Serial.println("✅ MQTT Data Published!");

  currentStats.set("fields/co/doubleValue",  co_val);
  currentStats.set("fields/co2/doubleValue", co2_val);
  currentStats.set("fields/h2/doubleValue",  h2_val);
  currentStats.set("fields/nh3/doubleValue", nh3_val);

  Serial.println("------------------------------------------------");

  // ── Firebase writes ───────────────────────────────────────────────────────
  unsigned long waitStart = millis();
  while (!Firebase.ready() && millis() - waitStart < 10000) { delay(500); }

  if (!Firebase.ready()) {
    Serial.println("\n  ❌ Firebase not ready — skipping");
  } else {
    // 4a. sensorReadings (unchanged)
    Serial.println("☁️ 1. Writing sensorReadings...");
    String docId   = generateDocId();
    String docPath = "sensorReadings/" + docId;
    for (int attempt = 1; attempt <= 3; attempt++) {
      if (Firebase.Firestore.createDocument(&fbdo, FIREBASE_PROJECT_ID, "", docPath.c_str(), historyContent.raw())) {
        Serial.println("  ✅ sensorReadings OK! (Doc: " + docId + ")"); break;
      } else { delay(2000); }
    }

    // 4b. air_purifier_history (unchanged)
    Serial.println("☁️ 2. Writing air_purifier_history...");
    String histDocId   = "hist_" + docId;
    String histDocPath = "air_purifier_history/" + histDocId;
    for (int attempt = 1; attempt <= 3; attempt++) {
      if (Firebase.Firestore.createDocument(&fbdo, FIREBASE_PROJECT_ID, "", histDocPath.c_str(), historyDoc.raw())) {
        Serial.println("  ✅ air_purifier_history OK! (Doc: " + histDocId + ")"); break;
      } else {
        Serial.println("  ⚠️ Attempt " + String(attempt) + " failed: " + fbdo.errorReason());
        delay(2000);
      }
    }

    // 4c. current_stats (unchanged)
    Serial.println("☁️ 3. Updating current_stats...");
    String updateMask = "dustIntensity,temperature,humidity,co,co2,h2,nh3,lastUpdated";
    String statPath   = "air_purifier/current_stats";
    if (Firebase.Firestore.patchDocument(&fbdo, FIREBASE_PROJECT_ID, "", statPath.c_str(), currentStats.raw(), updateMask.c_str())) {
      Serial.println("  ✅ current_stats updated!");
    } else {
      Serial.println("  ❌ current_stats update failed: " + fbdo.errorReason());
    }
  }

  Serial.println("================================================\n");
  delay(5000);
}
