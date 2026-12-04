<?php
return [
    'database' => [
        'driver' => 'pgsql',
        'host' => getenv('DB_HOST') ?: '127.0.0.1',
        'port' => (int) (getenv('DB_PORT') ?: '5432'),
        'name' => getenv('DB_NAME') ?: 'Ku_Kiss',
        'user' => getenv('DB_USER') ?: 'kukiss_app',
        'password' => getenv('DB_PASSWORD') ?: 'CHANGE_ME',
    ],
];
