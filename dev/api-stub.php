<?php
// Stands in for the current production API: a saved copy of its public data. It never contacts production.
$fixtures = __DIR__ . '/fixtures';
$action = $_GET['action'] ?? '';
$json = function ($text, $status = 200) { http_response_code($status); header('Content-Type: application/json'); echo $text; };
if ($action === 'catalog' || $action === 'home') return $json(file_get_contents("$fixtures/$action.json"));
if ($action === 'session') return $json('{"csrf":"local","admin":false}');
if ($action === 'reviews') return $json('{"reviews":[]}');
if ($action === 'event') return $json('{}');
if ($action === 'request' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    file_put_contents(__DIR__ . '/state/requests.log', json_encode($_POST) . "\n", FILE_APPEND);
    return $json(json_encode(['id' => bin2hex(random_bytes(16))]));
}
if (in_array($action, ['catalog-image', 'slide-image'], true)) {
    $file = "$fixtures/img/" . preg_replace('/[^a-z0-9-]/', '', $action . '-' . ($_GET['id'] ?? '') . '-' . ($_GET['w'] ?? ''));
    // Production sends the original for every width, so any saved copy is the same picture.
    if (!is_file($file)) $file = glob(preg_replace('/-\d*$/', '-*', $file))[0] ?? '';
    if (is_file($file)) { header('Content-Type: ' . mime_content_type($file)); header('Cache-Control: public, max-age=31536000'); readfile($file); return; }
    return $json('{"error":"missing"}', 404);
}
$json('{"error":"unavailable"}', 503);
