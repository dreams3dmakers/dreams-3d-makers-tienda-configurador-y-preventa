<?php
declare(strict_types=1);

final class StripeError extends RuntimeException {
    public function __construct(string $message, public bool $answered) { parent::__construct($message); }
}
/** The few Stripe calls the store needs. */
final class Stripe {
    public function __construct(private array $config) {}

    public function call(string $method, string $path, array $params = [], ?string $idempotency = null): array {
        for ($attempt = 1; ; $attempt++) {
            $c = curl_init($this->config['base'] . $path);
            $headers = ['Authorization: Bearer ' . $this->config['key']];
            if ($idempotency) $headers[] = 'Idempotency-Key: ' . $idempotency;
            curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CUSTOMREQUEST => $method, CURLOPT_HTTPHEADER => $headers, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 15]);
            if ($method === 'POST') curl_setopt($c, CURLOPT_POSTFIELDS, http_build_query($params));
            $raw = curl_exec($c);
            $status = curl_getinfo($c, CURLINFO_RESPONSE_CODE);
            $answer = is_string($raw) ? json_decode($raw, true) : null;
            if ($status === 200 && is_array($answer)) return $answer;
            // Safe to repeat: a GET, or a POST with its idempotency key.
            if (($status === 0 || $status === 409 || $status === 429 || $status >= 500) && $attempt < 3 && ($method === 'GET' || $idempotency)) { usleep(250000 * $attempt); continue; }
            throw new StripeError('Stripe ' . $status . ' ' . ($answer['error']['message'] ?? 'no answer'), $status >= 400 && $status < 500);
        }
    }
    public function verify(string $body, string $header): array {
        $time = 0; $given = [];
        foreach (explode(',', $header) as $part) {
            [$name, $value] = explode('=', $part, 2) + ['', ''];
            if ($name === 't') $time = (int) $value;
            if ($name === 'v1') $given[] = $value;
        }
        $expected = hash_hmac('sha256', $time . '.' . $body, $this->config['webhook_secret']);
        $valid = false;
        foreach ($given as $signature) $valid = hash_equals($expected, $signature) || $valid;
        $event = $valid && abs(time() - $time) <= 300 ? json_decode($body, true) : null;
        if (!is_array($event) || !isset($event['id'], $event['type'], $event['data']['object'])) throw new Fail('signature', 400);
        return $event;
    }
}
