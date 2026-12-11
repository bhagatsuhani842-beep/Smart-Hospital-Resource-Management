<?php
declare(strict_types=1);

const SMARTCARE_COOKIE_NAME = 'smartcare_sid';
const SMARTCARE_DEFAULT_TTL = 86400;     // 24 hours
const SMARTCARE_REMEMBER_TTL = 604800;   // 7 days

function getEnvAdminOverride(): ?array
{
    $pass = trim((string) (getenv('ADMIN_PASSWORD') ?: ''));
    if ($pass === '') {
        return null;
    }
    $email = strtolower(trim((string) (getenv('ADMIN_EMAIL') ?: 'admin@smartcare.org')));
    return ['email' => $email, 'password' => $pass];
}

function getEnvAdminProfile(): array
{
    $env = getEnvAdminOverride();
    return [
        'id' => 'ADM-ENV',
        'fullName' => 'Hospital Administrator',
        'email' => $env ? $env['email'] : 'admin@smartcare.org',
        'role' => 'Chief Hospital Administrator',
        'phone' => '+1 (555) 100-4400',
    ];
}

function isHttpsRequest(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}

function setSmartCareSessionCookie(string $token, int $ttl): void
{
    $secure = isHttpsRequest();
    setcookie(SMARTCARE_COOKIE_NAME, $token, [
        'expires' => time() + $ttl,
        'path' => '/',
        'httponly' => true,
        'secure' => $secure,
        'samesite' => $secure ? 'None' : 'Lax',
    ]);
}

function clearSmartCareSessionCookie(): void
{
    $secure = isHttpsRequest();
    setcookie(SMARTCARE_COOKIE_NAME, '', [
        'expires' => time() - 3600,
        'path' => '/',
        'httponly' => true,
        'secure' => $secure,
        'samesite' => $secure ? 'None' : 'Lax',
    ]);
}

function createSmartCareSession(PDO $pdo, string $userId, bool $rememberMe): string
{
    $token = bin2hex(random_bytes(32));
    $tokenHash = hash('sha256', $token);
    $ttl = $rememberMe ? SMARTCARE_REMEMBER_TTL : SMARTCARE_DEFAULT_TTL;
    $expiresAt = (time() + $ttl) * 1000;

    $pdo->prepare('DELETE FROM admin_sessions WHERE expires_at <= ?')->execute([time() * 1000]);
    $pdo->prepare('INSERT INTO admin_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
        ->execute([$tokenHash, $userId, $expiresAt]);

    if ($rememberMe) {
        setSmartCareSessionCookie($token, $ttl);
    } else {
        clearSmartCareSessionCookie();
    }

    return $token;
}

function resolveSmartCareSession(PDO $pdo): ?array
{
    $token = '';
    $viaCookie = false;

    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if ($authHeader === '' && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    }

    if (str_starts_with($authHeader, 'Bearer ')) {
        $token = trim(substr($authHeader, 7));
    } elseif (!empty($_COOKIE[SMARTCARE_COOKIE_NAME])) {
        $token = (string) $_COOKIE[SMARTCARE_COOKIE_NAME];
        $viaCookie = true;
    }

    if ($token === '') {
        return null;
    }

    $tokenHash = hash('sha256', $token);
    $stmt = $pdo->prepare('SELECT user_id, expires_at FROM admin_sessions WHERE token_hash = ? LIMIT 1');
    $stmt->execute([$tokenHash]);
    $session = $stmt->fetch();

    if (!$session || (int) $session['expires_at'] <= time() * 1000) {
        return null;
    }

    if ($session['user_id'] === 'ADM-ENV') {
        if (!getEnvAdminOverride()) {
            return null;
        }
        return ['user' => getEnvAdminProfile(), 'viaCookie' => $viaCookie, 'tokenHash' => $tokenHash];
    }

    $stmtUser = $pdo->prepare('SELECT id, full_name, email, role, phone FROM admin_users WHERE id = ? LIMIT 1');
    $stmtUser->execute([$session['user_id']]);
    $user = $stmtUser->fetch();
    if (!$user) {
        return null;
    }

    return [
        'user' => [
            'id' => $user['id'],
            'fullName' => $user['full_name'],
            'email' => $user['email'],
            'role' => $user['role'],
            'phone' => $user['phone'],
        ],
        'viaCookie' => $viaCookie,
        'tokenHash' => $tokenHash,
    ];
}

function requireSmartCareAuth(PDO $pdo): array
{
    $resolved = resolveSmartCareSession($pdo);
    if (!$resolved) {
        http_response_code(401);
        echo json_encode(['error' => 'Authentication required. Please sign in.']);
        exit;
    }

    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if (
        $resolved['viaCookie'] &&
        !in_array($method, ['GET', 'HEAD', 'OPTIONS'], true) &&
        ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'SmartCare'
    ) {
        http_response_code(403);
        echo json_encode(['error' => 'Missing required CSRF protection header.']);
        exit;
    }

    return $resolved;
}
