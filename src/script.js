// ═══════════════════════════════════════════════════════════════
//  Weather Tracker — script.js
//  Features:
//    • Full CRUD for city watchlist
//    • Refresh on demand (single city + all cities)
//    • Per-location sync timestamps (live ticking labels)
//    • Conflict detection when API data differs significantly
//      from stored data, with a resolution modal
// ═══════════════════════════════════════════════════════════════

const API_KEY = 'dfd3cdeeb12f0e83475840c9b373a560'

// ── Conflict thresholds ───────────────────────────────────────
// If the incoming API value differs from stored by MORE than
// these amounts, a conflict is flagged and the user is asked
// which version to keep.
const CONFLICT_TEMP_DELTA      = 5    // °C — flag if temp shifts by >5°
const CONFLICT_CONDITION_CHANGE = true // always flag if condition text changes

// ── DOM: search ───────────────────────────────────────────────
const cityInput       = document.querySelector('#cityInput')
const searchBtn       = document.querySelector('#searchBtn')

// ── DOM: weather detail ───────────────────────────────────────
const weatherSection  = document.querySelector('#weatherSection')
const searchMessage   = document.querySelector('#searchMessage')
const notFoundMessage = document.querySelector('#notFoundMessage')
const networkErrMsg   = document.querySelector('#networkErrorMessage')
const locationText    = document.querySelector('#locationText')
const temperatureText = document.querySelector('#temperatureText')
const conditionText   = document.querySelector('#conditionText')
const humidityText    = document.querySelector('#humidityText')
const windSpeedText   = document.querySelector('#windSpeedText')
const weatherIcon     = document.querySelector('#weatherIcon')
const forecastContainer = document.querySelector('#forecastContainer')
const cityLastSynced  = document.querySelector('#cityLastSyncedText')

// ── DOM: watchlist panel ──────────────────────────────────────
const watchlistCityInput = document.querySelector('#watchlistCityInput')
const addCityBtn         = document.querySelector('#addCityBtn')
const watchlistContainer = document.querySelector('#watchlistContainer')
const watchlistEmpty     = document.querySelector('#watchlistEmpty')
const refreshAllBtn      = document.querySelector('#refreshAllBtn')
const lastSyncedText     = document.querySelector('#lastSyncedText')
const syncIcon           = document.querySelector('#syncIcon')

// ── DOM: detail action buttons ────────────────────────────────
const favouriteBtn        = document.querySelector('#favouriteBtn')
const favouriteIcon       = document.querySelector('#favouriteIcon')
const watchlistToggleBtn  = document.querySelector('#watchlistToggleBtn')
const watchlistToggleIcon = document.querySelector('#watchlistToggleIcon')
const refreshCityBtn      = document.querySelector('#refreshCityBtn')

// ── DOM: edit modal ───────────────────────────────────────────
const editModal            = document.querySelector('#editModal')
const closeModalBtn        = document.querySelector('#closeModalBtn')
const editCityKey          = document.querySelector('#editCityKey')
const editDisplayName      = document.querySelector('#editDisplayName')
const favouriteToggle      = document.querySelector('#favouriteToggle')
const favouriteToggleLabel = document.querySelector('#favouriteToggleLabel')
const modalDeleteBtn       = document.querySelector('#modalDeleteBtn')
const modalSaveBtn         = document.querySelector('#modalSaveBtn')

// ── DOM: conflict modal ───────────────────────────────────────
const conflictModal       = document.querySelector('#conflictModal')
const conflictCloseBtn    = document.querySelector('#conflictCloseBtn')
const conflictDescription = document.querySelector('#conflictDescription')
const storedTemp          = document.querySelector('#storedTemp')
const storedCondition     = document.querySelector('#storedCondition')
const storedSynced        = document.querySelector('#storedSynced')
const liveTemp            = document.querySelector('#liveTemp')
const liveCondition       = document.querySelector('#liveCondition')
const liveNow             = document.querySelector('#liveNow')
const conflictKeepBtn     = document.querySelector('#conflictKeepBtn')
const conflictAcceptBtn   = document.querySelector('#conflictAcceptBtn')

// ── DOM: toast ────────────────────────────────────────────────
const toastContainer = document.querySelector('#toastContainer')


// ═══════════════════════════════════════════════════════════════
//  STATE
//  Watchlist entry shape:
//  {
//    name:        string   — API-confirmed city name
//    displayName: string   — user-editable label
//    temp:        number   — last known temperature (°C)
//    condition:   string   — last known condition text
//    humidity:    number
//    windSpeed:   number
//    weatherId:   number   — OWM condition id (for icon)
//    isFavourite: boolean
//    lastSynced:  ISO string — timestamp of last successful fetch
//    syncCount:   number   — how many times this city has been refreshed
//  }
// ═══════════════════════════════════════════════════════════════
let watchlist      = loadWatchlist()
let currentCity    = null
let globalLastSync = null

// Pending conflict resolution — holds live API data while user decides
let pendingConflict = null  // { key, liveData }


// ═══════════════════════════════════════════════════════════════
//  PERSISTENCE
// ═══════════════════════════════════════════════════════════════
function loadWatchlist() {
    try {
        return JSON.parse(localStorage.getItem('weatherWatchlist')) || {}
    } catch { return {} }
}

function saveWatchlist() {
    localStorage.setItem('weatherWatchlist', JSON.stringify(watchlist))
}

function cityKey(name) {
    return name.trim().toLowerCase()
}


// ═══════════════════════════════════════════════════════════════
//  API
// ═══════════════════════════════════════════════════════════════
async function fetchWeather(city) {
    const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`
    const res = await fetch(url)
    return res.json()
}

async function fetchForecast(city) {
    const url = `https://api.openweathermap.org/data/2.5/forecast?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`
    const res = await fetch(url)
    return res.json()
}


// ═══════════════════════════════════════════════════════════════
//  WEATHER ICON
// ═══════════════════════════════════════════════════════════════
function getWeatherIcon(id) {
    if (id <= 232) return 'thunderstorm.svg'
    if (id <= 321) return 'drizzle.svg'
    if (id <= 531) return 'rain.svg'
    if (id <= 622) return 'snow.svg'
    if (id <= 781) return 'atmosphere.svg'
    if (id === 800) return 'clear.svg'
    return 'clouds.svg'
}


// ═══════════════════════════════════════════════════════════════
//  SYNC TIMESTAMPS — live ticking relative labels
// ═══════════════════════════════════════════════════════════════
function formatSyncTime(date) {
    if (!date) return 'Never synced'
    const diff = Math.floor((Date.now() - new Date(date)) / 1000)
    if (diff < 60)    return 'Just now'
    if (diff < 3600)  return `${Math.floor(diff / 60)}m ago`
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
    return new Date(date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
}

function tickSyncTimes() {
    // Global panel sync label
    lastSyncedText.textContent = formatSyncTime(globalLastSync)

    // Per-city card labels
    document.querySelectorAll('.city-card').forEach(card => {
        const key = card.dataset.key
        const city = watchlist[key]
        if (!city) return
        const label = card.querySelector('.city-card-temp')
        if (label) {
            const tempStr = city.temp != null ? `${Math.round(city.temp)}°C · ` : ''
            label.textContent = `${tempStr}${formatSyncTime(city.lastSynced)}`
        }
    })

    // Detail panel city sync label
    if (currentCity) {
        const entry = watchlist[cityKey(currentCity)]
        if (entry) cityLastSynced.textContent = formatSyncTime(entry.lastSynced)
    }
}

// Tick every 30 seconds
setInterval(tickSyncTimes, 30000)


// ═══════════════════════════════════════════════════════════════
//  CONFLICT DETECTION
//  Compares fresh API data against stored snapshot.
//  Returns an array of human-readable conflict descriptions,
//  or an empty array if everything is within tolerance.
// ═══════════════════════════════════════════════════════════════
function detectConflicts(stored, liveData) {
    const conflicts = []

    // Only check if we have a previous reading
    if (stored.temp == null) return conflicts

    const liveTemp     = liveData.main.temp
    const liveCond     = liveData.weather[0].main
    const tempDiff     = Math.abs(liveTemp - stored.temp)
    const condChanged  = liveCond !== stored.condition

    if (tempDiff > CONFLICT_TEMP_DELTA) {
        conflicts.push(
            `Temperature shifted by ${tempDiff.toFixed(1)}°C ` +
            `(stored: ${Math.round(stored.temp)}°C → live: ${Math.round(liveTemp)}°C)`
        )
    }

    if (CONFLICT_CONDITION_CHANGE && condChanged) {
        conflicts.push(
            `Condition changed from "${stored.condition}" to "${liveCond}"`
        )
    }

    return conflicts
}


// ═══════════════════════════════════════════════════════════════
//  CONFLICT MODAL — show / resolve
// ═══════════════════════════════════════════════════════════════
function showConflictModal(key, liveData, conflictReasons) {
    const stored = watchlist[key]

    // Fill description
    conflictDescription.textContent =
        `Weather data for ${stored.displayName} has changed significantly since the last sync. ` +
        `${conflictReasons.join(' · ')} — choose which data to keep.`

    // Fill stored column
    storedTemp.textContent      = stored.temp != null ? `${Math.round(stored.temp)}°C` : '—'
    storedCondition.textContent = stored.condition || '—'
    storedSynced.textContent    = `Synced ${formatSyncTime(stored.lastSynced)}`

    // Fill live column
    liveTemp.textContent      = `${Math.round(liveData.main.temp)}°C`
    liveCondition.textContent = liveData.weather[0].main
    liveNow.textContent       = 'Just fetched'

    // Store pending data for resolution buttons
    pendingConflict = { key, liveData }

    conflictModal.classList.remove('hidden')
}

function resolveConflict(acceptLive) {
    if (!pendingConflict) return
    const { key, liveData } = pendingConflict

    if (acceptLive) {
        applyLiveDataToStore(key, liveData)
        saveWatchlist()
        renderWatchlist()
        // If this city is open in the detail panel, refresh the display
        if (currentCity && cityKey(currentCity) === key) {
            renderWeatherDetail(liveData, null)
        }
        showToast(`${watchlist[key].displayName} updated with live data.`, 'success')
    } else {
        showToast(`Kept stored data for ${watchlist[key].displayName}.`, 'info')
    }

    pendingConflict = null
    conflictModal.classList.add('hidden')
}

function applyLiveDataToStore(key, liveData) {
    watchlist[key].temp       = liveData.main.temp
    watchlist[key].condition  = liveData.weather[0].main
    watchlist[key].humidity   = liveData.main.humidity
    watchlist[key].windSpeed  = liveData.wind.speed
    watchlist[key].weatherId  = liveData.weather[0].id
    watchlist[key].lastSynced = new Date().toISOString()
    watchlist[key].syncCount  = (watchlist[key].syncCount || 0) + 1
}


// ═══════════════════════════════════════════════════════════════
//  TOAST NOTIFICATIONS
// ═══════════════════════════════════════════════════════════════
function showToast(message, type = 'info', duration = 3200) {
    const icons = { success: 'check_circle', error: 'error', info: 'info', warning: 'warning' }
    const toast = document.createElement('div')
    toast.className = `toast ${type}`
    toast.innerHTML = `<span class="material-symbols-outlined">${icons[type] || 'info'}</span>${message}`
    toastContainer.appendChild(toast)
    setTimeout(() => {
        toast.style.animation = 'toastOut 0.3s ease forwards'
        setTimeout(() => toast.remove(), 300)
    }, duration)
}


// ═══════════════════════════════════════════════════════════════
//  SECTION VISIBILITY
// ═══════════════════════════════════════════════════════════════
function showSection(section) {
    [weatherSection, searchMessage, notFoundMessage, networkErrMsg]
        .forEach(s => s.classList.add('hidden'))
    section.classList.remove('hidden')
}


// ═══════════════════════════════════════════════════════════════
//  READ — Render watchlist cards
// ═══════════════════════════════════════════════════════════════
function renderWatchlist() {
    document.querySelectorAll('.city-card').forEach(c => c.remove())

    const keys = Object.keys(watchlist)
    keys.sort((a, b) => {
        if (watchlist[b].isFavourite !== watchlist[a].isFavourite)
            return watchlist[b].isFavourite ? 1 : -1
        return watchlist[a].displayName.localeCompare(watchlist[b].displayName)
    })

    if (keys.length === 0) {
        watchlistEmpty.classList.remove('hidden')
        return
    }

    watchlistEmpty.classList.add('hidden')

    keys.forEach(key => {
        const city  = watchlist[key]
        const isActive = currentCity && cityKey(currentCity) === key
        const card  = document.createElement('div')
        card.className = [
            'city-card',
            city.isFavourite ? 'favourite' : '',
            isActive ? 'active' : ''
        ].filter(Boolean).join(' ')
        card.dataset.key = key

        const tempStr = city.temp != null ? `${Math.round(city.temp)}°C · ` : ''
        const syncStr = formatSyncTime(city.lastSynced)

        card.innerHTML = `
            <div class="city-card-info">
                <div class="city-card-name">
                    ${city.isFavourite ? '<span class="material-symbols-outlined star-icon">star</span>' : ''}
                    ${city.displayName}
                </div>
                <div class="city-card-temp">${tempStr}${syncStr}</div>
            </div>
            <button class="city-card-edit icon-action-btn" title="Edit" data-key="${key}">
                <span class="material-symbols-outlined">edit</span>
            </button>
        `

        card.addEventListener('click', e => {
            if (e.target.closest('.city-card-edit')) return
            loadCityWeather(city.name)
        })

        card.querySelector('.city-card-edit').addEventListener('click', e => {
            e.stopPropagation()
            openEditModal(key)
        })

        watchlistContainer.appendChild(card)
    })
}


// ═══════════════════════════════════════════════════════════════
//  READ — Render weather detail panel from API data
// ═══════════════════════════════════════════════════════════════
function renderWeatherDetail(weatherData, forecastData) {
    const key   = cityKey(weatherData.name)
    const entry = watchlist[key]

    locationText.textContent    = entry?.displayName || weatherData.name
    temperatureText.textContent = `${Math.round(weatherData.main.temp)} °C`
    conditionText.textContent   = weatherData.weather[0].main
    humidityText.textContent    = `${weatherData.main.humidity}%`
    windSpeedText.textContent   = `${weatherData.wind.speed} m/s`
    weatherIcon.src             = `assets/weather/${getWeatherIcon(weatherData.weather[0].id)}`
    cityLastSynced.textContent  = 'Just now'

    if (forecastData) renderForecast(forecastData)
    showSection(weatherSection)
    updateDetailButtons()
}


// ═══════════════════════════════════════════════════════════════
//  READ — Render 5-day forecast
// ═══════════════════════════════════════════════════════════════
function renderForecast(forecastData) {
    forecastContainer.innerHTML = ''
    const today = new Date().toISOString().split('T')[0]

    forecastData.list.forEach(entry => {
        if (!entry.dt_txt.includes('12:00:00') || entry.dt_txt.includes(today)) return
        const { weather: [{ id }], main: { temp_max, temp_min }, dt_txt } = entry
        const day = new Date(dt_txt).toLocaleDateString('en-US', { weekday: 'short' })
        forecastContainer.insertAdjacentHTML('beforeend', `
            <div class="forecast-item">
                <span class="forecast-day">${day}</span>
                <img src="assets/weather/${getWeatherIcon(id)}" class="forecast-item-img" alt="">
                <span class="forecast-temp-high">${Math.round(temp_max)}°</span>
                <span class="forecast-temp-low">${Math.round(temp_min)}°</span>
            </div>
        `)
    })
}


// ═══════════════════════════════════════════════════════════════
//  REFRESH — Core fetch + conflict check for one city
//  Returns: 'ok' | 'conflict' | 'error'
// ═══════════════════════════════════════════════════════════════
async function fetchAndCheckCity(key, showConflictUI = true) {
    const entry = watchlist[key]
    if (!entry) return 'error'

    let liveData
    try {
        liveData = await fetchWeather(entry.name)
        if (liveData.cod !== 200) return 'error'
    } catch {
        return 'error'
    }

    // ── Conflict detection ──────────────────────────────────
    const conflicts = detectConflicts(entry, liveData)

    if (conflicts.length > 0 && showConflictUI) {
        // Show the conflict modal — user will decide what to keep
        showConflictModal(key, liveData, conflicts)
        return 'conflict'
    }

    // No conflict — apply live data silently
    applyLiveDataToStore(key, liveData)
    return 'ok'
}


// ═══════════════════════════════════════════════════════════════
//  REFRESH — Single city (on-demand, detail panel button)
// ═══════════════════════════════════════════════════════════════
async function refreshCurrentCity() {
    if (!currentCity) return

    refreshCityBtn.classList.add('spinning')

    try {
        const [weatherData, forecastData] = await Promise.all([
            fetchWeather(currentCity),
            fetchForecast(currentCity),
        ])

        if (weatherData.cod !== 200) {
            showToast('Could not refresh — city not found.', 'error')
            refreshCityBtn.classList.remove('spinning')
            return
        }

        const key = cityKey(currentCity)

        if (watchlist[key]) {
            // Run conflict check — shows modal if needed
            const conflicts = detectConflicts(watchlist[key], weatherData)

            if (conflicts.length > 0) {
                // Store the forecast data alongside pending conflict so
                // the detail panel can also be updated if user accepts
                pendingConflict = { key, liveData: weatherData, forecastData }
                showConflictModal(key, weatherData, conflicts)
            } else {
                // No conflict — apply and render immediately
                applyLiveDataToStore(key, weatherData)
                saveWatchlist()
                renderWatchlist()
                tickSyncTimes()
                renderWeatherDetail(weatherData, forecastData)
                showToast('Weather refreshed.', 'success')
            }
        } else {
            // City not in watchlist — just show data, no conflict possible
            renderWeatherDetail(weatherData, forecastData)
            showToast('Weather refreshed.', 'success')
        }

    } catch {
        showToast('Network error — could not refresh.', 'error')
    }

    refreshCityBtn.classList.remove('spinning')
}


// ═══════════════════════════════════════════════════════════════
//  REFRESH — All watchlist cities (panel refresh button)
// ═══════════════════════════════════════════════════════════════
async function refreshAllCities() {
    const keys = Object.keys(watchlist)
    if (keys.length === 0) {
        showToast('No cities in your list to refresh.', 'info')
        return
    }

    // Spin UI
    refreshAllBtn.classList.add('spinning')
    syncIcon.style.animation = 'spin 0.8s linear infinite'

    let okCount       = 0
    let conflictCount = 0
    let errorCount    = 0
    const conflictQueue = []   // cities with conflicts — process one at a time

    // Fetch all cities in parallel
    const results = await Promise.allSettled(
        keys.map(async key => {
            let liveData
            try {
                liveData = await fetchWeather(watchlist[key].name)
                if (liveData.cod !== 200) { errorCount++; return }
            } catch { errorCount++; return }

            const conflicts = detectConflicts(watchlist[key], liveData)

            if (conflicts.length > 0) {
                conflictCount++
                conflictQueue.push({ key, liveData, conflicts })
            } else {
                applyLiveDataToStore(key, liveData)
                okCount++
            }
        })
    )

    saveWatchlist()
    globalLastSync = new Date().toISOString()
    renderWatchlist()
    tickSyncTimes()

    // Stop spin
    refreshAllBtn.classList.remove('spinning')
    syncIcon.style.animation = ''

    // Summary toast
    if (errorCount > 0) {
        showToast(`Refreshed: ${okCount} ok, ${conflictCount} conflict(s), ${errorCount} error(s).`, 'error', 5000)
    } else if (conflictCount > 0) {
        showToast(`${okCount} cities updated. ${conflictCount} conflict(s) need your review.`, 'warning', 5000)
    } else {
        showToast(`All ${okCount} cities refreshed successfully.`, 'success')
    }

    // Show the first conflict in the queue — user resolves them one by one
    if (conflictQueue.length > 0) {
        const first = conflictQueue[0]
        showConflictModal(first.key, first.liveData, first.conflicts)
        // Queue remaining conflicts to show after each resolution
        _conflictQueue = conflictQueue.slice(1)
    }
}

// Internal queue for processing multiple conflicts one after another
let _conflictQueue = []

function processNextConflict() {
    if (_conflictQueue.length === 0) return
    const next = _conflictQueue.shift()
    setTimeout(() => showConflictModal(next.key, next.liveData, next.conflicts), 400)
}


// ═══════════════════════════════════════════════════════════════
//  LOAD — Full weather for a city (search or card click)
// ═══════════════════════════════════════════════════════════════
async function loadCityWeather(name) {
    currentCity = name
    updateDetailButtons()

    try {
        const [weatherData, forecastData] = await Promise.all([
            fetchWeather(name),
            fetchForecast(name),
        ])

        if (weatherData.cod !== 200) { showSection(notFoundMessage); return }

        const key = cityKey(name)
        if (watchlist[key]) {
            // Run conflict check silently when clicking a watchlist card
            const conflicts = detectConflicts(watchlist[key], weatherData)
            if (conflicts.length > 0) {
                pendingConflict = { key, liveData: weatherData, forecastData }
                showConflictModal(key, weatherData, conflicts)
                // Still render the stored data while user decides
                renderWeatherDetail({ ...weatherData, main: { ...weatherData.main, temp: watchlist[key].temp }, weather: [{ id: watchlist[key].weatherId || 800, main: watchlist[key].condition }], wind: { speed: watchlist[key].windSpeed || 0 } }, forecastData)
                return
            }
            applyLiveDataToStore(key, weatherData)
            saveWatchlist()
            renderWatchlist()
        }

        globalLastSync = new Date().toISOString()
        tickSyncTimes()
        renderWeatherDetail(weatherData, forecastData)

    } catch {
        showSection(networkErrMsg)
    }
}


// ═══════════════════════════════════════════════════════════════
//  CREATE — Add city to watchlist
// ═══════════════════════════════════════════════════════════════
async function addCityToWatchlist(name) {
    const key = cityKey(name)
    if (watchlist[key]) {
        showToast(`${watchlist[key].displayName} is already in your list.`, 'info')
        return
    }

    try {
        const data = await fetchWeather(name)
        if (data.cod !== 200) { showToast('City not found. Check the spelling.', 'error'); return }

        const now = new Date().toISOString()
        watchlist[key] = {
            name:        data.name,
            displayName: data.name,
            temp:        data.main.temp,
            condition:   data.weather[0].main,
            humidity:    data.main.humidity,
            windSpeed:   data.wind.speed,
            weatherId:   data.weather[0].id,
            isFavourite: false,
            lastSynced:  now,
            syncCount:   1,
        }

        saveWatchlist()
        renderWatchlist()
        globalLastSync = now
        tickSyncTimes()
        showToast(`${data.name} added to your list.`, 'success')

    } catch {
        showToast('Network error. Could not add city.', 'error')
    }
}


// ═══════════════════════════════════════════════════════════════
//  UPDATE — Toggle watchlist bookmark
// ═══════════════════════════════════════════════════════════════
async function toggleWatchlist() {
    if (!currentCity) return
    const key = cityKey(currentCity)

    if (watchlist[key]) {
        const name = watchlist[key].displayName
        delete watchlist[key]
        saveWatchlist()
        renderWatchlist()
        updateDetailButtons()
        showToast(`${name} removed from your list.`, 'info')
    } else {
        await addCityToWatchlist(currentCity)
        updateDetailButtons()
    }
}


// ═══════════════════════════════════════════════════════════════
//  UPDATE — Toggle favourite star
// ═══════════════════════════════════════════════════════════════
function toggleFavourite() {
    if (!currentCity) return
    const key = cityKey(currentCity)
    if (!watchlist[key]) { showToast('Add the city to your list first.', 'info'); return }

    watchlist[key].isFavourite = !watchlist[key].isFavourite
    saveWatchlist()
    renderWatchlist()
    updateDetailButtons()
    showToast(watchlist[key].isFavourite ? `${watchlist[key].displayName} marked as favourite.` : 'Favourite removed.', 'success')
}


// ═══════════════════════════════════════════════════════════════
//  UPDATE — Sync detail panel button states
// ═══════════════════════════════════════════════════════════════
function updateDetailButtons() {
    if (!currentCity) return
    const entry = watchlist[cityKey(currentCity)]

    watchlistToggleIcon.textContent = entry ? 'bookmark' : 'bookmark_add'
    watchlistToggleIcon.className   = entry ? 'in-list' : 'not-in-list'
    watchlistToggleBtn.title        = entry ? 'Remove from watchlist' : 'Add to watchlist'

    favouriteIcon.className = entry?.isFavourite ? 'active' : 'inactive'
    favouriteBtn.title      = entry?.isFavourite ? 'Remove favourite' : 'Mark as favourite'
}


// ═══════════════════════════════════════════════════════════════
//  EDIT MODAL — Open / Save / Delete
// ═══════════════════════════════════════════════════════════════
function openEditModal(key) {
    const city = watchlist[key]
    if (!city) return
    editCityKey.value     = key
    editDisplayName.value = city.displayName
    setToggle(city.isFavourite)
    editModal.classList.remove('hidden')
}

function setToggle(state) {
    favouriteToggle.setAttribute('aria-checked', state ? 'true' : 'false')
    favouriteToggleLabel.textContent = state ? 'On' : 'Off'
}

function toggleSwitch() {
    setToggle(favouriteToggle.getAttribute('aria-checked') !== 'true')
}

function saveModalChanges() {
    const key  = editCityKey.value
    const name = editDisplayName.value.trim()
    if (!watchlist[key]) return
    if (!name) { showToast('Display name cannot be empty.', 'error'); return }

    watchlist[key].displayName = name
    watchlist[key].isFavourite = favouriteToggle.getAttribute('aria-checked') === 'true'
    saveWatchlist()
    renderWatchlist()

    if (currentCity && cityKey(currentCity) === key) {
        locationText.textContent = name
        updateDetailButtons()
    }

    closeModal()
    showToast(`${name} updated.`, 'success')
}

function deleteFromModal() {
    const key = editCityKey.value
    if (!watchlist[key]) return
    const name = watchlist[key].displayName
    delete watchlist[key]
    saveWatchlist()
    renderWatchlist()

    if (currentCity && cityKey(currentCity) === key) {
        currentCity = null
        showSection(searchMessage)
    }

    closeModal()
    showToast(`${name} removed.`, 'info')
}

function closeModal() { editModal.classList.add('hidden') }


// ═══════════════════════════════════════════════════════════════
//  SEARCH BAR
// ═══════════════════════════════════════════════════════════════
async function handleSearch(name) {
    if (!name.trim()) return
    await loadCityWeather(name.trim())
    cityInput.value = ''
    cityInput.blur()
}


// ═══════════════════════════════════════════════════════════════
//  EVENT LISTENERS
// ═══════════════════════════════════════════════════════════════

// Search
searchBtn.addEventListener('click', () => handleSearch(cityInput.value))
cityInput.addEventListener('keydown', e => { if (e.key === 'Enter') handleSearch(cityInput.value) })

// Add city
addCityBtn.addEventListener('click', () => {
    const val = watchlistCityInput.value.trim()
    if (val) { addCityToWatchlist(val); watchlistCityInput.value = '' }
})
watchlistCityInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' && watchlistCityInput.value.trim()) {
        addCityToWatchlist(watchlistCityInput.value.trim())
        watchlistCityInput.value = ''
    }
})

// Detail panel
watchlistToggleBtn.addEventListener('click', toggleWatchlist)
favouriteBtn.addEventListener('click', toggleFavourite)
refreshCityBtn.addEventListener('click', refreshCurrentCity)
refreshAllBtn.addEventListener('click', refreshAllCities)

// Edit modal
closeModalBtn.addEventListener('click', closeModal)
editModal.addEventListener('click', e => { if (e.target === editModal) closeModal() })
favouriteToggle.addEventListener('click', toggleSwitch)
modalSaveBtn.addEventListener('click', saveModalChanges)
modalDeleteBtn.addEventListener('click', deleteFromModal)

// Conflict modal
conflictCloseBtn.addEventListener('click', () => {
    conflictModal.classList.add('hidden')
    pendingConflict = null
    processNextConflict()
})
conflictModal.addEventListener('click', e => {
    if (e.target === conflictModal) {
        conflictModal.classList.add('hidden')
        pendingConflict = null
        processNextConflict()
    }
})
conflictKeepBtn.addEventListener('click', () => {
    resolveConflict(false)
    processNextConflict()
})
conflictAcceptBtn.addEventListener('click', () => {
    resolveConflict(true)
    processNextConflict()
})


// ═══════════════════════════════════════════════════════════════
//  INIT
// ═══════════════════════════════════════════════════════════════
renderWatchlist()
tickSyncTimes()
