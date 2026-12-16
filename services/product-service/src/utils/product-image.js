const jpeg = require('jpeg-js');
const { z } = require('zod');
const { AppError } = require('../lib/errors');

const MAX_INPUT_BYTES = 96 * 1024;
const MAX_STORED_BYTES = 128 * 1024;
const MAX_EDGE = 800;

const imageJpegSchema = z.string().max(MAX_INPUT_BYTES / 3 * 4)
  .regex(/^[A-Za-z0-9+/]+={0,2}$/)
  .optional();

function normalizeImage(value) {
  const source = Buffer.from(value, 'base64');
  if (source.length > MAX_INPUT_BYTES || source[0] !== 0xff || source[1] !== 0xd8 ||
      source.at(-2) !== 0xff || source.at(-1) !== 0xd9) {
    throw new AppError(400, 'Ảnh tải lên phải là JPEG hợp lệ.');
  }
  let data;
  try {
    const image = jpeg.decode(source, { maxResolutionInMP: 0.64, maxMemoryUsageInMB: 12, tolerantDecoding: false });
    if (image.width < 1 || image.height < 1 || image.width > MAX_EDGE || image.height > MAX_EDGE) {
      throw new Error('Invalid image dimensions');
    }
    data = jpeg.encode(image, 72).data;
  } catch {
    throw new AppError(400, 'Không đọc được ảnh JPEG hoặc ảnh vượt quá 800 × 800 pixel.');
  }
  if (data.length > MAX_STORED_BYTES) throw new AppError(400, 'Ảnh sau khi xử lý còn quá lớn.');
  return data;
}

const imagePath = (id) => `/api/products/${id}/image`;

module.exports = { imageJpegSchema, normalizeImage, imagePath };
