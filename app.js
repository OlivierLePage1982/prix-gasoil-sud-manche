const API_URL = "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/records";

// En ouvrant index.html directement depuis l'ordinateur, le navigateur bloque
// souvent la lecture des fichiers JSON et l'accès à l'API. Ce mode aperçu
// permet de vérifier l'apparence. Les vrais prix sont chargés sur GitHub Pages.
const LOCAL_PREVIEW_STATIONS = [
  { id: "50220002", name: "Carrefour Market Ducey" },
  { id: "50240003", name: "Aire du Mont-Saint-Michel A84" },
  { id: "50220003", name: "Pontaubault" },
  { id: "50540001", name: "Garage Pelchat" },
  { id: "50300001", name: "Carrefour Avranches" },
  { id: "50300002", name: "Total Citroën Avranches" },
  { id: "50300005", name: "Intermarché Avranches" },
  { id: "50304001", name: "Leclerc Avranches" },
  { id: "50300004", name: "Carrefour Market Avranches" },
  { id: "50300006", name: "TotalEnergies Ponts" },
  { id: "50240001", name: "Super U Saint-James" }
];
const DEFAULT_COLORS = {
  ranges: [
    { max: 1.649, color: "#FFF176" },
    { max: 1.699, color: "#FFE066" },
    { max: 1.749, color: "#FFD04D" },
    { max: 1.799, color: "#F5BE36" },
    { max: null, color: "#E9A928" }
  ]
};

const statusEl = document.getElementById("status");
const stationsEl = document.getElementById("stations");
const noticeEl = document.getElementById("notice");
const refreshButton = document.getElementById("refresh");

function showStatus(message, loading = false) {
  statusEl.hidden = false;
  statusEl.innerHTML = loading
    ? '<span class="spinner" aria-hidden="true"></span><span></span>'
    : '<span></span>';
  statusEl.lastElementChild.textContent = message;
}
function hideStatus() { 
  statusEl.hidden = true;
  statusEl.style.display = "none";
}

function priceColor(price, ranges) {
  const match = ranges.find(range => range.max === null || price <= range.max);
  return match ? match.color : "#E9A928";
}
function formatPrice(value) {
  return Number(value).toFixed(3).replace(".", ",") + " €/L";
}
function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return "Mis à jour le " + new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit", month: "2-digit", year: "numeric"
  }).format(date);
}
function isOutage(record) {
  return Boolean(record.gazole_rupture_type);
}

function renderStations(stations, records, colors) {
  const byId = new Map(records.map(record => [String(record.id).replace(/\s/g, ""), record]));
  const rows = stations.map(station => {
    const record = byId.get(station.id);
    if (!record) return { station, type: "unavailable" };
    if (isOutage(record)) return { station, record, type: "outage" };
    const price = Number(record.gazole_prix);
    if (!Number.isFinite(price) || price <= 0) return { station, record, type: "unavailable" };
    return { station, record, type: "price", price };
  });

  rows.sort((a, b) => {
    const order = { price: 0, outage: 1, unavailable: 2 };
    if (order[a.type] !== order[b.type]) return order[a.type] - order[b.type];
    if (a.type === "price") return a.price - b.price;
    return a.station.name.localeCompare(b.station.name, "fr");
  });

  stationsEl.replaceChildren();
  for (const row of rows) {
    const item = document.createElement("article");
    item.className = "station";

    const name = document.createElement("div");
    name.className = "station-name";
    name.textContent = row.station.name;

    if (row.record?.gazole_maj) {
      const updated = document.createElement("span");
      updated.className = "updated";
      updated.textContent = formatDate(row.record.gazole_maj);
      name.appendChild(updated);
    }

    const value = document.createElement("span");
    value.className = "price";
    if (row.type === "price") {
      value.textContent = formatPrice(row.price);
      value.style.backgroundColor = priceColor(row.price, colors.ranges || DEFAULT_COLORS.ranges);
    } else if (row.type === "outage") {
      value.textContent = "Rupture";
      value.classList.add("outage");
    } else {
      value.textContent = "Indisponible";
      value.classList.add("unavailable");
    }

    item.append(name, value);
    stationsEl.appendChild(item);
  }
}

async function loadData() {
  refreshButton.disabled = true;
  stationsEl.replaceChildren();
  showStatus("Chargement des prix…", true);
  noticeEl.hidden = true;

  try {
    const [stationsResponse, colorsResponse] = await Promise.all([
      fetch("data/stations.json"),
      fetch("data/colors.json")
    ]);
    if (!stationsResponse.ok || !colorsResponse.ok) throw new Error("Fichiers de configuration introuvables.");
    const stationsConfig = await stationsResponse.json();
    const colorsConfig = await colorsResponse.json();
    const ids = stationsConfig.stations.map(station => station.id).join(",");
    const params = new URLSearchParams({
      where: `id IN (${ids})`,
      select: "id,gazole_prix,gazole_maj,gazole_rupture_type,gazole_rupture_debut",
      limit: "100"
    });
    const response = await fetch(`${API_URL}?${params.toString()}`);
    if (!response.ok) throw new Error(`L'API a répondu avec le code ${response.status}.`);
    const data = await response.json();
    renderStations(stationsConfig.stations, data.results || [], colorsConfig);
    hideStatus();
  } catch (error) {
    if (location.protocol === "file:") {
      renderPreview();
      noticeEl.textContent = "Aperçu local : les prix affichés sont fictifs. Pour consulter les vrais prix, ouvrez le site publié sur GitHub Pages.";
      noticeEl.hidden = false;
      hideStatus();
    } else {
      showStatus("Impossible de charger les prix. Vérifiez votre connexion puis réessayez.");
      console.error(error);
    }
  } finally {
    refreshButton.disabled = false;
  }
}

function renderPreview() {
  const sample = [
    { id: "50304001", gazole_prix: 1.659, gazole_maj: "2026-11-26T09:00:00+01:00" },
    { id: "50220002", gazole_prix: 1.679, gazole_maj: "2026-11-25T15:30:00+01:00" },
    { id: "50300005", gazole_prix: 1.699, gazole_maj: "2026-11-26T08:15:00+01:00" },
    { id: "50300001", gazole_prix: 1.729, gazole_maj: "2026-11-24T11:00:00+01:00" },
    { id: "50220003", gazole_rupture_type: "temporaire" }
  ];
  renderStations(LOCAL_PREVIEW_STATIONS, sample, DEFAULT_COLORS);
  hideStatus();
}

refreshButton.addEventListener("click", loadData);
loadData();
