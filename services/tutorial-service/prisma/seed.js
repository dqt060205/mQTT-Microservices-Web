const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  await prisma.tutorial.upsert({
    where: { slug: 'getting-started-with-esp32' },
    update: {},
    create: {
      title: 'Getting Started with ESP32',
      slug: 'getting-started-with-esp32',
      excerpt: 'A practical introduction to setting up an ESP32 development board.',
      content: 'Learn how to prepare your ESP32 development environment, connect the board, and upload your first program. Install the Arduino IDE, select the correct board and port, then run a simple LED blink example to verify your setup.',
      category: 'Development Boards',
      difficulty: 'Beginner',
      readTime: 8,
      isPublished: true,
      videoUrl: 'https://www.youtube.com/watch?v=Yh9PsNiD99c',
      imageUrl: 'https://i.ytimg.com/vi/Yh9PsNiD99c/hqdefault.jpg',
      authorName: 'Technifyi',
      materials: [
        { name: 'ESP32 DevKit V1', quantity: 1, sku: 'MQTT-ESP32-DEVKIT-V1' },
        { name: 'Cáp micro-USB truyền dữ liệu và cấp nguồn', quantity: 1, sku: 'MQTT-CABLE-MICROUSB-1M' },
        { name: 'Breadboard', quantity: 1, sku: 'MQTT-BREADBOARD-830' },
        { name: 'Dây jumper', quantity: 2, sku: 'MQTT-JUMPER-3X40' },
        { name: 'LED và điện trở 220 Ω', quantity: 1, sku: 'MQTT-LED-RESISTOR-KIT' },
        { name: 'Máy tính có Arduino IDE', quantity: 1 },
      ],
    },
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
