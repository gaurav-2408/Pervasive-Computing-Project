CREATE TABLE IF NOT EXISTS students (
  id BIGINT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  program VARCHAR(100) NOT NULL
);
CREATE TABLE IF NOT EXISTS student_accounts (
  student_id BIGINT PRIMARY KEY,
  email VARCHAR(254) NOT NULL UNIQUE,
  salt CHAR(32) NOT NULL,
  password_hash CHAR(64) NOT NULL,
  FOREIGN KEY (student_id) REFERENCES students(id)
);
CREATE TABLE IF NOT EXISTS student_enrollments (
  student_id BIGINT NOT NULL,
  semester VARCHAR(20) NOT NULL,
  section_id VARCHAR(80) NOT NULL,
  PRIMARY KEY (student_id, semester, section_id),
  FOREIGN KEY (student_id) REFERENCES student_accounts(student_id)
);
CREATE TABLE IF NOT EXISTS locations (
  id BIGINT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  type VARCHAR(30) NOT NULL,
  description VARCHAR(300) NOT NULL
);
CREATE TABLE IF NOT EXISTS campus_edges (
  id BIGINT PRIMARY KEY,
  source_location_id BIGINT NOT NULL,
  destination_location_id BIGINT NOT NULL,
  distance_meters DOUBLE NOT NULL CHECK (distance_meters > 0),
  estimated_walking_time_minutes DOUBLE NOT NULL CHECK (estimated_walking_time_minutes > 0),
  blocked BOOLEAN NOT NULL DEFAULT FALSE,
  congestion_level VARCHAR(10) NOT NULL DEFAULT 'LOW',
  FOREIGN KEY (source_location_id) REFERENCES locations(id),
  FOREIGN KEY (destination_location_id) REFERENCES locations(id),
  CHECK (source_location_id <> destination_location_id),
  CHECK (congestion_level IN ('LOW', 'MEDIUM', 'HIGH'))
);
CREATE TABLE IF NOT EXISTS schedules (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL,
  day_of_week VARCHAR(10) NOT NULL,
  start_time TIME(6) NOT NULL,
  end_time TIME(6) NOT NULL,
  destination_location_id BIGINT NOT NULL,
  course_name VARCHAR(120) NOT NULL,
  FOREIGN KEY (student_id) REFERENCES students(id),
  FOREIGN KEY (destination_location_id) REFERENCES locations(id),
  CHECK (end_time > start_time)
);
CREATE TABLE IF NOT EXISTS seed_history (
  version INT PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS walkway_conditions (
  id BIGINT PRIMARY KEY,
  blocked BOOLEAN NOT NULL DEFAULT FALSE,
  congestion_level VARCHAR(10) NOT NULL DEFAULT 'LOW',
  CHECK (congestion_level IN ('LOW','MEDIUM','HIGH'))
);
