// ════════════════════════════════════════════════════════
//  Weather Tracker — script.js
//  CRUD: Create, Read, Update, Delete cities in watchlist
// ════════════════════════════════════════════════════════

const API_KEY = 'dfd3cdeeb12f0e83475840c9b373a560'

// ── DOM refs: search ──────────────────────────────────
const cityInput        = document.querySelector('#cityInput')
const searchBtn        = document.querySelector('#searchBtn')

// ── DOM refs: weather detail ──────────────────────────
const weatherSection   = document.querySelector('#weatherSection')
const searchMessage    = document.querySelector('#searchMessage')
const notFoundMessage  = document.querySelector('#notFoundMessage')
const networkErrMsg    = document.querySelector('#networkErrorMessage')

const locationText     = document.querySelector('#locationText')
const temperatureText  = document.querySelector('#temperatureText')
const conditionText    = document.querySelector('#conditionText')
const humidityText     = document.querySelector('#humidityText')
const windSpeedText    = document.querySelector('#windSpeedText')
const weatherIcon      = document.querySelector('#weatherIcon')
const forecastContainer= document.querySelector('#forecastContainer')
const cityLastSynced   = document.querySelector('#cityLastSyncedText')

// ── DOM refs: watchlist panel ─────────────────────────
const watchlistCityInput = document.querySelector('#watchlistCityInput')
const addCityBtn         = document.querySelector('#addCityBtn')
const watchlistContainer = document.querySelector('#watchlistContainer')
const watchlistEmpty     = document.querySelector('#watchlistEmpty')
const refreshAllBtn      = document.querySelector('#refreshAllBtn')
const lastSyncedText     = document.querySelector('#lastSyncedText')
const syncIcon           = document.querySelector('#syncIcon')

// ── DOM refs: detail action buttons ──────────────────
const favouriteBtn        = document.querySelector('#favouriteBtn')
const favouriteIcon       = document.querySelector('#favouriteIcon')
const watchlistToggleBtn  = document.querySelector('#watchlistToggleBtn')
const watchlistToggleIcon = document.querySelector('#watchlistToggleIcon')
const refreshCityBtn      = document.querySelector('#refreshCityBtn')

// ── DOM refs: edit modal ──────────────────────────────
const editModal           = document.querySelector('#editModal')
const closeModalBtn       = document.querySelector('#closeModalBtn')
const editCityKey         = document.querySelector('#editCityKey')
const editDisplayName     = document.querySelector('#editDisplayName')
const favouriteToggle     = document.querySelector('#favouriteToggle')
const favouriteToggleLabel= document.querySelector('#favouriteToggleLabel')
const modalDeleteBtn      = document.querySelector('#modalDeleteBtn')
const modalSaveBtn        = document.querySelector('#modalSaveBtn')

// ── DOM refs: toast ───────────────────────────────────
const toastContainer = document.querySelector('#toastContainer')

// ════════════════════════════════════════════════════════
//  STATE
//  watchlist shape: { [cityKey]: { name, displayName, temp, condition, isFavourite, lastSynced } }
// ════════════════════════════════════════════════════════
let watchlist      = loadWatchlist()   // persisted in localStorage
let currentCity    = null              // city currently shown in detail panel
let globalLastSync = null              // timestamp of last full refresh

// ════════════════════════════════════════════════════════
//  PERSISTENCE — localStorage helpers
// ════════════════════════════════════════════════════════
function loadWatchlist() {
    try {
        return JSON.parse(localStorage.getItem('weatherWatchlist')) || {}
    } catch { return {} }
}

function saveWatchlist() {
    localStorage.setItem('weatherWatchlist', JSON.stringify(watchlist))
}

// Normalise city name to a consistent key e.g. "New York" → "new york"
function cityKey(name) {
    return name.trim().toLowerCase()
}

// ════════════════════════════════════════════════════════
//  API
// ════════════════════════════════════════════════════════
async function fetchWeather(city) {
    const url = `https://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${API_KEY}&units=metric`
    const res = await fetch(url)
    return res.json()
}

async function fetchForecast(city) {
    const url = `https://api.openweathermap.org/data/2.5/forecast?q=${city}&appid=${API_KEY}&units=metric`
    const res = await fetch(url)
    return res.json()
}

// ════════════════════════════════════════════════════════
//  WEATHER ICON MAPPING
// ════════════════════════════════════════════════════════
function getWeatherIcon(id) {
    if (id <= 232) return 'thunderstorm.svg'
    if (id <= 321) return 'drizzle.svg'
    if (id <= 531) return 'rain.svg'
    if (id <= 622) return 'snow.svg'
    if (id <= 781) return 'atmosphere.svg'
    if (id === 800) return 'clear.svg'
    return 'clouds.svg'
}

// ════════════════════════════════════════════════════════
//  DATE / TIME HELPERS
// ════════════════════════════════════════════════════════
function formatSyncTime(date) {
    if (!date) return 'Never synced'
    const now = new Date()
    const diff = Math.floor((now - new Date(date)) / 1000) // seconds

    if (diff < 60)  return 'Just now'
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
    return new Date(date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
}

function tickSyncTimes() {
    // Update global sync label
    lastSyncedText.textContent = formatSyncTime(globalLastSync)
    // Update per-city sync labels on cards
    document.querySelectorAll('.city-card').forEach(card => {
        const key = card.dataset.key
        if (watchlist[key]) {
            const label = card.querySelector('.city-card-temp')
            if (label && watchlist[key].lastSynced) {
                const w = watchlist[key]
                label.textContent = `${w.temp !== null ? Math.round(w.temp) + '°C · ' : ''}${formatSyncTime(w.lastSynced)}`
            }
        }
    })
    // Update detail panel sync
    if (currentCity && watchlist[cityKey(currentCity)]) {
        cityLastSynced.textContent = formatSyncTime(watchlist[cityKey(currentCity)].lastSynced)
    }
}

// Tick every 30 seconds
setInterval(tickSyncTimes, 30000)

// ════════════════════════════════════════════════════════
//  TOAST NOTIFICATIONS
// ════════════════════════════════════════════════════════
function showToast(message, type = 'info', duration = 3000) {
    const icons = { success: 'check_circle', error: 'error', info: 'info' }
    const toast = document.createElement('div')
    toast.className = `toast ${type}`
    toast.innerHTML = `<span class="material-symbols-outlined">${icons[type]}</span>${message}`
    toastContainer.appendChild(toast)
    setTimeout(() => {
        toast.style.animation = 'toastOut 0.3s ease forwards'
        setTimeout(() => toast.remove(), 300)
    }, duration)
}

// ════════════════════════════════════════════════════════
//  SECTION VISIBILITY
// ════════════════════════════════════════════════════════
function showSection(section) {
    [weatherSection, searchMessage, notFoundMessage, networkErrMsg]
        .forEach(s => s.classList.add('hidden'))
    section.classList.remove('hidden')
}

// ════════════════════════════════════════════════════════
//  READ — Render all watchlist cards
// ════════════════════════════════════════════════════════
function renderWatchlist() {
    // Remove existing cards (keep the empty state div)
    document.querySelectorAll('.city-card').forEach(c => c.remove())

    const keys = Object.keys(watchlist)

    // Sort: favourites first, then alphabetically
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
        const city = watchlist[key]
        const card = document.createElement('div')
        card.className = `city-card${city.isFavourite ? ' favourite' : ''}${currentCity && cityKey(currentCity) === key ? ' active' : ''}`
        card.dataset.key = key

        const tempStr = city.temp !== null ? `${Math.round(city.temp)}°C · ` : ''
        const syncStr = formatSyncTime(city.lastSynced)

        card.innerHTML = `
            <div class="city-card-info">
                <div class="city-card-name">
                    ${city.isFavourite ? '<span class="material-symbols-outlined star-icon">star</span>' : ''}
                    ${city.displayName}
                </div>
                <div class="city-card-temp">${tempStr}${syncStr}</div>
            </div>
            <button class="city-card-edit icon-action-btn" title="Edit city" data-key="${key}">
                <span class="material-symbols-outlined">edit</span>
            </button>
        `

        // Click card body → load weather
        card.addEventListener('click', (e) => {
            if (e.target.closest('.city-card-edit')) return
            loadCityWeather(city.name)
        })

        // Click edit button → open modal
        card.querySelector('.city-card-edit').addEventListener('click', (e) => {
            e.stopPropagation()
            openEditModal(key)
        })

        watchlistContainer.appendChild(card)
    })
}

// ════════════════════════════════════════════════════════
//  CREATE — Add city to watchlist
// ════════════════════════════════════════════════════════
async function addCityToWatchlist(name) {
    const key = cityKey(name)

    if (watchlist[key]) {
        showToast(`${watchlist[key].displayName} is already in your list.`, 'info')
        return
    }

    // Validate by fetching weather first
    try {
        const data = await fetchWeather(name)
        if (data.cod !== 200) {
            showToast('City not found. Check the spelling.', 'error')
            return
        }

        const now = new Date().toISOString()
        watchlist[key] = {
            name:        data.name,          // confirmed API name
            displayName: data.name,
            temp:        data.main.temp,
            condition:   data.weather[0].main,
            isFavourite: false,
            lastSynced:  now,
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

// ════════════════════════════════════════════════════════
//  READ — Load & display weather for a city
// ════════════════════════════════════════════════════════
async function loadCityWeather(name) {
    currentCity = name
    updateDetailButtons()

    try {
        const [weatherData, forecastData] = await Promise.all([
            fetchWeather(name),
            fetchForecast(name),
        ])

        if (weatherData.cod !== 200) {
            showSection(notFoundMessage)
            return
        }

        const { main: { temp, humidity }, weather: [{ id, main }], wind: { speed } } = weatherData

        locationText.textContent    = watchlist[cityKey(name)]?.displayName || weatherData.name
        temperatureText.textContent = `${Math.round(temp)} °C`
        conditionText.textContent   = main
        humidityText.textContent    = `${humidity}%`
        windSpeedText.textContent   = `${speed} m/s`
        weatherIcon.src             = `assets/weather/${getWeatherIcon(id)}`

        const now = new Date().toISOString()
        cityLastSynced.textContent = 'Just now'

        // Update cached temp + sync time in watchlist
        const key = cityKey(name)
        if (watchlist[key]) {
            watchlist[key].temp       = temp
            watchlist[key].condition  = main
            watchlist[key].lastSynced = now
            saveWatchlist()
            renderWatchlist()
        }

        globalLastSync = now
        tickSyncTimes()

        // Render 5-day forecast
        renderForecast(forecastData)
        showSection(weatherSection)

    } catch {
        showSection(networkErrMsg)
    }
}

// ════════════════════════════════════════════════════════
//  READ — Render 5-day forecast cards
// ════════════════════════════════════════════════════════
function renderForecast(forecastData) {
    forecastContainer.innerHTML = ''
    const todayDate = new Date().toISOString().split('T')[0]

    forecastData.list.forEach(entry => {
        if (entry.dt_txt.includes('12:00:00') && !entry.dt_txt.includes(todayDate)) {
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
        }
    })
}

// ════════════════════════════════════════════════════════
//  UPDATE — Toggle bookmark (add/remove from watchlist)
// ════════════════════════════════════════════════════════
async function toggleWatchlist() {
    if (!currentCity) return
    const key = cityKey(currentCity)

    if (watchlist[key]) {
        // DELETE from watchlist
        const name = watchlist[key].displayName
        delete watchlist[key]
        saveWatchlist()
        renderWatchlist()
        updateDetailButtons()
        showToast(`${name} removed from your list.`, 'info')
    } else {
        // CREATE — add to watchlist
        await addCityToWatchlist(currentCity)
        updateDetailButtons()
    }
}

// ════════════════════════════════════════════════════════
//  UPDATE — Toggle favourite star on detail panel
// ════════════════════════════════════════════════════════
function toggleFavourite() {
    if (!currentCity) return
    const key = cityKey(currentCity)
    if (!watchlist[key]) {
        showToast('Add the city to your list first.', 'info')
        return
    }
    watchlist[key].isFavourite = !watchlist[key].isFavourite
    saveWatchlist()
    renderWatchlist()
    updateDetailButtons()
    showToast(
        watchlist[key].isFavourite ? `${watchlist[key].displayName} marked as favourite.` : `Favourite removed.`,
        'success'
    )
}

// ════════════════════════════════════════════════════════
//  UPDATE — Sync detail panel button states
// ════════════════════════════════════════════════════════
function updateDetailButtons() {
    if (!currentCity) return
    const key   = cityKey(currentCity)
    const entry = watchlist[key]

    // Bookmark icon
    if (entry) {
        watchlistToggleIcon.textContent = 'bookmark'
        watchlistToggleIcon.className   = 'in-list'
        watchlistToggleBtn.title        = 'Remove from watchlist'
    } else {
        watchlistToggleIcon.textContent = 'bookmark_add'
        watchlistToggleIcon.className   = 'not-in-list'
        watchlistToggleBtn.title        = 'Add to watchlist'
    }

    // Favourite star
    if (entry?.isFavourite) {
        favouriteIcon.className   = 'active'
        favouriteBtn.title        = 'Remove favourite'
    } else {
        favouriteIcon.className   = 'inactive'
        favouriteBtn.title        = 'Mark as favourite'
    }
}

// ════════════════════════════════════════════════════════
//  REFRESH — Single city
// ════════════════════════════════════════════════════════
async function refreshCurrentCity() {
    if (!currentCity) return
    refreshCityBtn.classList.add('spinning')
    await loadCityWeather(currentCity)
    refreshCityBtn.classList.remove('spinning')
    showToast('Weather refreshed.', 'success')
}

// ════════════════════════════════════════════════════════
//  REFRESH — All watchlist cities
// ════════════════════════════════════════════════════════
async function refreshAllCities() {
    const keys = Object.keys(watchlist)
    if (keys.length === 0) {
        showToast('No cities in your list to refresh.', 'info')
        return
    }

    refreshAllBtn.classList.add('spinning')
    syncIcon.style.animation = 'spin 0.8s linear infinite'

    const results = await Promise.allSettled(
        keys.map(async key => {
            const data = await fetchWeather(watchlist[key].name)
            if (data.cod === 200) {
                watchlist[key].temp      = data.main.temp
                watchlist[key].condition = data.weather[0].main
                watchlist[key].lastSynced = new Date().toISOString()
            }
        })
    )

    saveWatchlist()
    globalLastSync = new Date().toISOString()
    renderWatchlist()
    tickSyncTimes()
    refreshAllBtn.classList.remove('spinning')
    syncIcon.style.animation = ''

    const failed = results.filter(r => r.status === 'rejected').length
    if (failed > 0) {
        showToast(`Refreshed with ${failed} error(s).`, 'error')
    } else {
        showToast(`All ${keys.length} cities refreshed.`, 'success')
    }
}

// ════════════════════════════════════════════════════════
//  EDIT MODAL — Open (READ pre-fill)
// ════════════════════════════════════════════════════════
function openEditModal(key) {
    const city = watchlist[key]
    if (!city) return

    editCityKey.value         = key
    editDisplayName.value     = city.displayName
    setToggle(city.isFavourite)
    editModal.classList.remove('hidden')
}

// ════════════════════════════════════════════════════════
//  EDIT MODAL — Toggle favourite switch
// ════════════════════════════════════════════════════════
function setToggle(state) {
    favouriteToggle.setAttribute('aria-checked', state ? 'true' : 'false')
    favouriteToggleLabel.textContent = state ? 'On' : 'Off'
}

function toggleSwitch() {
    const current = favouriteToggle.getAttribute('aria-checked') === 'true'
    setToggle(!current)
}

// ════════════════════════════════════════════════════════
//  EDIT MODAL — Save (UPDATE)
// ════════════════════════════════════════════════════════
function saveModalChanges() {
    const key  = editCityKey.value
    const name = editDisplayName.value.trim()

    if (!watchlist[key]) return
    if (!name) {
        showToast('Display name cannot be empty.', 'error')
        return
    }

    watchlist[key].displayName  = name
    watchlist[key].isFavourite  = favouriteToggle.getAttribute('aria-checked') === 'true'

    saveWatchlist()
    renderWatchlist()

    // Update detail panel if this city is currently shown
    if (currentCity && cityKey(currentCity) === key) {
        locationText.textContent = name
        updateDetailButtons()
    }

    closeModal()
    showToast(`${name} updated.`, 'success')
}

// ════════════════════════════════════════════════════════
//  EDIT MODAL — Delete (DELETE)
// ════════════════════════════════════════════════════════
function deleteFromModal() {
    const key  = editCityKey.value
    if (!watchlist[key]) return
    const name = watchlist[key].displayName
    delete watchlist[key]
    saveWatchlist()
    renderWatchlist()

    // If this was the currently shown city, go back to default
    if (currentCity && cityKey(currentCity) === key) {
        currentCity = null
        showSection(searchMessage)
    }

    closeModal()
    showToast(`${name} removed.`, 'info')
}

function closeModal() {
    editModal.classList.add('hidden')
}

// ════════════════════════════════════════════════════════
//  SEARCH BAR — fetch and show weather
// ════════════════════════════════════════════════════════
async function handleSearch(name) {
    if (!name.trim()) return
    await loadCityWeather(name.trim())
    cityInput.value = ''
    cityInput.blur()
}

// ════════════════════════════════════════════════════════
//  EVENT LISTENERS
// ════════════════════════════════════════════════════════

// Search
searchBtn.addEventListener('click', () => handleSearch(cityInput.value))
cityInput.addEventListener('keydown', e => { if (e.key === 'Enter') handleSearch(cityInput.value) })

// Add city to watchlist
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

// Detail panel buttons
watchlistToggleBtn.addEventListener('click', toggleWatchlist)
favouriteBtn.addEventListener('click', toggleFavourite)
refreshCityBtn.addEventListener('click', refreshCurrentCity)
refreshAllBtn.addEventListener('click', refreshAllCities)

// Modal
closeModalBtn.addEventListener('click', closeModal)
editModal.addEventListener('click', e => { if (e.target === editModal) closeModal() })
favouriteToggle.addEventListener('click', toggleSwitch)
modalSaveBtn.addEventListener('click', saveModalChanges)
modalDeleteBtn.addEventListener('click', deleteFromModal)

// ════════════════════════════════════════════════════════
//  INIT — render saved watchlist on page load
// ════════════════════════════════════════════════════════
renderWatchlist()
tickSyncTimes()
