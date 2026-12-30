<?php
declare(strict_types=1);

/** Owner's panel. Every change is written to the order history or to the store data. */
final class Admin {
    private const NEXT = ['new' => ['printing', 'ready', 'shipped'], 'printing' => ['new', 'ready', 'shipped'], 'ready' => ['printing', 'shipped', 'delivered'], 'shipped' => ['delivered'], 'delivered' => [], 'cancelled' => []];
    public function __construct(private Shop $shop, private string $who) {}

    private function int(array $in, string $key, int $min, int $max): int {
        $v = $in[$key] ?? null;
        return is_int($v) && $v >= $min && $v <= $max ? $v : throw new Fail('invalid', 400, ['field' => $key]);
    }
    public function orders(string $filter): array {
        $where = ['open' => "payment = 'paid' AND status NOT IN ('delivered','cancelled')", 'unpaid' => "payment IN ('pending','expired','cancelled')", 'done' => "(status = 'delivered' OR payment = 'refunded')", 'review' => "needs_review <> ''"][$filter] ?? '1';
        return array_map(function ($o) {
            $emails = $this->shop->rows('SELECT kind, sent_at, attempts FROM d3_emails WHERE order_id = ?', [$o['id']]);
            return $this->shop->view($o) + ['id' => $o['id'], 'name' => $o['name'], 'email' => $o['email'], 'phone' => $o['phone'], 'notes' => $o['notes'], 'review' => $o['needs_review'], 'error' => $o['last_error'], 'paidAt' => $o['paid_at'],
                'next' => $o['payment'] === 'paid' ? self::NEXT[$o['status']] : [], 'emails' => $emails, 'log' => $this->shop->rows('SELECT at, who, what FROM d3_order_log WHERE order_id = ? ORDER BY id DESC LIMIT 20', [$o['id']])];
        }, $this->shop->rows("SELECT * FROM d3_orders WHERE $where ORDER BY id DESC LIMIT 200"));
    }
    public function move(array $in): void {
        $id = $this->int($in, 'id', 1, PHP_INT_MAX); $to = $in['status'] ?? '';
        $this->shop->atomic(function () use ($id, $to, $in) {
            $o = $this->shop->row('SELECT * FROM d3_orders WHERE id = ? FOR UPDATE', [$id]) ?? throw new Fail('missing', 404);
            if ($o['payment'] !== 'paid' || !in_array($to, self::NEXT[$o['status']], true)) throw new Fail('status', 409);
            if (($to === 'shipped') !== ($o['delivery'] === 'shipping') && $to === 'shipped') throw new Fail('status', 409);
            $tracking = $to === 'shipped' ? preg_replace('/\s+/', '', (string) ($in['tracking'] ?? '')) : $o['tracking'];
            $carrier = $to === 'shipped' ? (string) ($in['carrier'] ?? '') : $o['carrier'];
            if ($to === 'shipped' && (!preg_match('/^[A-Za-z0-9]{6,40}$/', $tracking) || !in_array($carrier, ['USPS', 'UPS', 'FedEx'], true))) throw new Fail('tracking', 400);
            $this->shop->run('UPDATE d3_orders SET status = ?, tracking = ?, carrier = ? WHERE id = ?', [$to, $tracking, $carrier, $id]);
            $this->shop->log($id, $this->who, $o['status'] . ' → ' . $to . ($to === 'shipped' ? " ($carrier $tracking)" : ''));
            if ($to === 'shipped' || ($to === 'ready' && $o['delivery'] === 'pickup')) $this->shop->queueEmail($id, $to);
        });
        $this->shop->sendEmails();
    }
    public function reviewed(array $in): void {
        $id = $this->int($in, 'id', 1, PHP_INT_MAX);
        if ($this->shop->run("UPDATE d3_orders SET needs_review = '' WHERE id = ? AND needs_review <> ''", [$id])->rowCount()) $this->shop->log($id, $this->who, 'Marked as reviewed');
    }
    public function inventory(): array {
        return ['materials' => $this->shop->rows('SELECT * FROM d3_materials ORDER BY sku'), 'colors' => $this->shop->rows('SELECT * FROM d3_colors ORDER BY sort'),
            'products' => array_map(fn($p) => ['slug' => $p['slug'], 'name' => json_decode($p['data'], true)['es']['name'], 'status' => $p['status'], 'reason' => $p['status_reason'], 'mode' => $p['mode'], 'price' => $p['price_cents'], 'stock' => $p['stock'], 'days' => $p['production_days'], 'grams' => $p['weight_g'], 'mm' => [$p['len_mm'], $p['wid_mm'], $p['hei_mm']]],
                $this->shop->rows('SELECT * FROM d3_products ORDER BY status, slug'))];
    }
    public function material(array $in): void {
        // A change, not a total: orders may arrive while the panel is open.
        $change = $this->int($in, 'change', -100000, 100000);
        $q = $this->shop->run('UPDATE d3_materials SET stock = stock + ? WHERE sku = ? AND stock + ? >= 0', [$change, $in['sku'] ?? '', $change]);
        if (!$q->rowCount()) throw new Fail('stock', 409);
    }
    public function color(array $in): void { $this->shop->run('UPDATE d3_colors SET available = ? WHERE id = ?', [(int) (bool) ($in['available'] ?? false), $in['id'] ?? '']); }
    public function product(array $in): void {
        $status = in_array($in['status'] ?? '', ['active', 'draft', 'hidden'], true) ? $in['status'] : throw new Fail('invalid');
        $stock = ($in['stock'] ?? null) === null ? null : $this->int($in, 'stock', 0, 100000);
        $old = $this->shop->row('SELECT * FROM d3_products WHERE slug = ?', [$in['slug'] ?? '']) ?? throw new Fail('missing', 404);
        if ($status === 'active' && $old['status'] === 'hidden' && ($in['confirm'] ?? false) !== true) throw new Fail('confirm', 409, ['reason' => $old['status_reason']]);
        $this->shop->run('UPDATE d3_products SET status = ?, price_cents = ?, stock = ?, production_days = ?, weight_g = ? WHERE slug = ?',
            [$status, $this->int($in, 'price', 50, 1000000), $stock, $this->int($in, 'days', 1, 60), $this->int($in, 'grams', 0, 20000), $old['slug']]);
    }
    public function coupons(): array { return $this->shop->rows('SELECT * FROM d3_coupons ORDER BY code'); }
    public function coupon(array $in): void {
        $code = strtoupper(trim((string) ($in['code'] ?? '')));
        $kind = in_array($in['kind'] ?? '', ['percent', 'fixed'], true) ? $in['kind'] : throw new Fail('invalid');
        if (!preg_match('/^[A-Z0-9-]{3,24}$/', $code)) throw new Fail('invalid', 400, ['field' => 'code']);
        $end = ($in['ends'] ?? '') === '' ? null : (preg_match('/^\d{4}-\d\d-\d\d$/', $in['ends']) ? $in['ends'] . ' 23:59:59' : throw new Fail('invalid', 400, ['field' => 'ends']));
        $this->shop->run('INSERT INTO d3_coupons (code,kind,value,min_cents,ends_at,max_uses,active) VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE kind=VALUES(kind), value=VALUES(value), min_cents=VALUES(min_cents), ends_at=VALUES(ends_at), max_uses=VALUES(max_uses), active=VALUES(active)',
            [$code, $kind, $this->int($in, 'value', 1, $kind === 'percent' ? 90 : 100000), $this->int($in, 'min', 0, 1000000), $end, ($in['max'] ?? null) === null ? null : $this->int($in, 'max', 1, 100000), (int) (bool) ($in['active'] ?? true)]);
    }
    public function settings(): array { return ['shipping' => $this->shop->setting('shipping'), 'tax' => $this->shop->setting('tax'), 'season' => $this->shop->setting('season'), 'approved' => $this->shop->config['approved'], 'mode' => $this->shop->config['mode']]; }
    public function save(array $in): void {
        if (isset($in['shipping'])) {
            $s = $in['shipping'];
            $tiers = array_map(fn($t) => ['max_g' => $this->int($t, 'max_g', 1, 31000), 'max_cm3' => $this->int($t, 'max_cm3', 1, 200000), 'cents' => $this->int($t, 'cents', 0, 100000)], $s['tiers'] ?? []);
            if (!$tiers) throw new Fail('invalid', 400, ['field' => 'tiers']);
            usort($tiers, fn($a, $b) => $a['max_g'] <=> $b['max_g']);
            $value = ['enabled' => (bool) $s['enabled'], 'mode' => $s['mode'] === 'flat' ? 'flat' : 'tiers', 'flat_cents' => $this->int($s, 'flat_cents', 0, 100000),
                'free_over_cents' => ($s['free_over_cents'] ?? null) === null ? null : $this->int($s, 'free_over_cents', 1, 10000000), 'tiers' => $tiers] + $this->shop->setting('shipping');
            $this->store('shipping', $value);
        }
        if (isset($in['tax'])) {
            $rates = [];
            foreach ($in['tax']['rates'] ?? [] as $state => $rate) { if (!in_array($state, Shop::STATES, true) || !is_int($rate) || $rate < 0 || $rate > 1500) throw new Fail('invalid', 400, ['field' => 'rates']); $rates[$state] = $rate; }
            $this->store('tax', ['enabled' => (bool) $in['tax']['enabled'], 'rates' => (object) $rates, 'tax_shipping' => (bool) $in['tax']['tax_shipping']] + $this->shop->setting('tax'));
        }
    }
    private function store(string $key, array $value): void { $this->shop->run('UPDATE d3_settings SET v = ? WHERE k = ?', [json_encode($value), $key]); }
    public function analytics(int $days): array {
        $from = gmdate('Y-m-d', time() - max(1, min(366, $days)) * 86400);
        return ['events' => $this->shop->rows('SELECT event, SUM(n) AS n FROM d3_events WHERE day >= ? GROUP BY event', [$from]),
            'products' => $this->shop->rows("SELECT detail AS slug, SUM(IF(event='product',n,0)) AS views, SUM(IF(event='cart_add',n,0)) AS adds FROM d3_events WHERE day >= ? AND event IN ('product','cart_add') GROUP BY detail ORDER BY views DESC, adds DESC LIMIT 20", [$from]),
            'sales' => $this->shop->row("SELECT COUNT(*) AS orders, COALESCE(SUM(total),0) AS revenue, COALESCE(SUM(discount),0) AS discounts FROM d3_orders WHERE payment = 'paid' AND created_at >= ?", [$from]),
            'sold' => $this->shop->rows("SELECT i.slug, SUM(i.qty) AS units, SUM(i.qty*i.unit_cents) AS cents FROM d3_order_items i JOIN d3_orders o ON o.id = i.order_id WHERE o.payment = 'paid' AND o.created_at >= ? GROUP BY i.slug ORDER BY cents DESC LIMIT 20", [$from]),
            'declines' => $this->shop->rows("SELECT detail, SUM(n) AS n FROM d3_events WHERE event = 'payment_failed' AND day >= ? GROUP BY detail", [$from])];
    }
}
