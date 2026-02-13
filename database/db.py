"""
db.py — Weather Tracker Database Layer
=======================================
Handles all MySQL interactions for:
  - locations          (cities to track)
  - weather_snapshots  (historical API data)
  - forecast_snapshots (5-day forecast entries)
  - user_preferences   (app settings)

Usage:
    from db import WeatherDB
    db = WeatherDB()
    db.connect()
    ...
    db.disconnect()

    # Or use as a context manager (recommended)
    with WeatherDB() as db:
        db.save_location("Harare", "ZW", "Zimbabwe", -17.8252, 31.0335)
"""

import json
import logging
from datetime import datetime
from typing import Optional

import mysql.connector
from mysql.connector import Error

# ── Logging setup ─────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s"
)
log = logging.getLogger(__name__)


# ── Database configuration ────────────────────────────────────
DB_CONFIG = {
    "host":     "127.0.0.1",
    "port":     3306,
    "user":     "Bongani",           # ← change to your MySQL username
    "password": "mflu2t,tLoc",  # ← change to your MySQL password
    "database": "weather_app",
    "charset":  "utf8mb4",
    "use_pure": True,
}


class WeatherDB:
    """
    Encapsulates all database operations for the Weather Tracker app.
    Use as a context manager so connections are always closed cleanly:

        with WeatherDB() as db:
            db.save_location(...)
    """

    def __init__(self, config: dict = None):
        self.config = config or DB_CONFIG
        self.connection = None

    # ── Context manager ───────────────────────────────────────
    def __enter__(self):
        self.connect()
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        self.disconnect()
        return False  # do not suppress exceptions

    # ── Connection management ─────────────────────────────────
    def connect(self):
        """Open a connection to MySQL."""
        try:
            self.connection = mysql.connector.connect(**self.config)
            log.info("Connected to MySQL database: %s", self.config["database"])
        except Error as e:
            log.error("Failed to connect to MySQL: %s", e)
            raise

    def disconnect(self):
        """Close the MySQL connection if open."""
        if self.connection and self.connection.is_connected():
            self.connection.close()
            log.info("MySQL connection closed.")

    def _cursor(self, dictionary: bool = True):
        """Return a fresh cursor; reconnects if the connection dropped."""
        if not self.connection or not self.connection.is_connected():
            self.connect()
        return self.connection.cursor(dictionary=dictionary)

    # ================================================================
    #  LOCATIONS
    # ================================================================

    def save_location(
        self,
        city_name: str,
        country_code: str,
        country_name: str,
        latitude: float,
        longitude: float,
        is_favourite: bool = False,
    ) -> int:
        """
        Insert a new location or update it if the city/country already exists.
        Returns the location id.
        """
        sql = """
            INSERT INTO locations
                (city_name, country_code, country_name, latitude, longitude, is_favourite)
            VALUES
                (%(city)s, %(cc)s, %(cn)s, %(lat)s, %(lon)s, %(fav)s)
            ON DUPLICATE KEY UPDATE
                latitude     = VALUES(latitude),
                longitude    = VALUES(longitude),
                country_name = VALUES(country_name),
                is_favourite = VALUES(is_favourite)
        """
        params = {
            "city": city_name,
            "cc":   country_code.upper(),
            "cn":   country_name,
            "lat":  latitude,
            "lon":  longitude,
            "fav":  int(is_favourite),
        }

        cursor = self._cursor()
        try:
            cursor.execute(sql, params)
            self.connection.commit()
            location_id = cursor.lastrowid or self.get_location_id(city_name, country_code)
            log.info("Saved location: %s (%s) → id=%s", city_name, country_code, location_id)
            return location_id
        except Error as e:
            self.connection.rollback()
            log.error("save_location failed: %s", e)
            raise
        finally:
            cursor.close()

    def get_location_id(self, city_name: str, country_code: str) -> Optional[int]:
        """Return the id of a location by city name and country code, or None."""
        sql = """
            SELECT id FROM locations
            WHERE city_name = %s AND country_code = %s
            LIMIT 1
        """
        cursor = self._cursor()
        try:
            cursor.execute(sql, (city_name, country_code.upper()))
            row = cursor.fetchone()
            return row["id"] if row else None
        finally:
            cursor.close()

    def get_all_locations(self) -> list[dict]:
        """Return all saved locations."""
        cursor = self._cursor()
        try:
            cursor.execute("SELECT * FROM locations ORDER BY city_name ASC")
            return cursor.fetchall()
        finally:
            cursor.close()

    def get_favourite_locations(self) -> list[dict]:
        """Return only locations marked as favourites."""
        cursor = self._cursor()
        try:
            cursor.execute(
                "SELECT * FROM locations WHERE is_favourite = 1 ORDER BY city_name ASC"
            )
            return cursor.fetchall()
        finally:
            cursor.close()

    def delete_location(self, location_id: int) -> bool:
        """
        Delete a location by id.
        Related weather_snapshots and forecast_snapshots are deleted automatically
        via ON DELETE CASCADE in the schema.
        """
        cursor = self._cursor()
        try:
            cursor.execute("DELETE FROM locations WHERE id = %s", (location_id,))
            self.connection.commit()
            deleted = cursor.rowcount > 0
            if deleted:
                log.info("Deleted location id=%s", location_id)
            return deleted
        except Error as e:
            self.connection.rollback()
            log.error("delete_location failed: %s", e)
            raise
        finally:
            cursor.close()

    # ================================================================
    #  WEATHER SNAPSHOTS
    # ================================================================

    def save_weather_snapshot(self, location_id: int, api_data: dict) -> int:
        """
        Parse an OpenWeatherMap /weather response dict and persist it.
        Returns the new snapshot id.

        Expected api_data keys (standard OWM response):
            main.temp, main.feels_like, main.temp_min, main.temp_max,
            main.humidity, main.pressure,
            wind.speed, wind.deg,
            weather[0].id, weather[0].main, weather[0].description, weather[0].icon,
            visibility, clouds.all,
            sys.sunrise, sys.sunset  (Unix timestamps)
        """
        main    = api_data.get("main", {})
        wind    = api_data.get("wind", {})
        weather = api_data.get("weather", [{}])[0]
        clouds  = api_data.get("clouds", {})
        sys_    = api_data.get("sys", {})

        def unix_to_dt(ts):
            return datetime.utcfromtimestamp(ts) if ts else None

        sql = """
            INSERT INTO weather_snapshots (
                location_id,
                temp_celsius, feels_like_celsius, temp_min_celsius, temp_max_celsius,
                humidity_pct, pressure_hpa,
                wind_speed_ms, wind_direction_deg,
                condition_id, condition_main, condition_desc, condition_icon,
                visibility_m, cloudiness_pct,
                sunrise_utc, sunset_utc,
                raw_json
            ) VALUES (
                %(location_id)s,
                %(temp)s, %(feels_like)s, %(temp_min)s, %(temp_max)s,
                %(humidity)s, %(pressure)s,
                %(wind_speed)s, %(wind_dir)s,
                %(cond_id)s, %(cond_main)s, %(cond_desc)s, %(cond_icon)s,
                %(visibility)s, %(clouds)s,
                %(sunrise)s, %(sunset)s,
                %(raw)s
            )
        """
        params = {
            "location_id": location_id,
            "temp":        main.get("temp"),
            "feels_like":  main.get("feels_like"),
            "temp_min":    main.get("temp_min"),
            "temp_max":    main.get("temp_max"),
            "humidity":    main.get("humidity"),
            "pressure":    main.get("pressure"),
            "wind_speed":  wind.get("speed"),
            "wind_dir":    wind.get("deg"),
            "cond_id":     weather.get("id"),
            "cond_main":   weather.get("main"),
            "cond_desc":   weather.get("description"),
            "cond_icon":   weather.get("icon"),
            "visibility":  api_data.get("visibility"),
            "clouds":      clouds.get("all", 0),
            "sunrise":     unix_to_dt(sys_.get("sunrise")),
            "sunset":      unix_to_dt(sys_.get("sunset")),
            "raw":         json.dumps(api_data),
        }

        cursor = self._cursor()
        try:
            cursor.execute(sql, params)
            self.connection.commit()
            snapshot_id = cursor.lastrowid
            log.info("Saved weather snapshot id=%s for location_id=%s", snapshot_id, location_id)
            return snapshot_id
        except Error as e:
            self.connection.rollback()
            log.error("save_weather_snapshot failed: %s", e)
            raise
        finally:
            cursor.close()

    def get_snapshots_for_location(
        self,
        location_id: int,
        limit: int = 48
    ) -> list[dict]:
        """
        Return the most recent `limit` snapshots for a location.
        Default 48 = last 48 hourly readings.
        """
        sql = """
            SELECT * FROM weather_snapshots
            WHERE location_id = %s
            ORDER BY fetched_at DESC
            LIMIT %s
        """
        cursor = self._cursor()
        try:
            cursor.execute(sql, (location_id, limit))
            return cursor.fetchall()
        finally:
            cursor.close()

    def get_latest_snapshot(self, location_id: int) -> Optional[dict]:
        """Return the single most recent snapshot for a location."""
        rows = self.get_snapshots_for_location(location_id, limit=1)
        return rows[0] if rows else None

    # ================================================================
    #  FORECAST SNAPSHOTS
    # ================================================================

    def save_forecast_snapshots(
        self,
        snapshot_id: int,
        location_id: int,
        forecast_list: list[dict]
    ) -> int:
        """
        Persist a list of forecast entries from the OWM /forecast response.
        Returns the number of rows inserted.

        Each entry in forecast_list is a standard OWM list item with keys:
            dt_txt, main.temp, main.temp_min, main.temp_max,
            main.humidity, wind.speed,
            weather[0].id, weather[0].main, weather[0].icon, pop
        """
        sql = """
            INSERT INTO forecast_snapshots (
                snapshot_id, location_id, forecast_dt,
                temp_celsius, temp_min_celsius, temp_max_celsius,
                humidity_pct, wind_speed_ms,
                condition_id, condition_main, condition_icon, pop
            ) VALUES (
                %(sid)s, %(lid)s, %(dt)s,
                %(temp)s, %(tmin)s, %(tmax)s,
                %(hum)s, %(wind)s,
                %(cid)s, %(cmain)s, %(cicon)s, %(pop)s
            )
        """
        rows = []
        for entry in forecast_list:
            main    = entry.get("main", {})
            wind    = entry.get("wind", {})
            weather = entry.get("weather", [{}])[0]
            rows.append({
                "sid":   snapshot_id,
                "lid":   location_id,
                "dt":    entry.get("dt_txt"),
                "temp":  main.get("temp"),
                "tmin":  main.get("temp_min"),
                "tmax":  main.get("temp_max"),
                "hum":   main.get("humidity"),
                "wind":  wind.get("speed"),
                "cid":   weather.get("id"),
                "cmain": weather.get("main"),
                "cicon": weather.get("icon"),
                "pop":   entry.get("pop", 0.0),
            })

        cursor = self._cursor(dictionary=False)
        try:
            cursor.executemany(sql, rows)
            self.connection.commit()
            count = cursor.rowcount
            log.info("Saved %s forecast entries for snapshot_id=%s", count, snapshot_id)
            return count
        except Error as e:
            self.connection.rollback()
            log.error("save_forecast_snapshots failed: %s", e)
            raise
        finally:
            cursor.close()

    def get_forecast_for_location(self, location_id: int) -> list[dict]:
        """
        Return the latest set of forecast entries for a location
        (all entries linked to the most recent snapshot).
        """
        latest = self.get_latest_snapshot(location_id)
        if not latest:
            return []

        sql = """
            SELECT * FROM forecast_snapshots
            WHERE snapshot_id = %s
            ORDER BY forecast_dt ASC
        """
        cursor = self._cursor()
        try:
            cursor.execute(sql, (latest["id"],))
            return cursor.fetchall()
        finally:
            cursor.close()

    # ================================================================
    #  USER PREFERENCES
    # ================================================================

    def get_preferences(self) -> dict:
        """Return the single user preferences row (id = 1)."""
        cursor = self._cursor()
        try:
            cursor.execute("SELECT * FROM user_preferences WHERE id = 1")
            return cursor.fetchone() or {}
        finally:
            cursor.close()

    def update_preferences(self, **kwargs) -> bool:
        """
        Update one or more preference fields.

        Allowed kwargs:
            temperature_unit  : 'C' | 'F'
            wind_speed_unit   : 'm/s' | 'km/h' | 'mph'
            refresh_interval  : int  (minutes)
            default_location_id: int | None
            theme             : 'auto' | 'light' | 'dark'

        Example:
            db.update_preferences(temperature_unit='F', theme='dark')
        """
        allowed = {
            "temperature_unit", "wind_speed_unit",
            "refresh_interval", "default_location_id", "theme"
        }
        fields = {k: v for k, v in kwargs.items() if k in allowed}
        if not fields:
            log.warning("update_preferences called with no valid fields.")
            return False

        set_clause = ", ".join(f"{k} = %({k})s" for k in fields)
        sql = f"UPDATE user_preferences SET {set_clause} WHERE id = 1"

        cursor = self._cursor()
        try:
            cursor.execute(sql, fields)
            self.connection.commit()
            log.info("Updated preferences: %s", fields)
            return cursor.rowcount > 0
        except Error as e:
            self.connection.rollback()
            log.error("update_preferences failed: %s", e)
            raise
        finally:
            cursor.close()
