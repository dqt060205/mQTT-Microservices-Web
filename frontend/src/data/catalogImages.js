// Thứ tự SKU là thứ tự các ô trên từng ảnh minh họa (từ trái qua phải, từ trên xuống).
// Tên gốc dùng cho snapshot đơn hàng hoặc dòng giỏ cũ chỉ lưu tên.
const sheets = [
  { name: 'boards', columns: 4, ratio: 1.000, products: [
    ["MQTT-ESP32-DEVKIT-V1", "ESP32 DevKit V1 (ESP-WROOM-32, 38 chân)"],
    ["MQTT-ESP32-S3-DEVKITC1", "ESP32-S3 DevKitC-1 (WiFi + BLE 5)"],
    ["MQTT-ESP32-C3-SUPERMINI", "ESP32-C3 SuperMini"],
    ["MQTT-ESP32-CAM", "ESP32-CAM (camera OV2640)"],
    ["MQTT-ESP8266-NODEMCU", "NodeMCU ESP8266 (CH340)"],
    ["MQTT-UNO-R3", "Arduino Uno R3 (bản tương thích, CH340) + cáp USB"],
    ["MQTT-NANO-V3", "Arduino Nano V3 (ATmega328P, CH340)"],
    ["MQTT-UNO-R4-WIFI", "Arduino Uno R4 WiFi (chính hãng)"],
    ["MQTT-PICO-W", "Raspberry Pi Pico W"],
    ["MQTT-NUCLEO-F446RE", "STM32 Nucleo-64 F446RE"],
    ["MQTT-BLUEPILL-F103", "STM32F103C8T6 Blue Pill"],
    ["MQTT-DHT22", "Cảm biến nhiệt độ độ ẩm DHT22 (AM2302)"],
  ] },
  { name: 'sensors', columns: 3, ratio: 1.030, products: [
    ["MQTT-DHT11", "Cảm biến nhiệt độ độ ẩm DHT11"],
    ["MQTT-BME280", "Module BME280 (áp suất, nhiệt độ, độ ẩm) I2C/SPI"],
    ["MQTT-DS18B20", "Cảm biến nhiệt độ DS18B20 chống nước"],
    ["MQTT-HC-SR501", "Cảm biến chuyển động PIR HC-SR501"],
    ["MQTT-MQ-135", "Cảm biến chất lượng không khí MQ-135"],
    ["MQTT-HC-SR04", "Cảm biến siêu âm HC-SR04"],
    ["MQTT-BH1750", "Cảm biến ánh sáng BH1750 (I2C)"],
    ["MQTT-SOIL-CAP-V12", "Cảm biến độ ẩm đất điện dung v1.2"],
    ["MQTT-MPU6050", "Module gia tốc + con quay MPU6050"],
  ] },
  { name: 'modules', columns: 3, ratio: 1.500, products: [
    ["MQTT-LORA-SX1278-433", "Module LoRa SX1278 Ra-02 433 MHz"],
    ["MQTT-MFRC522", "Module RFID RC522 13.56 MHz (kèm thẻ + móc khóa)"],
    ["MQTT-NRF24L01", "Module NRF24L01+ 2.4 GHz"],
    ["MQTT-HC-05", "Module Bluetooth HC-05"],
    ["MQTT-RELAY-1CH-5V", "Module relay 1 kênh 5V (cách ly quang)"],
    ["MQTT-RELAY-4CH-5V", "Module relay 4 kênh 5V (cách ly quang)"],
    ["MQTT-SERVO-SG90", "Động cơ servo SG90 (9g)"],
    ["MQTT-L298N", "Mạch điều khiển động cơ L298N"],
    ["MQTT-PUMP-MINI-3-6V", "Bơm nước mini 3-6V"],
  ] },
  { name: 'accessories', columns: 3, ratio: 1.500, products: [
    ["MQTT-BUZZER-5V-ACTIVE", "Còi buzzer 5V (active)"],
    ["MQTT-OLED-SSD1306-096", "Màn hình OLED 0.96\" SSD1306 (I2C)"],
    ["MQTT-LCD1602-I2C", "LCD 1602 kèm module I2C"],
    ["MQTT-TM1637-4DIGIT", "LED 7 đoạn 4 số TM1637"],
    ["MQTT-TFT-ILI9341-28", "Màn hình TFT 2.8\" ILI9341 SPI (cảm ứng)"],
    ["MQTT-BREADBOARD-830", "Breadboard 830 lỗ"],
    ["MQTT-JUMPER-3X40", "Bộ dây jumper 3x40 (đực-đực, đực-cái, cái-cái)"],
    ["MQTT-LED-RESISTOR-KIT", "Bộ LED 5mm và điện trở 1/4W"],
    ["MQTT-CABLE-MICROUSB-1M", "Cáp micro-USB truyền dữ liệu 1 m"],
  ] },
  { name: 'passives', columns: 4, ratio: 1.000, products: [
    ["MQTT-RES-220R-025W", "Điện trở 220 Ω 1/4 W"],
    ["MQTT-RES-1K-025W", "Điện trở 1 kΩ 1/4 W"],
    ["MQTT-RES-10K-025W", "Điện trở 10 kΩ 1/4 W"],
    ["MQTT-IND-10UH", "Cuộn cảm 10 µH"],
    ["MQTT-IND-100UH", "Cuộn cảm 100 µH"],
    ["MQTT-IND-1MH", "Cuộn cảm 1 mH"],
    ["MQTT-CAP-100NF", "Tụ gốm 100 nF"],
    ["MQTT-CAP-10UF-25V", "Tụ hóa 10 µF 25 V"],
    ["MQTT-CAP-100UF-25V", "Tụ hóa 100 µF 25 V"],
    ["MQTT-BUTTON-TACT-6MM", "Nút nhấn tact 6×6 mm"],
    ["MQTT-POT-10K", "Biến trở tinh chỉnh 10 kΩ"],
    ["MQTT-MB102-POWER", "Mô-đun nguồn breadboard MB102"],
  ] },
];

const bySku = new Map();
const byName = new Map();
for (const { name, columns, ratio, products } of sheets) {
  products.forEach(([sku, productName], index) => {
    const art = {
      backgroundImage: `url("/images/catalog/${name}.png")`,
      backgroundSize: `${columns * 100}% 300%`,
      backgroundPosition: `${(index % columns) * 100 / (columns - 1)}% ${Math.floor(index / columns) * 50}%`,
      aspectRatio: ratio,
    };
    bySku.set(sku, art);
    byName.set(productName, art);
  });
}

export function catalogPhoto(product) {
  return bySku.get(product.sku) ?? byName.get(product.name);
}
