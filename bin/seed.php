<?php
declare(strict_types=1);
// Loads the initial catalog, colors and stock. Rows that exist are never changed, so prices edited in the panel stay.
if (PHP_SAPI !== 'cli') exit(1);
$shop = require dirname(__DIR__) . '/tienda-privada/boot.php';
$seed = json_decode(file_get_contents(dirname(__DIR__) . '/tienda-privada/data/catalogo.json'), true, 64, JSON_THROW_ON_ERROR);
$j = fn($v) => json_encode($v, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
$shop->atomic(function () use ($shop, $seed, $j) {
    foreach ($seed['settings'] as $k => $v) $shop->run('INSERT IGNORE INTO d3_settings VALUES (?,?)', [$k, $j($v)]);
    foreach ($seed['colors'] as $i => $c) $shop->run('INSERT IGNORE INTO d3_colors (id,en,es,hex,sort) VALUES (?,?,?,?,?)', [$c['id'], $c['en'], $c['es'], $c['hex'], $i]);
    foreach ($seed['materials'] as $m) $shop->run('INSERT IGNORE INTO d3_materials VALUES (?,?,?,?)', $m);
    foreach ($seed['products'] as $p) {
        $new = $shop->run('INSERT IGNORE INTO d3_products (slug,status,status_reason,mode,price_cents,stock,weight_g,len_mm,wid_mm,hei_mm,production_days,spec,data) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [$p['slug'], $p['status'], $p['reason'], $p['mode'], $p['price'], $p['stock'], $p['g'], ...$p['mm'], $p['days'], $j($p['spec']), $j($p['data'])])->rowCount();
        if ($new) foreach ($p['materials'] as $sku => $qty) $shop->run('INSERT INTO d3_product_materials VALUES (?,?,?)', [$p['slug'], $sku, $qty]);
    }
});
echo count($seed['products']) . " products checked\n";
