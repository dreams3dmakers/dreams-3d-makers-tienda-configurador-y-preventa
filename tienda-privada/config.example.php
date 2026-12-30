<?php
// Copy to config.php, outside public_html, and fill in. Never commit config.php.
return [
  'db' => ['dsn' => 'mysql:host=127.0.0.1;port=3306;dbname=DATABASE;charset=utf8mb4', 'user' => 'USER', 'pass' => 'PASSWORD'],
  'site' => 'https://dreams3dmakers.com',
  'mode' => 'test',                       // 'test' or 'live'. Live also needs the approvals below.
  'approved' => ['shipping' => false, 'tax' => false],  // set to true only after the owner and the accountant confirm
  'preview_drafts' => false,              // true only on staging: shows products whose price is pending approval
  'app_key' => 'RANDOM_64_HEX_CHARACTERS',// php -r "echo bin2hex(random_bytes(32));"
  'stripe' => ['key' => 'sk_test_...', 'webhook_secret' => 'whsec_...', 'base' => 'https://api.stripe.com'],
  'mail' => ['from' => 'dreams3dmakers@gmail.com', 'name' => 'Dreams 3D Makers', 'admin' => 'dreams3dmakers@gmail.com'],
];
