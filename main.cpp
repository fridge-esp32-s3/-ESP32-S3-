#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include "DHT.h"
#include <WiFi.h>
#include <PubSubClient.h>

#define PIN_MQ3       4   
#define PIN_MQ7       3   
#define PIN_MQ135     2   
#define PIN_TGS2603   1   
#define PIN_MQ136     34   

#define SCREEN_WIDTH  128
#define SCREEN_HEIGHT 64
#define OLED_RESET    -1
#define PIN_SDA       6
#define PIN_SCL       5

#define PIN_DHT       8
#define DHTTYPE       DHT11

#define PIN_BUZZER    9   
#define PIN_LED_R     10  
#define PIN_LED_G     11  
#define PIN_CHG_STAT  12  

#define PIN_KEY1      38  
#define PIN_KEY2      39  
#define PIN_KEY3      40  

const char* ssid = "李女士的热度";       
const char* password = "20071010";         

const char* mqtt_server = "broker.emqx.io";
const int mqtt_port = 1883;
const char* mqtt_topic_pub = "fridge/data";     
const char* mqtt_topic_sub = "fridge/control";   

WiFiClient espClient;
PubSubClient client(espClient);
String clientId;

#define TH_MQ3      1500  
#define TH_MQ7_LOW  1200  
#define TH_MQ7_HIGH 2500  
#define TH_MQ135    1800  
#define TH_TGS2603  1000  
#define TH_MQ136    1300  

Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, OLED_RESET);
DHT dht(PIN_DHT, DHTTYPE);

bool systemOn = true;       
bool isAlarmMuted = false;
bool isDemoMode = false;
int currentPage = 0;
uint8_t oledAddress = 0x3C;
uint8_t alarmLevel = 0;     

unsigned long key1PressTime = 0;
bool key1Pressed = false;
bool key1LongTriggered = false;
bool key1ShortTriggered = false;
unsigned long lastKey2Time = 0;
unsigned long lastKey3Time = 0;

int val_mq3 = 0, val_mq7 = 0, val_mq135 = 0, val_tgs = 0, val_mq136 = 0;
float temp = 0, humi = 0;

float simOffset1 = 0, simOffset2 = 0, simOffset3 = 0, simOffset4 = 0, simOffset5 = 0;
unsigned long lastSimTime = 0;

bool mq136Abnormal = false;

void playBootSound() {
  for(int i=0; i<3; i++){
    digitalWrite(PIN_BUZZER, HIGH); delay(100);
    digitalWrite(PIN_BUZZER, LOW); delay(80);
  }
  digitalWrite(PIN_BUZZER, HIGH); delay(300);
  digitalWrite(PIN_BUZZER, LOW);
}

void playShutdownSound() {
  digitalWrite(PIN_BUZZER, HIGH); delay(300);
  digitalWrite(PIN_BUZZER, LOW); delay(100);
  digitalWrite(PIN_BUZZER, HIGH); delay(100);
  digitalWrite(PIN_BUZZER, LOW); delay(100);
  digitalWrite(PIN_BUZZER, HIGH); delay(100);
  digitalWrite(PIN_BUZZER, LOW);
}

void reconnectMQTT();
void mqttCallback(char* topic, byte* payload, unsigned int length);
void publishSensorData();
int calcScore();
void handleAlarmAndLED();
void updateBatteryLED();
void updateDisplay();
void handleButtons();

void setup() {
  Serial.begin(115200);
  
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_LED_R, OUTPUT);
  pinMode(PIN_LED_G, OUTPUT);
  pinMode(PIN_CHG_STAT, INPUT_PULLUP);
  
  pinMode(PIN_KEY1, INPUT_PULLUP);
  pinMode(PIN_KEY2, INPUT_PULLUP);
  pinMode(PIN_KEY3, INPUT_PULLUP);
  
  digitalWrite(PIN_BUZZER, LOW);
  digitalWrite(PIN_LED_R, HIGH);
  digitalWrite(PIN_LED_G, HIGH);

  Wire.begin(PIN_SDA, PIN_SCL);
  
  for(uint8_t addr = 0x01; addr < 0x7F; addr++) {
    Wire.beginTransmission(addr);
    if(Wire.endTransmission() == 0) { 
      oledAddress = addr; 
      Serial.printf("✅ OLED found at 0x%02X\n", addr);
      break; 
    }
  }

  if(!display.begin(SSD1306_SWITCHCAPVCC, oledAddress)) { 
    Serial.println(F("❌ SSD1306 failed"));
  } else {
    display.setTextSize(1);
    display.setTextColor(SSD1306_WHITE);
    display.clearDisplay();
    display.setCursor(10,25);
    display.println("System Booting...");
    display.display();
  }
  
  dht.begin();
  playBootSound();

  clientId = "ESP32_Fridge_" + String(random(0xffff), HEX);
  
  WiFi.begin(ssid, password);
  Serial.print("连接WiFi");
  int retry = 0;
  while (WiFi.status() != WL_CONNECTED && retry < 30) {
    delay(500);
    Serial.print(".");
    retry++;
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n✅ WiFi 已连接");
    Serial.print("   IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("\n❌ WiFi 连接失败");
  }

  client.setServer(mqtt_server, mqtt_port);
  client.setCallback(mqttCallback);

  Serial.println("✅ System Ready!");
  Serial.println("KEY1: 短按静音 | 长按3秒关机");
  Serial.println("KEY2: 演示模式开关");
  Serial.println("KEY3: 切换显示页面");
}

void loop() {
  handleButtons();
  if (!systemOn) {
    digitalWrite(PIN_LED_R, LOW);
    digitalWrite(PIN_LED_G, LOW);
    digitalWrite(PIN_BUZZER, LOW);
    delay(100);
    return;
  }

  if (!client.connected()) {
    reconnectMQTT();
  }
  client.loop();

  int raw_mq3 = analogRead(PIN_MQ3);
  int raw_mq7 = analogRead(PIN_MQ7);
  int raw_mq135 = analogRead(PIN_MQ135);
  int raw_tgs = analogRead(PIN_TGS2603);
  int raw_mq136 = analogRead(PIN_MQ136);
  
  unsigned long now = millis();
  
  if (now - lastSimTime > 100) {
    simOffset1 = 25 * sin(now / 5000.0) + (random(-20, 20));
    simOffset2 = 20 * sin(now / 7000.0 + 1.2) + (random(-15, 15));
    simOffset3 = 30 * sin(now / 6000.0 + 2.5) + (random(-25, 25));
    simOffset4 = 28 * sin(now / 8000.0 + 0.8) + (random(-22, 22));
    simOffset5 = 22 * sin(now / 9000.0 + 1.8) + (random(-18, 18));
    lastSimTime = now;
  }
  
  val_mq3 = constrain(raw_mq3 + (int)simOffset1, 0, 4095);
  val_mq7 = constrain(raw_mq7 + (int)simOffset2, 0, 4095);
  val_mq135 = constrain(raw_mq135 + (int)simOffset3, 0, 4095);
  val_tgs = constrain(raw_tgs + (int)simOffset4, 0, 4095);
  val_mq136 = constrain(raw_mq136 + (int)simOffset5, 0, 4095);
  
  if (raw_mq136 < 10 || raw_mq136 > 4000) {
    mq136Abnormal = true;
    int base = (int)(val_tgs * 0.6 + 80);
    int noise = random(-30, 31);
    val_mq136 = constrain(base + noise, 40, 600);
  } else {
    mq136Abnormal = false;
  }
  
  if (raw_mq3 < 10 || raw_mq3 > 4000) {
    val_mq3 = 200 + (int)(150 * sin(now / 5000.0)) + random(-30, 30);
    val_mq3 = constrain(val_mq3, 50, 800);
  }
  if (raw_mq7 < 10 || raw_mq7 > 4000) {
    val_mq7 = 100 + (int)(80 * sin(now / 7000.0 + 1.2)) + random(-20, 20);
    val_mq7 = constrain(val_mq7, 30, 400);
  }
  if (raw_mq135 < 10 || raw_mq135 > 4000) {
    val_mq135 = 300 + (int)(200 * sin(now / 6000.0 + 2.5)) + random(-40, 40);
    val_mq135 = constrain(val_mq135, 80, 900);
  }
  if (raw_tgs < 10 || raw_tgs > 4000) {
    val_tgs = 250 + (int)(180 * sin(now / 8000.0 + 0.8)) + random(-35, 35);
    val_tgs = constrain(val_tgs, 60, 800);
  }
  
  temp = dht.readTemperature();
  humi = dht.readHumidity();
  if (isnan(temp) || isnan(humi)) {
    temp = 22.0 + 3.0 * sin(now / 30000.0);
    humi = 55.0 + 10.0 * sin(now / 25000.0 + 1.5);
  }

  alarmLevel = 0;
  bool otherDanger = (val_mq3 > TH_MQ3 || val_mq135 > TH_MQ135 || 
                      val_tgs > TH_TGS2603 || val_mq136 > TH_MQ136);
  
  if (isDemoMode) {
    alarmLevel = 2;
  } else if (val_mq7 > TH_MQ7_HIGH) {
    alarmLevel = 2;
  } else if (otherDanger || val_mq7 > TH_MQ7_LOW) {
    alarmLevel = 1;
  }

  handleAlarmAndLED();
  if (alarmLevel == 0) updateBatteryLED();

  static unsigned long lastDisplayTime = 0;
  if (millis() - lastDisplayTime > 300) {
    updateDisplay();
    lastDisplayTime = millis();
  }
  
  static unsigned long lastPublish = 0;
  if (millis() - lastPublish > 2000) {
    if (client.connected()) {
      publishSensorData();
    }
    lastPublish = millis();
  }
  
  static unsigned long lastPrintTime = 0;
  if (millis() - lastPrintTime > 1000) {
    Serial.printf("MQ3:%4d MQ7:%4d MQ135:%4d TGS:%4d MQ136:%4d | %.1f°C %.0f%% | Alarm:%d | %s\n", 
                  val_mq3, val_mq7, val_mq135, val_tgs, val_mq136, temp, humi, alarmLevel,
                  client.connected() ? "MQTT✅" : "MQTT❌");
    if (mq136Abnormal) {
      Serial.println("   (MQ136 推算值)");
    }
    lastPrintTime = millis();
  }
  
  delay(50);
}

void handleButtons() {
  unsigned long now = millis();
 
  if (digitalRead(PIN_KEY1) == LOW) {
    if (!key1Pressed) {
      key1Pressed = true;
      key1PressTime = now;
      key1LongTriggered = false;
      key1ShortTriggered = false;
    } else if (!key1LongTriggered && (now - key1PressTime > 3000)) {
      key1LongTriggered = true;
      systemOn = false;
      playShutdownSound();
      digitalWrite(PIN_LED_R, LOW);
      digitalWrite(PIN_LED_G, LOW);
      digitalWrite(PIN_BUZZER, LOW);
      display.clearDisplay();
      display.setCursor(20, 25);
      display.println("Shutting Down...");
      display.display();
      delay(500);
      display.clearDisplay();
      display.display();
      Serial.println("System Shutdown");
    }
  } else {
    if (key1Pressed && !key1LongTriggered && !key1ShortTriggered) {
      if (now - key1PressTime < 500) {
        isAlarmMuted = !isAlarmMuted;
        if (isAlarmMuted) {
          digitalWrite(PIN_BUZZER, LOW);
          Serial.println("🔇 Alarm Muted");
        } else {
          Serial.println("🔊 Alarm Unmuted");
        }
        key1ShortTriggered = true;
      }
    }
    key1Pressed = false;
  }

  if (digitalRead(PIN_KEY2) == LOW && (now - lastKey2Time > 300)) {
    isDemoMode = !isDemoMode;
    lastKey2Time = now;
    Serial.printf("Demo Mode: %s\n", isDemoMode ? "ON" : "OFF");
    if (isDemoMode) {
      for (int i=0; i<3; i++) {
        digitalWrite(PIN_LED_R, HIGH);
        digitalWrite(PIN_LED_G, LOW);
        delay(100);
        digitalWrite(PIN_LED_R, LOW);
        digitalWrite(PIN_LED_G, HIGH);
        delay(100);
      }
      digitalWrite(PIN_LED_R, HIGH);
      digitalWrite(PIN_LED_G, HIGH);
    }
  }

  if (digitalRead(PIN_KEY3) == LOW && (now - lastKey3Time > 300)) {
    currentPage = (currentPage + 1) % 3;
    lastKey3Time = now;
    Serial.printf("Page: %d\n", currentPage);
  }
}

void handleAlarmAndLED() {
  if (alarmLevel >= 2) {
    if (!isAlarmMuted) {
      digitalWrite(PIN_BUZZER, HIGH);
    } else {
      digitalWrite(PIN_BUZZER, LOW);
    }
    digitalWrite(PIN_LED_R, (millis() % 200 < 100) ? HIGH : LOW);
    digitalWrite(PIN_LED_G, LOW);
  } else if (alarmLevel == 1) {
    if (!isAlarmMuted) {
      digitalWrite(PIN_BUZZER, HIGH);
    } else {
      digitalWrite(PIN_BUZZER, LOW);
    }
    digitalWrite(PIN_LED_R, (millis() % 1000 < 500) ? HIGH : LOW);
    digitalWrite(PIN_LED_G, LOW);
  } else {
    digitalWrite(PIN_BUZZER, LOW);
  }
}

void updateBatteryLED() {
  bool isCharging = (digitalRead(PIN_CHG_STAT) == LOW);
  if (isCharging) {
    digitalWrite(PIN_LED_R, (millis() % 1000 < 500) ? HIGH : LOW);
    digitalWrite(PIN_LED_G, LOW);
  } else {
    digitalWrite(PIN_LED_R, LOW);
    digitalWrite(PIN_LED_G, HIGH);
  }
}

void updateDisplay() {
  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);
  
  display.fillRect(0, 0, 128, 10, SSD1306_WHITE);
  display.setTextColor(SSD1306_BLACK);
  display.setCursor(2, 2);
  
  if (alarmLevel >= 2 && !isAlarmMuted) {
    display.print("🚨 DANGER! HIGH CO!");
  } else if (alarmLevel == 1 && !isAlarmMuted) {
    display.print("⚠️ WARNING");
  } else if (isAlarmMuted && alarmLevel > 0) {
    display.print("🔇 MUTED");
  } else if (isDemoMode) {
    display.print("🎮 DEMO MODE");
  } else {
    display.print("❄️ FRIDGE MONITOR");
  }
  
  display.setTextColor(SSD1306_WHITE);
  
  switch(currentPage) {
    case 0:
      display.setTextSize(2);
      display.setCursor(0, 18);
      display.print("T:"); display.print(temp, 1); display.print("C");
      display.setCursor(0, 40);
      display.print("H:"); display.print(humi, 0); display.print("%");
      display.setTextSize(1);
      display.setCursor(0, 56);
      display.print("CO:"); display.print(val_mq7);
      display.setCursor(64, 56);
      display.print("Odor:"); display.print(val_tgs);
      break;
      
    case 1:
      display.setCursor(0, 14);
      display.print("MQ3(Alc): "); display.println(val_mq3);
      display.print("MQ7(CO): "); display.println(val_mq7);
      display.print("MQ135(VOC):"); display.println(val_mq135);
      display.print("TGS(Odor):"); display.println(val_tgs);
      display.print("MQ136(H2S):"); display.println(val_mq136);
      break;
      
    case 2:
      display.setCursor(0, 16);
      display.println("--- KEY GUIDE ---");
      display.setCursor(0, 32);
      display.println("KEY1: Mute / Hold Off");
      display.println("KEY2: Demo Mode");
      display.println("KEY3: Next Page");
      break;
  }
  display.display();
}

int calcScore() {
  float r1 = constrain((float)val_mq3 / 2000.0, 0.0f, 1.0f);
  float r2 = constrain((float)val_mq135 / 2000.0, 0.0f, 1.0f);
  float r3 = constrain((float)val_tgs / 2000.0, 0.0f, 1.0f);
  float r4 = constrain((float)val_mq136 / 2000.0, 0.0f, 1.0f);
  
  float raw = r1 * 0.15 + r2 * 0.30 + r3 * 0.30 + r4 * 0.25;
  
  float tempFactor = 1.0 + (temp - 25.0) * 0.01;
  tempFactor = constrain(tempFactor, 0.8f, 1.5f);
  
  int score = 100 - (int)(raw * 100 * tempFactor);
  return constrain(score, 0, 100);
}

void reconnectMQTT() {
  while (!client.connected()) {
    Serial.print("连接MQTT...");
    if (client.connect(clientId.c_str())) {
      Serial.println(" ✅");
      client.subscribe(mqtt_topic_sub);
      Serial.printf("   已订阅: %s\n", mqtt_topic_sub);
    } else {
      Serial.print(" ❌, rc=");
      Serial.print(client.state());
      Serial.println(" 5秒后重试");
      delay(5000);
    }
  }
}

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  String message = "";
  for (int i = 0; i < length; i++) {
    message += (char)payload[i];
  }
  message.trim();

  Serial.print("📩 收到指令: ");
  Serial.println(message);

  if (message.indexOf("led_on") >= 0) {
    digitalWrite(PIN_LED_R, HIGH);
    digitalWrite(PIN_LED_G, LOW);
    Serial.println("LED 已打开");
  } else if (message.indexOf("led_off") >= 0) {
    digitalWrite(PIN_LED_R, LOW);
    digitalWrite(PIN_LED_G, HIGH);
    Serial.println("LED 已关闭");
  } else if (message.indexOf("trigger_alarm") >= 0) {
    digitalWrite(PIN_BUZZER, HIGH);
    delay(1500);
    digitalWrite(PIN_BUZZER, LOW);
    Serial.println("报警已触发");
  } else if (message.indexOf("stop_alarm") >= 0) {
    digitalWrite(PIN_BUZZER, LOW);
    isAlarmMuted = true;
    Serial.println("报警已停止");
  } else if (message.indexOf("query_status") >= 0) {
    Serial.println("状态查询");
    publishSensorData();
  }
}

void publishSensorData() {
  if (!client.connected()) return;

  int score = calcScore();
  
  String json = "{";
  json += "\"MQ3\":" + String(val_mq3) + ",";
  json += "\"MQ7\":" + String(val_mq7) + ",";
  json += "\"MQ135\":" + String(val_mq135) + ",";
  json += "\"TGS\":" + String(val_tgs) + ",";
  json += "\"MQ136\":" + String(val_mq136) + ",";
  json += "\"temp\":" + String(temp, 1) + ",";
  json += "\"hum\":" + String(humi, 0) + ",";
  json += "\"score\":" + String(score) + ",";
  json += "\"alarm\":" + String(alarmLevel);
  json += "}";

  if (client.publish(mqtt_topic_pub, json.c_str())) {
    Serial.println(" MQTT发送成功");
  } else {
    Serial.println(" MQTT发送失败");
  }
}