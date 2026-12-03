#include <SPI.h>
#include <MFRC522.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <Preferences.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <time.h>

// =====================================
// RFID CONNECTIONS
// =====================================

#define SS_PIN 5
#define RST_PIN 22

MFRC522 rfid(SS_PIN, RST_PIN);

// =====================================
// LCD CONNECTIONS
// =====================================

LiquidCrystal_I2C lcd(0x27, 16, 2);

// =====================================
// LED AND BUZZER
// =====================================

#define GREEN_LED 26
#define RED_LED 27
#define BUZZER 25

// =====================================
// WIFI SETTINGS
// =====================================

const char* ssid = "";
const char* password = "";

// =====================================
// GOOGLE APPS SCRIPT
// =====================================

String scriptURL =
"";

// =====================================
// TIME SETTINGS
// =====================================

const long GMT_OFFSET_SEC = 19800;
const int DAYLIGHT_OFFSET_SEC = 0;

bool timeReady = false;

// =====================================
// ADMIN CARD
// =====================================

String ADMIN_UID = "E7:9B:B5:63";

// =====================================
// MEMORY
// =====================================

Preferences preferences;

int presentCount = 0;

// =====================================
// INDICATORS
// =====================================

void allIndicatorsOff() {

  digitalWrite(GREEN_LED, LOW);
  digitalWrite(RED_LED, LOW);
  digitalWrite(BUZZER, LOW);

}

// =====================================
// IMMEDIATE SCAN ACKNOWLEDGEMENT
// =====================================

void scanAcknowledgement() {

  lcd.clear();

  lcd.setCursor(0, 0);
  lcd.print("Card Detected");

  lcd.setCursor(0, 1);
  lcd.print("Please Wait");

  digitalWrite(BUZZER, HIGH);
  delay(70);
  digitalWrite(BUZZER, LOW);

}

// =====================================
// SUCCESS ALERT
// =====================================

void successAlert() {

  digitalWrite(GREEN_LED, HIGH);

  digitalWrite(BUZZER, HIGH);
  delay(200);

  digitalWrite(BUZZER, LOW);

  delay(300);

  digitalWrite(GREEN_LED, LOW);

}

// =====================================
// DUPLICATE ALERT
// =====================================

void duplicateAlert() {

  digitalWrite(RED_LED, HIGH);

  for (int i = 0; i < 2; i++) {

    digitalWrite(BUZZER, HIGH);
    delay(150);

    digitalWrite(BUZZER, LOW);
    delay(150);

  }

  digitalWrite(RED_LED, LOW);

}

// =====================================
// UNKNOWN CARD ALERT
// =====================================

void invalidAlert() {

  digitalWrite(RED_LED, HIGH);

  for (int i = 0; i < 3; i++) {

    digitalWrite(BUZZER, HIGH);
    delay(150);

    digitalWrite(BUZZER, LOW);
    delay(150);

  }

  digitalWrite(RED_LED, LOW);

}

// =====================================
// UPLOAD FAILURE ALERT
// =====================================

void failedAlert() {

  digitalWrite(RED_LED, HIGH);

  for (int i = 0; i < 4; i++) {

    digitalWrite(BUZZER, HIGH);
    delay(100);

    digitalWrite(BUZZER, LOW);
    delay(150);

  }

  digitalWrite(RED_LED, LOW);

}

// =====================================
// READY SCREEN
// =====================================

void showReadyScreen() {

  lcd.clear();

  lcd.setCursor(0, 0);
  lcd.print("National");

  lcd.setCursor(0, 1);
  lcd.print("Scan Your Card");

}

// =====================================
// RESULT DISPLAY
// =====================================

void showResultAndReturn(String line1, String line2) {

  lcd.clear();

  lcd.setCursor(0, 0);
  lcd.print(line1.substring(0, 16));

  lcd.setCursor(0, 1);
  lcd.print(line2.substring(0, 16));

  delay(1000);

  allIndicatorsOff();

  showReadyScreen();

}

// =====================================
// WIFI CONNECTION
// =====================================

void connectWiFi() {

  lcd.clear();
  lcd.print("Connecting WiFi");

  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);

  int attempts = 0;

  while (WiFi.status() != WL_CONNECTED &&
         attempts < 30) {

    delay(500);
    Serial.print(".");

    attempts++;

  }

  if (WiFi.status() == WL_CONNECTED) {

    Serial.println("\nWiFi Connected!");

    Serial.print("IP Address: ");
    Serial.println(WiFi.localIP());

    lcd.clear();
    lcd.print("WiFi Connected");

    delay(1000);

  } else {

    Serial.println("\nWiFi Connection Failed");

    lcd.clear();
    lcd.print("WiFi Failed");

    delay(1000);

  }

}

// =====================================
// CHECK WIFI
// =====================================

void checkWiFi() {

  if (WiFi.status() != WL_CONNECTED) {

    Serial.println("Reconnecting WiFi...");

    WiFi.disconnect();
    WiFi.begin(ssid, password);

  }

}

// =====================================
// SYNCHRONIZE TIME
// =====================================

void syncTime() {

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi unavailable");
    return;
  }

  configTime(
    GMT_OFFSET_SEC,
    DAYLIGHT_OFFSET_SEC,
    "time.google.com",
    "pool.ntp.org",
    "time.cloudflare.com"
  );

  Serial.println("Synchronizing Date and Time...");

  struct tm timeInfo;

  for (int i = 0; i < 20; i++) {

    if (getLocalTime(&timeInfo, 1000)) {

      timeReady = true;

      Serial.println("Time Synchronized!");

      Serial.println(
        &timeInfo,
        "%d-%m-%Y %H:%M:%S"
      );

      return;

    }

    Serial.print(".");

  }

  timeReady = false;

  Serial.println("\nTime Synchronization Failed");

}

// =====================================
// GET TODAY DATE
// =====================================

String getTodayDate() {

  struct tm timeInfo;

  if (!getLocalTime(&timeInfo, 50)) {
    return "";
  }

  char dateBuffer[11];

  strftime(
    dateBuffer,
    sizeof(dateBuffer),
    "%Y-%m-%d",
    &timeInfo
  );

  return String(dateBuffer);

}

// =====================================
// DAILY RESET
// =====================================

void checkDailyReset() {

  String today = getTodayDate();

  if (today == "") {

    timeReady = false;
    return;

  }

  timeReady = true;

  String savedDate =
    preferences.getString("lastDate", "");

  if (savedDate == "") {

    preferences.putString("lastDate", today);
    return;

  }

  if (savedDate != today) {

    Serial.println("NEW DAY DETECTED!");

    lcd.clear();
    lcd.print("New Day Detected");

    lcd.setCursor(0, 1);
    lcd.print("Resetting...");

    presentCount = 0;

    uint32_t resetCount =
      preferences.getUInt("dynReset", 0);

    preferences.putUInt(
      "dynReset",
      resetCount + 1
    );

    preferences.putString("lastDate", today);

    delay(1000);

    showReadyScreen();

  }

}

// =====================================
// URL ENCODING
// =====================================

String urlEncode(String input) {

  String encoded = "";

  char c;
  char code0;
  char code1;

  for (int i = 0; i < input.length(); i++) {

    c = input.charAt(i);

    if (isalnum(c)) {

      encoded += c;

    } else {

      code1 = (c & 0xF) + '0';

      if ((c & 0xF) > 9) {
        code1 = (c & 0xF) - 10 + 'A';
      }

      code0 = ((c >> 4) & 0xF) + '0';

      if (((c >> 4) & 0xF) > 9) {
        code0 = ((c >> 4) & 0xF) - 10 + 'A';
      }

      encoded += '%';
      encoded += code0;
      encoded += code1;

    }

  }

  return encoded;

}

// =====================================
// SEND ATTENDANCE TO GOOGLE SHEETS
// =====================================

bool sendToGoogleSheets(
  String uid,
  String name,
  String roll
) {

  checkWiFi();

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi Not Connected");
    return false;
  }

  WiFiClientSecure client;
  client.setInsecure();

  HTTPClient https;

  String url = scriptURL;

  url += "?uid=" + urlEncode(uid);
  url += "&name=" + urlEncode(name);
  url += "&roll=" + urlEncode(roll);
  url += "&status=PRESENT";

  Serial.println("Sending Attendance...");

  https.setFollowRedirects(
    HTTPC_STRICT_FOLLOW_REDIRECTS
  );

  https.setTimeout(8000);

  if (!https.begin(client, url)) {
    Serial.println("Connection Failed");
    return false;
  }

  int httpCode = https.GET();

  String response = "";

  if (httpCode > 0) {

    response = https.getString();

    Serial.println("HTTP Response:");
    Serial.println(httpCode);

    Serial.println("Server Response:");
    Serial.println(response);

  } else {

    Serial.println("HTTP Request Failed");

  }

  https.end();

  if (httpCode == HTTP_CODE_OK &&
      response.indexOf("SUCCESS") >= 0) {

    Serial.println("Attendance Uploaded!");
    return true;

  }

  Serial.println("Attendance Upload Failed");
  return false;

}

// =====================================
// ADMIN RESET
// =====================================

void resetAttendance() {

  lcd.clear();
  lcd.print("ADMIN RESET");

  lcd.setCursor(0, 1);
  lcd.print("Resetting...");

  Serial.println("ADMIN RESET STARTED");

  presentCount = 0;

  uint32_t resetCount =
    preferences.getUInt("dynReset", 0);

  preferences.putUInt(
    "dynReset",
    resetCount + 1
  );

  Serial.println("All Attendance Reset");

  successAlert();

  showResultAndReturn(
    "Attendance",
    "Reset Successful"
  );

}

// =====================================
// LOOKUP STUDENT FROM GOOGLE SHEETS
// =====================================

bool lookupStudentFromGoogleSheets(
  String cardUID,
  String &studentName,
  String &studentRoll
) {

  if (WiFi.status() != WL_CONNECTED) {
    return false;
  }

  HTTPClient http;

  WiFiClientSecure client;
  client.setInsecure();

  String lookupURL =
    String(scriptURL) +
    "?action=lookupStudent&uid=" +
    urlEncode(cardUID);

  http.begin(client, lookupURL);

  http.setFollowRedirects(
    HTTPC_STRICT_FOLLOW_REDIRECTS
  );

  http.setTimeout(8000);

  int httpCode = http.GET();

  if (httpCode != 200) {

    Serial.println("Student Lookup Failed");

    http.end();
    return false;

  }

  String response = http.getString();

  http.end();

  Serial.println("Student Lookup Response:");
  Serial.println(response);

  if (response.indexOf("\"success\":true") == -1) {
    return false;
  }

  int nameStart =
    response.indexOf("\"name\":\"");

  int rollStart =
    response.indexOf("\"roll\":\"");

  if (nameStart == -1 || rollStart == -1) {
    return false;
  }

  nameStart += 8;

  int nameEnd =
    response.indexOf("\",\"roll\":\"", nameStart);

  if (nameEnd == -1) {
    return false;
  }

  studentName =
    response.substring(nameStart, nameEnd);

  rollStart += 8;

  int rollEnd =
    response.indexOf("\"", rollStart);

  if (rollEnd == -1) {
    return false;
  }

  studentRoll =
    response.substring(rollStart, rollEnd);

  return true;

}

// =====================================
// IDENTIFY STUDENT
// =====================================

void identifyStudent(String cardUID) {

  Serial.println("\nCARD DETECTED");
  Serial.println("UID: " + cardUID);

  // ADMIN CARD

  if (cardUID == ADMIN_UID) {

    resetAttendance();
    return;

  }

  // CHECK DATE AND TIME

  checkDailyReset();

  if (!timeReady) {

    failedAlert();

    showResultAndReturn(
      "Time Not Ready",
      "Check WiFi"
    );

    return;

  }

  // LOOKUP STUDENT

  String dynamicName = "";
  String dynamicRoll = "";

  bool found = lookupStudentFromGoogleSheets(
    cardUID,
    dynamicName,
    dynamicRoll
  );

  if (found) {

    Serial.println("Student Found!");
    Serial.println("Student: " + dynamicName);
    Serial.println("Roll: " + dynamicRoll);

    // UNIQUE ATTENDANCE KEY

    uint32_t uidHash = 2166136261UL;

    for (unsigned int j = 0;
         j < cardUID.length();
         j++) {

      uidHash ^= (uint8_t)cardUID[j];
      uidHash *= 16777619UL;

    }

    char keyBuffer[15];

    snprintf(
      keyBuffer,
      sizeof(keyBuffer),
      "d%08lX",
      (unsigned long)uidHash
    );

    String dynamicKey = String(keyBuffer);

    // CHECK DUPLICATE

    String dynamicAttendanceDate =
      getTodayDate() + "|" +
      String(preferences.getUInt("dynReset", 0));

    if (preferences.getString(
          dynamicKey.c_str(), "") ==
        dynamicAttendanceDate) {

      Serial.println("Already Present");

      duplicateAlert();

      showResultAndReturn(
        "Already Present",
        dynamicName
      );

      return;

    }

    // UPLOAD ATTENDANCE

    bool uploaded = sendToGoogleSheets(
      cardUID,
      dynamicName,
      dynamicRoll
    );

    if (uploaded) {

      preferences.putString(
        dynamicKey.c_str(),
        dynamicAttendanceDate
      );

      presentCount++;

      Serial.println("ATTENDANCE MARKED");
      Serial.println("Student: " + dynamicName);
      Serial.println("Roll: " + dynamicRoll);

      successAlert();

      showResultAndReturn(
        "Attendance Marked",
        dynamicName + " Present"
      );

    } else {

      failedAlert();

      showResultAndReturn(
        "Upload Failed",
        "Try Again"
      );

    }

    return;

  }

  // UNKNOWN CARD

  Serial.println("UNKNOWN CARD");
  Serial.println("Student Not Registered");

  if (WiFi.status() == WL_CONNECTED) {

    HTTPClient http;

    WiFiClientSecure client;
    client.setInsecure();

    String scanURL =
      String(scriptURL) +
      "?action=scanCard&uid=" +
      urlEncode(cardUID);

    http.begin(client, scanURL);

    http.setFollowRedirects(
      HTTPC_STRICT_FOLLOW_REDIRECTS
    );

    http.setTimeout(8000);

    int httpCode = http.GET();

    Serial.print("Card Registration Response: ");
    Serial.println(httpCode);

    String response = http.getString();

    Serial.println("Server Response:");
    Serial.println(response);

    http.end();

  }

  invalidAlert();

  showResultAndReturn(
    "Unknown Card",
    "Scan Captured"
  );

}

// =====================================
// SETUP
// =====================================

void setup() {

  Serial.begin(115200);

  pinMode(GREEN_LED, OUTPUT);
  pinMode(RED_LED, OUTPUT);
  pinMode(BUZZER, OUTPUT);

  allIndicatorsOff();

  // LCD

  Wire.begin(21, 4);

  lcd.init();
  lcd.backlight();

  lcd.clear();

  lcd.print(" National");

  lcd.setCursor(0, 1);
  lcd.print("RFID Attendance");

  // RFID

  SPI.begin(18, 19, 23, 5);

  rfid.PCD_Init();

  delay(100);

  Serial.println("Checking RFID Reader...");
  rfid.PCD_DumpVersionToSerial();

  // MEMORY

  preferences.begin("attendance", false);

  presentCount = 0;

  Serial.println("Dashboard-Based Registration Ready");

  // WIFI

  connectWiFi();

  // TIME

  syncTime();

  if (timeReady) {
    checkDailyReset();
  }

  allIndicatorsOff();

  showReadyScreen();

}

// =====================================
// MAIN LOOP
// =====================================

void loop() {

  // CHECK WIFI

  if (WiFi.status() != WL_CONNECTED) {
    checkWiFi();
  }

  // CHECK DATE PERIODICALLY

  static unsigned long lastDateCheck = 0;

  if (millis() - lastDateCheck >= 10000) {

    lastDateCheck = millis();

    if (!timeReady &&
        WiFi.status() == WL_CONNECTED) {

      syncTime();

    }

    if (timeReady) {
      checkDailyReset();
    }

  }

  // RFID CARD DETECTION

  if (!rfid.PICC_IsNewCardPresent()) {
    return;
  }

  if (!rfid.PICC_ReadCardSerial()) {
    return;
  }

  Serial.println("RFID Card Detected!");

  // READ UID

  String cardUID = "";

  for (byte i = 0; i < rfid.uid.size; i++) {

    if (rfid.uid.uidByte[i] < 0x10) {
      cardUID += "0";
    }

    cardUID += String(
      rfid.uid.uidByte[i],
      HEX
    );

    if (i < rfid.uid.size - 1) {
      cardUID += ":";
    }

  }

  cardUID.toUpperCase();

  Serial.println("Card UID: " + cardUID);

  // IMMEDIATE RESPONSE

  scanAcknowledgement();

  // IDENTIFY AND PROCESS CARD

  identifyStudent(cardUID);

  // STOP RFID COMMUNICATION

  rfid.PICC_HaltA();

  rfid.PCD_StopCrypto1();

}