# 🌤️ Weather Tracker App

A full-stack weather application that delivers real-time weather conditions and 5-day forecasts. Users can search by city name or use automatic location detection. Built with HTML, CSS, and JavaScript on the frontend, powered by the OpenWeatherMap API.

---

## 📁 Project Structure
weather-app/
│
├── README.md                            # Setup, architecture & documentation
│
├── src/                                 # All application source code
│   ├── index.html                       # Frontend — two-panel layout
│   ├── style.css                        # All styles, animations, modals
│   ├── script.js                        # Frontend logic — CRUD, sync, conflict UI
│   ├── app.py                           # Flask REST API (bridges frontend ↔ DB)
│   │
│   ├── data_synchronisation/            # Sync & conflict management
│   │   ├── sync_manager.py              # Fetch, diff, conflict detect + resolve
│   │   └── sync_scheduler.py           # Background auto-refresh (every 30 min)
│   │
│   └── assets/
│       ├── bg.jpg
│       ├── weather/                     # SVG weather condition icons
│       └── message/                     # UI state illustrations
│
├── tests/                               # Unit and integration tests
│   ├── test_db.py                       # Tests for database layer
│   ├── test_sync_manager.py             # Tests for conflict detection & sync
│   └── test_api.py                      # Tests for Flask API endpoints
│
└── database/                            # Schema, migrations and setup scripts
    ├── schema.sql                       # MySQL schema — 4 tables
    ├── db.py                            # WeatherDB class — all DB operations
    └── setup_db.py                      # One-time database initialisation
```

---

---

## Setup Instructions

### Prerequisites

Before running anything, make sure you have the following installed:

- Python 3.8 or higher — [python.org](https://www.python.org/downloads/)
- MySQL 8.0 — [dev.mysql.com](https://dev.mysql.com/downloads/installer/)
- pip (comes with Python)
- A free OpenWeatherMap API key — [openweathermap.org/api](https://openweathermap.org/api)

---

### Step 1 — Install Python dependencies

Open a terminal in the project root and run:

```bash
pip install flask mysql-connector-python requests
```

---

### Step 2 — Configure your database credentials

Open `database/db.py` and update the connection block near the top of the file:

```python
DB_CONFIG = {
    "host":     "localhost",
    "port":     3306,
    "user":     "your_mysql_username",   # ← change this
    "password": "your_mysql_password",   # ← change this
    "database": "weather_tracker",
}
```

Then open `database/setup_db.py` and update the matching block:

```python
DB_HOST     = "127.0.0.1"
DB_PORT     = 3306
DB_USER     = "your_mysql_username"    # ← change this
DB_PASSWORD = "your_mysql_password"    # ← change this
```

---

### Step 3 — Configure your OpenWeatherMap API key

The API key appears in two files. Replace the placeholder value in both:

**`database/app.py`** (line ~24):
```python
OWM_API_KEY = "your_api_key_here"
```

**`data_synchronisation/sync_manager.py`** (line ~43):
```python
OWM_API_KEY = "your_api_key_here"
```

> If your key was just created, wait up to 2 hours for it to activate on OpenWeatherMap's servers before the API starts returning data.

---

### Step 4 — Initialise the database

Run this **once** before starting the app for the first time. It creates the `weather_tracker` database and all four tables:

```bash
python database/setup_db.py
```

Expected output:

```
[INFO] Connected to MySQL at 127.0.0.1:3306
[INFO] Executing: CREATE DATABASE IF NOT EXISTS weather_tracker ...
[INFO] Executing: CREATE TABLE locations ...
[INFO] Executing: CREATE TABLE weather_snapshots ...
[INFO] Executing: CREATE TABLE forecast_snapshots ...
[INFO] Executing: CREATE TABLE user_preferences ...
[INFO] Schema setup complete — 5 statements executed, 0 failed.
```

---

### Step 5 — Start the Flask backend

```bash
python database/app.py
```

Flask will start on `http://localhost:5000`. Open that URL in your browser — it serves the frontend directly.

---

### Step 6 (Optional) — Start the background sync scheduler

If you want tracked cities to refresh automatically every 30 minutes without any manual action, open a second terminal and run:

```bash
python data_synchronisation/sync_scheduler.py
```

The scheduler runs in the background and logs each sync cycle to the console. Press `Ctrl+C` to stop it.

---

### Running the frontend without Flask

If you only want to use the frontend and do not need database persistence, you can open `index.html` directly in a browser. In this mode the JavaScript calls the OpenWeatherMap API directly and stores city data in `localStorage`. The Flask backend is only needed for MySQL persistence and the REST API.

---

## How to Use the App

Once Flask is running and you have the browser open at `http://localhost:5000`:

1. **Search a city** — type a city name in the search bar and press Enter.
2. **Add to watchlist** — click the bookmark icon on the detail panel, or type directly into the left panel input.
3. **View saved cities** — click any card in the left panel to load that city's weather.
4. **Edit a city** — hover over a card and click the pencil icon to rename it or mark it as a favourite.
5. **Refresh weather** — click the refresh icon on the detail panel to re-fetch that city, or click the refresh icon in the panel header to refresh all cities at once.
6. **Resolve a conflict** — if the live data has shifted significantly from what was stored, a modal will appear showing a side-by-side comparison. Choose to keep the stored data or accept the live update.

---

## Architectural Decisions

### Why vanilla JavaScript on the frontend?

The project requirements focused on demonstrating core web fundamentals — DOM manipulation, async fetch calls, event handling, and state management — without the abstraction of a framework. Using plain JavaScript also means zero build tooling: no Node.js, no bundler, no package manager needed to open the page.

### Why Flask instead of a heavier backend framework?

Flask was chosen for its minimal footprint. The backend only needs to do three things: serve the frontend, proxy API calls to OpenWeatherMap, and read/write to MySQL. Flask handles all of this in a single file with no boilerplate. Django or FastAPI would have been over-engineered for this scope.

### Why MySQL instead of a file-based database like SQLite?

The requirement specified MySQL specifically. MySQL also better reflects a real-world deployment where weather data would grow over time — multiple locations, thousands of historical snapshots — and benefit from indexed queries, foreign key constraints, and concurrent read access that SQLite handles less gracefully.

### Why store every API fetch as a snapshot instead of just the latest reading?

Each call to the OpenWeatherMap `/weather` endpoint is saved as a `weather_snapshot` row rather than overwriting the previous value. This means the app retains a history of how conditions changed over time for any tracked city, which also makes conflict detection meaningful: the comparison is always against the most recent stored reading, not some overwritten value.

### Why separate the sync logic into its own folder?

The `data_synchronisation/` package was split from `database/` deliberately. The database layer (`db.py`) only knows how to read and write rows — it has no knowledge of OpenWeatherMap. The sync layer (`sync_manager.py`) knows how to call the API, compare the result against stored data, and decide what to persist. Keeping them separate means either layer can be changed, tested, or swapped out without touching the other.

### How does conflict detection work?

When fresh API data arrives for a city that already has a stored snapshot, `detectConflicts()` compares four values — temperature, humidity, wind speed, and condition text — against the stored values. If any value exceeds its threshold, the fetch is flagged as a conflict. The thresholds are:

| Field | Flag if delta exceeds |
|---|---|
| Temperature | 5°C |
| Humidity | 20% |
| Wind speed | 5 m/s |
| Condition text | Any change |

On the frontend a modal presents the comparison side-by-side and lets the user choose. In the backend scheduler, the conflict strategy is configurable — `overwrite` (default for background jobs), `keep`, or `ask` (raises a `ConflictError` for the caller to handle).

### Why does the frontend also have conflict detection in JavaScript?

Both layers detect conflicts independently on purpose. The JavaScript conflict detection handles the interactive case — when a user manually refreshes a city in the browser — and shows them the modal immediately. The Python `sync_manager.py` handles the non-interactive case — background scheduled refreshes — where there is no browser session. They share the same threshold values but operate in their own environments.

### Why is the watchlist stored in localStorage on the frontend?

City watchlist data (display names, favourite flags, cached temperatures) is persisted to `localStorage` so the left panel survives a page refresh without needing a round trip to the server. The MySQL database holds the authoritative long-term record, but `localStorage` acts as a fast client-side cache for the UI state. This means the app is also usable offline for previously loaded data.

---

## Assumptions

- **MySQL is already installed and the service is running** before `setup_db.py` is executed. The setup script connects to an existing MySQL instance — it does not install MySQL.
- **The MySQL user has CREATE DATABASE privileges.** `setup_db.py` runs `CREATE DATABASE IF NOT EXISTS weather_tracker`. If the user only has access to an already-created database, this statement will fail and the schema file will need to be run manually in MySQL Workbench or the MySQL CLI.
- **Only one user is using the app at a time.** The `user_preferences` table is seeded with a single row (`id = 1`) and all preference reads/writes target that row. There is no multi-user authentication layer.
- **The OpenWeatherMap free tier is sufficient.** The app uses the `/weather` and `/forecast` endpoints. These are both available on the free tier, which allows up to 1,000 calls per day. This is more than enough for personal use with a handful of tracked cities.
- **Temperature is always displayed in Celsius.** The API is called with `units=metric` and the UI displays `°C` throughout. No Fahrenheit conversion is implemented in this version.
- **An active internet connection is required to fetch weather data.** The app does not serve cached weather to the frontend if the API is unreachable — it shows a connection error state instead. Only the watchlist panel (which reads from `localStorage`) is available offline.
- **City names are unique within a watchlist.** Cities are keyed by `city_name.trim().toLowerCase()`. If two cities share a name (e.g. two cities both called "Springfield"), the app treats them as the same entry. Country disambiguation is not implemented in the current version.
- **`assets/weather/` contains the required SVG icon files.** The app references filenames like `clear.svg`, `rain.svg`, `thunderstorm.svg` etc. These must be present in the folder for weather icons to display correctly.

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/weather?city=Harare` | Fetch live weather, save snapshot, return combined data |
| `GET` | `/api/locations` | List all tracked locations from the database |
| `DELETE` | `/api/locations/<id>` | Remove a location and cascade-delete its snapshots |
| `GET` | `/api/preferences` | Get the single user preferences row |
| `PUT` | `/api/preferences` | Update one or more user preference fields |

---


---

Author

Bongani Mhlanga
