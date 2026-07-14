const params = new URLSearchParams(window.location.search);
const id = params.get('id');
const autoPrint = params.get('print') === '1';

const backDetail = document.getElementById('back-detail');
const printBtn = document.getElementById('print-label-btn');
const labelCode = document.getElementById('label-code');
const labelType = document.getElementById('label-type');
const labelLocation = document.getElementById('label-location');
const labelQr = document.getElementById('label-qr');
let isPrinting = false;

window.authClient.requireAuthPage();

function triggerPrint() {
  if (isPrinting) return;
  isPrinting = true;

  window.focus();
  window.setTimeout(() => {
    window.print();
  }, 60);
}

window.addEventListener('afterprint', () => {
  isPrinting = false;
});

function setError(message) {
  labelCode.textContent = 'Sin datos';
  labelType.textContent = message;
  labelLocation.textContent = 'Revisar ID del elemento';
}

async function loadLabel() {
  if (!id) {
    setError('ID no informado');
    return;
  }

  const response = await window.authClient.authFetch(`/api/assets/${id}`);
  if (!response.ok) {
    setError('Elemento no encontrado');
    return;
  }

  const asset = await response.json();
  labelCode.textContent = asset.inventoryCode || 'Sin codigo';
  labelType.textContent = `${asset.type || '-'} - ${asset.brand || '-'} ${asset.model || ''}`.trim();
  labelLocation.textContent = asset.location || '-';
  labelQr.src = `/api/assets/${asset.id}/qr.png?size=320`;

  backDetail.href = `/detalle.html?id=${asset.id}`;

  if (autoPrint) {
    window.setTimeout(() => {
      triggerPrint();
      const cleanUrl = `/etiqueta.html?id=${asset.id}`;
      window.history.replaceState({}, '', cleanUrl);
    }, 450);
  }
}

printBtn.addEventListener('click', () => {
  triggerPrint();
});

loadLabel().catch(() => {
  setError('Error al cargar etiqueta');
});
