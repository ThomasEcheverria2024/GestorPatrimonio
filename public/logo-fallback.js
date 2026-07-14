async function shouldForceFallback() {
  try {
    const response = await fetch('/logo-olavarria.png', { cache: 'no-store' });
    if (!response.ok) return true;

    const blob = await response.blob();
    return blob.size < 1000;
  } catch {
    return true;
  }
}

async function applyMunicipioLogoFallback() {
  const logos = document.querySelectorAll('.js-municipio-logo');
  const forceFallback = await shouldForceFallback();

  for (const logo of logos) {
    const useFallback = () => {
      logo.src = '/logo-placeholder.svg';
    };

    if (forceFallback) {
      useFallback();
      continue;
    }

    logo.addEventListener('error', useFallback, { once: true });

    // Some invalid files decode as a tiny transparent image without throwing an error.
    logo.addEventListener(
      'load',
      () => {
        if (logo.naturalWidth < 24 || logo.naturalHeight < 24) {
          useFallback();
        }
      },
      { once: true }
    );
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', applyMunicipioLogoFallback, { once: true });
} else {
  applyMunicipioLogoFallback();
}
