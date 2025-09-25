// ============================
// Weather app using Open-Meteo
// ============================

const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const suggestBox = document.getElementById('suggestBox');
const suggestItems = document.getElementById('suggestItems');
const suggestLoading = document.getElementById('suggestLoading');

const locationLabel = document.getElementById('locationLabel');
const dateLabel = document.getElementById('dateLabel');
const tempLabel = document.getElementById('tempLabel');
const weatherIconMain = document.getElementById('weatherIconMain');

const feelsLikeEl = document.getElementById('feelsLike');
const humidityEl = document.getElementById('humidity');
const windEl = document.getElementById('wind');
const precipEl = document.getElementById('precip');

const dailyEl = document.getElementById('daily');
const hourlyList = document.getElementById('hourlyList');
const daySelect = document.getElementById('daySelect');
const metricsRow = document.getElementById('metricsRow');

const unitsMenu = document.getElementById('unitsMenu');
const unitBtn = document.getElementById('unitBtn');

const errorBox = document.getElementById('errorBox');
const retryBtn = document.getElementById('retryBtn');

// Variables globales
let currentUnits = {
    temperature: 'metric',
    wind: 'kmh',
    precipitation: 'mm'
};
let hourlyByDay = {};
let currentLocation = null;
let currentForecast = null;
let currentSuggestions = [];
let selectedSuggestionIndex = -1;
let searchTimeout;

/* ----------------------
   UI states
   ---------------------- */
function showLoading(){
    errorBox.hidden = true;
}

function hideLoading(){
    // No loading overlay in this version
}

function showError() {
  document.getElementById('mainContent').style.display = 'none';
  document.getElementById('errorBox').hidden = false;
  document.querySelector('footer').style.display = 'none';
}

function hideError() {
  document.getElementById('mainContent').style.display = 'block';
  document.getElementById('errorBox').hidden = true;
  document.querySelector('footer').style.display = 'block';
}

/* ----------------------
   Mapping weathercode -> asset
   ---------------------- */
function weatherCodeToAsset(code){
    code = Number(code);
    if (code === 0) return 'assets/images/icon-sunny.webp';
    if (code >= 1 && code <= 3) return 'assets/images/icon-partly-cloudy.webp';
    if ([45,48].includes(code)) return 'assets/images/icon-fog.webp';
    if ((code >= 51 && code <= 57) || (code >= 61 && code <= 67)) return 'assets/images/icon-drizzle.webp';
    if ((code >= 80 && code <= 82) || (code >= 63 && code <= 65)) return 'assets/images/icon-rain.webp';
    if ((code >= 71 && code <= 77) || (code === 85 || code === 86)) return 'assets/images/icon-snow.webp';
    if (code >= 95) return 'assets/images/icon-storm.webp';
    return 'assets/images/icon-overcast.webp';
}

/* ----------------------
   Helpers for units and API
   ---------------------- */
function getApiUnitsParams(){
    return {
        temperature_unit: currentUnits.temperature === 'metric' ? 'celsius' : 'fahrenheit',
        windspeed_unit: currentUnits.wind === 'kmh' ? 'kmh' : 'mph',
        precipitation_unit: currentUnits.precipitation === 'mm' ? 'mm' : 'inch'
    };
}

function formatUnitValue(value, unitType) {
    switch(unitType) {
        case 'wind':
            return `${value} ${currentUnits.wind === 'kmh' ? 'km/h' : 'mph'}`;
        case 'precipitation':
            return `${value} ${currentUnits.precipitation === 'mm' ? 'mm' : 'in'}`;
        default:
            return value;
    }
}

function formatDateLabel(dateStr){
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { 
        weekday: 'long', 
        month: 'short', 
        day: 'numeric' 
    });
}

/* ----------------------
   Geocoding (Open-Meteo)
   ---------------------- */
async function geocode(q){
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`;
    const r = await fetch(url);
    if (!r.ok) throw new Error('Geocoding error');
    const data = await r.json();
    return data.results || [];
}

/* ----------------------
   Fetch forecast
   ---------------------- */
async function fetchForecast(lat, lon, timezone = 'auto'){
  const units = getApiUnitsParams();
  const params = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    timezone,
    current_weather: 'true',
    hourly: 'temperature_2m,apparent_temperature,relativehumidity_2m,precipitation,weathercode,windspeed_10m',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode',
    ...units
  });
  
  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  console.log('URL de l\'API:', url);
  
  const r = await fetch(url);
  if (!r.ok) throw new Error('Forecast fetch failed');
  
  const data = await r.json();
  console.log('Données API complètes:', data);
  
  if (data.hourly && data.hourly.relativehumidity_2m) {
    console.log('Données d\'humidité disponibles:', data.hourly.relativehumidity_2m);
  } else {
    console.warn('Aucune donnée d\'humidité trouvée dans la réponse API');
  }
  
  return data;
}

/* ----------------------
   Render helpers
   ---------------------- */
function renderMainCard(data, place){
    const cur = data.current_weather;
    const icon = weatherCodeToAsset(cur.weathercode);
    locationLabel.textContent = `${place.name}${place.admin1 ? ', ' + place.admin1 : ''}${place.country ? ', ' + place.country : ''}`;
    dateLabel.textContent = formatDateLabel(cur.time);
    tempLabel.textContent = `${Math.round(cur.temperature)}°`;
    weatherIconMain.src = icon;
}

function renderMetrics(data){
  try {
    console.log('Données reçues pour renderMetrics:', data);
    
    const cur = data.current_weather;
    console.log('Données météo actuelles:', cur);
    console.log('Heure actuelle:', cur.time);
    
    if (!data.hourly || !data.hourly.time) {
      console.error('Données horaires manquantes');
      return;
    }
    
    const currentTime = new Date(cur.time).getTime();
    let closestIndex = -1;
    let smallestDiff = Infinity;
    
    for (let i = 0; i < data.hourly.time.length; i++) {
      const hourlyTime = new Date(data.hourly.time[i]).getTime();
      const timeDiff = Math.abs(currentTime - hourlyTime);
      
      if (timeDiff < smallestDiff) {
        smallestDiff = timeDiff;
        closestIndex = i;
      }
    }
    
    console.log('Index le plus proche trouvé:', closestIndex, 'Différence:', smallestDiff / 60000 + ' minutes');
    
    let at, rh, precipVal;
    
    if (closestIndex >= 0 && smallestDiff < 3600000) {
      at = Math.round(data.hourly.apparent_temperature[closestIndex]);
      rh = Math.round(data.hourly.relativehumidity_2m[closestIndex]);
      precipVal = data.hourly.precipitation[closestIndex];
    } else {
      at = Math.round(cur.temperature);
      rh = '—';
      precipVal = 0;
      console.warn('Aucune donnée horaire proche trouvée, utilisation des valeurs par défaut');
    }
    
    console.log('Valeurs à afficher - Température ressentie:', at, 'Humidité:', rh, 'Précipitation:', precipVal);
    
    feelsLikeEl.textContent = `${at}°`;
    humidityEl.textContent = `${rh}%`;
    windEl.textContent = formatUnitValue(Math.round(cur.windspeed), 'wind');
    precipVal = parseFloat(precipVal.toFixed(1));
    precipEl.textContent = formatUnitValue(precipVal, 'precipitation');
    
    metricsRow.setAttribute('aria-hidden', 'false');
    
    console.log('Affichage des métriques terminé');
    
  } catch (error) {
    console.error('Erreur dans renderMetrics:', error);
    humidityEl.textContent = '—';
  }
}

/* daily */
function buildDaily(data){
    dailyEl.innerHTML = '';
    const daily = data.daily;
    daily.time.forEach((d,i) => {
        const el = document.createElement('div');
        el.className = 'day-card';
        el.tabIndex = 0;
        const dayName = new Date(d).toLocaleDateString('en-US', { weekday: 'short' });
        const icon = weatherCodeToAsset(daily.weathercode[i]);
        el.innerHTML = `<small>${dayName}</small>
                        <img src="${icon}" alt="">
                        <div><strong>${Math.round(daily.temperature_2m_max[i])}°</strong> 
                        <span>${Math.round(daily.temperature_2m_min[i])}°</span></div>`;
        el.addEventListener('click', ()=> {
            daySelect.value = d; 
            renderHourlyForDay(d);
        });
        dailyEl.appendChild(el);
    });
}

function prepareHourly(hourly){
    hourlyByDay = {};
    hourly.time.forEach((t,i) => {
        const day = t.split('T')[0];
        if (!hourlyByDay[day]) hourlyByDay[day] = [];
        hourlyByDay[day].push({
            time: t,
            temp: hourly.temperature_2m[i],
            app_temp: hourly.apparent_temperature[i],
            humidity: hourly.relativehumidity_2m[i],
            precip: hourly.precipitation[i],
            code: hourly.weathercode[i],
            wind: hourly.windspeed_10m[i]
        });
    });
}

function populateDaySelect(daily){
    daySelect.innerHTML = '';
    daily.time.forEach((d,i) => {
        const opt = document.createElement('option');
        opt.value = d;
        opt.textContent = new Date(d).toLocaleDateString('en-US', { 
            weekday: 'long', 
            month: 'short', 
            day: 'numeric' 
        });
        daySelect.appendChild(opt);
    });
}

function renderHourlyForDay(date){
    hourlyList.innerHTML = '';
    const arr = hourlyByDay[date] || [];
    if (!arr.length){ 
        hourlyList.innerHTML = '<div>No hourly data</div>'; 
        return;
    }
    arr.forEach(h => {
        const timeLabel = new Date(h.time).toLocaleTimeString('en-US', {
            hour: 'numeric',
            hour12: true
        });
        const icon = weatherCodeToAsset(h.code);
        const row = document.createElement('div');
        row.className = 'hour-row';
        
        row.innerHTML = `<div class="hour-time">
                            <img src="${icon}" alt="">
                            <span>${timeLabel}</span>
                         </div>
                         <div class="hour-temp">${Math.round(h.temp)}°</div>`;
        hourlyList.appendChild(row);
    });
}

/* ----------------------
   Autocomplétion functions (MODIFIÉ)
   ---------------------- */

// Fonction pour afficher/masquer l'indicateur de chargement
function showSuggestionsLoading(show) {
    if (suggestLoading) {
        suggestLoading.hidden = !show;
    }
}

// Fonction pour récupérer les suggestions depuis l'API de géocodage
async function fetchCitySuggestions(query) {
    if (query.length < 2) {
        return [];
    }

    showSuggestionsLoading(true);
    
    try {
        const suggestions = await geocode(query);
        return suggestions;
    } catch (error) {
        console.error('Error fetching city suggestions:', error);
        return [];
    } finally {
        showSuggestionsLoading(false);
    }
}

function showSuggestions(suggestions) {
    suggestItems.innerHTML = '';
    currentSuggestions = suggestions;
    selectedSuggestionIndex = -1;
    
    if (suggestions.length === 0) {
        const noResults = document.createElement('div');
        noResults.className = 'suggest-no-results';
        noResults.textContent = 'No cities found';
        suggestItems.appendChild(noResults);
        suggestBox.hidden = false;
        return;
    }
    
    suggestions.forEach((suggestion, index) => {
        const item = document.createElement('div');
        item.className = 'suggest-item';
        
        // Formater l'affichage de la localisation
        const locationText = `${suggestion.name}${suggestion.admin1 ? ', ' + suggestion.admin1 : ''}${suggestion.country ? ', ' + suggestion.country : ''}`;
        
        item.innerHTML = `
            <img src="assets/images/icon-location.svg" alt="" class="suggest-item-icon">
            <span>${locationText}</span>
        `;
        
        item.addEventListener('click', () => {
            selectSuggestion(suggestion);
        });
        
        suggestItems.appendChild(item);
    });
    
    suggestBox.hidden = false;
}

function hideSuggestions() {
    suggestBox.hidden = true;
    selectedSuggestionIndex = -1;
}

function selectSuggestion(suggestion) {
    searchInput.value = `${suggestion.name}${suggestion.country ? ', ' + suggestion.country : ''}`;
    hideSuggestions();
    fetchForPlace(suggestion);
}

function filterSuggestions(searchTerm) {
    if (searchTerm.length < 2) {
        hideSuggestions();
        return;
    }
    
    // Annuler la recherche précédente
    clearTimeout(searchTimeout);
    
    // Afficher la boîte de suggestions immédiatement
    suggestBox.hidden = false;
    suggestItems.innerHTML = '';
    
    // Délai pour éviter trop de requêtes (debouncing)
    searchTimeout = setTimeout(async () => {
        const suggestions = await fetchCitySuggestions(searchTerm);
        showSuggestions(suggestions);
    }, 300);
}

function navigateSuggestions(direction) {
    if (currentSuggestions.length === 0) return;
    
    let newIndex;
    if (direction === 'down') {
        newIndex = (selectedSuggestionIndex + 1) % currentSuggestions.length;
    } else {
        newIndex = (selectedSuggestionIndex - 1 + currentSuggestions.length) % currentSuggestions.length;
    }
    
    const items = suggestItems.querySelectorAll('.suggest-item');
    if (selectedSuggestionIndex >= 0) {
        items[selectedSuggestionIndex].classList.remove('highlight');
    }
    
    items[newIndex].classList.add('highlight');
    selectedSuggestionIndex = newIndex;
    
    items[newIndex].scrollIntoView({ block: 'nearest' });
}

function selectHighlightedSuggestion() {
    if (selectedSuggestionIndex >= 0 && selectedSuggestionIndex < currentSuggestions.length) {
        selectSuggestion(currentSuggestions[selectedSuggestionIndex]);
    }
}

// ============================
// GESTION DU MENU UNITS
// ============================

function openUnitsMenu() {
    unitsMenu.classList.remove('hidden');
    unitBtn.setAttribute('aria-expanded', 'true');
    unitBtn.classList.add('active');
}

function closeUnitsMenu() {
    unitsMenu.classList.add('hidden');
    unitBtn.setAttribute('aria-expanded', 'false');
    unitBtn.classList.remove('active');
}

function toggleUnitsMenu() {
    const isExpanded = unitBtn.getAttribute('aria-expanded') === 'true';
    
    if (isExpanded) {
        closeUnitsMenu();
    } else {
        openUnitsMenu();
    }
}

function handleClickOutsideUnitsMenu(event) {
    if (!unitBtn.contains(event.target) && !unitsMenu.contains(event.target)) {
        closeUnitsMenu();
    }
}

function isUnitsMenuVisible() {
    return !unitsMenu.classList.contains('hidden');
}

function updateSwitchButtonText() {
    const switchBtn = document.querySelector('.units-switch-btn');
    if (currentUnits.temperature === 'metric') {
        switchBtn.textContent = 'Switch to imperial';
    } else {
        switchBtn.textContent = 'Switch to metric';
    }
}

function toggleUnitsSystem() {
    if (currentUnits.temperature === 'metric') {
        document.querySelector('input[name="units"][value="imperial"]').checked = true;
        document.querySelector('input[name="windUnits"][value="mph"]').checked = true;
        document.querySelector('input[name="precipUnits"][value="inch"]').checked = true;
        
        currentUnits = {
            temperature: 'imperial',
            wind: 'mph',
            precipitation: 'inch'
        };
    } else {
        document.querySelector('input[name="units"][value="metric"]').checked = true;
        document.querySelector('input[name="windUnits"][value="kmh"]').checked = true;
        document.querySelector('input[name="precipUnits"][value="mm"]').checked = true;
        
        currentUnits = {
            temperature: 'metric',
            wind: 'kmh',
            precipitation: 'mm'
        };
    }
    
    updateSwitchButtonText();
    
    if (currentLocation) {
        fetchForPlace(currentLocation);
    }
}

function initUnitsEventListeners() {
    document.querySelector('.units-switch-btn').addEventListener('click', toggleUnitsSystem);
    
    document.querySelectorAll('input[name="units"]').forEach(input => {
        input.addEventListener('change', (e) => {
            currentUnits.temperature = e.target.value;
            updateSwitchButtonText();
            if (currentLocation) fetchForPlace(currentLocation);
        });
    });
    
    document.querySelectorAll('input[name="windUnits"]').forEach(input => {
        input.addEventListener('change', (e) => {
            currentUnits.wind = e.target.value;
            if (currentLocation) {
                const cur = currentForecast.current_weather;
                windEl.textContent = formatUnitValue(Math.round(cur.windspeed), 'wind');
            }
        });
    });
    
    document.querySelectorAll('input[name="precipUnits"]').forEach(input => {
        input.addEventListener('change', (e) => {
            currentUnits.precipitation = e.target.value;
            if (currentLocation) {
                const idx = currentForecast.hourly.time.indexOf(currentForecast.current_weather.time);
                const precipVal = idx >= 0 ? currentForecast.hourly.precipitation[idx] : 0;
                precipEl.textContent = formatUnitValue(precipVal, 'precipitation');
            }
        });
    });
}

/* ----------------------
   Orchestration: lookup + fetch + render
   ---------------------- */
async function lookupAndShow(q){
    try{
        showLoading();
        const results = await geocode(q);
        if (!results.length) throw new Error('No results');
        await fetchForPlace(results[0]);
    } catch(err){
        console.error(err);
        showError();
    } finally {
        hideLoading();
    }
}

async function fetchForPlace(place){
  try{
    currentLocation = place;
    showLoading();
    const data = await fetchForecast(place.latitude, place.longitude, place.timezone || 'auto');
    currentForecast = data;
    prepareHourly(data.hourly);
    renderMainCard(data, place);
    renderMetrics(data);
    buildDaily(data);
    populateDaySelect(data.daily);
    renderHourlyForDay(daySelect.value || data.daily.time[0]);
    hideError();
  } catch(err){
    console.error(err);
    showError();
  } finally {
    hideLoading();
  }
}

/* ----------------------
   Events
   ---------------------- */
function initEventListeners() {
    // Recherche
    searchBtn.addEventListener('click', () => {
        const q = searchInput.value.trim();
        if (!q) return;
        hideSuggestions();
        lookupAndShow(q);
    });
    
    searchInput.addEventListener('input', (e) => {
        filterSuggestions(e.target.value);
    });
    
    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            if (selectedSuggestionIndex >= 0) {
                selectHighlightedSuggestion();
            } else {
                searchBtn.click();
            }
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            navigateSuggestions('down');
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            navigateSuggestions('up');
        } else if (e.key === 'Escape') {
            hideSuggestions();
        }
    });
    
    // Fermer les suggestions en cliquant à l'extérieur
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.search-wrap')) {
            hideSuggestions();
        }
    });
    
    // Bouton de réessayer
    retryBtn.addEventListener('click', function() {
        hideError();
        lookupAndShow('Berlin');
    });
    
    // Menu Units
    unitBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        toggleUnitsMenu();
    });
    
    // Fermer le menu en cliquant à l'extérieur
    document.addEventListener('click', handleClickOutsideUnitsMenu);
    
    // Empêcher la fermeture lorsqu'on clique dans le menu
    unitsMenu.addEventListener('click', function(e) {
        e.stopPropagation();
    });
    
    // Fermer le menu avec la touche Échap
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && !unitsMenu.hidden) {
            closeUnitsMenu();
        }
    });
    
    // Sélecteur de jour
    daySelect.addEventListener('change', (e) => renderHourlyForDay(e.target.value));
    
    // Initialiser les écouteurs d'événements pour les unités
    initUnitsEventListeners();
}

/* ----------------------
   Initial load
   ---------------------- */
window.addEventListener('load', () => {
    initEventListeners();
    updateSwitchButtonText();
    lookupAndShow('Berlin');
});