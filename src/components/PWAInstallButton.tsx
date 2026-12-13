import React, { useState } from 'react';
import { Download, Smartphone, X, ExternalLink, Check, Copy, Share } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { canInstall, isInstalled, isIOS, isInIframe, promptInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [installSuccess, setInstallSuccess] = useState(false);

  // If already installed in standalone mode, do not clutter the interface
  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (canInstall) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        setInstallSuccess(true);
        setTimeout(() => setInstallSuccess(false), 3000);
      }
    } else {
      // In an iframe or browser without direct prompt event, show guide modal
      setShowGuideModal(true);
    }
  };

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.warn('Copy failed', e);
    }
  };

  const openInNewTab = () => {
    window.open(window.location.href, '_blank', 'noopener,noreferrer');
  };

  return (
    <>
      <button
        onClick={handleInstallClick}
        aria-label="Install TripSplit App"
        title="Install TripSplit as an Android or desktop app"
        className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 border border-slate-200/80 rounded-lg transition-all active:scale-95 whitespace-nowrap shadow-xs"
      >
        {installSuccess ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-600" />
            <span className="hidden sm:inline text-emerald-700">Installed!</span>
          </>
        ) : (
          <>
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span className="hidden sm:inline">Install App</span>
          </>
        )}
      </button>

      {/* Install Guidance Modal for Android & iOS */}
      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 text-slate-800 relative">
            <button
              onClick={() => setShowGuideModal(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-emerald-400 flex items-center justify-center font-bold">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Install TripSplit on Android</h3>
                <p className="text-xs text-slate-500">Fast, standalone, and offline-capable</p>
              </div>
            </div>

            <div className="space-y-4 text-xs text-slate-600">
              {isInIframe && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 space-y-2">
                  <div className="font-semibold flex items-center gap-1.5">
                    <span>Preview Container Detected</span>
                  </div>
                  <p className="leading-relaxed">
                    Chromium browser security prevents app installation from inside an embedded preview iframe. Open TripSplit directly in a top-level browser tab to install it as an Android app.
                  </p>
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={openInNewTab}
                      className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 bg-amber-900 text-white font-medium rounded-lg hover:bg-amber-800 transition-colors text-xs"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Full Screen Tab
                    </button>
                    <button
                      onClick={copyUrl}
                      className="flex items-center gap-1 px-3 py-1.5 bg-white border border-amber-300 font-medium rounded-lg hover:bg-amber-100/50 transition-colors text-xs text-amber-900"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'Copied' : 'Copy URL'}
                    </button>
                  </div>
                </div>
              )}

              {/* Android Instructions */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  Android (Chrome / Brave / Edge)
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-600 leading-relaxed">
                  <li>Open TripSplit in <strong className="text-slate-800">Google Chrome</strong> on Android.</li>
                  <li>Tap the three dots menu (<strong className="text-slate-800">⋮</strong>) at the top right.</li>
                  <li>Select <strong className="text-slate-800">"Install app"</strong> or <strong className="text-slate-800">"Add to Home screen"</strong>.</li>
                  <li>TripSplit will be installed to your home screen and app drawer as a standalone native-feeling application.</li>
                </ol>
              </div>

              {/* iOS Instructions */}
              {isIOS && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Share className="w-3.5 h-3.5 text-blue-500" />
                    Apple iOS (Safari)
                  </div>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-600 leading-relaxed">
                    <li>Open this URL in <strong className="text-slate-800">Safari</strong>.</li>
                    <li>Tap the <strong className="text-slate-800">Share</strong> button (box with upward arrow).</li>
                    <li>Scroll down and tap <strong className="text-slate-800">"Add to Home Screen"</strong>.</li>
                  </ol>
                </div>
              )}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setShowGuideModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
