<?php
// Local web server. Production never uses this file.
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$public = dirname(__DIR__) . '/public';
if (is_file(__DIR__ . '/state/offline')) { http_response_code(503); exit; }
header('X-Frame-Options: DENY'); header('X-Content-Type-Options: nosniff');
if ($path === '/shop-image.php') { header_remove('X-Frame-Options'); require $public . $path; return; }
if ($path === '/shop-api.php') { require $public . $path; return; }
if ($path === '/api.php') { require __DIR__ . '/api-stub.php'; return; }
$file = realpath($public . $path);
if ($path === '/' || preg_match('#^/(products|collections)/[a-z0-9-]+/?$#', $path)) $file = $public . '/index.html';
if (!$file || !str_starts_with($file, $public . '/') || !is_file($file) || str_ends_with($file, '.php')) { http_response_code(404); echo 'Not found'; return; }
$types = ['html' => 'text/html; charset=utf-8', 'js' => 'text/javascript; charset=utf-8', 'css' => 'text/css; charset=utf-8', 'svg' => 'image/svg+xml', 'json' => 'application/json', 'webp' => 'image/webp', 'jpg' => 'image/jpeg', 'png' => 'image/png'];
header('Content-Type: ' . ($types[pathinfo($file, PATHINFO_EXTENSION)] ?? 'application/octet-stream'));
header('Cache-Control: ' . (isset($_GET['v']) ? 'public, max-age=31536000' : 'no-cache'));
$body = file_get_contents($file);
if (str_contains($_SERVER['HTTP_ACCEPT_ENCODING'] ?? '', 'gzip')) { header('Content-Encoding: gzip'); $body = gzencode($body); }
echo $body;
