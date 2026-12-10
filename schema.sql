-- SmartCare – Smart Hospital Management System
-- MySQL 8 / MariaDB Database Schema

CREATE DATABASE IF NOT EXISTS smartcare_hms
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE smartcare_hms;

CREATE TABLE IF NOT EXISTS admin_users (
  id VARCHAR(32) PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  role VARCHAR(80) NOT NULL,
  phone VARCHAR(40) NOT NULL DEFAULT '',
  password_hash VARCHAR(255) NOT NULL,
  created_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash VARCHAR(128) PRIMARY KEY,
  user_id VARCHAR(32) NOT NULL,
  expires_at BIGINT NOT NULL,
  INDEX idx_sessions_user (user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS patients (
  id VARCHAR(32) PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  age INT NOT NULL,
  gender ENUM('Female', 'Male', 'Other') NOT NULL,
  mobile VARCHAR(40) NOT NULL,
  email VARCHAR(160) NOT NULL,
  health_concern VARCHAR(240) NOT NULL,
  address TEXT NOT NULL,
  registration_date DATE NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_patients_reg_date (registration_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS doctors (
  id VARCHAR(32) PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  specialization VARCHAR(80) NOT NULL,
  qualification VARCHAR(120) NOT NULL,
  mobile VARCHAR(40) NOT NULL,
  email VARCHAR(160) NOT NULL,
  availability ENUM('Available', 'Unavailable') NOT NULL DEFAULT 'Available',
  profile_image TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_doctors_spec (specialization)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS appointments (
  id VARCHAR(32) PRIMARY KEY,
  patient_id VARCHAR(32) NOT NULL,
  patient_name VARCHAR(120) NOT NULL,
  doctor_id VARCHAR(32) NOT NULL,
  doctor_name VARCHAR(120) NOT NULL,
  appointment_date DATE NOT NULL,
  appointment_time VARCHAR(5) NOT NULL,
  reason TEXT NOT NULL,
  status ENUM('Booked', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Booked',
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_apt_doctor_slot (doctor_id, appointment_date, appointment_time)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS beds (
  id VARCHAR(32) PRIMARY KEY,
  bed_number VARCHAR(30) NOT NULL UNIQUE,
  ward_name VARCHAR(80) NOT NULL,
  status ENUM('Available', 'Occupied', 'Maintenance') NOT NULL DEFAULT 'Available',
  assigned_patient_name VARCHAR(120) NULL,
  updated_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS medicines (
  id VARCHAR(32) PRIMARY KEY,
  name VARCHAR(140) NOT NULL,
  quantity INT NOT NULL,
  low_stock_threshold INT NOT NULL DEFAULT 25,
  expiry_date DATE NOT NULL,
  supplier_name VARCHAR(120) NOT NULL,
  date_added DATE NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS medical_equipment (
  id VARCHAR(32) PRIMARY KEY,
  name VARCHAR(140) NOT NULL,
  quantity INT NOT NULL,
  condition_status ENUM('Working', 'Under Maintenance', 'Out of Service') NOT NULL DEFAULT 'Working',
  location VARCHAR(120) NOT NULL,
  updated_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(32) PRIMARY KEY,
  type VARCHAR(30) NOT NULL,
  title VARCHAR(140) NOT NULL,
  message TEXT NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS hospital_settings (
  setting_key VARCHAR(40) PRIMARY KEY,
  setting_value JSON NOT NULL
) ENGINE=InnoDB;
