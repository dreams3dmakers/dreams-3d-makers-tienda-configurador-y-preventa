<?php
declare(strict_types=1);
// Store API. The code and the keys live outside the public folder.
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
$answer = function (array $data, int $status = 200): never { http_response_code($status); echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR); exit; };
try {
    $shop = require (getenv('D3_PRIVATE') ?: dirname(__DIR__) . '/tienda-privada') . '/boot.php';
    $action = is_string($_GET['a'] ?? null) ? $_GET['a'] : '';
    $post = $_SERVER['REQUEST_METHOD'] === 'POST';
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    if ($action === 'webhook' && $post) $answer(['result' => $shop->webhook(file_get_contents('php://input'), $_SERVER['HTTP_STRIPE_SIGNATURE'] ?? '')]);
    if ($action === 'catalog') $answer($shop->catalog());

    session_name('d3shop');
    session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'secure' => str_starts_with($shop->config['site'], 'https'), 'path' => '/']);
    session_start(['use_strict_mode' => true]);
    $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
    if ($action === 'session') $answer(['csrf' => $_SESSION['csrf'], 'admin' => isset($_SESSION['admin'])]);
    if (!$post) throw new Fail('missing', 404);
    if (!hash_equals($_SESSION['csrf'], $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) throw new Fail('session', 403);
    $raw = file_get_contents('php://input', false, null, 0, 65537);
    $in = strlen($raw) <= 65536 ? json_decode($raw, true) : null;
    if (!is_array($in)) throw new Fail('invalid');

    if ($action === 'event') {
        session_write_close();
        $shop->limit('event', $ip, 300, 600);
        if (!in_array($in['event'] ?? '', ['product', 'cart_add', 'checkout', 'coupon_error', 'payment_back'], true)) throw new Fail('invalid');
        $detail = in_array($in['event'], ['product', 'cart_add'], true) ? (string) ($in['detail'] ?? '') : '';
        if ($detail !== '' && !$shop->row('SELECT 1 FROM d3_products WHERE slug = ?', [$detail])) throw new Fail('invalid');
        $shop->count($in['event'], $detail);
        $answer(['ok' => true]);
    }
    if ($action === 'price') {
        session_write_close();
        $shop->limit('price', $ip, 300, 600);
        $coupon = is_string($in['coupon'] ?? '') ? $in['coupon'] ?? '' : '';
        if ($coupon !== '') $shop->limit('coupon', $ip, 60, 600);
        $delivery = ($in['delivery'] ?? '') === 'shipping' ? 'shipping' : 'pickup';
        $answer($shop->price($shop->readItems($in['items'] ?? null), $coupon, $delivery, $delivery === 'shipping' && ($in['state'] ?? '') !== '' ? $shop->state((string) $in['state']) : ''));
    }
    if ($action === 'checkout') {
        $shop->limit('checkout', $ip, 40, 600);
        $result = $shop->checkout($in, $_SESSION['pending'] ?? null);
        $_SESSION['pending'] = $result['order'];
        unset($result['order']);
        $answer($result);
    }
    if ($action === 'order') {
        session_write_close();
        $shop->limit('order', $ip, 300, 600);
        $order = $shop->orderByToken((string) ($in['token'] ?? ''));
        $shop->sync($order);
        $answer($shop->view($shop->orderByToken($in['token'])));
    }
    if ($action === 'login') {
        $email = strtolower(trim((string) ($in['email'] ?? '')));
        $shop->limit('login', $ip, 10, 900);
        $shop->limit('login', $email, 10, 900);
        $admin = $shop->row('SELECT * FROM d3_admins WHERE email = ?', [$email]);
        // The same work with or without an account, so the time says nothing.
        $valid = password_verify((string) ($in['password'] ?? ''), $admin['pass'] ?? '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG');
        if (!$admin || !$valid) throw new Fail('credentials', 401);
        session_regenerate_id(true);
        $_SESSION = ['csrf' => bin2hex(random_bytes(32)), 'admin' => $admin['email'], 'since' => time()];
        $answer(['csrf' => $_SESSION['csrf'], 'admin' => true]);
    }
    if ($action === 'logout') { $_SESSION = []; session_destroy(); $answer(['ok' => true]); }

    if (!str_starts_with($action, 'admin-')) throw new Fail('missing', 404);
    if (!isset($_SESSION['admin']) || time() - $_SESSION['since'] > 12 * 3600) { unset($_SESSION['admin']); throw new Fail('auth', 401); }
    $who = $_SESSION['admin'];
    session_write_close();
    $admin = new Admin($shop, $who);
    $answer(match ($action) {
        'admin-orders' => ['orders' => $admin->orders((string) ($in['filter'] ?? ''))],
        'admin-move' => [$admin->move($in), 'ok' => true],
        'admin-reviewed' => [$admin->reviewed($in), 'ok' => true],
        'admin-inventory' => $admin->inventory(),
        'admin-material' => [$admin->material($in), 'ok' => true],
        'admin-color' => [$admin->color($in), 'ok' => true],
        'admin-product' => [$admin->product($in), 'ok' => true],
        'admin-coupons' => ['coupons' => $admin->coupons()],
        'admin-coupon' => [$admin->coupon($in), 'ok' => true],
        'admin-settings' => $admin->settings(),
        'admin-save' => [$admin->save($in), 'ok' => true],
        'admin-analytics' => $admin->analytics((int) ($in['days'] ?? 30)),
        default => throw new Fail('missing', 404),
    });
} catch (Fail $e) {
    $answer(['error' => $e->reason] + $e->extra, $e->http);
} catch (Throwable $e) {
    error_log('[d3 shop] ' . $e::class . ': ' . $e->getMessage() . ' at ' . basename($e->getFile()) . ':' . $e->getLine());
    $answer(['error' => 'unavailable'], 500);
}
