const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_JPEG_LENGTH = 96 * 1024 / 3 * 4;

export async function prepareProductPhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > MAX_FILE_BYTES) {
    throw new Error('Chọn ảnh JPG, PNG hoặc WebP tối đa 8 MB.');
  }

  const image = await createImageBitmap(file).catch(() => {
    throw new Error('Không đọc được ảnh. Vui lòng chọn tệp khác.');
  });
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    for (const edge of [800, 600, 400, 240]) {
      const scale = Math.min(1, edge / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL('image/jpeg', 0.8);
      const data = url.slice(url.indexOf(',') + 1);
      if (data && data.length <= MAX_JPEG_LENGTH) return data;
    }
    throw new Error('Ảnh sau khi nén còn quá lớn. Vui lòng chọn ảnh khác.');
  } finally {
    image.close();
  }
}
