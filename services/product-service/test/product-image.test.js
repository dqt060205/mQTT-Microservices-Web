const assert = require('node:assert/strict');
const { test } = require('node:test');
const jpeg = require('jpeg-js');
const { normalizeImage } = require('../src/utils/product-image');

function encode(width, height) {
  return jpeg.encode({ width, height, data: Buffer.alloc(width * height * 4, 100) }, 75).data;
}

test('product upload stores a bounded, decodable JPEG', () => {
  const photo = jpeg.decode(normalizeImage(encode(16, 8).toString('base64')));
  assert.equal(photo.width, 16);
  assert.equal(photo.height, 8);
});

test('product upload rejects invalid file content and oversized dimensions', () => {
  for (const bytes of [Buffer.from('<svg>'), Buffer.from([255, 216, 255, 217]), encode(801, 2)]) {
    assert.throws(() => normalizeImage(bytes.toString('base64')), { status: 400 });
  }
});
