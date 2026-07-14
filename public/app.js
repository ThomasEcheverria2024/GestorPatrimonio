const form = document.getElementById("asset-form");
const assetsBody = document.getElementById("assets-body");
const rowTemplate = document.getElementById("asset-row-template");
const reloadBtn = document.getElementById("reload-btn");
const formMessage = document.getElementById("form-message");
const searchInput = document.getElementById("search-input");
const typeFilter = document.getElementById("type-filter");
const assetCount = document.getElementById("asset-count");
const saveBtn = document.getElementById("save-btn");
const cancelEditBtn = document.getElementById("cancel-edit-btn");
const editHint = document.getElementById("edit-hint");
const inventoryCodeInput = form?.elements?.inventoryCode;
const userForm = document.getElementById("user-form");
const userMessage = document.getElementById("user-message");
const usersBody = document.getElementById("users-body");
const currentUser = document.getElementById("current-user");
const tabButtons = Array.from(document.querySelectorAll("[data-tab-target]"));
const tabPanels = Array.from(document.querySelectorAll(".tab-panel"));
const deletionAlert = document.getElementById("deletion-alert");
const deletionCount = document.getElementById("deletion-count");
const showDeletionsBtn = document.getElementById("show-deletions-btn");

let allAssets = [];
let editingAssetId = null;
let deletedItems = [];

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatDeletionDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString("es-AR");
}

function hasSwal() {
  return typeof window.Swal !== "undefined";
}

async function confirmDelete(inventoryCode) {
  if (!hasSwal()) {
    return window.confirm(`Eliminar ${inventoryCode}?`);
  }

  const result = await window.Swal.fire({
    title: "Eliminar elemento",
    text: `Se eliminara ${inventoryCode}. Esta accion no se puede deshacer.`,
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Si, eliminar",
    cancelButtonText: "Cancelar",
    reverseButtons: true,
    confirmButtonColor: "#c23832"
  });

  return Boolean(result.isConfirmed);
}

function notifySuccess(title, text = "") {
  if (!hasSwal()) return;
  window.Swal.fire({
    title,
    text,
    icon: "success",
    timer: 1700,
    showConfirmButton: false
  });
}

function notifyError(title, text = "") {
  if (!hasSwal()) {
    if (text) window.alert(`${title}. ${text}`);
    else window.alert(title);
    return;
  }

  window.Swal.fire({
    title,
    text,
    icon: "error",
    confirmButtonText: "Entendido"
  });
}

function setFormValues(asset) {
  form.elements.type.value = asset.type || "";
  form.elements.brand.value = asset.brand || "";
  form.elements.model.value = asset.model || "";
  form.elements.serialNumber.value = asset.serialNumber || "";
  form.elements.inventoryCode.value = asset.inventoryCode || "";
  form.elements.location.value = asset.location || "";
  form.elements.area.value = asset.area || "";
  form.elements.responsible.value = asset.responsible || "";
  form.elements.purchaseDate.value = asset.purchaseDate || "";
  form.elements.status.value = asset.status || "Activo";
  form.elements.notes.value = asset.notes || "";
}

async function fetchNextInventoryCode() {
  const response = await window.authClient.authFetch("/api/inventory/next-code");
  if (!response.ok) {
    throw new Error("No se pudo obtener el código patrimonial automático.");
  }
  return response.json();
}

async function loadNextInventoryCode() {
  if (!inventoryCodeInput || editingAssetId) return;

  try {
    const data = await fetchNextInventoryCode();
    inventoryCodeInput.value = data.nextCode || "";
  } catch {
    inventoryCodeInput.value = "";
  }
}

async function fetchDeletionLog() {
  const response = await window.authClient.authFetch("/api/inventory/deletions");
  if (!response.ok) {
    throw new Error("No se pudo cargar el historial de eliminaciones.");
  }
  return response.json();
}

function renderDeletionAlert() {
  if (!deletionAlert || !deletionCount) return;
  const count = deletedItems.length;
  deletionCount.textContent = String(count);
  deletionAlert.hidden = count === 0;
}

async function loadDeletionLog() {
  try {
    const data = await fetchDeletionLog();
    deletedItems = Array.isArray(data.items) ? data.items : [];
  } catch {
    deletedItems = [];
  }

  renderDeletionAlert();
}

function showDeletedItemsModal() {
  if (!deletedItems.length) {
    if (hasSwal()) {
      window.Swal.fire({
        title: "Sin eliminaciones",
        text: "Todavía no hay elementos eliminados.",
        icon: "info"
      });
    } else {
      window.alert("Todavía no hay elementos eliminados.");
    }
    return;
  }

  const rows = deletedItems
    .map((item) => {
      const code = escapeHtml(item.inventoryCode || "-");
      const type = escapeHtml(item.type || "-");
      const model = escapeHtml(`${item.brand || ""} ${item.model || ""}`.trim() || "-");
      const location = escapeHtml(item.location || "-");
      const by = escapeHtml(item.deletedBy || "-");
      const when = escapeHtml(formatDeletionDate(item.deletedAt));
      return `<tr><td>${code}</td><td>${type}</td><td>${model}</td><td>${location}</td><td>${by}</td><td>${when}</td></tr>`;
    })
    .join("");

  const html = `
    <div class="deletions-modal-wrap">
      <table class="deletions-modal-table">
        <thead>
          <tr>
            <th>Código</th>
            <th>Tipo</th>
            <th>Marca / Modelo</th>
            <th>Ubicación</th>
            <th>Eliminado por</th>
            <th>Fecha</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;

  if (hasSwal()) {
    window.Swal.fire({
      title: `Elementos eliminados (${deletedItems.length})`,
      html,
      width: 980,
      confirmButtonText: "Cerrar"
    });
    return;
  }

  window.alert(
    deletedItems
      .map((item) => `${item.inventoryCode || "-"} | ${item.type || "-"} | ${item.location || "-"} | ${formatDeletionDate(item.deletedAt)}`)
      .join("\n")
  );
}

function enterEditMode(asset) {
  editingAssetId = asset.id;
  setFormValues(asset);
  saveBtn.textContent = "Guardar cambios";
  cancelEditBtn.hidden = false;
  editHint.hidden = false;
  editHint.textContent = `Editando ${asset.inventoryCode}`;
  activateTab("tab-new");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function exitEditMode() {
  editingAssetId = null;
  form.reset();
  form.elements.status.value = "Activo";
  saveBtn.textContent = "Guardar elemento";
  cancelEditBtn.hidden = true;
  editHint.hidden = true;
  editHint.textContent = "";
  void loadNextInventoryCode();
}

function activateTab(tabId) {
  for (const button of tabButtons) {
    const isActive = button.dataset.tabTarget === tabId;
    button.classList.toggle("is-active", isActive);
  }

  for (const panel of tabPanels) {
    panel.classList.toggle("is-active", panel.id === tabId);
  }
}

for (const button of tabButtons) {
  button.addEventListener("click", () => {
    activateTab(button.dataset.tabTarget);
  });
}

async function fetchAssets() {
  const response = await window.authClient.authFetch("/api/assets");
  if (!response.ok) {
    throw new Error("No se pudieron cargar los elementos.");
  }
  return response.json();
}

async function fetchUsers() {
  const response = await window.authClient.authFetch("/api/users");
  if (!response.ok) {
    throw new Error("No se pudieron cargar los usuarios.");
  }
  return response.json();
}

function showMessage(message, isError = false) {
  formMessage.textContent = message;
  formMessage.classList.toggle("error", isError);
}

function createActionLink(anchor, href) {
  anchor.href = href;
}

function applyFilters(assets) {
  const searchText = String(searchInput?.value || "").trim().toLowerCase();
  const selectedType = String(typeFilter?.value || "").trim().toLowerCase();

  return assets.filter((asset) => {
    const matchesType = !selectedType || String(asset.type).toLowerCase() === selectedType;
    if (!matchesType) return false;

    if (!searchText) return true;

    const haystack = [asset.inventoryCode, asset.brand, asset.model, asset.location, asset.responsible, asset.area]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return haystack.includes(searchText);
  });
}

function updateCounter(visible, total) {
  if (!assetCount) return;
  assetCount.textContent = `${visible} / ${total}`;
}

function renderFilteredAssets() {
  const filtered = applyFilters(allAssets);
  renderAssets(filtered);
  updateCounter(filtered.length, allAssets.length);
}

function showUserMessage(message, isError = false) {
  userMessage.textContent = message;
  userMessage.classList.toggle("error", isError);
}

function renderUsers(users) {
  usersBody.innerHTML = "";

  if (!users.length) {
    usersBody.innerHTML = '<tr><td colspan="2">No hay usuarios cargados.</td></tr>';
    return;
  }

  for (const user of users) {
    const tr = document.createElement("tr");
    const created = user.createdAt ? new Date(user.createdAt).toLocaleString("es-AR") : "-";
    tr.innerHTML = `<td>${user.username}</td><td>${created}</td>`;
    usersBody.appendChild(tr);
  }
}

async function loadUsers() {
  try {
    const users = await fetchUsers();
    renderUsers(users);
  } catch (error) {
    usersBody.innerHTML = `<tr><td colspan="2">${error.message}</td></tr>`;
  }
}

function renderAssets(assets) {
  assetsBody.innerHTML = "";

  if (assets.length === 0) {
    assetsBody.innerHTML = '<tr><td colspan="5">No hay elementos cargados.</td></tr>';
    return;
  }

  for (const asset of assets) {
    const row = rowTemplate.content.firstElementChild.cloneNode(true);
    row.querySelector('[data-field="type"]').textContent = asset.type;
    row.querySelector('[data-field="inventoryCode"]').textContent = asset.inventoryCode;
    row.querySelector('[data-field="brandModel"]').textContent = `${asset.brand} / ${asset.model}`;
    row.querySelector('[data-field="location"]').textContent = asset.location;

    createActionLink(row.querySelector('[data-action="view"]'), `/detalle.html?id=${asset.id}`);
    const labelLink = row.querySelector('[data-action="label"]');
    createActionLink(labelLink, `/etiqueta.html?id=${asset.id}&print=1`);
    labelLink.addEventListener("click", () => {
      labelLink.href = `/etiqueta.html?id=${asset.id}&print=1&_=${Date.now()}`;
    });
    createActionLink(row.querySelector('[data-action="qr"]'), `/api/assets/${asset.id}/qr.png`);

    const editBtn = row.querySelector('[data-action="edit"]');
    editBtn.addEventListener("click", () => {
      enterEditMode(asset);
    });

    const deleteBtn = row.querySelector('[data-action="delete"]');
    deleteBtn.addEventListener("click", async () => {
      const confirmed = await confirmDelete(asset.inventoryCode);
      if (!confirmed) return;

      const response = await window.authClient.authFetch(`/api/assets/${asset.id}`, { method: "DELETE" });
      if (!response.ok) {
        notifyError("No se pudo eliminar", "Intenta nuevamente.");
        return;
      }

      await loadAndRender();
      await loadDeletionLog();
      if (editingAssetId === asset.id) {
        exitEditMode();
      }
      notifySuccess("Elemento eliminado", asset.inventoryCode);
    });

    assetsBody.appendChild(row);
  }
}

async function loadAndRender() {
  try {
    allAssets = await fetchAssets();
    renderFilteredAssets();
  } catch (error) {
    assetsBody.innerHTML = `<tr><td colspan="5">${error.message}</td></tr>`;
    updateCounter(0, 0);
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  showMessage("");

  const payload = Object.fromEntries(new FormData(form).entries());

  try {
    const isEditing = Boolean(editingAssetId);
    const endpoint = isEditing ? `/api/assets/${editingAssetId}` : "/api/assets";
    const method = isEditing ? "PUT" : "POST";

    const response = await window.authClient.authFetch(endpoint, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    if (!response.ok) {
      const missing = Array.isArray(data.missing) ? ` Campos: ${data.missing.join(", ")}.` : "";
      throw new Error((data.message || "No se pudo guardar.") + missing);
    }

    showMessage(`Elemento ${data.inventoryCode} ${isEditing ? "actualizado" : "guardado"} correctamente.`);
    notifySuccess(isEditing ? "Elemento actualizado" : "Elemento guardado", data.inventoryCode);
    exitEditMode();
    await loadAndRender();
    activateTab("tab-list");
  } catch (error) {
    showMessage(error.message, true);
    notifyError("No se pudo guardar", error.message);
  }
});

cancelEditBtn.addEventListener("click", () => {
  exitEditMode();
  showMessage("");
});

userForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showUserMessage("");

  const payload = Object.fromEntries(new FormData(userForm).entries());

  try {
    const response = await window.authClient.authFetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || "No se pudo crear el usuario.");
    }

    userForm.reset();
    showUserMessage(`Usuario ${data.username} creado correctamente.`);
    notifySuccess("Usuario creado", data.username);
    await loadUsers();
  } catch (error) {
    showUserMessage(error.message || "No se pudo crear el usuario.", true);
    notifyError("No se pudo crear usuario", error.message || "Error inesperado.");
  }
});

reloadBtn.addEventListener("click", async () => {
  await loadAndRender();
  await loadDeletionLog();
  await loadNextInventoryCode();
});

if (showDeletionsBtn) {
  showDeletionsBtn.addEventListener("click", showDeletedItemsModal);
}

if (searchInput) {
  searchInput.addEventListener("input", renderFilteredAssets);
}

if (typeFilter) {
  typeFilter.addEventListener("change", renderFilteredAssets);
}

window.authClient.requireAuthPage();
window.authClient.wireLogoutButtons();

window.authClient.loadCurrentUser().then((user) => {
  currentUser.textContent = user ? `Usuario: ${user.username}` : "";
});

loadAndRender();
loadUsers();
loadNextInventoryCode();
loadDeletionLog();
