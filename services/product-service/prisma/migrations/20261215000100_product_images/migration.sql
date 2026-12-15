CREATE TABLE "product_images" (
    "product_id" UUID NOT NULL,
    "bytes" BYTEA NOT NULL,
    CONSTRAINT "product_images_pkey" PRIMARY KEY ("product_id"),
    CONSTRAINT "product_images_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
