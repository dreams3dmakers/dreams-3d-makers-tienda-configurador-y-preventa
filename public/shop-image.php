<?php
declare(strict_types=1);
// Serves the store photos in the size the page needs. The original stays untouched in api.php.
$kind = $_GET['kind'] ?? ''; $id = $_GET['id'] ?? ''; $v = $_GET['v'] ?? ''; $w = (int) ($_GET['w'] ?? 0);
if (!in_array($kind, ['catalog', 'slide'], true) || !is_string($id) || !preg_match('/^[0-9a-f]{32}$/', $id) || !is_string($v) || !preg_match('/^([0-9a-f]{32})?$/', $v) || !in_array($w, [160, 480, 960, 1600], true)) { http_response_code(400); exit; }
$source = "/api.php?action=$kind-image&id=$id" . ($v ? "&v=$v" : '') . "&w=$w";
$private = getenv('D3_PRIVATE') ?: dirname(__DIR__) . '/tienda-privada';
$folder = $private . '/cache'; $file = "$folder/$kind-$id-" . ($v ?: '0') . "-$w.webp";
$original = function () use ($source): never { header('Cache-Control: public, max-age=300'); header('Location: ' . $source, true, 302); exit; };
if (!is_file($file)) {
    $config = require getenv('D3_CONFIG') ?: $private . '/config.php';
    $c = curl_init($config['site'] . $source);
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_FAILONERROR => true, CURLOPT_MAXFILESIZE => 6000000]);
    $raw = curl_exec($c);
    $size = is_string($raw) ? @getimagesizefromstring($raw) : false;
    // Animated GIFs and very large pictures keep their original file.
    if (!$size || !in_array($size[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true) || $size[0] * $size[1] > 24000000) $original();
    $image = imagecreatefromstring($raw);
    if (!$image) $original();
    if (!imageistruecolor($image)) imagepalettetotruecolor($image);
    if ($size[2] === IMAGETYPE_JPEG && function_exists('exif_read_data')) {
        $turn = [3 => 180, 6 => -90, 8 => 90][@exif_read_data('data://image/jpeg;base64,' . base64_encode($raw))['Orientation'] ?? 0] ?? 0;
        if ($turn) $image = imagerotate($image, $turn, 0);
    }
    if (imagesx($image) > $w) $image = imagescale($image, $w, -1, IMG_BICUBIC);
    imagealphablending($image, false); imagesavealpha($image, true);
    if (!is_dir($folder)) @mkdir($folder, 0755, true);
    $temporary = "$file." . bin2hex(random_bytes(4));
    if (!@imagewebp($image, $temporary, 80) || !@rename($temporary, $file)) { @unlink($temporary); $original(); }
}
header('Content-Type: image/webp');
header('Content-Length: ' . filesize($file));
header('X-Content-Type-Options: nosniff');
header('Cache-Control: public, max-age=' . ($v || $kind === 'slide' ? '31536000, immutable' : '3600'));
readfile($file);
