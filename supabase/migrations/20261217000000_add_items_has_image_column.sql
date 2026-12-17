-- Generated boolean column so GET /api/items can check image presence without transferring MBs of base64 data
ALTER TABLE public.items
ADD COLUMN IF NOT EXISTS has_image boolean
GENERATED ALWAYS AS (image_url IS NOT NULL AND image_url <> '') STORED;
