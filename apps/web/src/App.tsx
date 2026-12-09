import type {
  BayerDitherPresetName,
  DotWavePresetName,
  EmberBurnPresetName,
  LiquidMercuryPresetName,
  SignalLockPresetName,
  OpticalPrismPresetName,
  SpectralWavePresetName,
} from '@dentryrocks/lab/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { EffectId } from '@/cardStates';
import type { PackageManager } from '@/codeGen';
import { CommandSearch } from '@/components/CommandSearch';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteSidebar } from '@/components/SiteSidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { BayerDitherView } from '@/views/BayerDitherView';
import { DotWaveView } from '@/views/DotWaveView';
import { EmberBurnView } from '@/views/EmberBurnView';
import { LiquidMercuryView } from '@/views/LiquidMercuryView';
import { SignalLockView } from '@/views/SignalLockView';
import { OpticalPrismView } from '@/views/OpticalPrismView';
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

function readInitialEffect(): EffectId {
  if (typeof window === 'undefined') return 'dotwave';
  const params = new URLSearchParams(window.location.search);
  const effect = params.get('effect');
  if (effect === 'mercury' || effect === 'liquid-mercury') {
    return 'mercury';
  }
  if (effect === 'ember' || effect === 'ember-burn') {
    return 'ember';
  }
  if (effect === 'dither' || effect === 'bayer-dither') {
    return 'dither';
  }
  if (effect === 'signal' || effect === 'signal-lock') {
    return 'signal';
  }
  if (effect === 'prism' || effect === 'optical-prism') {
    return 'prism';
  }
  if (effect === 'spectral' || effect === 'spectral-wave') {
    return 'spectral';
  }
  return 'dotwave';
}

export function App() {
  const [activeEffect, setActiveEffect] = useState<EffectId>(readInitialEffect);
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

  // Sync browser back/forward with ?effect= param
  useEffect(() => {
    const onPopState = () => {
      setActiveEffect(readInitialEffect());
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

  const handleSelectEffect = useCallback(
    (effectId: EffectId, sectionId = 'overview') => {
      const switching = effectId !== activeEffect;
      if (switching) {
        lockScrollSpy();
        setActiveSection(sectionId);
        setActiveEffect(effectId);
        setStageTab('preview');
        try {
          const url = new URL(window.location.href);
          if (effectId === 'dotwave') {
            url.searchParams.delete('effect');
          } else {
            url.searchParams.set('effect', effectId);
          }
          window.history.pushState({}, '', url.toString());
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
    [activeEffect, lockScrollSpy, releaseScrollLock, scrollToSection]
  );

  // Deterministic scroll-spy picking the last section whose top passed threshold
  useEffect(() => {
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

    const onScrollEnd = () => {
      if (scrollLockRef.current.locked) {
        releaseScrollLock();
      }
    };

    const onUserScrollIntent = () => {
      if (scrollLockRef.current.locked) {
        releaseScrollLock();
      }
    };

    computeActive();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('scrollend', onScrollEnd, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    window.addEventListener('wheel', onUserScrollIntent, { passive: true });
    window.addEventListener('touchmove', onUserScrollIntent, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('scrollend', onScrollEnd);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('wheel', onUserScrollIntent);
      window.removeEventListener('touchmove', onUserScrollIntent);
    };
  }, [activeEffect, releaseScrollLock]);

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
      if (activeEffect !== 'dotwave') {
        handleSelectEffect('dotwave', 'playground');
      }
      setPendingDotWavePreset(preset);
    },
    [activeEffect, handleSelectEffect]
  );

  const handleApplyMercuryPreset = useCallback(
    (preset: LiquidMercuryPresetName) => {
      if (activeEffect !== 'mercury') {
        handleSelectEffect('mercury', 'playground');
      }
      setPendingMercuryPreset(preset);
    },
    [activeEffect, handleSelectEffect]
  );

  const handleApplyEmberPreset = useCallback(
    (preset: EmberBurnPresetName) => {
      if (activeEffect !== 'ember') {
        handleSelectEffect('ember', 'playground');
      }
      setPendingEmberPreset(preset);
    },
    [activeEffect, handleSelectEffect]
  );

  const handleApplyDitherPreset = useCallback(
    (preset: BayerDitherPresetName) => {
      if (activeEffect !== 'dither') {
        handleSelectEffect('dither', 'playground');
      }
      setPendingDitherPreset(preset);
    },
    [activeEffect, handleSelectEffect]
  );

  const handleApplySignalPreset = useCallback(
    (preset: SignalLockPresetName) => {
      if (activeEffect !== 'signal') {
        handleSelectEffect('signal', 'playground');
      }
      setPendingSignalPreset(preset);
    },
    [activeEffect, handleSelectEffect]
  );

  const handleApplyPrismPreset = useCallback(
    (preset: OpticalPrismPresetName) => {
      if (activeEffect !== 'prism') {
        handleSelectEffect('prism', 'playground');
      }
      setPendingPrismPreset(preset);
    },
    [activeEffect, handleSelectEffect]
  );

  const handleApplySpectralPreset = useCallback(
    (preset: SpectralWavePresetName) => {
      if (activeEffect !== 'spectral') {
        handleSelectEffect('spectral', 'playground');
      }
      setPendingSpectralPreset(preset);
    },
    [activeEffect, handleSelectEffect]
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
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
          onNavigateHome={() => handleSelectEffect(activeEffect, 'overview')}
        />

        <div className="flex min-h-[calc(100dvh-3rem)]">
          <SiteSidebar
            activeEffect={activeEffect}
            activeSection={activeSection}
            onSelectEffect={handleSelectEffect}
            onOpenSearch={() => setSearchOpen(true)}
            mobileOpen={mobileNavOpen}
            onCloseMobile={() => setMobileNavOpen(false)}
          />

          <main className="min-w-0 flex-1 px-4 pt-5 pb-16 sm:px-6 lg:px-8 lg:pt-6">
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

        <CommandSearch
          open={searchOpen}
          onOpenChange={setSearchOpen}
          activeEffect={activeEffect}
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
