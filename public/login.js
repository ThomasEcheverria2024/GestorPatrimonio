const loginForm = document.getElementById('login-form');
const loginMessage = document.getElementById('login-message');
const slideLogin = document.getElementById('slide-login');
const slideThumb = document.getElementById('slide-thumb');

let dragActive = false;
let dragStartX = 0;
let dragMax = 0;
let dragCurrent = 0;
let submitLock = false;

function showLoginMessage(message, isError = false) {
  loginMessage.textContent = message;
  loginMessage.classList.toggle('error', isError);
}

async function submitLogin(payload) {
  if (submitLock) return;
  submitLock = true;

  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'No se pudo iniciar sesión.');
    }

    window.authClient.setAuthToken(data.token);

    const params = new URLSearchParams(window.location.search);
    const next = params.get('next');
    window.location.href = next || '/';
  } catch (error) {
    showLoginMessage(error.message || 'Error de acceso.', true);
    resetSlider();
  } finally {
    submitLock = false;
  }
}

function setThumbX(x) {
  slideThumb.style.transform = `translateX(${x}px)`;
}

function resetSlider() {
  dragCurrent = 0;
  setThumbX(0);
  slideLogin.classList.remove('is-ready');
}

function updateByClientX(clientX) {
  if (!dragActive) return;
  const delta = clientX - dragStartX;
  dragCurrent = Math.max(0, Math.min(dragMax, delta));
  setThumbX(dragCurrent);
  slideLogin.classList.toggle('is-ready', dragCurrent >= dragMax * 0.88);
}

async function completeIfReady() {
  if (dragCurrent < dragMax * 0.88) {
    resetSlider();
    return;
  }

  setThumbX(dragMax);
  const payload = Object.fromEntries(new FormData(loginForm).entries());
  await submitLogin(payload);
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  showLoginMessage('');

  const payload = Object.fromEntries(new FormData(loginForm).entries());
  await submitLogin(payload);
});

slideLogin.addEventListener('pointerdown', (event) => {
  dragActive = true;
  dragStartX = event.clientX - dragCurrent;
  dragMax = Math.max(10, slideLogin.clientWidth - slideThumb.clientWidth - 8);
  slideThumb.setPointerCapture(event.pointerId);
});

slideLogin.addEventListener('pointermove', (event) => {
  updateByClientX(event.clientX);
});

slideLogin.addEventListener('pointerup', async () => {
  dragActive = false;
  await completeIfReady();
});

slideLogin.addEventListener('pointercancel', () => {
  dragActive = false;
  resetSlider();
});

slideLogin.addEventListener('keydown', async (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(loginForm).entries());
  await submitLogin(payload);
});
