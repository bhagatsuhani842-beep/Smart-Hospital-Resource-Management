<?php
declare(strict_types=1);

/**
 * SmartCare PDO Database Connector
 * Supports MySQL (via DB_HOST/DB_NAME/DB_USER/DB_PASS environment variables)
 * with automatic zero-config SQLite fallback for instant local testing.
 */
function getSmartCareDb(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dbHost = getenv('DB_HOST') ?: '';
    $dbName = getenv('DB_NAME') ?: 'smartcare_hms';
    $dbUser = getenv('DB_USER') ?: 'root';
    $dbPass = getenv('DB_PASS') ?: '';

    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];

    if ($dbHost !== '') {
        $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $dbHost, $dbName);
        $pdo = new PDO($dsn, $dbUser, $dbPass, $options);
        initializeSchema($pdo, 'mysql');
    } else {
        $dbDir = dirname(__DIR__) . '/database';
        if (!is_dir($dbDir)) {
            mkdir($dbDir, 0750, true);
        }
        $sqlitePath = $dbDir . '/smartcare.sqlite';
        $pdo = new PDO('sqlite:' . $sqlitePath, null, null, $options);
        $pdo->exec('PRAGMA foreign_keys = ON;');
        initializeSchema($pdo, 'sqlite');
    }

    seedInitialHospitalData($pdo);
    return $pdo;
}

function initializeSchema(PDO $pdo, string $driver): void
{
    $statements = [
        "CREATE TABLE IF NOT EXISTS admin_users (
            id VARCHAR(32) PRIMARY KEY,
            full_name VARCHAR(120) NOT NULL,
            email VARCHAR(160) NOT NULL UNIQUE,
            role VARCHAR(80) NOT NULL,
            phone VARCHAR(40) NOT NULL DEFAULT '',
            password_hash VARCHAR(255) NOT NULL,
            created_at VARCHAR(40) NOT NULL
        )",
        "CREATE TABLE IF NOT EXISTS admin_sessions (
            token_hash VARCHAR(128) PRIMARY KEY,
            user_id VARCHAR(32) NOT NULL,
            expires_at BIGINT NOT NULL
        )",
        "CREATE TABLE IF NOT EXISTS patients (
            id VARCHAR(32) PRIMARY KEY,
            full_name VARCHAR(120) NOT NULL,
            age INT NOT NULL,
            gender VARCHAR(20) NOT NULL,
            mobile VARCHAR(40) NOT NULL,
            email VARCHAR(160) NOT NULL,
            health_concern VARCHAR(240) NOT NULL,
            address TEXT NOT NULL,
            registration_date VARCHAR(10) NOT NULL,
            created_at VARCHAR(40) NOT NULL
        )",
        "CREATE TABLE IF NOT EXISTS doctors (
            id VARCHAR(32) PRIMARY KEY,
            full_name VARCHAR(120) NOT NULL,
            specialization VARCHAR(80) NOT NULL,
            qualification VARCHAR(120) NOT NULL,
            mobile VARCHAR(40) NOT NULL,
            email VARCHAR(160) NOT NULL,
            availability VARCHAR(20) NOT NULL DEFAULT 'Available',
            profile_image TEXT,
            created_at VARCHAR(40) NOT NULL
        )",
        "CREATE TABLE IF NOT EXISTS appointments (
            id VARCHAR(32) PRIMARY KEY,
            patient_id VARCHAR(32) NOT NULL,
            patient_name VARCHAR(120) NOT NULL,
            doctor_id VARCHAR(32) NOT NULL,
            doctor_name VARCHAR(120) NOT NULL,
            appointment_date VARCHAR(10) NOT NULL,
            appointment_time VARCHAR(5) NOT NULL,
            reason TEXT NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'Booked',
            created_at VARCHAR(40) NOT NULL
        )",
        "CREATE TABLE IF NOT EXISTS beds (
            id VARCHAR(32) PRIMARY KEY,
            bed_number VARCHAR(30) NOT NULL UNIQUE,
            ward_name VARCHAR(80) NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'Available',
            assigned_patient_name VARCHAR(120),
            updated_at VARCHAR(40) NOT NULL
        )",
        "CREATE TABLE IF NOT EXISTS medicines (
            id VARCHAR(32) PRIMARY KEY,
            name VARCHAR(140) NOT NULL,
            quantity INT NOT NULL,
            low_stock_threshold INT NOT NULL DEFAULT 25,
            expiry_date VARCHAR(10) NOT NULL,
            supplier_name VARCHAR(120) NOT NULL,
            date_added VARCHAR(10) NOT NULL
        )",
        "CREATE TABLE IF NOT EXISTS medical_equipment (
            id VARCHAR(32) PRIMARY KEY,
            name VARCHAR(140) NOT NULL,
            quantity INT NOT NULL,
            condition_status VARCHAR(30) NOT NULL DEFAULT 'Working',
            location VARCHAR(120) NOT NULL,
            updated_at VARCHAR(40) NOT NULL
        )",
        "CREATE TABLE IF NOT EXISTS notifications (
            id VARCHAR(32) PRIMARY KEY,
            type VARCHAR(30) NOT NULL,
            title VARCHAR(140) NOT NULL,
            message TEXT NOT NULL,
            is_read TINYINT NOT NULL DEFAULT 0,
            created_at VARCHAR(40) NOT NULL
        )",
        "CREATE TABLE IF NOT EXISTS hospital_settings (
            setting_key VARCHAR(40) PRIMARY KEY,
            setting_value TEXT NOT NULL
        )",
    ];

    foreach ($statements as $sql) {
        $pdo->exec($sql);
    }
}

function seedInitialHospitalData(PDO $pdo): void
{
    $patientCount = (int) $pdo->query('SELECT COUNT(*) FROM patients')->fetchColumn();
    if ($patientCount > 0) {
        return;
    }

    $now = gmdate('c');
    $today = gmdate('Y-m-d');
    $tomorrow = gmdate('Y-m-d', strtotime('+1 day'));
    $yesterday = gmdate('Y-m-d', strtotime('-1 day'));

    $patients = [
        ['PAT-1046', 'Maya Lin', 29, 'Female', '+1 (555) 214-8821', 'maya.lin@email.com', 'Seasonal asthma checkup', '142 Harbor Ave, Boston, MA', $today],
        ['PAT-1045', 'Arthur Pendelton', 67, 'Male', '+1 (555) 391-4420', 'a.pendelton@email.com', 'Post-operative cardiac monitoring', '88 Oakridge Lane, Cambridge, MA', $today],
        ['PAT-1044', 'Sophia Patel', 34, 'Female', '+1 (555) 602-7745', 'sophia.patel@email.com', 'Recurring migraine consultation', '510 Beacon St, Boston, MA', '2026-09-14'],
        ['PAT-1043', 'Daniel Brooks', 51, 'Male', '+1 (555) 488-1903', 'd.brooks@email.com', 'Type 2 diabetes management', '29 Elm Terrace, Brookline, MA', '2026-08-22'],
        ['PAT-1042', 'Elena Rostova', 42, 'Female', '+1 (555) 733-9182', 'elena.rostova@email.com', 'Persistent chest tightness & ECG', '704 Commonwealth Ave, Boston, MA', '2026-07-19'],
        ['PAT-1041', 'Marcus Vance', 58, 'Male', '+1 (555) 812-3304', 'marcus.vance@email.com', 'Hypertension medication review', '19 Newbury Pl, Quincy, MA', '2026-06-11'],
        ['PAT-1040', 'Chloe Sterling', 12, 'Female', '+1 (555) 290-6511', 'sterling.family@email.com', 'Pediatric immunization & wellness', '315 Maple St, Newton, MA', '2026-05-08'],
        ['PAT-1039', 'David Chen', 46, 'Male', '+1 (555) 945-2087', 'david.chen@email.com', 'Lumbar disc rehabilitation', '63 Boylston Rd, Somerville, MA', '2026-04-03'],
        ['PAT-1038', 'Hannah Al-Mansoor', 31, 'Female', '+1 (555) 664-7391', 'hannah.am@email.com', 'Prenatal ultrasound follow-up', '218 Tremont St, Boston, MA', '2026-03-17'],
        ['PAT-1037', 'Robert Kowalski', 63, 'Male', '+1 (555) 509-8840', 'r.kowalski@email.com', 'Right knee arthroscopy review', '910 Dorchester Ave, Boston, MA', '2026-02-12'],
    ];

    $stmtPat = $pdo->prepare(
        'INSERT INTO patients (id, full_name, age, gender, mobile, email, health_concern, address, registration_date, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    foreach ($patients as $p) {
        $stmtPat->execute([...$p, $now]);
    }

    $doctors = [
        ['DOC-201', 'Dr. Julian Sterling', 'Cardiology', 'MD, FACC', '+1 (555) 901-2201', 'j.sterling@smartcare.org', 'Available'],
        ['DOC-202', 'Dr. Aris Thorne', 'Neurology', 'MD, PhD', '+1 (555) 901-2202', 'a.thorne@smartcare.org', 'Available'],
        ['DOC-203', 'Dr. Nadia Okafor', 'Pediatrics', 'MD, FAAP', '+1 (555) 901-2203', 'n.okafor@smartcare.org', 'Available'],
        ['DOC-204', 'Dr. Vikram Mehta', 'Orthopedics', 'MS, FAAOS', '+1 (555) 901-2204', 'v.mehta@smartcare.org', 'Available'],
        ['DOC-205', 'Dr. Hannah Morales', 'Internal Medicine', 'MD, FACP', '+1 (555) 901-2205', 'h.morales@smartcare.org', 'Unavailable'],
        ['DOC-206', 'Dr. Samuel Park', 'General Surgery', 'MD, FACS', '+1 (555) 901-2206', 's.park@smartcare.org', 'Available'],
    ];

    $stmtDoc = $pdo->prepare(
        'INSERT INTO doctors (id, full_name, specialization, qualification, mobile, email, availability, profile_image, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)'
    );
    foreach ($doctors as $d) {
        $stmtDoc->execute([...$d, $now]);
    }

    $appointments = [
        ['APT-8824', 'PAT-1042', 'Elena Rostova', 'DOC-201', 'Dr. Julian Sterling', $today, '09:30', 'Follow-up ECG review and blood pressure evaluation', 'Booked'],
        ['APT-8823', 'PAT-1044', 'Sophia Patel', 'DOC-202', 'Dr. Aris Thorne', $today, '11:00', 'Neurological evaluation for chronic migraines', 'Booked'],
        ['APT-8822', 'PAT-1040', 'Chloe Sterling', 'DOC-203', 'Dr. Nadia Okafor', $today, '14:00', 'Annual pediatric immunization booster', 'Completed'],
        ['APT-8821', 'PAT-1039', 'David Chen', 'DOC-204', 'Dr. Vikram Mehta', $tomorrow, '10:30', 'Post-physical therapy spine mobility check', 'Booked'],
        ['APT-8820', 'PAT-1045', 'Arthur Pendelton', 'DOC-201', 'Dr. Julian Sterling', $tomorrow, '13:30', 'Post-operative valve recovery consultation', 'Booked'],
        ['APT-8819', 'PAT-1041', 'Marcus Vance', 'DOC-205', 'Dr. Hannah Morales', $yesterday, '15:00', 'Hypertension prescription adjustment', 'Completed'],
        ['APT-8818', 'PAT-1037', 'Robert Kowalski', 'DOC-204', 'Dr. Vikram Mehta', $yesterday, '16:30', 'Knee replacement follow-up cancelled by patient', 'Cancelled'],
    ];

    $stmtApt = $pdo->prepare(
        'INSERT INTO appointments (id, patient_id, patient_name, doctor_id, doctor_name, appointment_date, appointment_time, reason, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    foreach ($appointments as $a) {
        $stmtApt->execute([...$a, $now]);
    }

    $beds = [
        ['BED-301', 'ICU-101', 'Intensive Care Unit', 'Occupied', 'Arthur Pendelton'],
        ['BED-302', 'ICU-102', 'Intensive Care Unit', 'Available', null],
        ['BED-303', 'ICU-103', 'Intensive Care Unit', 'Maintenance', null],
        ['BED-304', 'CAR-201', 'Cardiology Ward', 'Occupied', 'Elena Rostova'],
        ['BED-305', 'CAR-202', 'Cardiology Ward', 'Available', null],
        ['BED-306', 'PED-301', 'Pediatrics Ward', 'Available', null],
        ['BED-307', 'PED-302', 'Pediatrics Ward', 'Occupied', 'Chloe Sterling'],
        ['BED-308', 'GEN-401', 'General Ward', 'Available', null],
        ['BED-309', 'GEN-402', 'General Ward', 'Occupied', 'Marcus Vance'],
        ['BED-310', 'GEN-403', 'General Ward', 'Available', null],
        ['BED-311', 'SUR-501', 'Surgical Recovery', 'Occupied', 'Robert Kowalski'],
        ['BED-312', 'SUR-502', 'Surgical Recovery', 'Maintenance', null],
    ];

    $stmtBed = $pdo->prepare(
        'INSERT INTO beds (id, bed_number, ward_name, status, assigned_patient_name, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)'
    );
    foreach ($beds as $b) {
        $stmtBed->execute([...$b, $now]);
    }

    $expSoon = gmdate('Y-m-d', strtotime('+30 days'));
    $expired = gmdate('Y-m-d', strtotime('-15 days'));
    $medicines = [
        ['MED-501', 'Amoxicillin 500mg Capsules', 420, 50, '2027-08-15', 'McKesson Pharma', '2026-01-12'],
        ['MED-502', 'Epinephrine 1mg/mL Auto-Injector', 14, 25, '2027-03-30', 'Cardinal Health', '2026-02-04'],
        ['MED-503', 'Atorvastatin 20mg Tablets', 280, 40, '2027-11-20', 'AmerisourceBergen', '2026-01-28'],
        ['MED-504', 'Insulin Glargine 100U/mL Pens', 18, 30, $expSoon, 'NovoMed Supply', '2026-03-09'],
        ['MED-505', 'Paracetamol IV 1000mg Vials', 510, 60, '2028-01-10', 'Medline Industries', '2026-04-15'],
        ['MED-506', 'Heparin Sodium 5000U Vials', 9, 20, $expired, 'Baxter Clinical', '2025-11-20'],
    ];

    $stmtMed = $pdo->prepare(
        'INSERT INTO medicines (id, name, quantity, low_stock_threshold, expiry_date, supplier_name, date_added)
         VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    foreach ($medicines as $m) {
        $stmtMed->execute($m);
    }

    $equipment = [
        ['EQP-101', 'GE Revolution CT Scanner', 2, 'Working', 'Radiology Wing B'],
        ['EQP-102', 'Philips IntelliVue MX800 Monitor', 18, 'Working', 'Intensive Care Unit'],
        ['EQP-103', 'Drager Evita V800 Ventilator', 8, 'Working', 'ICU & Emergency'],
        ['EQP-104', 'Zoll R Series Defibrillator', 6, 'Under Maintenance', 'Cardiology Ward'],
        ['EQP-105', 'Siemens Magnetom Vida MRI', 1, 'Working', 'Imaging Center Floor 1'],
        ['EQP-106', 'Mindray Portable Ultrasound', 3, 'Out of Service', 'Biomedical Workshop'],
    ];

    $stmtEqp = $pdo->prepare(
        'INSERT INTO medical_equipment (id, name, quantity, condition_status, location, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)'
    );
    foreach ($equipment as $e) {
        $stmtEqp->execute([...$e, $now]);
    }

    $notifications = [
        ['NTF-9001', 'medicine_stock', 'Low Medicine Stock', 'Epinephrine 1mg/mL Auto-Injector is below threshold (14 remaining).', 0],
        ['NTF-9002', 'medicine_expiry', 'Expired Medicine Alert', 'Heparin Sodium 5000U Vials (MED-506) has passed its expiry date.', 0],
        ['NTF-9003', 'equipment', 'Equipment Maintenance Required', 'Zoll R Series Defibrillator in Cardiology Ward is under maintenance.', 0],
        ['NTF-9004', 'appointment', 'New Appointment Booked', 'Elena Rostova scheduled with Dr. Julian Sterling at 09:30.', 1],
    ];

    $stmtNotif = $pdo->prepare(
        'INSERT INTO notifications (id, type, title, message, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, ?)'
    );
    foreach ($notifications as $n) {
        $stmtNotif->execute([...$n, $now]);
    }

    $defaultSettings = [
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

    $stmtSet = $pdo->prepare(
        'INSERT INTO hospital_settings (setting_key, setting_value) VALUES (?, ?)'
    );
    $stmtSet->execute(['app_settings', json_encode($defaultSettings)]);
}
