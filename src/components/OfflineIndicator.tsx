import React, { useState, useEffect } from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof window !== 'undefined' ? window.navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) {
    return null;
  }

  return (
    <aside
      aria-label="Offline Mode"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-4 py-2.5 bg-amber-950/90 text-amber-100 border border-amber-800/80 rounded-full shadow-xl backdrop-blur-md text-xs font-medium animate-bounce"
    >
      <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
      <span>You are currently offline. TripSplit is in cached standalone mode.</span>
      <button
        onClick={() => window.location.reload()}
        className="ml-2 flex items-center gap-1 text-[11px] bg-amber-800/60 hover:bg-amber-800 px-2 py-0.5 rounded-full text-white transition-colors"
      >
        <RefreshCw className="w-3 h-3" />
        Retry
      </button>
    </aside>
  );
};
