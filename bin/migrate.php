<?php
declare(strict_types=1);
// Creates the store tables. Usage: php bin/migrate.php up | down --yes
if (PHP_SAPI !== 'cli') exit(1);
$shop = require dirname(__DIR__) . '/tienda-privada/boot.php';
$direction = $argv[1] ?? '';
if (!in_array($direction, ['up', 'down'], true) || ($direction === 'down' && ($argv[2] ?? '') !== '--yes')) exit("Usage: php bin/migrate.php up | down --yes\n");
$files = glob(dirname(__DIR__) . "/migrations/*.$direction.sql");
if ($direction === 'down') rsort($files);
$done = $shop->db->query("SHOW TABLES LIKE 'd3\\_migrations'")->fetch() ? $shop->db->query('SELECT id FROM d3_migrations')->fetchAll(PDO::FETCH_COLUMN) : [];
foreach ($files as $file) {
    $id = basename($file, ".$direction.sql");
    if (($direction === 'up') === in_array($id, $done, true)) { echo "$id: nothing to do\n"; continue; }
    $sql = preg_replace('/^--.*$/m', '', file_get_contents($file));
    foreach (array_filter(array_map('trim', preg_split('/;\s*$/m', $sql))) as $statement) $shop->db->exec($statement);
    if ($direction === 'up') $shop->run('INSERT INTO d3_migrations VALUES (?, UTC_TIMESTAMP())', [$id]);
    echo "$id: $direction\n";
}
