-- ============================================================
--  Weather Tracker — Database Schema
--  Database : MySQL 8.0+
--  Run once  : mysql -u <user> -p < schema.sql
-- ============================================================

CREATE DATABASE IF NOT EXISTS weather_tracker
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE weather_tracker;

-- ============================================================
--  TABLE 1: locations
--  Stores every city the user wants to track.
-- ============================================================
CREATE TABLE IF NOT EXISTS locations (
    id            INT             NOT NULL AUTO_INCREMENT,
    city_name     VARCHAR(100)    NOT NULL,
    country_code  CHAR(2)         NOT NULL,          -- ISO 3166-1 alpha-2 e.g. "ZW"
    country_name  VARCHAR(100)    NOT NULL,
    latitude      DECIMAL(9, 6)   NOT NULL,
    longitude     DECIMAL(9, 6)   NOT NULL,
    is_favourite  TINYINT(1)      NOT NULL DEFAULT 0, -- 0 = no, 1 = yes
    created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                           ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    -- Prevent the same city/country pair being saved twice
    UNIQUE KEY uq_city_country (city_name, country_code),

    -- Speed up lookups by city name
    INDEX idx_city_name (city_name),
    INDEX idx_country_code (country_code)
) ENGINE=InnoDB;


-- ============================================================
--  TABLE 2: user_preferences
--  One row per user (single-user app → always id = 1).
--  Extend with a user_id FK if multi-user support is added.
-- ============================================================
CREATE TABLE IF NOT EXISTS user_preferences (
    id                  INT             NOT NULL AUTO_INCREMENT,
    temperature_unit    ENUM('C','F')   NOT NULL DEFAULT 'C',
    wind_speed_unit     ENUM('m/s','km/h','mph') NOT NULL DEFAULT 'm/s',
    refresh_interval    SMALLINT        NOT NULL DEFAULT 30,  -- minutes
    default_location_id INT             NULL,                 -- FK → locations
    theme               ENUM('auto','light','dark') NOT NULL DEFAULT 'auto',
    created_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                                 ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    -- Link default city back to locations table
    CONSTRAINT fk_prefs_location
        FOREIGN KEY (default_location_id)
        REFERENCES locations (id)
        ON DELETE SET NULL
        ON UPDATE CASCADE
) ENGINE=InnoDB;

-- Seed one default preferences row so the app always has settings to read
INSERT IGNORE INTO user_preferences (id, temperature_unit, wind_speed_unit, refresh_interval)
VALUES (1, 'C', 'm/s', 30);


-- ============================================================
--  TABLE 3: weather_snapshots
--  Every API response we save becomes a snapshot row,
--  linked to the location it belongs to.
-- ============================================================
CREATE TABLE IF NOT EXISTS weather_snapshots (
    id                  BIGINT          NOT NULL AUTO_INCREMENT,
    location_id         INT             NOT NULL,             -- FK → locations

    -- Core conditions
    fetched_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    temp_celsius        DECIMAL(5, 2)   NOT NULL,
    feels_like_celsius  DECIMAL(5, 2)   NOT NULL,
    temp_min_celsius    DECIMAL(5, 2)   NOT NULL,
    temp_max_celsius    DECIMAL(5, 2)   NOT NULL,
    humidity_pct        TINYINT         NOT NULL,             -- 0–100
    pressure_hpa        SMALLINT        NOT NULL,             -- hPa

    -- Wind
    wind_speed_ms       DECIMAL(6, 2)   NOT NULL,             -- metres/sec
    wind_direction_deg  SMALLINT        NULL,                 -- 0–360

    -- Weather condition (from OpenWeatherMap condition codes)
    condition_id        SMALLINT        NOT NULL,             -- e.g. 800 = clear
    condition_main      VARCHAR(50)     NOT NULL,             -- e.g. "Clear"
    condition_desc      VARCHAR(100)    NOT NULL,             -- e.g. "clear sky"
    condition_icon      VARCHAR(10)     NOT NULL,             -- e.g. "01d"

    -- Visibility & clouds
    visibility_m        INT             NULL,                 -- metres, nullable
    cloudiness_pct      TINYINT         NOT NULL DEFAULT 0,   -- 0–100

    -- Sunrise / sunset (Unix timestamps, nullable for forecasts)
    sunrise_utc         DATETIME        NULL,
    sunset_utc          DATETIME        NULL,

    -- Raw JSON blob — keeps the full API response for debugging / reprocessing
    raw_json            JSON            NULL,

    PRIMARY KEY (id),

    CONSTRAINT fk_snapshot_location
        FOREIGN KEY (location_id)
        REFERENCES locations (id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    -- Fast range queries: "give me all snapshots for city X in the last 7 days"
    INDEX idx_location_fetched (location_id, fetched_at),
    INDEX idx_fetched_at (fetched_at)
) ENGINE=InnoDB;


-- ============================================================
--  TABLE 4: forecast_snapshots
--  Stores 5-day / 3-hour forecast entries returned by
--  /data/2.5/forecast, linked to the parent snapshot.
-- ============================================================
CREATE TABLE IF NOT EXISTS forecast_snapshots (
    id                  BIGINT          NOT NULL AUTO_INCREMENT,
    snapshot_id         BIGINT          NOT NULL,             -- FK → weather_snapshots
    location_id         INT             NOT NULL,             -- FK → locations (denormalised for fast queries)

    forecast_dt         DATETIME        NOT NULL,             -- the time this forecast is FOR
    temp_celsius        DECIMAL(5, 2)   NOT NULL,
    temp_min_celsius    DECIMAL(5, 2)   NOT NULL,
    temp_max_celsius    DECIMAL(5, 2)   NOT NULL,
    humidity_pct        TINYINT         NOT NULL,
    wind_speed_ms       DECIMAL(6, 2)   NOT NULL,
    condition_id        SMALLINT        NOT NULL,
    condition_main      VARCHAR(50)     NOT NULL,
    condition_icon      VARCHAR(10)     NOT NULL,
    pop                 DECIMAL(4, 2)   NOT NULL DEFAULT 0.00, -- probability of precipitation 0.00–1.00

    PRIMARY KEY (id),

    CONSTRAINT fk_forecast_snapshot
        FOREIGN KEY (snapshot_id)
        REFERENCES weather_snapshots (id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    CONSTRAINT fk_forecast_location
        FOREIGN KEY (location_id)
        REFERENCES locations (id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    INDEX idx_forecast_location_dt (location_id, forecast_dt)
) ENGINE=InnoDB;
