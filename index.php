<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/config/auth.php';

function respondJson(array $payload, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES);
    exit;
}

function readJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function cleanStr(mixed $val, int $maxLen): string
{
    if (!is_string($val)) {
        return '';
    }
    return mb_substr(trim($val), 0, $maxLen);
}

function isValidEmailStr(string $email): bool
{
    return filter_var($email, FILTER_VALIDATE_EMAIL) !== false;
}

function isValidDateIso(string $date): bool
{
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
        return false;
    }
    [$y, $m, $d] = array_map('intval', explode('-', $date));
    return checkdate($m, $d, $y);
}

function isValidTime24(string $time): bool
{
    return (bool) preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $time);
}

function isSafeHttpUrlStr(string $url): bool
{
    if (trim($url) === '') {
        return true;
    }
    $parts = parse_url(trim($url));
    if (!is_array($parts) || empty($parts['scheme']) || empty($parts['host'])) {
        return false;
    }
    return in_array(strtolower($parts['scheme']), ['http', 'https'], true);
}

function generateNextIdPhp(PDO $pdo, string $table, string $prefix, int $startAt): string
{
    $allowed = ['patients', 'doctors', 'appointments', 'beds', 'medicines', 'medical_equipment', 'notifications'];
    if (!in_array($table, $allowed, true)) {
        throw new InvalidArgumentException('Invalid table name.');
    }
    $rows = $pdo->query("SELECT id FROM {$table}")->fetchAll(PDO::FETCH_COLUMN);
    $max = $startAt - 1;
    foreach ($rows as $id) {
        if (preg_match('/^' . preg_quote($prefix, '/') . '-(\d+)$/', (string) $id, $m)) {
            $num = (int) $m[1];
            if ($num > $max) {
                $max = $num;
            }
        }
    }
    return sprintf('%s-%d', $prefix, $max + 1);
}

function getStockStatusPhp(array $med): string
{
    $qty = (int) $med['quantity'];
    $thresh = (int) ($med['lowStockThreshold'] ?? 25);
    if ($qty <= 0) {
        return 'Out of Stock';
    }
    if ($qty <= ($thresh > 0 ? $thresh : 25)) {
        return 'Low Stock';
    }
    return 'Normal';
}

function getExpiryStatusPhp(string $expiryDate): string
{
    if (!isValidDateIso($expiryDate)) {
        return 'Valid';
    }
    $expTs = strtotime($expiryDate . ' 00:00:00 UTC');
    $nowTs = strtotime(gmdate('Y-m-d') . ' 00:00:00 UTC');
    $diffDays = (int) floor(($expTs - $nowTs) / 86400);
    if ($diffDays < 0) {
        return 'Expired';
    }
    if ($diffDays <= 60) {
        return 'Expiring Soon';
    }
    return 'Valid';
}

function appendNotificationPhp(PDO $pdo, string $type, string $title, string $message): void
{
    $id = generateNextIdPhp($pdo, 'notifications', 'NTF', 9001);
    $stmt = $pdo->prepare(
        'INSERT INTO notifications (id, type, title, message, is_read, created_at) VALUES (?, ?, ?, ?, 0, ?)'
    );
    $stmt->execute([$id, $type, $title, $message, gmdate('c')]);
}

function loadSettingsPhp(PDO $pdo): array
{
    $stmt = $pdo->prepare('SELECT setting_value FROM hospital_settings WHERE setting_key = ? LIMIT 1');
    $stmt->execute(['app_settings']);
    $raw = $stmt->fetchColumn();
    $decoded = is_string($raw) ? json_decode($raw, true) : null;
    if (is_array($decoded)) {
        return $decoded;
    }
    return [
        'hospitalInfo' => [
            'name' => 'SmartCare Regional Medical Center',
            'code' => 'SC-RMC-01',
            'address' => '420 Meridian Medical Parkway, Boston, MA 02115',
            'phone' => '+1 (555) 100-4400',
            'email' => 'administration@smartcare.org',
            'emergencyLine' => '+1 (555) 911-4400',
        ],
        'notificationPreferences' => [
            'newPatientAlerts' => true,
            'appointmentAlerts' => true,
            'lowStockAlerts' => true,
            'expiryAlerts' => true,
            'equipmentMaintenanceAlerts' => true,
            'bedCapacityAlerts' => true,
        ],
        'appearance' => [
            'themeMode' => 'light',
            'tableDensity' => 'comfortable',
        ],
    ];
}

function mapPatientRow(array $r): array
{
    return [
        'id' => $r['id'],
        'fullName' => $r['full_name'],
        'age' => (int) $r['age'],
        'gender' => $r['gender'],
        'mobile' => $r['mobile'],
        'email' => $r['email'],
        'healthConcern' => $r['health_concern'],
        'address' => $r['address'],
        'registrationDate' => $r['registration_date'],
        'createdAt' => $r['created_at'],
    ];
}

function mapDoctorRow(array $r): array
{
    return [
        'id' => $r['id'],
        'fullName' => $r['full_name'],
        'specialization' => $r['specialization'],
        'qualification' => $r['qualification'],
        'mobile' => $r['mobile'],
        'email' => $r['email'],
        'availability' => $r['availability'],
        'profileImage' => $r['profile_image'] ?: null,
        'createdAt' => $r['created_at'],
    ];
}

function mapAppointmentRow(array $r): array
{
    return [
        'id' => $r['id'],
        'patientId' => $r['patient_id'],
        'patientName' => $r['patient_name'],
        'doctorId' => $r['doctor_id'],
        'doctorName' => $r['doctor_name'],
        'date' => $r['appointment_date'],
        'time' => $r['appointment_time'],
        'reason' => $r['reason'],
        'status' => $r['status'],
        'createdAt' => $r['created_at'],
    ];
}

function mapBedRow(array $r): array
{
    return [
        'id' => $r['id'],
        'bedNumber' => $r['bed_number'],
        'wardName' => $r['ward_name'],
        'status' => $r['status'],
        'assignedPatientName' => $r['assigned_patient_name'] ?: null,
        'updatedAt' => $r['updated_at'],
    ];
}

function mapMedicineRow(array $r): array
{
    return [
        'id' => $r['id'],
        'name' => $r['name'],
        'quantity' => (int) $r['quantity'],
        'lowStockThreshold' => (int) $r['low_stock_threshold'],
        'expiryDate' => $r['expiry_date'],
        'supplierName' => $r['supplier_name'],
        'dateAdded' => $r['date_added'],
    ];
}

function mapEquipmentRow(array $r): array
{
    return [
        'id' => $r['id'],
        'name' => $r['name'],
        'quantity' => (int) $r['quantity'],
        'condition' => $r['condition_status'],
        'location' => $r['location'],
        'updatedAt' => $r['updated_at'],
    ];
}

function mapNotificationRow(array $r): array
{
    return [
        'id' => $r['id'],
        'type' => $r['type'],
        'title' => $r['title'],
        'message' => $r['message'],
        'read' => ((int) $r['is_read']) === 1,
        'createdAt' => $r['created_at'],
    ];
}

try {
    $pdo = getSmartCareDb();
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    $route = trim((string) ($_GET['route'] ?? $_SERVER['PATH_INFO'] ?? ''), '/');
    $segments = $route === '' ? [] : explode('/', $route);
    $body = readJsonBody();

    // =========================================================================
    // AUTH ENDPOINTS
    // =========================================================================

    if ($route === 'auth/status' && $method === 'GET') {
        $envOverride = getEnvAdminOverride();
        $userCount = (int) $pdo->query('SELECT COUNT(*) FROM admin_users')->fetchColumn();
        $session = resolveSmartCareSession($pdo);
        respondJson([
            'requiresSetup' => ($envOverride === null && $userCount === 0),
            'authenticated' => $session !== null,
            'user' => $session['user'] ?? null,
            'usingEnvOverride' => $envOverride !== null,
        ]);
    }

    if ($route === 'auth/setup' && $method === 'POST') {
        if (getEnvAdminOverride() !== null) {
            respondJson(['error' => 'Admin credentials are managed via environment variables.'], 403);
        }
        $userCount = (int) $pdo->query('SELECT COUNT(*) FROM admin_users')->fetchColumn();
        if ($userCount > 0) {
            respondJson(['error' => 'Administrator account has already been configured.'], 409);
        }

        $fullName = cleanStr($body['fullName'] ?? '', 100) ?: 'Claire Bennett';
        $email = strtolower(cleanStr($body['email'] ?? '', 160));
        $password = is_string($body['password'] ?? null) ? $body['password'] : '';
        $phone = cleanStr($body['phone'] ?? '', 40) ?: '+1 (555) 100-4400';
        $rememberMe = !empty($body['rememberMe']);

        if (!isValidEmailStr($email)) {
            respondJson(['error' => 'Please enter a valid email address.'], 400);
        }
        if (strlen($password) < 8 || strlen($password) > 128) {
            respondJson(['error' => 'Password must be between 8 and 128 characters.'], 400);
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);
        $pdo->prepare(
            'INSERT INTO admin_users (id, full_name, email, role, phone, password_hash, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        )->execute(['ADM-101', $fullName, $email, 'Chief Hospital Administrator', $phone, $hash, gmdate('c')]);

        $token = createSmartCareSession($pdo, 'ADM-101', $rememberMe);
        respondJson([
            'token' => $token,
            'user' => [
                'id' => 'ADM-101',
                'fullName' => $fullName,
                'email' => $email,
                'role' => 'Chief Hospital Administrator',
                'phone' => $phone,
            ],
        ], 201);
    }

    if ($route === 'auth/login' && $method === 'POST') {
        $email = strtolower(cleanStr($body['email'] ?? '', 160));
        $password = is_string($body['password'] ?? null) ? $body['password'] : '';
        $rememberMe = !empty($body['rememberMe']);

        if (!isValidEmailStr($email) || $password === '') {
            respondJson(['error' => 'Please enter both a valid email address and password.'], 400);
        }

        $env = getEnvAdminOverride();
        $authUserId = null;
        $profile = null;

        if ($env !== null) {
            if (hash_equals($env['email'], $email) && hash_equals($env['password'], $password)) {
                $authUserId = 'ADM-ENV';
                $profile = getEnvAdminProfile();
            }
        } else {
            $stmt = $pdo->prepare('SELECT * FROM admin_users WHERE LOWER(email) = ? LIMIT 1');
            $stmt->execute([$email]);
            $user = $stmt->fetch();
            if ($user && password_verify($password, $user['password_hash'])) {
                $authUserId = $user['id'];
                $profile = [
                    'id' => $user['id'],
                    'fullName' => $user['full_name'],
                    'email' => $user['email'],
                    'role' => $user['role'],
                    'phone' => $user['phone'],
                ];
            }
        }

        if ($authUserId === null || $profile === null) {
            respondJson(['error' => 'Invalid email address or password.'], 401);
        }

        $token = createSmartCareSession($pdo, $authUserId, $rememberMe);
        respondJson(['token' => $token, 'user' => $profile]);
    }

    // All routes below require authenticated admin session
    $auth = requireSmartCareAuth($pdo);

    if ($route === 'auth/logout' && $method === 'POST') {
        $pdo->prepare('DELETE FROM admin_sessions WHERE token_hash = ?')->execute([$auth['tokenHash']]);
        clearSmartCareSessionCookie();
        respondJson(['ok' => true]);
    }

    if ($route === 'auth/profile' && $method === 'PUT') {
        if ($auth['user']['id'] === 'ADM-ENV') {
            respondJson(['error' => 'Environment-configured admin profile cannot be modified here.'], 400);
        }
        $fullName = cleanStr($body['fullName'] ?? '', 100);
        $email = strtolower(cleanStr($body['email'] ?? '', 160));
        $phone = cleanStr($body['phone'] ?? '', 40);
        if (mb_strlen($fullName) < 2 || !isValidEmailStr($email)) {
            respondJson(['error' => 'Valid full name and email address are required.'], 400);
        }
        $pdo->prepare('UPDATE admin_users SET full_name = ?, email = ?, phone = ? WHERE id = ?')
            ->execute([$fullName, $email, $phone, $auth['user']['id']]);
        respondJson([
            'user' => [
                'id' => $auth['user']['id'],
                'fullName' => $fullName,
                'email' => $email,
                'role' => $auth['user']['role'],
                'phone' => $phone,
            ],
        ]);
    }

    if ($route === 'auth/password' && $method === 'PUT') {
        if ($auth['user']['id'] === 'ADM-ENV') {
            respondJson(['error' => 'Password is managed via ADMIN_PASSWORD environment variable.'], 400);
        }
        $curPass = is_string($body['currentPassword'] ?? null) ? $body['currentPassword'] : '';
        $newPass = is_string($body['newPassword'] ?? null) ? $body['newPassword'] : '';
        $stmt = $pdo->prepare('SELECT password_hash FROM admin_users WHERE id = ? LIMIT 1');
        $stmt->execute([$auth['user']['id']]);
        $row = $stmt->fetch();
        if (!$row || !password_verify($curPass, $row['password_hash'])) {
            respondJson(['error' => 'Current password is incorrect.'], 400);
        }
        if (strlen($newPass) < 8 || strlen($newPass) > 128) {
            respondJson(['error' => 'New password must be between 8 and 128 characters.'], 400);
        }
        $pdo->prepare('UPDATE admin_users SET password_hash = ? WHERE id = ?')
            ->execute([password_hash($newPass, PASSWORD_DEFAULT), $auth['user']['id']]);
        respondJson(['ok' => true]);
    }

    // =========================================================================
    // BOOTSTRAP DASHBOARD DATA
    // =========================================================================

    if ($route === 'bootstrap' && $method === 'GET') {
        $patients = array_map('mapPatientRow', $pdo->query('SELECT * FROM patients ORDER BY created_at DESC, id DESC')->fetchAll());
        $doctors = array_map('mapDoctorRow', $pdo->query('SELECT * FROM doctors ORDER BY created_at DESC, id DESC')->fetchAll());
        $appointments = array_map('mapAppointmentRow', $pdo->query('SELECT * FROM appointments ORDER BY appointment_date DESC, appointment_time DESC')->fetchAll());
        $beds = array_map('mapBedRow', $pdo->query('SELECT * FROM beds ORDER BY bed_number ASC')->fetchAll());
        $medicines = array_map('mapMedicineRow', $pdo->query('SELECT * FROM medicines ORDER BY id DESC')->fetchAll());
        $equipment = array_map('mapEquipmentRow', $pdo->query('SELECT * FROM medical_equipment ORDER BY id DESC')->fetchAll());
        $notifications = array_map('mapNotificationRow', $pdo->query('SELECT * FROM notifications ORDER BY created_at DESC, id DESC LIMIT 40')->fetchAll());
        $settings = loadSettingsPhp($pdo);

        $availableDoctors = count(array_filter($doctors, fn($d) => $d['availability'] === 'Available'));
        $bookedApt = count(array_filter($appointments, fn($a) => $a['status'] === 'Booked'));
        $completedApt = count(array_filter($appointments, fn($a) => $a['status'] === 'Completed'));
        $cancelledApt = count(array_filter($appointments, fn($a) => $a['status'] === 'Cancelled'));

        $availableBeds = count(array_filter($beds, fn($b) => $b['status'] === 'Available'));
        $occupiedBeds = count(array_filter($beds, fn($b) => $b['status'] === 'Occupied'));
        $maintenanceBeds = count(array_filter($beds, fn($b) => $b['status'] === 'Maintenance'));

        $lowStock = count(array_filter($medicines, fn($m) => getStockStatusPhp($m) !== 'Normal'));
        $expAlerts = count(array_filter($medicines, fn($m) => getExpiryStatusPhp($m['expiryDate']) !== 'Valid'));

        $totalEqpUnits = array_sum(array_column($equipment, 'quantity'));
        $workingEqpUnits = array_sum(array_map(fn($e) => $e['condition'] === 'Working' ? $e['quantity'] : 0, $equipment));
        $operationalPct = $totalEqpUnits > 0 ? (int) round(($workingEqpUnits / $totalEqpUnits) * 100) : 100;

        $months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        $currentYear = (int) gmdate('Y');
        $monthlyCounts = array_fill(0, 12, 0);
        foreach ($patients as $p) {
            if (isValidDateIso($p['registrationDate'])) {
                $yr = (int) substr($p['registrationDate'], 0, 4);
                $mo = (int) substr($p['registrationDate'], 5, 2) - 1;
                if ($yr === $currentYear && $mo >= 0 && $mo < 12) {
                    $monthlyCounts[$mo]++;
                }
            }
        }
        $monthlySeries = [];
        foreach ($months as $i => $label) {
            $monthlySeries[] = ['month' => $label, 'registrations' => $monthlyCounts[$i]];
        }

        $days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        $weekBuckets = [];
        foreach ($days as $day) {
            $weekBuckets[] = ['day' => $day, 'booked' => 0, 'completed' => 0, 'cancelled' => 0];
        }
        foreach ($appointments as $a) {
            if (isValidDateIso($a['date'])) {
                $dow = (int) gmdate('w', strtotime($a['date'] . ' 00:00:00 UTC'));
                if ($a['status'] === 'Booked') {
                    $weekBuckets[$dow]['booked']++;
                } elseif ($a['status'] === 'Completed') {
                    $weekBuckets[$dow]['completed']++;
                } else {
                    $weekBuckets[$dow]['cancelled']++;
                }
            }
        }

        respondJson([
            'patients' => $patients,
            'doctors' => $doctors,
            'appointments' => $appointments,
            'beds' => $beds,
            'medicines' => $medicines,
            'equipment' => $equipment,
            'notifications' => $notifications,
            'settings' => $settings,
            'metrics' => [
                'totalPatients' => count($patients),
                'totalDoctors' => count($doctors),
                'availableDoctors' => $availableDoctors,
                'totalAppointments' => count($appointments),
                'bookedAppointments' => $bookedApt,
                'completedAppointments' => $completedApt,
                'cancelledAppointments' => $cancelledApt,
                'totalBeds' => count($beds),
                'availableBeds' => $availableBeds,
                'occupiedBeds' => $occupiedBeds,
                'maintenanceBeds' => $maintenanceBeds,
                'totalMedicines' => count($medicines),
                'lowStockMedicines' => $lowStock,
                'expiringOrExpiredMedicines' => $expAlerts,
                'totalEquipmentRecords' => count($equipment),
                'totalEquipmentUnits' => $totalEqpUnits,
                'operationalEquipmentPercent' => $operationalPct,
            ],
            'monthlyRegistrations' => $monthlySeries,
            'weeklyAppointments' => $weekBuckets,
        ]);
    }

    $resource = $segments[0] ?? '';
    $itemId = $segments[1] ?? '';

    // =========================================================================
    // PATIENTS CRUD
    // =========================================================================
    if ($resource === 'patients') {
        if ($method === 'GET') {
            $rows = array_map('mapPatientRow', $pdo->query('SELECT * FROM patients ORDER BY created_at DESC')->fetchAll());
            respondJson(['patients' => $rows]);
        }
        if ($method === 'POST') {
            $fullName = cleanStr($body['fullName'] ?? '', 120);
            $age = isset($body['age']) ? (int) $body['age'] : -1;
            $gender = cleanStr($body['gender'] ?? '', 20);
            $mobile = cleanStr($body['mobile'] ?? '', 40);
            $email = cleanStr($body['email'] ?? '', 160);
            $healthConcern = cleanStr($body['healthConcern'] ?? '', 240);
            $address = cleanStr($body['address'] ?? '', 300);
            $regDate = cleanStr($body['registrationDate'] ?? '', 10) ?: gmdate('Y-m-d');

            if (mb_strlen($fullName) < 2 || $age < 0 || $age > 130 || !in_array($gender, ['Female', 'Male', 'Other'], true)) {
                respondJson(['error' => 'Valid name, age (0–130), and gender are required.'], 400);
            }
            if (mb_strlen($mobile) < 6 || !isValidEmailStr($email) || mb_strlen($healthConcern) < 2 || mb_strlen($address) < 3) {
                respondJson(['error' => 'Valid mobile, email, health concern, and address are required.'], 400);
            }
            if (!isValidDateIso($regDate)) {
                respondJson(['error' => 'Invalid registration date.'], 400);
            }

            $id = generateNextIdPhp($pdo, 'patients', 'PAT', 1001);
            $now = gmdate('c');
            $pdo->prepare(
                'INSERT INTO patients (id, full_name, age, gender, mobile, email, health_concern, address, registration_date, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([$id, $fullName, $age, $gender, $mobile, $email, $healthConcern, $address, $regDate, $now]);

            appendNotificationPhp($pdo, 'patient', 'New Patient Registered', "{$fullName} ({$id}) was registered for {$healthConcern}.");
            respondJson(['patient' => [
                'id' => $id, 'fullName' => $fullName, 'age' => $age, 'gender' => $gender,
                'mobile' => $mobile, 'email' => $email, 'healthConcern' => $healthConcern,
                'address' => $address, 'registrationDate' => $regDate, 'createdAt' => $now,
            ]], 201);
        }
        if ($method === 'PUT' && $itemId !== '') {
            $stmt = $pdo->prepare('SELECT * FROM patients WHERE id = ?');
            $stmt->execute([$itemId]);
            $existing = $stmt->fetch();
            if (!$existing) {
                respondJson(['error' => 'Patient not found.'], 404);
            }
            $fullName = cleanStr($body['fullName'] ?? '', 120);
            $age = isset($body['age']) ? (int) $body['age'] : -1;
            $gender = cleanStr($body['gender'] ?? '', 20);
            $mobile = cleanStr($body['mobile'] ?? '', 40);
            $email = cleanStr($body['email'] ?? '', 160);
            $healthConcern = cleanStr($body['healthConcern'] ?? '', 240);
            $address = cleanStr($body['address'] ?? '', 300);

            if (mb_strlen($fullName) < 2 || $age < 0 || $age > 130 || !in_array($gender, ['Female', 'Male', 'Other'], true) || !isValidEmailStr($email)) {
                respondJson(['error' => 'Please provide valid patient details.'], 400);
            }
            $pdo->prepare(
                'UPDATE patients SET full_name = ?, age = ?, gender = ?, mobile = ?, email = ?, health_concern = ?, address = ? WHERE id = ?'
            )->execute([$fullName, $age, $gender, $mobile, $email, $healthConcern, $address, $itemId]);
            $pdo->prepare('UPDATE appointments SET patient_name = ? WHERE patient_id = ?')->execute([$fullName, $itemId]);

            $stmt->execute([$itemId]);
            respondJson(['patient' => mapPatientRow($stmt->fetch())]);
        }
        if ($method === 'DELETE' && $itemId !== '') {
            $stmt = $pdo->prepare('DELETE FROM patients WHERE id = ?');
            $stmt->execute([$itemId]);
            if ($stmt->rowCount() === 0) {
                respondJson(['error' => 'Patient not found.'], 404);
            }
            $pdo->prepare("UPDATE appointments SET status = 'Cancelled' WHERE patient_id = ? AND status = 'Booked'")->execute([$itemId]);
            respondJson(['ok' => true]);
        }
    }

    // =========================================================================
    // DOCTORS CRUD
    // =========================================================================
    if ($resource === 'doctors') {
        if ($method === 'GET') {
            $rows = array_map('mapDoctorRow', $pdo->query('SELECT * FROM doctors ORDER BY created_at DESC')->fetchAll());
            respondJson(['doctors' => $rows]);
        }
        if ($method === 'POST') {
            $fullName = cleanStr($body['fullName'] ?? '', 120);
            $spec = cleanStr($body['specialization'] ?? '', 80);
            $qual = cleanStr($body['qualification'] ?? '', 120);
            $mobile = cleanStr($body['mobile'] ?? '', 40);
            $email = cleanStr($body['email'] ?? '', 160);
            $avail = cleanStr($body['availability'] ?? 'Available', 20);
            $img = cleanStr($body['profileImage'] ?? '', 500);

            if (mb_strlen($fullName) < 2 || mb_strlen($spec) < 2 || mb_strlen($qual) < 2 || !isValidEmailStr($email)) {
                respondJson(['error' => 'Doctor name, specialization, qualification, and valid email are required.'], 400);
            }
            if (!in_array($avail, ['Available', 'Unavailable'], true) || !isSafeHttpUrlStr($img)) {
                respondJson(['error' => 'Invalid availability status or profile image URL.'], 400);
            }
            $id = generateNextIdPhp($pdo, 'doctors', 'DOC', 201);
            $now = gmdate('c');
            $pdo->prepare(
                'INSERT INTO doctors (id, full_name, specialization, qualification, mobile, email, availability, profile_image, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([$id, $fullName, $spec, $qual, $mobile, $email, $avail, $img !== '' ? $img : null, $now]);
            respondJson(['doctor' => [
                'id' => $id, 'fullName' => $fullName, 'specialization' => $spec, 'qualification' => $qual,
                'mobile' => $mobile, 'email' => $email, 'availability' => $avail, 'profileImage' => $img !== '' ? $img : null, 'createdAt' => $now,
            ]], 201);
        }
        if ($method === 'PUT' && $itemId !== '') {
            $stmt = $pdo->prepare('SELECT * FROM doctors WHERE id = ?');
            $stmt->execute([$itemId]);
            if (!$stmt->fetch()) {
                respondJson(['error' => 'Doctor not found.'], 404);
            }
            $fullName = cleanStr($body['fullName'] ?? '', 120);
            $spec = cleanStr($body['specialization'] ?? '', 80);
            $qual = cleanStr($body['qualification'] ?? '', 120);
            $mobile = cleanStr($body['mobile'] ?? '', 40);
            $email = cleanStr($body['email'] ?? '', 160);
            $avail = cleanStr($body['availability'] ?? 'Available', 20);
            $img = cleanStr($body['profileImage'] ?? '', 500);
            if (mb_strlen($fullName) < 2 || !isValidEmailStr($email) || !in_array($avail, ['Available', 'Unavailable'], true) || !isSafeHttpUrlStr($img)) {
                respondJson(['error' => 'Invalid doctor details.'], 400);
            }
            $pdo->prepare(
                'UPDATE doctors SET full_name = ?, specialization = ?, qualification = ?, mobile = ?, email = ?, availability = ?, profile_image = ? WHERE id = ?'
            )->execute([$fullName, $spec, $qual, $mobile, $email, $avail, $img !== '' ? $img : null, $itemId]);
            $pdo->prepare('UPDATE appointments SET doctor_name = ? WHERE doctor_id = ?')->execute([$fullName, $itemId]);
            $stmt->execute([$itemId]);
            respondJson(['doctor' => mapDoctorRow($stmt->fetch())]);
        }
        if ($method === 'DELETE' && $itemId !== '') {
            $stmt = $pdo->prepare('DELETE FROM doctors WHERE id = ?');
            $stmt->execute([$itemId]);
            if ($stmt->rowCount() === 0) {
                respondJson(['error' => 'Doctor not found.'], 404);
            }
            respondJson(['ok' => true]);
        }
    }

    // =========================================================================
    // APPOINTMENTS CRUD (Enforces registered patient, available doctor, no overlap)
    // =========================================================================
    if ($resource === 'appointments') {
        if ($method === 'GET') {
            $rows = array_map('mapAppointmentRow', $pdo->query('SELECT * FROM appointments ORDER BY appointment_date DESC')->fetchAll());
            respondJson(['appointments' => $rows]);
        }
        if ($method === 'POST') {
            $patientId = cleanStr($body['patientId'] ?? '', 40);
            $doctorId = cleanStr($body['doctorId'] ?? '', 40);
            $date = cleanStr($body['date'] ?? '', 10);
            $time = cleanStr($body['time'] ?? '', 5);
            $reason = cleanStr($body['reason'] ?? '', 300);

            if (!isValidDateIso($date) || !isValidTime24($time) || mb_strlen($reason) < 3) {
                respondJson(['error' => 'Valid date, time, and appointment reason are required.'], 400);
            }
            $stmtP = $pdo->prepare('SELECT id, full_name FROM patients WHERE id = ?');
            $stmtP->execute([$patientId]);
            $patient = $stmtP->fetch();
            if (!$patient) {
                respondJson(['error' => 'Only registered patients can book appointments.'], 400);
            }
            $stmtD = $pdo->prepare('SELECT id, full_name, availability FROM doctors WHERE id = ?');
            $stmtD->execute([$doctorId]);
            $doctor = $stmtD->fetch();
            if (!$doctor) {
                respondJson(['error' => 'Selected doctor does not exist.'], 400);
            }
            if ($doctor['availability'] !== 'Available') {
                respondJson(['error' => "{$doctor['full_name']} is currently unavailable for appointments."], 400);
            }
            $stmtC = $pdo->prepare(
                "SELECT id FROM appointments WHERE doctor_id = ? AND appointment_date = ? AND appointment_time = ? AND status != 'Cancelled' LIMIT 1"
            );
            $stmtC->execute([$doctorId, $date, $time]);
            if ($stmtC->fetch()) {
                respondJson(['error' => "{$doctor['full_name']} already has an appointment booked on {$date} at {$time}."], 400);
            }

            $id = generateNextIdPhp($pdo, 'appointments', 'APT', 8801);
            $now = gmdate('c');
            $pdo->prepare(
                'INSERT INTO appointments (id, patient_id, patient_name, doctor_id, doctor_name, appointment_date, appointment_time, reason, status, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([$id, $patient['id'], $patient['full_name'], $doctor['id'], $doctor['full_name'], $date, $time, $reason, 'Booked', $now]);

            appendNotificationPhp($pdo, 'appointment', 'New Appointment Booked', "{$id}: {$patient['full_name']} scheduled with {$doctor['full_name']} on {$date} at {$time}.");
            respondJson(['appointment' => [
                'id' => $id, 'patientId' => $patient['id'], 'patientName' => $patient['full_name'],
                'doctorId' => $doctor['id'], 'doctorName' => $doctor['full_name'],
                'date' => $date, 'time' => $time, 'reason' => $reason, 'status' => 'Booked', 'createdAt' => $now,
            ]], 201);
        }
        if ($method === 'PUT' && $itemId !== '') {
            $stmtA = $pdo->prepare('SELECT * FROM appointments WHERE id = ?');
            $stmtA->execute([$itemId]);
            $existing = $stmtA->fetch();
            if (!$existing) {
                respondJson(['error' => 'Appointment not found.'], 404);
            }
            $patientId = cleanStr($body['patientId'] ?? '', 40) ?: $existing['patient_id'];
            $doctorId = cleanStr($body['doctorId'] ?? '', 40) ?: $existing['doctor_id'];
            $date = cleanStr($body['date'] ?? '', 10) ?: $existing['appointment_date'];
            $time = cleanStr($body['time'] ?? '', 5) ?: $existing['appointment_time'];
            $reason = cleanStr($body['reason'] ?? '', 300) ?: $existing['reason'];
            $status = cleanStr($body['status'] ?? '', 20) ?: $existing['status'];

            if (!in_array($status, ['Booked', 'Completed', 'Cancelled'], true) || !isValidDateIso($date) || !isValidTime24($time)) {
                respondJson(['error' => 'Invalid appointment parameters.'], 400);
            }

            $stmtP = $pdo->prepare('SELECT id, full_name FROM patients WHERE id = ?');
            $stmtP->execute([$patientId]);
            $patient = $stmtP->fetch();
            $stmtD = $pdo->prepare('SELECT id, full_name, availability FROM doctors WHERE id = ?');
            $stmtD->execute([$doctorId]);
            $doctor = $stmtD->fetch();
            if (!$patient || !$doctor) {
                respondJson(['error' => 'Invalid patient or doctor selection.'], 400);
            }
            if ($status === 'Booked' && $doctor['availability'] !== 'Available') {
                respondJson(['error' => "{$doctor['full_name']} is currently unavailable."], 400);
            }
            if ($status !== 'Cancelled') {
                $stmtC = $pdo->prepare(
                    "SELECT id FROM appointments WHERE doctor_id = ? AND appointment_date = ? AND appointment_time = ? AND status != 'Cancelled' AND id != ? LIMIT 1"
                );
                $stmtC->execute([$doctorId, $date, $time, $itemId]);
                if ($stmtC->fetch()) {
                    respondJson(['error' => "{$doctor['full_name']} already has an appointment on {$date} at {$time}."], 400);
                }
            }

            $pdo->prepare(
                'UPDATE appointments SET patient_id = ?, patient_name = ?, doctor_id = ?, doctor_name = ?, appointment_date = ?, appointment_time = ?, reason = ?, status = ? WHERE id = ?'
            )->execute([$patient['id'], $patient['full_name'], $doctor['id'], $doctor['full_name'], $date, $time, $reason, $status, $itemId]);

            if ($existing['status'] !== 'Cancelled' && $status === 'Cancelled') {
                appendNotificationPhp($pdo, 'cancellation', 'Appointment Cancelled', "{$itemId} for {$patient['full_name']} with {$doctor['full_name']} was cancelled.");
            }
            $stmtA->execute([$itemId]);
            respondJson(['appointment' => mapAppointmentRow($stmtA->fetch())]);
        }
        if ($method === 'DELETE' && $itemId !== '') {
            $stmt = $pdo->prepare('DELETE FROM appointments WHERE id = ?');
            $stmt->execute([$itemId]);
            if ($stmt->rowCount() === 0) {
                respondJson(['error' => 'Appointment not found.'], 404);
            }
            respondJson(['ok' => true]);
        }
    }

    // =========================================================================
    // BEDS CRUD (Prevents duplicate bed numbers)
    // =========================================================================
    if ($resource === 'beds') {
        if ($method === 'GET') {
            respondJson(['beds' => array_map('mapBedRow', $pdo->query('SELECT * FROM beds ORDER BY bed_number ASC')->fetchAll())]);
        }
        if ($method === 'POST') {
            $bedNumber = strtoupper(cleanStr($body['bedNumber'] ?? '', 30));
            $wardName = cleanStr($body['wardName'] ?? '', 80);
            $status = cleanStr($body['status'] ?? 'Available', 20);
            $patientName = cleanStr($body['assignedPatientName'] ?? '', 120);

            if (mb_strlen($bedNumber) < 2 || mb_strlen($wardName) < 2 || !in_array($status, ['Available', 'Occupied', 'Maintenance'], true)) {
                respondJson(['error' => 'Valid bed number, ward name, and status are required.'], 400);
            }
            $stmtDup = $pdo->prepare('SELECT id FROM beds WHERE UPPER(bed_number) = ? LIMIT 1');
            $stmtDup->execute([$bedNumber]);
            if ($stmtDup->fetch()) {
                respondJson(['error' => "Bed number \"{$bedNumber}\" already exists."], 409);
            }

            $id = generateNextIdPhp($pdo, 'beds', 'BED', 301);
            $now = gmdate('c');
            $assigned = ($status === 'Occupied' && $patientName !== '') ? $patientName : null;
            $pdo->prepare(
                'INSERT INTO beds (id, bed_number, ward_name, status, assigned_patient_name, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
            )->execute([$id, $bedNumber, $wardName, $status, $assigned, $now]);
            respondJson(['bed' => [
                'id' => $id, 'bedNumber' => $bedNumber, 'wardName' => $wardName,
                'status' => $status, 'assignedPatientName' => $assigned, 'updatedAt' => $now,
            ]], 201);
        }
        if ($method === 'PUT' && $itemId !== '') {
            $stmt = $pdo->prepare('SELECT * FROM beds WHERE id = ?');
            $stmt->execute([$itemId]);
            $existing = $stmt->fetch();
            if (!$existing) {
                respondJson(['error' => 'Bed not found.'], 404);
            }
            $bedNumber = strtoupper(cleanStr($body['bedNumber'] ?? '', 30)) ?: $existing['bed_number'];
            $wardName = cleanStr($body['wardName'] ?? '', 80) ?: $existing['ward_name'];
            $status = cleanStr($body['status'] ?? '', 20) ?: $existing['status'];
            $patientName = array_key_exists('assignedPatientName', $body)
                ? cleanStr($body['assignedPatientName'], 120)
                : (string) ($existing['assigned_patient_name'] ?? '');

            if (!in_array($status, ['Available', 'Occupied', 'Maintenance'], true)) {
                respondJson(['error' => 'Invalid bed status.'], 400);
            }
            $stmtDup = $pdo->prepare('SELECT id FROM beds WHERE UPPER(bed_number) = ? AND id != ? LIMIT 1');
            $stmtDup->execute([$bedNumber, $itemId]);
            if ($stmtDup->fetch()) {
                respondJson(['error' => "Bed number \"{$bedNumber}\" already exists."], 409);
            }
            $assigned = ($status === 'Occupied' && $patientName !== '') ? $patientName : null;
            $pdo->prepare('UPDATE beds SET bed_number = ?, ward_name = ?, status = ?, assigned_patient_name = ?, updated_at = ? WHERE id = ?')
                ->execute([$bedNumber, $wardName, $status, $assigned, gmdate('c'), $itemId]);
            $stmt->execute([$itemId]);
            respondJson(['bed' => mapBedRow($stmt->fetch())]);
        }
        if ($method === 'DELETE' && $itemId !== '') {
            $stmt = $pdo->prepare('DELETE FROM beds WHERE id = ?');
            $stmt->execute([$itemId]);
            if ($stmt->rowCount() === 0) {
                respondJson(['error' => 'Bed not found.'], 404);
            }
            respondJson(['ok' => true]);
        }
    }

    // =========================================================================
    // MEDICINES CRUD
    // =========================================================================
    if ($resource === 'medicines') {
        if ($method === 'GET') {
            respondJson(['medicines' => array_map('mapMedicineRow', $pdo->query('SELECT * FROM medicines ORDER BY id DESC')->fetchAll())]);
        }
        if ($method === 'POST') {
            $name = cleanStr($body['name'] ?? '', 140);
            $qty = isset($body['quantity']) ? (int) $body['quantity'] : -1;
            $thresh = isset($body['lowStockThreshold']) && (int) $body['lowStockThreshold'] > 0 ? (int) $body['lowStockThreshold'] : 25;
            $expiry = cleanStr($body['expiryDate'] ?? '', 10);
            $supplier = cleanStr($body['supplierName'] ?? '', 120);

            if (mb_strlen($name) < 2 || mb_strlen($supplier) < 2 || $qty < 0 || !isValidDateIso($expiry)) {
                respondJson(['error' => 'Valid medicine name, supplier, quantity, and expiry date are required.'], 400);
            }
            $id = generateNextIdPhp($pdo, 'medicines', 'MED', 501);
            $today = gmdate('Y-m-d');
            $pdo->prepare(
                'INSERT INTO medicines (id, name, quantity, low_stock_threshold, expiry_date, supplier_name, date_added)
                 VALUES (?, ?, ?, ?, ?, ?, ?)'
            )->execute([$id, $name, $qty, $thresh, $expiry, $supplier, $today]);

            $med = ['id' => $id, 'name' => $name, 'quantity' => $qty, 'lowStockThreshold' => $thresh, 'expiryDate' => $expiry, 'supplierName' => $supplier, 'dateAdded' => $today];
            if (getStockStatusPhp($med) !== 'Normal') {
                appendNotificationPhp($pdo, 'medicine_stock', 'Low Medicine Stock', "{$name} ({$id}) has only {$qty} units in stock.");
            }
            $exp = getExpiryStatusPhp($expiry);
            if ($exp !== 'Valid') {
                appendNotificationPhp($pdo, 'medicine_expiry', $exp === 'Expired' ? 'Expired Medicine Logged' : 'Medicine Expiring Soon', "{$name} ({$id}) expires on {$expiry}.");
            }
            respondJson(['medicine' => $med], 201);
        }
        if ($method === 'PUT' && $itemId !== '') {
            $stmt = $pdo->prepare('SELECT * FROM medicines WHERE id = ?');
            $stmt->execute([$itemId]);
            $existing = $stmt->fetch();
            if (!$existing) {
                respondJson(['error' => 'Medicine not found.'], 404);
            }
            $name = cleanStr($body['name'] ?? '', 140) ?: $existing['name'];
            $qty = array_key_exists('quantity', $body) ? (int) $body['quantity'] : (int) $existing['quantity'];
            $thresh = array_key_exists('lowStockThreshold', $body) ? (int) $body['lowStockThreshold'] : (int) $existing['low_stock_threshold'];
            $expiry = cleanStr($body['expiryDate'] ?? '', 10) ?: $existing['expiry_date'];
            $supplier = cleanStr($body['supplierName'] ?? '', 120) ?: $existing['supplier_name'];
            if ($qty < 0 || !isValidDateIso($expiry)) {
                respondJson(['error' => 'Invalid quantity or expiry date.'], 400);
            }
            $wasNormal = getStockStatusPhp(mapMedicineRow($existing)) === 'Normal';
            $pdo->prepare('UPDATE medicines SET name = ?, quantity = ?, low_stock_threshold = ?, expiry_date = ?, supplier_name = ? WHERE id = ?')
                ->execute([$name, $qty, max(1, $thresh), $expiry, $supplier, $itemId]);
            $stmt->execute([$itemId]);
            $updated = mapMedicineRow($stmt->fetch());
            if ($wasNormal && getStockStatusPhp($updated) !== 'Normal') {
                appendNotificationPhp($pdo, 'medicine_stock', 'Low Medicine Stock', "{$name} ({$itemId}) dropped to {$qty} units.");
            }
            respondJson(['medicine' => $updated]);
        }
        if ($method === 'DELETE' && $itemId !== '') {
            $stmt = $pdo->prepare('DELETE FROM medicines WHERE id = ?');
            $stmt->execute([$itemId]);
            if ($stmt->rowCount() === 0) {
                respondJson(['error' => 'Medicine not found.'], 404);
            }
            respondJson(['ok' => true]);
        }
    }

    // =========================================================================
    // MEDICAL EQUIPMENT CRUD
    // =========================================================================
    if ($resource === 'equipment') {
        if ($method === 'GET') {
            respondJson(['equipment' => array_map('mapEquipmentRow', $pdo->query('SELECT * FROM medical_equipment ORDER BY id DESC')->fetchAll())]);
        }
        if ($method === 'POST') {
            $name = cleanStr($body['name'] ?? '', 140);
            $qty = isset($body['quantity']) ? (int) $body['quantity'] : 0;
            $cond = cleanStr($body['condition'] ?? 'Working', 30);
            $loc = cleanStr($body['location'] ?? '', 120);
            if (mb_strlen($name) < 2 || mb_strlen($loc) < 2 || $qty < 1 || !in_array($cond, ['Working', 'Under Maintenance', 'Out of Service'], true)) {
                respondJson(['error' => 'Valid equipment name, quantity, condition, and location are required.'], 400);
            }
            $id = generateNextIdPhp($pdo, 'medical_equipment', 'EQP', 101);
            $now = gmdate('c');
            $pdo->prepare(
                'INSERT INTO medical_equipment (id, name, quantity, condition_status, location, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
            )->execute([$id, $name, $qty, $cond, $loc, $now]);
            if ($cond !== 'Working') {
                appendNotificationPhp($pdo, 'equipment', 'Equipment Maintenance Alert', "{$name} ({$loc}) is registered as {$cond}.");
            }
            respondJson(['equipment' => ['id' => $id, 'name' => $name, 'quantity' => $qty, 'condition' => $cond, 'location' => $loc, 'updatedAt' => $now]], 201);
        }
        if ($method === 'PUT' && $itemId !== '') {
            $stmt = $pdo->prepare('SELECT * FROM medical_equipment WHERE id = ?');
            $stmt->execute([$itemId]);
            $existing = $stmt->fetch();
            if (!$existing) {
                respondJson(['error' => 'Equipment not found.'], 404);
            }
            $name = cleanStr($body['name'] ?? '', 140) ?: $existing['name'];
            $qty = array_key_exists('quantity', $body) ? (int) $body['quantity'] : (int) $existing['quantity'];
            $cond = cleanStr($body['condition'] ?? '', 30) ?: $existing['condition_status'];
            $loc = cleanStr($body['location'] ?? '', 120) ?: $existing['location'];
            if ($qty < 1 || !in_array($cond, ['Working', 'Under Maintenance', 'Out of Service'], true)) {
                respondJson(['error' => 'Invalid equipment details.'], 400);
            }
            $pdo->prepare('UPDATE medical_equipment SET name = ?, quantity = ?, condition_status = ?, location = ?, updated_at = ? WHERE id = ?')
                ->execute([$name, $qty, $cond, $loc, gmdate('c'), $itemId]);
            if ($existing['condition_status'] === 'Working' && $cond !== 'Working') {
                appendNotificationPhp($pdo, 'equipment', 'Equipment Maintenance Alert', "{$name} ({$loc}) status changed to {$cond}.");
            }
            $stmt->execute([$itemId]);
            respondJson(['equipment' => mapEquipmentRow($stmt->fetch())]);
        }
        if ($method === 'DELETE' && $itemId !== '') {
            $stmt = $pdo->prepare('DELETE FROM medical_equipment WHERE id = ?');
            $stmt->execute([$itemId]);
            if ($stmt->rowCount() === 0) {
                respondJson(['error' => 'Equipment not found.'], 404);
            }
            respondJson(['ok' => true]);
        }
    }

    // =========================================================================
    // NOTIFICATIONS & SETTINGS
    // =========================================================================
    if ($resource === 'notifications' && $method === 'PUT') {
        if ($itemId === 'read-all') {
            $pdo->exec('UPDATE notifications SET is_read = 1');
            respondJson(['notifications' => array_map('mapNotificationRow', $pdo->query('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 40')->fetchAll())]);
        }
        if ($itemId !== '' && ($segments[2] ?? '') === 'read') {
            $stmt = $pdo->prepare('UPDATE notifications SET is_read = 1 WHERE id = ?');
            $stmt->execute([$itemId]);
            respondJson(['ok' => true]);
        }
    }

    if ($resource === 'settings' && $method === 'PUT') {
        $settings = loadSettingsPhp($pdo);
        if (!empty($body['hospitalInfo']) && is_array($body['hospitalInfo'])) {
            $h = $body['hospitalInfo'];
            $settings['hospitalInfo'] = [
                'name' => cleanStr($h['name'] ?? '', 140) ?: $settings['hospitalInfo']['name'],
                'code' => cleanStr($h['code'] ?? '', 40) ?: $settings['hospitalInfo']['code'],
                'address' => cleanStr($h['address'] ?? '', 260) ?: $settings['hospitalInfo']['address'],
                'phone' => cleanStr($h['phone'] ?? '', 40) ?: $settings['hospitalInfo']['phone'],
                'email' => cleanStr($h['email'] ?? '', 140) ?: $settings['hospitalInfo']['email'],
                'emergencyLine' => cleanStr($h['emergencyLine'] ?? '', 40) ?: $settings['hospitalInfo']['emergencyLine'],
            ];
        }
        if (!empty($body['notificationPreferences']) && is_array($body['notificationPreferences'])) {
            $p = $body['notificationPreferences'];
            $settings['notificationPreferences'] = [
                'newPatientAlerts' => !empty($p['newPatientAlerts']),
                'appointmentAlerts' => !empty($p['appointmentAlerts']),
                'lowStockAlerts' => !empty($p['lowStockAlerts']),
                'expiryAlerts' => !empty($p['expiryAlerts']),
                'equipmentMaintenanceAlerts' => !empty($p['equipmentMaintenanceAlerts']),
                'bedCapacityAlerts' => !empty($p['bedCapacityAlerts']),
            ];
        }
        if (!empty($body['appearance']) && is_array($body['appearance'])) {
            $a = $body['appearance'];
            if (in_array($a['themeMode'] ?? '', ['light', 'high-contrast', 'dark'], true)) {
                $settings['appearance']['themeMode'] = $a['themeMode'];
            }
            if (in_array($a['tableDensity'] ?? '', ['comfortable', 'compact'], true)) {
                $settings['appearance']['tableDensity'] = $a['tableDensity'];
            }
        }
        $pdo->prepare('REPLACE INTO hospital_settings (setting_key, setting_value) VALUES (?, ?)')
            ->execute(['app_settings', json_encode($settings)]);
        respondJson(['settings' => $settings]);
    }

    respondJson(['error' => 'Endpoint not found.'], 404);
} catch (Throwable $e) {
    error_log('SmartCare PHP API Error: ' . $e->getMessage());
    respondJson(['error' => 'An internal server error occurred.'], 500);
}
