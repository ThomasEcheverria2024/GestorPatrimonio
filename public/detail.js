const params = new URLSearchParams(window.location.search);
const id = params.get("id");

const title = document.getElementById("asset-title");
const fields = document.getElementById("asset-fields");
const qr = document.getElementById("asset-qr");
const updatedAt = document.getElementById("updated-at");

window.authClient.requireAuthPage();

const labels = {
  type: "Tipo",
  brand: "Marca",
  model: "Modelo",
  serialNumber: "Nro. serie",
  inventoryCode: "Código patrimonial",
  location: "Ubicación",
  area: "Área",
  responsible: "Responsable",
  purchaseDate: "Fecha de compra",
  status: "Estado",
  notes: "Observaciones"
};

function addField(label, value) {
  const article = document.createElement("article");
  article.className = "print-field";

  const strong = document.createElement("strong");
  strong.textContent = label;

  const p = document.createElement("p");
  p.textContent = value || "-";

  article.appendChild(strong);
  article.appendChild(p);
  fields.appendChild(article);
}

async function loadDetail() {
  if (!id) {
    title.textContent = "ID de elemento no informado.";
    return;
  }

  const response = await window.authClient.authFetch(`/api/assets/${id}`);
  if (!response.ok) {
    title.textContent = "Elemento no encontrado.";
    return;
  }

  const asset = await response.json();
  title.textContent = `${asset.type} - ${asset.inventoryCode}`;

  fields.innerHTML = "";
  for (const [key, label] of Object.entries(labels)) {
    addField(label, asset[key]);
  }

  qr.src = `/api/assets/${asset.id}/qr.png`;
  updatedAt.textContent = `Última actualización: ${new Date(asset.updatedAt).toLocaleString("es-AR")}`;

  if (params.get("print") === "1") {
    window.setTimeout(() => window.print(), 500);
  }
}

loadDetail().catch(() => {
  title.textContent = "Error al cargar la ficha.";
});
