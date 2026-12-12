import { useCallback, useState } from 'react';
import type { EngineCapabilities, EngineLoadState } from '../types/media';
import { ffmpegService } from '../services/ffmpegService';

export function useFFmpeg() {
  const [loadState, setLoadState] = useState<EngineLoadState>(
    ffmpegService.isLoaded() ? 'ready' : 'idle',
  );
  const [capabilities, setCapabilities] = useState<EngineCapabilities | null>(
    ffmpegService.getCapabilities(),
  );
  const [engineError, setEngineError] = useState<string | null>(null);

  const ensureEngine = useCallback(async (): Promise<EngineCapabilities> => {
    const existing = ffmpegService.getCapabilities();
    if (existing && ffmpegService.isLoaded()) {
      setCapabilities(existing);
      setLoadState('ready');
      setEngineError(null);
      return existing;
    }

    setLoadState('loading');
    setEngineError(null);

    try {
      const caps = await ffmpegService.ensureLoaded();
      setCapabilities(caps);
      setLoadState('ready');
      return caps;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to initialize WebAssembly engine.';
      setLoadState('error');
      setEngineError(message);
      throw err;
    }
  }, []);

  const syncFromService = useCallback(() => {
    const caps = ffmpegService.getCapabilities();
    if (caps && ffmpegService.isLoaded()) {
      setCapabilities(caps);
      setLoadState('ready');
    }
  }, []);

  return {
    loadState,
    capabilities,
    engineError,
    ensureEngine,
    syncFromService,
  };
}
