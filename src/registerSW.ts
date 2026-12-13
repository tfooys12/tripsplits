// Service Worker Registration for TripSplit PWA

export function registerServiceWorker() {
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((registration) => {
          console.log('TripSplit ServiceWorker registered successfully with scope:', registration.scope);

          registration.onupdatefound = () => {
            const installingWorker = registration.installing;
            if (installingWorker) {
              installingWorker.onstatechange = () => {
                if (installingWorker.state === 'installed') {
                  if (navigator.serviceWorker.controller) {
                    console.log('New content available; refresh to update TripSplit.');
                  } else {
                    console.log('TripSplit content cached for offline use.');
                  }
                }
              };
            }
          };
        })
        .catch((error) => {
          console.error('TripSplit ServiceWorker registration failed:', error);
        });
    });
  }
}
