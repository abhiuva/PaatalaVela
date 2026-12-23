"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function PwaExperience() {
  const path = usePathname();
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [canShowManualInstall, setCanShowManualInstall] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      // Failure is non-fatal: the ordinary website continues to work.
      void navigator.serviceWorker.register("/cassette-sw.js", {
        scope: "/", updateViaCache: "none",
      }).catch(() => {});
    }
    const syncOnline = () => setOffline(!navigator.onLine);
    const standalone = () => window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    const syncPlatform = () => {
      setInstalled(standalone());
      setCanShowManualInstall(/iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
      syncOnline();
    };
    const initialSync = window.setTimeout(syncPlatform, 0);
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPrompt);
    };
    const onInstalled = () => { setInstalled(true); setInstallPrompt(null); setShowHelp(false); };
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.clearTimeout(initialSync);
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (!installPrompt) { setShowHelp(value => !value); return; }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
    } catch {
      setShowHelp(true);
    } finally {
      setInstallPrompt(null);
    }
  }

  const publicPage = path === "/" || path === "/listen" || path === "/watch" || path === "/live-radio";
  if (!publicPage) return null;
  return <>
    {offline && <p className="fixed inset-x-0 top-0 z-50 bg-amber-200 px-4 py-2 text-center text-sm font-bold text-neutral-950" role="status">Offline · Playback and new mixes need an internet connection.</p>}
    {path === "/" && !installed && (installPrompt || canShowManualInstall || showHelp) && <aside className="mx-auto mb-6 w-[calc(100%-2rem)] max-w-3xl rounded-xl border border-white/20 bg-neutral-900 p-4 text-sm text-white/80">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold">Keep CassettePlay one tap away.</p>
        <button type="button" className="min-h-11 rounded-lg bg-lime-200 px-4 font-bold text-neutral-950" onClick={() => void install()} aria-expanded={showHelp}>Install CassettePlay</button>
      </div>
      {showHelp && <p className="mt-2">{canShowManualInstall
        ? "In Safari, open Share, then Add to Home Screen. No App Store download required."
        : "Use your browser's menu to install the website or add it to your home screen."} Playback still needs internet.</p>}
    </aside>}
  </>;
}
