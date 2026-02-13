"""
app.py — Weather Tracker Flask Backend
=======================================
Bridges the HTML/JS frontend with the OpenWeatherMap API and MySQL database.

Endpoints:
    GET  /api/weather?city=Harare     → fetch live weather + save to DB
    GET  /api/locations               → list all saved locations
    POST /api/locations               → save a new location
    DELETE /api/locations/<id>        → remove a location
    GET  /api/preferences             → get user preferences
    PUT  /api/preferences             → update user preferences

Usage:
    pip install flask mysql-connector-python requests
    python app.py
"""

import requests
from flask import Flask, jsonify, request
from db import WeatherDB

app = Flask(__name__, static_folder=".", static_url_path="")

OWM_API_KEY = "dfd3cdeeb12f0e83475840c9b373a560"  # ← your OpenWeatherMap key
OWM_BASE    = "https://api.openweathermap.org/data/2.5"


# ── Serve the frontend ────────────────────────────────────────
@app.route("/")
def index():
    return app.send_static_file("index.html")


# ── Weather: fetch live data, persist to DB, return to frontend ──
@app.route("/api/weather")
def get_weather():
    city = request.args.get("city", "").strip()
    if not city:
        return jsonify({"error": "city parameter is required"}), 400

    # 1. Fetch current weather from OpenWeatherMap
    current_resp = requests.get(
        f"{OWM_BASE}/weather",
        params={"q": city, "appid": OWM_API_KEY, "units": "metric"},
        timeout=10
    )
    current_data = current_resp.json()

    if current_data.get("cod") != 200:
        return jsonify({"error": "city_not_found"}), 404

    # 2. Fetch 5-day forecast
    forecast_resp = requests.get(
        f"{OWM_BASE}/forecast",
        params={"q": city, "appid": OWM_API_KEY, "units": "metric"},
        timeout=10
    )
    forecast_data = forecast_resp.json()

    # 3. Persist to database
    with WeatherDB() as db:
        # Save / update the location
        loc_id = db.save_location(
            city_name    = current_data["name"],
            country_code = current_data["sys"]["country"],
            country_name = current_data["sys"]["country"],  # OWM only gives country code
            latitude     = current_data["coord"]["lat"],
            longitude    = current_data["coord"]["lon"],
        )

        # Save the weather snapshot
        snapshot_id = db.save_weather_snapshot(loc_id, current_data)

        # Save forecast entries
        if forecast_data.get("cod") == "200":
            db.save_forecast_snapshots(snapshot_id, loc_id, forecast_data["list"])

    # 4. Return the data to the frontend
    return jsonify({
        "current":  current_data,
        "forecast": forecast_data,
    })


# ── Locations ─────────────────────────────────────────────────
@app.route("/api/locations", methods=["GET"])
def list_locations():
    with WeatherDB() as db:
        locations = db.get_all_locations()
    # Convert datetime objects to strings for JSON serialisation
    for loc in locations:
        for key in ("created_at", "updated_at"):
            if loc.get(key):
                loc[key] = loc[key].isoformat()
    return jsonify(locations)


@app.route("/api/locations/<int:location_id>", methods=["DELETE"])
def remove_location(location_id):
    with WeatherDB() as db:
        deleted = db.delete_location(location_id)
    if deleted:
        return jsonify({"message": f"Location {location_id} deleted."})
    return jsonify({"error": "Location not found"}), 404


# ── Preferences ───────────────────────────────────────────────
@app.route("/api/preferences", methods=["GET"])
def get_preferences():
    with WeatherDB() as db:
        prefs = db.get_preferences()
    if prefs:
        for key in ("created_at", "updated_at"):
            if prefs.get(key):
                prefs[key] = prefs[key].isoformat()
    return jsonify(prefs)


@app.route("/api/preferences", methods=["PUT"])
def update_preferences():
    data = request.get_json()
    if not data:
        return jsonify({"error": "No data provided"}), 400
    with WeatherDB() as db:
        db.update_preferences(**data)
    return jsonify({"message": "Preferences updated."})


# ── Run ───────────────────────────────────────────────────────
if __name__ == "__main__":
    app.run(debug=True, port=5000)
