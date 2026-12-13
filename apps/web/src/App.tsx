import type {
  BayerDitherPresetName,
  DotWavePresetName,
  EmberBurnPresetName,
  LiquidMercuryPresetName,
  OpticalPrismPresetName,
  SignalLockPresetName,
  SpectralWavePresetName,
} from '@dentryrocks/lab/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { EffectId } from '@/cardStates';
import type { PackageManager } from '@/codeGen';
import { CommandSearch } from '@/components/CommandSearch';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteSidebar } from '@/components/SiteSidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { EFFECTS_CATALOG } from '@/lib/effectsCatalog';
import docsContent from '@/lib/docs-content.json';
import { BayerDitherView } from '@/views/BayerDitherView';
import { DotWaveView } from '@/views/DotWaveView';
import { EmberBurnView } from '@/views/EmberBurnView';
import { HomeView } from '@/views/HomeView';
import { LiquidMercuryView } from '@/views/LiquidMercuryView';
import { OpticalPrismView } from '@/views/OpticalPrismView';
import { SignalLockView } from '@/views/SignalLockView';
import { SpectralWaveView } from '@/views/SpectralWaveView';

const PACKAGE_MANAGERS: readonly PackageManager[] = ['pnpm', 'npm', 'bun', 'yarn'];
const PM_STORAGE_KEY = 'dentry-lab:pm';

function readStoredPm(): PackageManager {
  try {
    const saved = localStorage.getItem(PM_STORAGE_KEY);
    if (saved && (PACKAGE_MANAGERS as readonly string[]).includes(saved)) {
      return saved as PackageManager;
    }
  } catch {
    // Ignore storage restrictions
  }
  return 'pnpm';
}

function normalizeEffectSlug(raw: string | null): EffectId | null {
  if (!raw) return null;
  const slug = raw.toLowerCase();
  if (slug === 'dotwave') return 'dotwave';
  if (slug === 'mercury' || slug === 'liquid-mercury') return 'mercury';
  if (slug === 'ember' || slug === 'ember-burn') return 'ember';
  if (slug === 'dither' || slug === 'bayer-dither') return 'dither';
  if (slug === 'signal' || slug === 'signal-lock') return 'signal';
  if (slug === 'prism' || slug === 'optical-prism') return 'prism';
  if (slug === 'spectral' || slug === 'spectral-wave') return 'spectral';
  return null;
}

function parseEffectFromUrl(): EffectId | null {
  if (typeof window === 'undefined') return null;
  const pathMatch = window.location.pathname.match(/^\/effects\/([^/]+)\/?$/);
  if (pathMatch) {
    return normalizeEffectSlug(pathMatch[1] ?? null);
  }
  const params = new URLSearchParams(window.location.search);
  const effect = params.get('effect');
  if (!effect) return null;
  return normalizeEffectSlug(effect) ?? 'dotwave';
}

export function App() {
  const initialEffect = parseEffectFromUrl();
  const [page, setPage] = useState<'home' | 'effect'>(initialEffect ? 'effect' : 'home');
  const [activeEffect, setActiveEffect] = useState<EffectId>(initialEffect ?? 'spectral');
  const [stageTab, setStageTab] = useState<'preview' | 'code'>('preview');
  const [pm, setPm] = useState<PackageManager>(readStoredPm);

  const [activeSection, setActiveSection] = useState<string>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);

  const [pendingDotWavePreset, setPendingDotWavePreset] =
    useState<DotWavePresetName | null>(null);
  const [pendingMercuryPreset, setPendingMercuryPreset] =
    useState<LiquidMercuryPresetName | null>(null);
  const [pendingEmberPreset, setPendingEmberPreset] =
    useState<EmberBurnPresetName | null>(null);
  const [pendingDitherPreset, setPendingDitherPreset] =
    useState<BayerDitherPresetName | null>(null);
  const [pendingSignalPreset, setPendingSignalPreset] =
    useState<SignalLockPresetName | null>(null);
  const [pendingPrismPreset, setPendingPrismPreset] =
    useState<OpticalPrismPresetName | null>(null);
  const [pendingSpectralPreset, setPendingSpectralPreset] =
    useState<SpectralWavePresetName | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(PM_STORAGE_KEY, pm);
    } catch {
      // Ignore storage restrictions
    }
  }, [pm]);

  useEffect(() => {
    if (page === 'home') {
      document.title = 'dentry/lab: WebGL2 and SVG transitions for live DOM';
      return;
    }
    const effectDoc = docsContent.effects.find((item) => item.id === activeEffect);
    if (effectDoc) {
      document.title = effectDoc.title;
    } else {
      const catalogItem = EFFECTS_CATALOG.find((item) => item.id === activeEffect);
      if (catalogItem) {
        document.title = `${catalogItem.name} — dentry/lab`;
      }
    }
  }, [page, activeEffect]);

  // Sync browser back/forward with /effects/<id>/ and ?effect= param
  useEffect(() => {
    const onPopState = () => {
      const next = parseEffectFromUrl();
      if (next) {
        setPage('effect');
        setActiveEffect(next);
      } else {
        setPage('home');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const scrollLockRef = useRef<{
    locked: boolean;
    settleTimer: number | null;
    maxTimer: number | null;
  }>({ locked: false, settleTimer: null, maxTimer: null });

  const releaseScrollLock = useCallback(() => {
    const lock = scrollLockRef.current;
    lock.locked = false;
    if (lock.settleTimer !== null) {
      window.clearTimeout(lock.settleTimer);
      lock.settleTimer = null;
    }
    if (lock.maxTimer !== null) {
      window.clearTimeout(lock.maxTimer);
      lock.maxTimer = null;
    }
  }, []);

  const lockScrollSpy = useCallback(() => {
    releaseScrollLock();
    const lock = scrollLockRef.current;
    lock.locked = true;
    lock.settleTimer = window.setTimeout(releaseScrollLock, 150);
    lock.maxTimer = window.setTimeout(releaseScrollLock, 1200);
  }, [releaseScrollLock]);

  useEffect(() => releaseScrollLock, [releaseScrollLock]);

  const scrollToSection = useCallback(
    (sectionId: string) => {
      lockScrollSpy();
      setActiveSection(sectionId);
      if (sectionId === 'overview') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [lockScrollSpy]
  );

  const handleNavigateHome = useCallback(() => {
    setPage('home');
    setActiveSection('overview');
    try {
      window.history.pushState({}, '', '/');
    } catch {
      // Ignore history API restrictions
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleSelectEffect = useCallback(
    (effectId: EffectId, sectionId = 'overview') => {
      const switching = page !== 'effect' || effectId !== activeEffect;
      if (switching) {
        lockScrollSpy();
        setPage('effect');
        setActiveSection(sectionId);
        setActiveEffect(effectId);
        setStageTab('preview');
        try {
          window.history.pushState({}, '', `/effects/${effectId}/`);
        } catch {
          // Ignore history API restrictions
        }
        window.requestAnimationFrame(() => {
          if (sectionId === 'overview') {
            window.scrollTo({ top: 0, behavior: 'auto' });
            setActiveSection('overview');
            releaseScrollLock();
          } else {
            scrollToSection(sectionId);
          }
        });
      } else {
        scrollToSection(sectionId);
      }
    },
    [page, activeEffect, lockScrollSpy, releaseScrollLock, scrollToSection]
  );

  // Deterministic scroll-spy for effect pages
  useEffect(() => {
    if (page !== 'effect') return;
    const ids = ['overview', 'playground', 'installation', 'usage', 'api-reference'] as const;
    let rafId: number | null = null;

    const computeActive = () => {
      rafId = null;
      if (scrollLockRef.current.locked) return;
      if (window.scrollY < 40) {
        setActiveSection('overview');
        return;
      }

      const nearBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 48;
      if (nearBottom) {
        setActiveSection('api-reference');
        return;
      }

      const threshold = Math.min(280, Math.round(window.innerHeight * 0.34));
      let current: string = 'overview';
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= threshold) {
          current = id;
        }
      }
      setActiveSection(current);
    };

    const onScroll = () => {
      const lock = scrollLockRef.current;
      if (lock.locked) {
        if (lock.settleTimer !== null) {
          window.clearTimeout(lock.settleTimer);
        }
        lock.settleTimer = window.setTimeout(releaseScrollLock, 150);
        return;
      }
      if (rafId === null) {
        rafId = window.requestAnimationFrame(computeActive);
      }
    };

    const onUserScrollIntent = () => {
      if (scrollLockRef.current.locked) {
        releaseScrollLock();
      }
    };

    computeActive();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('scrollend', onUserScrollIntent, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    window.addEventListener('wheel', onUserScrollIntent, { passive: true });
    window.addEventListener('touchmove', onUserScrollIntent, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('scrollend', onUserScrollIntent);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('wheel', onUserScrollIntent);
      window.removeEventListener('touchmove', onUserScrollIntent);
    };
  }, [page, activeEffect, releaseScrollLock]);

  // Global Cmd/Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleApplyDotWavePreset = useCallback(
    (preset: DotWavePresetName) => {
      handleSelectEffect('dotwave', 'playground');
      setPendingDotWavePreset(preset);
    },
    [handleSelectEffect]
  );

  const handleApplyMercuryPreset = useCallback(
    (preset: LiquidMercuryPresetName) => {
      handleSelectEffect('mercury', 'playground');
      setPendingMercuryPreset(preset);
    },
    [handleSelectEffect]
  );

  const handleApplyEmberPreset = useCallback(
    (preset: EmberBurnPresetName) => {
      handleSelectEffect('ember', 'playground');
      setPendingEmberPreset(preset);
    },
    [handleSelectEffect]
  );

  const handleApplyDitherPreset = useCallback(
    (preset: BayerDitherPresetName) => {
      handleSelectEffect('dither', 'playground');
      setPendingDitherPreset(preset);
    },
    [handleSelectEffect]
  );

  const handleApplySignalPreset = useCallback(
    (preset: SignalLockPresetName) => {
      handleSelectEffect('signal', 'playground');
      setPendingSignalPreset(preset);
    },
    [handleSelectEffect]
  );

  const handleApplyPrismPreset = useCallback(
    (preset: OpticalPrismPresetName) => {
      handleSelectEffect('prism', 'playground');
      setPendingPrismPreset(preset);
    },
    [handleSelectEffect]
  );

  const handleApplySpectralPreset = useCallback(
    (preset: SpectralWavePresetName) => {
      handleSelectEffect('spectral', 'playground');
      setPendingSpectralPreset(preset);
    },
    [handleSelectEffect]
  );

  const consumeDotWavePreset = useCallback(() => setPendingDotWavePreset(null), []);
  const consumeMercuryPreset = useCallback(() => setPendingMercuryPreset(null), []);
  const consumeEmberPreset = useCallback(() => setPendingEmberPreset(null), []);
  const consumeDitherPreset = useCallback(() => setPendingDitherPreset(null), []);
  const consumeSignalPreset = useCallback(() => setPendingSignalPreset(null), []);
  const consumePrismPreset = useCallback(() => setPendingPrismPreset(null), []);
  const consumeSpectralPreset = useCallback(() => setPendingSpectralPreset(null), []);

  return (
    <TooltipProvider delayDuration={220}>
      <div className="min-h-screen bg-background text-foreground">
        <SiteHeader
          page={page}
          mobileNavOpen={mobileNavOpen}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
          onNavigateHome={handleNavigateHome}
          onNavigateEffects={() => handleSelectEffect(activeEffect, 'overview')}
        />

        {page === 'home' ? (
          <>
            <main>
              <HomeView
                pm={pm}
                onPmChange={setPm}
                onSelectEffect={handleSelectEffect}
              />
            </main>
            {mobileNavOpen ? (
              <SiteSidebar
                activeEffect={activeEffect}
                activeSection={activeSection}
                onNavigateHome={handleNavigateHome}
                onSelectEffect={handleSelectEffect}
                onOpenSearch={() => setSearchOpen(true)}
                mobileOpen={mobileNavOpen}
                onCloseMobile={() => setMobileNavOpen(false)}
              />
            ) : null}
          </>
        ) : (
          <div className="mx-auto flex min-h-[calc(100dvh-3.5rem)] w-full max-w-[1280px] px-5 sm:px-8">
            <SiteSidebar
              activeEffect={activeEffect}
              activeSection={activeSection}
              onNavigateHome={handleNavigateHome}
              onSelectEffect={handleSelectEffect}
              onOpenSearch={() => setSearchOpen(true)}
              mobileOpen={mobileNavOpen}
              onCloseMobile={() => setMobileNavOpen(false)}
            />

            <main id="top" className="min-w-0 flex-1 pt-7 pb-20 lg:pl-10 lg:pt-8">
              {activeEffect === 'dotwave' ? (
                <DotWaveView
                  pm={pm}
                  onPmChange={setPm}
                  stageTab={stageTab}
                  onStageTabChange={setStageTab}
                  searchOpen={searchOpen}
                  pendingPreset={pendingDotWavePreset}
                  onConsumePendingPreset={consumeDotWavePreset}
                />
              ) : activeEffect === 'mercury' ? (
                <LiquidMercuryView
                  pm={pm}
                  onPmChange={setPm}
                  stageTab={stageTab}
                  onStageTabChange={setStageTab}
                  searchOpen={searchOpen}
                  pendingPreset={pendingMercuryPreset}
                  onConsumePendingPreset={consumeMercuryPreset}
                />
              ) : activeEffect === 'prism' ? (
                <OpticalPrismView
                  pm={pm}
                  onPmChange={setPm}
                  stageTab={stageTab}
                  onStageTabChange={setStageTab}
                  searchOpen={searchOpen}
                  pendingPreset={pendingPrismPreset}
                  onConsumePendingPreset={consumePrismPreset}
                />
              ) : activeEffect === 'spectral' ? (
                <SpectralWaveView
                  pm={pm}
                  onPmChange={setPm}
                  stageTab={stageTab}
                  onStageTabChange={setStageTab}
                  searchOpen={searchOpen}
                  pendingPreset={pendingSpectralPreset}
                  onConsumePendingPreset={consumeSpectralPreset}
                />
              ) : activeEffect === 'ember' ? (
                <EmberBurnView
                  pm={pm}
                  onPmChange={setPm}
                  stageTab={stageTab}
                  onStageTabChange={setStageTab}
                  searchOpen={searchOpen}
                  pendingPreset={pendingEmberPreset}
                  onConsumePendingPreset={consumeEmberPreset}
                />
              ) : activeEffect === 'dither' ? (
                <BayerDitherView
                  pm={pm}
                  onPmChange={setPm}
                  stageTab={stageTab}
                  onStageTabChange={setStageTab}
                  searchOpen={searchOpen}
                  pendingPreset={pendingDitherPreset}
                  onConsumePendingPreset={consumeDitherPreset}
                />
              ) : (
                <SignalLockView
                  pm={pm}
                  onPmChange={setPm}
                  stageTab={stageTab}
                  onStageTabChange={setStageTab}
                  searchOpen={searchOpen}
                  pendingPreset={pendingSignalPreset}
                  onConsumePendingPreset={consumeSignalPreset}
                />
              )}
            </main>
          </div>
        )}

        <CommandSearch
          open={searchOpen}
          onOpenChange={setSearchOpen}
          activeEffect={activeEffect}
          onNavigateHome={handleNavigateHome}
          onSelectEffect={handleSelectEffect}
          onOpenCodeTab={() => setStageTab('code')}
          onApplyDotWavePreset={handleApplyDotWavePreset}
          onApplyMercuryPreset={handleApplyMercuryPreset}
          onApplyEmberPreset={handleApplyEmberPreset}
          onApplyDitherPreset={handleApplyDitherPreset}
          onApplySignalPreset={handleApplySignalPreset}
          onApplyPrismPreset={handleApplyPrismPreset}
          onApplySpectralPreset={handleApplySpectralPreset}
          pm={pm}
        />
      </div>
    </TooltipProvider>
  );
}
