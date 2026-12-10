
const Database = require('better-sqlite3');

const db = new Database('data/vegabank.db');

const files = [
  'gift_backpack.webp',
  'gift_birthday_cake.webp',
  'gift_bouquet.webp',
  'gift_candy_cane.webp',
  'gift_champagne_bottle.webp',
  'gift_cherry_cake.webp',
  'gift_chocolate_ice_cream.webp',
  'gift_christmas_stocking.webp',
  'gift_diamond_ring.webp',
  'gift_durovs_cap.webp',
  'gift_eid_crescent.webp',
  'gift_flamingo_float.webp',
  'gift_gem.webp',
  'gift_genie_lamp.webp',
  'gift_gift_box.webp',
  'gift_gold_trophy.webp',
  'gift_happy_birthday.webp',
  'gift_heart.webp',
  'gift_heart_locket.webp',
  'gift_heroic_helmet.webp',
  'gift_hockey_mask.webp',
  'gift_ice_cream_cup.webp',
  'gift_ice_trophy.webp',
  'gift_instant_ramen.webp',
  'gift_lantern.webp',
  'gift_liberty_figure.webp',
  'gift_light_sword.webp',
  'gift_lollipop.webp',
  'gift_lucky_clover.webp',
  'gift_march_8_bouquet.webp',
  'gift_mighty_arm.webp',
  'gift_mini_oscar.webp',
  'gift_packed_cat.webp',
  'gift_plush_pepe.webp',
  'gift_poison_bottle.webp',
  'gift_poo.webp',
  'gift_precious_peach.webp',
  'gift_rocket.webp',
  'gift_rose.webp',
  'gift_snoop_dogg.webp',
  'gift_snowman_2025.webp',
  'gift_socks.webp',
  'gift_sunglasses.webp',
  'gift_teddy_bear.webp',
  'gift_trophy.webp',
  'gift_victory_torch.webp',
  'gift_winter_gift_box.webp',
  'gift_winter_snake.webp'
];

const insert = db.prepare(`
  INSERT INTO gifts
  (name, description, price, image, status, stock, active)
  SELECT ?, ?, 0, ?, 'Предзаказ', 0, 1
  WHERE NOT EXISTS (
    SELECT 1 FROM gifts WHERE image = ?
  )
`);

const addAll = db.transaction(() => {
  let added = 0;

  for (const file of files) {
    const name = file
      .replace('gift_', '')
      .replace('.webp', '')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase());

    const image = '/gifts/' + file;

    added += insert.run(
      name,
      'Коллекционный подарок Telegram',
      image,
      image
    ).changes;
  }

  return added;
});

const added = addAll();

console.log('Добавлено подарков:', added);
console.log('Всего активных подарков:',
  db.prepare('SELECT COUNT(*) AS count FROM gifts WHERE active = 1')
    .get().count
);

db.close();
