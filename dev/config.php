<?php
// Local test environment only. None of these values work anywhere else.
return [
  'db' => ['dsn' => 'mysql:host=127.0.0.1;port=3307;dbname=' . (getenv('D3_DB') ?: 'd3_test') . ';charset=utf8mb4', 'user' => 'd3', 'pass' => 'local-only'],
  'site' => getenv('D3_SITE') ?: 'http://127.0.0.1:8010', 'mode' => getenv('D3_MODE') ?: 'test', 'approved' => ['shipping' => false, 'tax' => false], 'preview_drafts' => true,
  'app_key' => str_repeat('0123456789abcdef', 4),
  'stripe' => ['key' => (getenv('D3_MODE') === 'live' ? 'sk_live_' : 'sk_test_') . 'local', 'webhook_secret' => 'whsec_local', 'base' => 'http://127.0.0.1:8011'],
  'mail' => ['from' => 'store@example.test', 'name' => 'Dreams 3D Makers', 'admin' => 'owner@example.test'],
];
