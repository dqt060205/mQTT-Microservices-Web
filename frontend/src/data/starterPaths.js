// "Bắt đầu nhanh" suggestions shown on the home page. Edit freely: `q` is a product search keyword,
// `learn` is the tutorial category (see catalog/tutorial-topics.json).
export const STARTER_PATHS = [
  {
    id: 'esp32', emoji: '📶', title: 'Bắt đầu với ESP32',
    blurb: 'Board WiFi + Bluetooth rẻ và mạnh, lựa chọn số 1 để làm IoT.',
    learn: 'ESP32',
    buy: [{ label: 'ESP32 DevKit V1', q: 'ESP32 DevKit' }, { label: 'Breadboard 830 lỗ', q: 'Breadboard' }, { label: 'Bộ dây jumper', q: 'jumper' }, { label: 'Cáp micro-USB', q: 'micro-USB' }],
  },
  {
    id: 'arduino', emoji: '🔧', title: 'Bắt đầu với Arduino',
    blurb: 'Học điện tử và lập trình vi điều khiển từ những bài LED, nút nhấn đầu tiên.',
    learn: 'Arduino',
    buy: [{ label: 'Arduino Uno R3', q: 'Uno R3' }, { label: 'Breadboard 830 lỗ', q: 'Breadboard' }, { label: 'Bộ LED + điện trở', q: 'LED' }, { label: 'Bộ dây jumper', q: 'jumper' }],
  },
  {
    id: 'sensors', emoji: '🌡️', title: 'Đo môi trường',
    blurb: 'Nhiệt độ, độ ẩm, áp suất, ánh sáng, độ ẩm đất và hiển thị số liệu.',
    learn: 'Cảm biến',
    buy: [{ label: 'DHT22', q: 'DHT22' }, { label: 'BME280', q: 'BME280' }, { label: 'Độ ẩm đất', q: 'độ ẩm đất' }, { label: 'OLED 0.96"', q: 'OLED' }],
  },
  {
    id: 'control', emoji: '⚙️', title: 'Điều khiển thiết bị',
    blurb: 'Bật tắt tải, quay servo, chạy động cơ và bơm nước từ vi điều khiển.',
    learn: 'Điều khiển',
    buy: [{ label: 'Relay 1 kênh', q: 'Relay 1 kênh' }, { label: 'Servo SG90', q: 'SG90' }, { label: 'L298N', q: 'L298N' }, { label: 'Bơm mini', q: 'Bơm' }],
  },
  {
    id: 'wireless', emoji: '📡', title: 'Kết nối không dây',
    blurb: 'LoRa, RFID, Bluetooth, NRF24 và MQTT cho hệ thống nhiều thiết bị.',
    learn: 'Không dây',
    buy: [{ label: 'LoRa SX1278', q: 'LoRa' }, { label: 'RFID RC522', q: 'RC522' }, { label: 'NRF24L01', q: 'NRF24' }, { label: 'HC-05', q: 'HC-05' }],
  },
];
