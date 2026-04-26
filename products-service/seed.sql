-- Категории
INSERT INTO categories (name, slug) VALUES
  ('LED стандартные',   'led-standard'),
  ('LED миньон',        'led-minion'),
  ('LED спот',          'led-spot'),
  ('LED трубчатые',     'led-tube'),
  ('LED декоративные',  'led-decorative'),
  ('LED панели',        'led-panels'),
  ('Накаливания',       'incandescent'),
  ('Галогенные',        'halogen'),
  ('Люминесцентные',    'fluorescent'),
  ('Специальные',       'special')
ON CONFLICT (slug) DO NOTHING;

-- Товары
INSERT INTO products (category_id, name, slug, price, stock) VALUES
  ((SELECT id FROM categories WHERE slug='led-standard'),   'Лампа LED E27 10Вт 4000K',         'led-e27-10w-4000k',    120.00, 500),
  ((SELECT id FROM categories WHERE slug='led-standard'),   'Лампа LED E27 15Вт 3000K',         'led-e27-15w-3000k',    150.00, 300),
  ((SELECT id FROM categories WHERE slug='led-minion'),     'Лампа LED E14 7Вт 2700K',          'led-e14-7w-2700k',     110.00, 400),
  ((SELECT id FROM categories WHERE slug='led-minion'),     'Лампа LED E14 9Вт 4000K',          'led-e14-9w-4000k',     130.00, 250),
  ((SELECT id FROM categories WHERE slug='led-spot'),       'Лампа LED GU10 7Вт 3000K',         'led-gu10-7w-3000k',    180.00, 200),
  ((SELECT id FROM categories WHERE slug='led-spot'),       'Лампа LED GU10 10Вт 4000K',        'led-gu10-10w-4000k',   210.00, 150),
  ((SELECT id FROM categories WHERE slug='led-tube'),       'Лампа LED T8 18Вт 60см',           'led-t8-18w-60cm',      350.00, 100),
  ((SELECT id FROM categories WHERE slug='led-tube'),       'Лампа LED T8 36Вт 120см',          'led-t8-36w-120cm',     520.00,  80),
  ((SELECT id FROM categories WHERE slug='led-decorative'), 'Лампа LED свеча E14 6Вт',          'led-candle-e14-6w',    140.00, 350),
  ((SELECT id FROM categories WHERE slug='led-decorative'), 'Лампа LED шар G45 E27 8Вт',        'led-ball-g45-e27-8w',  160.00, 300),
  ((SELECT id FROM categories WHERE slug='led-panels'),     'Лампа LED панель 12Вт 4000K',      'led-panel-12w-4000k',  420.00,  60),
  ((SELECT id FROM categories WHERE slug='led-panels'),     'Лампа LED панель 24Вт 6500K',      'led-panel-24w-6500k',  680.00,  40),
  ((SELECT id FROM categories WHERE slug='incandescent'),   'Лампа накаливания E27 60Вт',       'incandescent-e27-60w',  35.00, 500),
  ((SELECT id FROM categories WHERE slug='incandescent'),   'Лампа накаливания E27 100Вт',      'incandescent-e27-100w', 45.00, 400),
  ((SELECT id FROM categories WHERE slug='halogen'),        'Лампа галогенная G4 20Вт',         'halogen-g4-20w',        90.00, 200),
  ((SELECT id FROM categories WHERE slug='halogen'),        'Лампа галогенная G9 40Вт',         'halogen-g9-40w',       120.00, 180),
  ((SELECT id FROM categories WHERE slug='fluorescent'),    'Лампа люминесцентная T5 14Вт',     'fluorescent-t5-14w',   280.00,  90),
  ((SELECT id FROM categories WHERE slug='fluorescent'),    'Лампа люминесцентная T5 28Вт',     'fluorescent-t5-28w',   380.00,  70),
  ((SELECT id FROM categories WHERE slug='special'),        'Лампа ультрафиолетовая E27 9Вт',   'uv-e27-9w',            450.00,  30),
  ((SELECT id FROM categories WHERE slug='special'),        'Лампа инфракрасная E27 150Вт',     'ir-e27-150w',          390.00,  50)
ON CONFLICT (slug) DO NOTHING;

-- Характеристики для первых двух товаров (образец)
INSERT INTO product_attributes (product_id, attr_key, attr_value)
SELECT p.id, a.key, a.value
FROM products p
CROSS JOIN (VALUES
  ('Мощность',             '10 Вт'),
  ('Цоколь',               'E27'),
  ('Цветовая температура', '4000K'),
  ('Световой поток',       '900 лм'),
  ('Срок службы',          '25 000 ч'),
  ('Напряжение',           '220 В')
) AS a(key, value)
WHERE p.slug = 'led-e27-10w-4000k'
ON CONFLICT DO NOTHING;

INSERT INTO product_attributes (product_id, attr_key, attr_value)
SELECT p.id, a.key, a.value
FROM products p
CROSS JOIN (VALUES
  ('Мощность',             '15 Вт'),
  ('Цоколь',               'E27'),
  ('Цветовая температура', '3000K'),
  ('Световой поток',       '1350 лм'),
  ('Срок службы',          '25 000 ч'),
  ('Напряжение',           '220 В')
) AS a(key, value)
WHERE p.slug = 'led-e27-15w-3000k'
ON CONFLICT DO NOTHING;
