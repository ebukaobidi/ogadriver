import React, { useState, useEffect } from 'react';
import { Download, X, Share, PlusSquare, Smartphone, Apple } from 'lucide-react';

const InstallPrompt = () => {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [activeTab, setActiveTab] = useState('android'); // 'android' | 'ios' | 'pwa'

  useEffect(() => {
    // Detect if already running in standalone PWA mode
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    setIsStandalone(standalone);
    if (standalone) return;

    // Detect iOS
    const ios = /iphone|ipad|ipod/.test(navigator.userAgent.toLowerCase()) && !window.MSStream;
    setIsIos(ios);
    if (ios) setActiveTab('ios');

    // Capture Chrome/Android PWA event
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      window.__pwaDeferredPrompt = e;
      setShowPrompt(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // Always popup on marketing page after 1.5 seconds for easy downloading
    const timer = setTimeout(() => {
      if (!standalone) {
        setShowPrompt(true);
      }
    }, 1500);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      clearTimeout(timer);
    };
  }, []);

  const handlePwaInstall = async () => {
    const promptEvent = deferredPrompt || window.__pwaDeferredPrompt;
    if (promptEvent) {
      try {
        promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;
        if (outcome === 'accepted') {
          setShowPrompt(false);
        }
      } catch (e) {
        alert("To install in browser:\nTap your browser menu (⋮) -> 'Install app' or 'Add to Home screen'.");
      }
    } else {
      alert("To install in browser:\nTap your browser menu (⋮) -> 'Install app' or 'Add to Home screen'.");
    }
  };

  if (!showPrompt || isStandalone) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:w-[420px] z-[999999] bg-slate-900/95 backdrop-blur-xl border border-brandMint/40 shadow-[0_20px_50px_rgba(0,0,0,0.8),0_0_25px_rgba(16,185,129,0.25)] rounded-2xl p-5 flex flex-col gap-3.5 animate-slide-up">
      {/* Top Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <Smartphone className="w-6 h-6 text-brandMint" />
          </div>
          <div>
            <h4 className="text-white font-black text-sm tracking-wide uppercase">Get OgaDriver Mobile</h4>
            <p className="text-slate-400 text-xs">Choose your preferred download</p>
          </div>
        </div>
        <button
          onClick={() => setShowPrompt(false)}
          className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 3-Tab Selector: Android APK | iOS Web App | Browser PWA */}
      <div className="grid grid-cols-3 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab('android')}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1 ${
            activeTab === 'android' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
          }`}>
          <Download className="w-3.5 h-3.5" /> APK
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ios')}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1 ${
            activeTab === 'ios' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
          }`}>
          <Apple className="w-3.5 h-3.5" /> iOS
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('pwa')}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1 ${
            activeTab === 'pwa' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
          }`}>
          <PlusSquare className="w-3.5 h-3.5" /> PWA
        </button>
      </div>

      {/* Tab 1: Android APK Download */}
      {activeTab === 'android' && (
        <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3.5 flex flex-col gap-2.5">
          <p className="text-xs text-slate-300 leading-relaxed font-medium">
            Select the app you want to install directly on your Android phone:
          </p>
          
          {/* Option 1: OgaDriver Partners */}
          <a
            href="/download/partner"
            download="OgaDriver-Partner.apk"
            className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center justify-between transition-all shadow-md">
            <div className="flex items-center gap-2">
              <Download className="w-4 h-4" />
              <span>OgaDriver Partners</span>
            </div>
            <span className="text-[10px] bg-emerald-700/80 px-2 py-0.5 rounded-full font-mono">Driver/Partner</span>
          </a>

          {/* Option 2: OgaDriver Ride/Hire */}
          <a
            href="/download/hirer"
            download="OgaDriver-RideHire.apk"
            className="w-full py-2.5 px-3 bg-slate-900 hover:bg-slate-800 active:bg-slate-950 text-white border border-slate-700 font-bold text-xs rounded-xl flex items-center justify-between transition-all shadow-md">
            <div className="flex items-center gap-2">
              <Download className="w-4 h-4 text-brandMint" />
              <span>OgaDriver Ride / Hire</span>
            </div>
            <span className="text-[10px] bg-slate-800 px-2 py-0.5 rounded-full font-mono text-slate-300">Client/Passenger</span>
          </a>
        </div>
      )}

      {/* Tab 2: iOS Web Apps (Two Categories: Partners & Ride/Hire) */}
      {activeTab === 'ios' && (
        <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3.5 flex flex-col gap-2.5">
          <p className="text-xs text-slate-300 leading-relaxed font-medium">
            Select the app you want to install on your iPhone or iPad:
          </p>

          {/* Option 1: OgaDriver Partners for iOS */}
          <a
            href="/driver"
            className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center justify-between transition-all shadow-md">
            <div className="flex items-center gap-2">
              <Apple className="w-4 h-4" />
              <span>OgaDriver Partners</span>
            </div>
            <span className="text-[10px] bg-emerald-700/80 px-2 py-0.5 rounded-full font-mono">Driver/Partner</span>
          </a>

          {/* Option 2: OgaDriver Ride/Hire for iOS */}
          <a
            href="/hirer"
            className="w-full py-2.5 px-3 bg-slate-900 hover:bg-slate-800 active:bg-slate-950 text-white border border-slate-700 font-bold text-xs rounded-xl flex items-center justify-between transition-all shadow-md">
            <div className="flex items-center gap-2">
              <Apple className="w-4 h-4 text-brandMint" />
              <span>OgaDriver Ride / Hire</span>
            </div>
            <span className="text-[10px] bg-slate-800 px-2 py-0.5 rounded-full font-mono text-slate-300">Client/Passenger</span>
          </a>

          <div className="mt-1 pt-2 border-t border-slate-800/60 space-y-1.5 text-[11px] text-slate-300">
            <div className="flex items-center gap-2">
              <Share className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>1. Open the app link in <strong>Safari</strong>.</span>
            </div>
            <div className="flex items-center gap-2">
              <PlusSquare className="w-3.5 h-3.5 text-brandMint shrink-0" />
              <span>2. Tap <strong>Share</strong>, then select <strong>'Add to Home Screen'</strong>.</span>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Progressive Web App (Instant Install) */}
      {activeTab === 'pwa' && (
        <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3.5 flex flex-col gap-2.5">
          <p className="text-xs text-slate-300 leading-relaxed">
            Install OgaDriver directly into your phone or PC with offline capabilities and app icon.
          </p>
          <button
            type="button"
            onClick={handlePwaInstall}
            className="w-full py-2.5 bg-brandMint text-corporateNavy font-black text-xs rounded-xl flex items-center justify-center gap-2 transition-all shadow-md hover:opacity-90">
            <PlusSquare className="w-4 h-4" /> Install Browser App Now
          </button>
        </div>
      )}

      <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1 border-t border-slate-800/50">
        <span>Free Download • High Speed</span>
        <button onClick={() => setShowPrompt(false)} className="hover:text-slate-400">
          Dismiss
        </button>
      </div>
    </div>
  );
};

export default InstallPrompt;
