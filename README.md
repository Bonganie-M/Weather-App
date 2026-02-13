# 🌤️ Weather Tracker App

A full-stack weather application that delivers real-time weather conditions and 5-day forecasts. Users can search by city name or use automatic location detection. Built with HTML, CSS, and JavaScript on the frontend, powered by the OpenWeatherMap API.

---

## 📁 Project Structure

```
weather-app/
├── index.html        # Main HTML structure and UI layout
├── style.css         # Styling, layout, and animations
├── script.js         # API logic, DOM manipulation, state management
└── assets/
    ├── bg.jpg                  # Background image
    ├── weather/                # Weather condition SVG icons
    │   ├── clear.svg
    │   ├── clouds.svg
    │   ├── rain.svg
    │   ├── drizzle.svg
    │   ├── thunderstorm.svg
    │   ├── snow.svg
    │   └── atmosphere.svg
    └── message/                # State illustration images
        ├── search-city.png
        └── not-found.png
```

---

## 🚀 Features

- **City Search** — Search any city worldwide by name to retrieve live weather data
- **Current Weather** — Displays temperature, weather condition, humidity, and wind speed
- **5-Day Forecast** — Shows daily high and low temperatures with weather icons for the next 5 days
- **Dynamic UI States** — The interface transitions between four distinct states:
  - Default prompt (on load, before any search)
  - Weather results (on successful search)
  - City not found error (invalid city name)
  - Network error (no internet or API failure)
- **Keyboard Support** — Press `Enter` to trigger a search without clicking the button
- **Smooth Animations** — Weather results fade in with a subtle upward transition

---

## 🛠️ Tech Stack

| Layer      | Technology            |
|------------|-----------------------|
| Frontend   | HTML5, CSS3, JavaScript (Vanilla) |
| API        | OpenWeatherMap REST API |
| Icons      | Google Material Symbols |
| Fonts      | Google Fonts — Poppins |

---

## 🔑 API Setup

This app uses the **OpenWeatherMap API**. To run it locally:

1. Sign up for a free account at [openweathermap.org](https://openweathermap.org/api)
2. Navigate to your dashboard and copy your **API Key**
3. Open `script.js` and replace the key on this line:

```javascript
const apiKey = 'YOUR_API_KEY_HERE'
```

> ⚠️ **Note:** Free-tier API keys can take up to 2 hours to activate after creation.

---

## 💻 Running the App Locally

No build tools or installation required. Simply:

1. Clone the repository:
```bash
git clone https://github.com/your-username/weather-app.git
```

2. Navigate into the project folder:
```bash
cd weather-app
```

3. Open `index.html` in your browser directly, or use a live server extension for the best experience.

---

## 🌐 API Endpoints Used

| Endpoint | Purpose |
|----------|---------|
| `api.openweathermap.org/data/2.5/weather` | Fetches current weather for a city |
| `api.openweathermap.org/data/2.5/forecast` | Fetches 5-day / 3-hour forecast data |

Both endpoints are called with `units=metric` to return temperatures in **Celsius**.

---

## 🖥️ UI States & How They Work

The app manages four visible sections at any time. Only one is shown at a time — the rest are hidden using a `.hidden` CSS class toggled by JavaScript.

| Section ID            | Shown When                                      |
|-----------------------|-------------------------------------------------|
| `#searchMessage`      | On page load, before any search is made         |
| `#weatherSection`     | API returns a valid city with weather data      |
| `#notFoundMessage`    | API returns a non-200 status (city not found)   |
| `#networkErrorMessage`| Fetch fails entirely (no internet / API error)  |

---

## 📋 Forecast Logic

The 5-day forecast uses OpenWeatherMap's `/forecast` endpoint which returns weather data in **3-hour intervals** over 5 days. To display one entry per day, the app filters for entries timestamped at **12:00:00** (midday) and excludes today's date, resulting in clean daily forecast cards.

---

## 🐛 Known Issues & Notes

- The OpenWeatherMap free tier limits requests to **60 calls/minute** — more than sufficient for normal use
- City searches are **name-based only** in this version; GPS-based location detection is planned for a future update
- Weather icons are locally stored SVGs mapped to OpenWeatherMap condition ID ranges

---

## 📌 Commit History Overview

This project was developed incrementally with the following progression:

1. `Initial commit` — Project folder structure and asset setup, index.html will all four UI states, style.css with glassmorphism design, script.js with OpenweatherMap fetch logic.
2. `feat: add HTML layout and UI sections` — index.html with all four UI states


---
