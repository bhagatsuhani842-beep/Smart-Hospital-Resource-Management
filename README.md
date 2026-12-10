# SmartCare – Smart Hospital Management System (PHP + HTML + CSS + JS + SQL)

This folder contains the complete, self-contained **PHP, HTML, CSS, JavaScript, and SQL** edition of SmartCare.

## Option 1: Instant Local Run (Zero-Config SQLite)
Requires PHP 8.1+ with `pdo_sqlite` enabled:

```bash
cd php
php -S localhost:8000
```

Open `http://localhost:8000` in your browser. On the first visit, complete the **Initial Administrator Setup** form to create your admin email and password.

## Option 2: XAMPP / WAMP / LAMP with MySQL
1. Copy the contents of `php/` into `htdocs/smartcare/` (or your Apache document root).
2. Open phpMyAdmin and import `database/schema.sql`.
3. Configure environment variables in Apache or `.htaccess`:
   - `DB_HOST=127.0.0.1`
   - `DB_NAME=smartcare_hms`
   - `DB_USER=root`
   - `DB_PASS=` (your MySQL password)
4. Visit `http://localhost/smartcare/` and create your administrator account on first launch (or optionally set `ADMIN_EMAIL` and `ADMIN_PASSWORD` environment variables).

## Folder Structure
- `index.php` — HTML5 application entry point
- `api/index.php` — Complete REST API with PDO prepared statements & business rules
- `config/database.php` — PDO MySQL / SQLite connector and initial seed records
- `config/auth.php` — Secure password hashing (`password_hash`) & session management
- `database/schema.sql` — MySQL 8 / MariaDB relational schema
- `assets/css/style.css` — Responsive healthcare dashboard stylesheet
- `assets/js/` — Modular Vanilla ES6 JavaScript UI & interactive SVG charts
