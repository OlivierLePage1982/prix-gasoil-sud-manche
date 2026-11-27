
const API_URL = "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/records";

const statusEl = document.getElementById("status");
const stationsEl = document.getElementById("stations");
const noticeEl = document.getElementById("notice");
const refreshButton = document.getElementById("refresh");

function showStatus(message, loading = false) {
  statusEl.hidden = false;
  statusEl.style.display = "";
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
  const match = ranges.find(
    range => range.max === null || price <= range.max
  );
  return match?.color || "";
}

function formatPrice(value) {
  return Number(value).toFixed(3).replace(".", ",") + " €/L";
}

function formatDate(value) {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return "Mis à jour le " + new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

function dateFreshness(value) {
  if (!value) return "stale";

  const age = Date.now() - new Date(value).getTime();
  const hours = age / (1000 * 60 * 60);

  if (hours < 24) return "fresh";
  if (hours < 72) return "aging";
  return "stale";
}

function isOutage(record) {
  return Boolean(record.gazole_rupture_type);
}

function renderStations(stations, records, colors) {
  const byId = new Map(
    records.map(record => [
      String(record.id).replace(/\s/g, ""),
      record
    ])
  );

  const rows = stations.map(station => {
    const record = byId.get(String(station.id).replace(/\s/g, ""));

    if (!record) {
      return { station, type: "unavailable" };
    }

    if (isOutage(record)) {
      return { station, record, type: "outage" };
    }

    const price = Number(record.gazole_prix);

    if (!Number.isFinite(price) || price <= 0) {
      return { station, record, type: "unavailable" };
    }

    return { station, record, type: "price", price };
  });

  rows.sort((a, b) => {
    const order = { price: 0, outage: 1, unavailable: 2 };

    if (order[a.type] !== order[b.type]) {
      return order[a.type] - order[b.type];
    }

    if (a.type === "price") {
      return a.price - b.price;
    }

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
      updated.className = "updated " + dateFreshness(row.record.gazole_maj);
      updated.textContent = formatDate(row.record.gazole_maj);
      name.appendChild(updated);
    }

    const value = document.createElement("span");
    value.className = "price";

    if (row.type === "price") {
      value.textContent = formatPrice(row.price);

      const color = priceColor(row.price, colors.ranges);

      if (color) {
        value.style.backgroundColor = color;
      }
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

    if (!stationsResponse.ok || !colorsResponse.ok) {
      throw new Error("Impossible de charger les fichiers JSON.");
    }

    const stationsConfig = await stationsResponse.json();
    const colorsConfig = await colorsResponse.json();

    const stations = stationsConfig.stations;
    const ranges = colorsConfig.ranges;

    if (!Array.isArray(stations) || !Array.isArray(ranges)) {
      throw new Error("Configuration JSON invalide.");
    }

    if (stations.length === 0) {
      throw new Error("Aucune station configurée.");
    }

    const ids = stations.map(station => station.id).join(",");

    const params = new URLSearchParams({
      where: `id IN (${ids})`,
      select: "id,gazole_prix,gazole_maj,gazole_rupture_type,gazole_rupture_debut",
      limit: "100"
    });

    const response = await fetch(`${API_URL}?${params.toString()}`);

    if (!response.ok) {
      throw new Error(`Erreur API : ${response.status}`);
    }

    const data = await response.json();

    renderStations(stations, data.results || [], colorsConfig);
    hideStatus();

  } catch (error) {
    console.error(error);

    stationsEl.replaceChildren();
    hideStatus();

    noticeEl.textContent = location.protocol === "file:"
      ? "Pour consulter les vrais prix, ouvrez le site publié sur GitHub Pages. L'ouverture directe du fichier HTML ne permet pas de charger les fichiers JSON."
      : "Impossible de charger les prix. Vérifiez votre connexion puis réessayez.";

    noticeEl.hidden = false;

  } finally {
    refreshButton.disabled = false;
  }
}

refreshButton.addEventListener("click", loadData);

loadData();
