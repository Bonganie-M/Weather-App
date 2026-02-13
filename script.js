const cityInput = document.querySelector('#cityInput')
const searchBtn = document.querySelector('#searchBtn')

const weatherInfoSection = document.querySelector('#weatherSection')
const notFoundSection = document.querySelector('#notFoundMessage')
const searchCitySection = document.querySelector('#searchMessage')
const networkErrorSection = document.querySelector('#networkErrorMessage')

const countryTxt = document.querySelector('#locationText')
const tempTxt = document.querySelector('#temperatureText')
const conditionTxt = document.querySelector('#conditionText')
const humidityValueTxt = document.querySelector('#humidityText')
const windValueTxt = document.querySelector('#windSpeedText')
const weatherSummaryImg = document.querySelector('#weatherIcon')
const currentDateTxt = document.querySelector('#currentDateText')

const forecastItemsContainer = document.querySelector('#forecastContainer')

const apiKey = 'dfd3cdeeb12f0e83475840c9b373a560'

// ── Event Listeners ──────────────────────────────────────────
searchBtn.addEventListener('click', () => {
    if (cityInput.value.trim() !== '') {
        updateWeatherInfo(cityInput.value.trim())
        cityInput.value = ''
        cityInput.blur()
    }
})

cityInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && cityInput.value.trim() !== '') {
        updateWeatherInfo(cityInput.value.trim())
        cityInput.value = ''
        cityInput.blur()
    }
})

// ── API Fetch ─────────────────────────────────────────────────
async function getFetchData(endPoint, city) {
    const apiUrl = `https://api.openweathermap.org/data/2.5/${endPoint}?q=${city}&appid=${apiKey}&units=metric`
    const response = await fetch(apiUrl)
    return response.json()
}

// ── Weather Icon Mapping ──────────────────────────────────────
function getWeatherIcon(id) {
    if (id <= 232) return 'thunderstorm.svg'
    if (id <= 321) return 'drizzle.svg'
    if (id <= 531) return 'rain.svg'
    if (id <= 622) return 'snow.svg'
    if (id <= 781) return 'atmosphere.svg'
    if (id === 800) return 'clear.svg'
    return 'clouds.svg'
}

// ── Current Date ──────────────────────────────────────────────
function getCurrentDate() {
    const currentDate = new Date()
    const options = {
        weekday: 'short',
        day: '2-digit',
        month: 'short'
    }
    return currentDate.toLocaleDateString('en-GB', options)
}

// ── Main Weather Update ───────────────────────────────────────
async function updateWeatherInfo(city) {
    try {
        const weatherData = await getFetchData('weather', city)

        // City not found
        if (weatherData.cod != 200) {
            showDisplaySection(notFoundSection)
            return
        }

        const {
            name: country,
            main: { temp, humidity },
            weather: [{ id, main }],
            wind: { speed }
        } = weatherData

        countryTxt.textContent = country
        tempTxt.textContent = Math.round(temp) + ' °C'
        conditionTxt.textContent = main
        humidityValueTxt.textContent = humidity + '%'
        windValueTxt.textContent = speed + ' m/s'
        currentDateTxt.textContent = getCurrentDate()
        weatherSummaryImg.src = `assets/weather/${getWeatherIcon(id)}`

        await updateForecastsInfo(city)
        showDisplaySection(weatherInfoSection)

    } catch (error) {
        // Network/connection error
        showDisplaySection(networkErrorSection)
    }
}

// ── Forecast Update ───────────────────────────────────────────
async function updateForecastsInfo(city) {
    const forecastsData = await getFetchData('forecast', city)

    const timeTaken = '12:00:00'
    const todayDate = new Date().toISOString().split('T')[0]

    forecastItemsContainer.innerHTML = ''

    forecastsData.list.forEach(forecastWeather => {
        if (
            forecastWeather.dt_txt.includes(timeTaken) &&
            !forecastWeather.dt_txt.includes(todayDate)
        ) {
            updateForecastItems(forecastWeather)
        }
    })
}

function updateForecastItems(weatherData) {
    const {
        dt_txt: date,
        weather: [{ id }],
        main: { temp_max, temp_min }
    } = weatherData

    const dateTaken = new Date(date)
    const dayName = dateTaken.toLocaleDateString('en-US', { weekday: 'short' })

    const forecastItem = `
        <div class="forecast-item">
            <span class="forecast-day">${dayName}</span>
            <img src="assets/weather/${getWeatherIcon(id)}" class="forecast-item-img" alt="forecast icon">
            <span class="forecast-temp-high">${Math.round(temp_max)}°</span>
            <span class="forecast-temp-low">${Math.round(temp_min)}°</span>
        </div>
    `

    forecastItemsContainer.insertAdjacentHTML('beforeend', forecastItem)
}

// ── Section Visibility ────────────────────────────────────────
function showDisplaySection(section) {
    [weatherInfoSection, searchCitySection, notFoundSection, networkErrorSection]
        .forEach(s => s.classList.add('hidden'))

    section.classList.remove('hidden')
}