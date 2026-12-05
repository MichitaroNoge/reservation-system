ALTER TABLE "menu" ADD COLUMN "category" varchar(32) DEFAULT 'uncategorized' NOT NULL;--> statement-breakpoint
ALTER TABLE "menu" ADD CONSTRAINT "menu_category_check" CHECK ("menu"."category" in ('course', 'okonomiyaki', 'option', 'a_la_carte', 'soft_drink', 'alcohol', 'bento', 'uncategorized'));
--> statement-breakpoint
-- Classify the existing restaurant catalog without changing IDs, prices or reservation details.
UPDATE "menu" SET "category" = CASE
  WHEN "name" IN ('かき焼きセット！', 'コーネセット！', '贅沢セット！', '宴会プラン') THEN 'course'
  WHEN "name" IN ('スペシャル焼', '共和国焼', 'ひろしま村焼', 'デラックス焼', '肉玉そば') THEN 'okonomiyaki'
  WHEN "name" = 'そばw' THEN 'option'
  WHEN "name" IN ('コーラ', 'オレンジ', '烏龍茶', 'カルピス') THEN 'soft_drink'
  WHEN "name" IN ('生ビール', 'ハイボール', 'サワー', '日本酒') THEN 'alcohol'
  WHEN "name" = '宅配弁当' THEN 'bento'
  ELSE 'uncategorized'
END
WHERE "category" = 'uncategorized' AND "name" IN (
  'かき焼きセット！', 'コーネセット！', '贅沢セット！', '宴会プラン',
  'スペシャル焼', '共和国焼', 'ひろしま村焼', 'デラックス焼', '肉玉そば', 'そばw',
  'コーラ', 'オレンジ', '烏龍茶', 'カルピス', '生ビール', 'ハイボール', 'サワー', '日本酒', '宅配弁当'
);
