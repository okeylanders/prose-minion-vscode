/** Presentation owner for opening and reopening Workshop widget authoring surfaces. */

import * as React from 'react';
import { isAnyOverlayOpen } from '@hooks/useOverlayDismiss';
import {
  WorkshopGesturePlaygroundWidgetConfigSnapshot,
  WorkshopCreativeVariationsWidgetConfigSnapshot,
  WorkshopCreativeVariationsRecommendationSeed,
  WorkshopLexicalGravityBuildSeedPayload,
  WorkshopLexicalGravityDraft,
  WorkshopLexicalGravityRecommendationSeed,
  WorkshopLexicalGravityWidgetConfigSnapshot,
  WorkshopPersonaId,
  WorkshopSeedAnswer,
  WorkshopShowVsTellRecommendationSeed,
  WorkshopShowVsTellWidgetConfigSnapshot,
  WorkshopStandingDirectiveSummary,
  WorkshopTurn,
  WorkshopWidgetConfigSnapshot,
  WorkshopWidgetId,
  WorkshopGesturePlaygroundRecommendationSeed
} from '@messages';

/** How the modal was opened; decides seeding and the commit button's label. */
export type WorkshopGesturePlaygroundOpening =
  | { kind: 'new'; seedTargetPhrase?: string }
  | { kind: 'seed'; seed: WorkshopGesturePlaygroundRecommendationSeed; personaLabel: string }
  | { kind: 'clone'; config: WorkshopGesturePlaygroundWidgetConfigSnapshot };

/**
 * `build`: another tab handed over a Build lens subject (the Lightbox's
 * "Build as a lens", ADR 2026-10-19 D11). It prefills Build lens and builds
 * nothing on its own.
 */
export type WorkshopLexicalGravityOpening =
  | { kind: 'new'; seed?: WorkshopLexicalGravityDraft }
  | { kind: 'seed'; seed: WorkshopLexicalGravityRecommendationSeed; personaLabel: string }
  | { kind: 'edit'; config: WorkshopLexicalGravityWidgetConfigSnapshot }
  | { kind: 'build'; seed: WorkshopLexicalGravityBuildSeedPayload };

export type WorkshopCreativeVariationsOpening =
  | { kind: 'new' }
  | {
      kind: 'seed';
      seed: WorkshopCreativeVariationsRecommendationSeed;
      personaId: WorkshopPersonaId;
      personaLabel: string;
    }
  | { kind: 'clone'; config: WorkshopCreativeVariationsWidgetConfigSnapshot };

/**
 * A chip reopens its exact committed draft; a persona recommendation prefills
 * the inputs only and never generates.
 */
export type WorkshopShowVsTellOpening =
  | { kind: 'new' }
  | {
      kind: 'seed';
      seed: WorkshopShowVsTellRecommendationSeed;
      personaId: WorkshopPersonaId;
      personaLabel: string;
    }
  | { kind: 'clone'; config: WorkshopShowVsTellWidgetConfigSnapshot };

export interface WorkshopWidgetOpeningHost {
  widgetConfigData: WorkshopWidgetConfigSnapshot | null;
  widgetConfigResponseId: string | null;
  widgetConfigError: string | null;
  /** A released config the host asked to reopen after rewinding its widget message. */
  restoredWidgetConfigId: string | null;
  requestWidgetConfig: (configId: string) => void;
  clearWidgetConfigData: () => void;
  consumeRestoredWidgetConfig: () => void;
}

/**
 * A Build lens subject whose claim the host granted (PR #150 F-03), until
 * this controller opens or refuses it, and answers.
 */
export interface WorkshopLexicalGravityBuildSeedHost {
  lexicalGravityBuildSeed: WorkshopLexicalGravityBuildSeedPayload | null;
  answerLexicalGravityBuildSeed: (answer: WorkshopSeedAnswer) => void;
}

export interface UseWorkshopWidgetOpeningOptions {
  branch?: { editId: string; config: WorkshopWidgetConfigSnapshot; applied: (id: string) => void };
  host: WorkshopWidgetOpeningHost;
  /** Absent where nothing can hand a subject over. */
  lexicalGravityBuild?: WorkshopLexicalGravityBuildSeedHost;
  standingDirectives: WorkshopStandingDirectiveSummary[];
  onError: (message: string) => void;
  onCloseGesturePlayground: () => void;
  onCloseLexicalGravity: () => void;
  onCloseCreativeVariations: () => void;
  onCloseShowVsTell: () => void;
}

export interface WorkshopWidgetOpeningState {
  gesturePlaygroundOpening: WorkshopGesturePlaygroundOpening | null;
  lexicalGravityOpening: WorkshopLexicalGravityOpening | null;
  creativeVariationsOpening: WorkshopCreativeVariationsOpening | null;
  showVsTellOpening: WorkshopShowVsTellOpening | null;
  pendingWidgetConfigId: string | null;
}

export interface WorkshopWidgetOpeningActions {
  openWidgetConfig: (widgetConfigId: string) => void;
  launchWidget: (widgetId: WorkshopWidgetId) => void;
  openWidgetRecommendation: (
    recommendation: NonNullable<WorkshopTurn['widgetRecommendation']>,
    personaLabel?: string,
    personaId?: WorkshopPersonaId
  ) => void;
  closeGesturePlayground: () => void;
  closeLexicalGravity: () => void;
  closeCreativeVariations: () => void;
  closeShowVsTell: () => void;
}

export interface WorkshopWidgetOpeningPersistence {
  // Host/session storage owns every durable value in this domain.
}

export type UseWorkshopWidgetOpeningReturn = WorkshopWidgetOpeningState &
  WorkshopWidgetOpeningActions & {
    persistedState: WorkshopWidgetOpeningPersistence;
  };

export function useWorkshopWidgetOpening({
  host, branch,
  lexicalGravityBuild,
  standingDirectives,
  onError,
  onCloseGesturePlayground,
  onCloseLexicalGravity,
  onCloseCreativeVariations,
  onCloseShowVsTell
}: UseWorkshopWidgetOpeningOptions): UseWorkshopWidgetOpeningReturn {
  const [gesturePlaygroundOpening, setGesturePlaygroundOpening] =
    React.useState<WorkshopGesturePlaygroundOpening | null>(null);
  const [lexicalGravityOpening, setLexicalGravityOpening] =
    React.useState<WorkshopLexicalGravityOpening | null>(null);
  const [creativeVariationsOpening, setCreativeVariationsOpening] =
    React.useState<WorkshopCreativeVariationsOpening | null>(null);
  const [showVsTellOpening, setShowVsTellOpening] =
    React.useState<WorkshopShowVsTellOpening | null>(null);
  const [pendingWidgetConfigId, setPendingWidgetConfigId] = React.useState<string | null>(null);

  // The config travelled with the granted edit. Acknowledge only after its own sheet has mounted.
  const [branchId, setBranchId] = React.useState<string>();
  const [retry, retryBranch] = React.useReducer((value: number) => value + 1, 0);
  React.useEffect(() => {
    if (!branch) { return; }
    const { config, editId } = branch;
    const openings = [gesturePlaygroundOpening, creativeVariationsOpening, showVsTellOpening];
    if (branchId === editId) {
      if (openings.some(sheet => sheet?.kind === 'clone' && sheet.config.id === config.id)) { branch.applied(editId); }
      return;
    }
    // Hold this grant while the writer uses another sheet. A lost refusal would strand the host.
    if (pendingWidgetConfigId || lexicalGravityOpening || openings.some(Boolean)) { return; }
    if (isAnyOverlayOpen()) {
      // Overlays owned below the app can close without re-rendering this controller.
      const timer = setTimeout(retryBranch, 300);
      return () => clearTimeout(timer);
    }
    if (config.widgetId === 'gesture-playground') { setGesturePlaygroundOpening({ kind: 'clone', config }); }
    else if (config.widgetId === 'creative-variations') { setCreativeVariationsOpening({ kind: 'clone', config }); }
    else if (config.widgetId === 'show-vs-tell') { setShowVsTellOpening({ kind: 'clone', config }); }
    else { return; }
    setBranchId(editId);
  }, [branch, branchId, retry, gesturePlaygroundOpening, creativeVariationsOpening, showVsTellOpening,
    lexicalGravityOpening, pendingWidgetConfigId]);

  const openWidgetConfig = React.useCallback((widgetConfigId: string) => {
    setPendingWidgetConfigId(widgetConfigId);
    host.requestWidgetConfig(widgetConfigId);
  }, [host.requestWidgetConfig]);

  // A rewound widget message is an edit of that widget (ADR 2026-09-30,
  // Sprint 03 kickoff decision 3): its released config reopens exactly as the
  // thread chip would have reopened it.
  const requestRestoredWidgetConfig = React.useCallback(() => {
    const configId = host.restoredWidgetConfigId;
    if (!configId) {
      return;
    }
    host.consumeRestoredWidgetConfig();
    openWidgetConfig(configId);
  }, [host.consumeRestoredWidgetConfig, host.restoredWidgetConfigId, openWidgetConfig]);

  React.useEffect(() => {
    requestRestoredWidgetConfig();
  }, [requestRestoredWidgetConfig]);

  // A Build lens subject handed over from another tab reaches this controller
  // only once the host granted its claim, so a seed that timed out or was
  // replaced never gets here (PR #150 F-03). It opens the sheet once, unless
  // a sheet, editor or browser is already open: the seed never covers or
  // replaces the writer's work there (PR #150 F-02). Every Workshop overlay
  // registers with the overlay stack, so none is missed. Either way the host
  // hears the answer, so the Lightbox never claims an opening that did not
  // happen.
  const buildSeed = lexicalGravityBuild?.lexicalGravityBuildSeed ?? null;
  const answerBuildSeed = lexicalGravityBuild?.answerLexicalGravityBuildSeed;
  const openLexicalGravityBuildSeed = React.useCallback(() => {
    if (!buildSeed || !answerBuildSeed) {
      return;
    }
    if (
      isAnyOverlayOpen()
      || pendingWidgetConfigId
      || gesturePlaygroundOpening
      || lexicalGravityOpening
      || creativeVariationsOpening
      || showVsTellOpening
    ) {
      answerBuildSeed({ deliveryId: buildSeed.seedId, opened: false, reason: 'busy' });
      onError('A field from the Lightbox did not open over your open sheet. Close it, then build the field from the Lightbox again.');
      return;
    }
    answerBuildSeed({ deliveryId: buildSeed.seedId, opened: true });
    setLexicalGravityOpening({ kind: 'build', seed: buildSeed });
  }, [
    answerBuildSeed,
    buildSeed,
    creativeVariationsOpening,
    gesturePlaygroundOpening,
    lexicalGravityOpening,
    onError,
    pendingWidgetConfigId,
    showVsTellOpening
  ]);

  React.useEffect(() => {
    openLexicalGravityBuildSeed();
  }, [openLexicalGravityBuildSeed]);

  const launchWidget = React.useCallback((widgetId: WorkshopWidgetId) => {
    if (widgetId === 'gesture-playground') {
      setGesturePlaygroundOpening({ kind: 'new' });
      return;
    }
    if (widgetId === 'creative-variations') {
      setCreativeVariationsOpening({ kind: 'new' });
      return;
    }
    if (widgetId === 'show-vs-tell') {
      setShowVsTellOpening({ kind: 'new' });
      return;
    }
    if (widgetId === 'lexical-gravity') {
      const active = standingDirectives.find(
        (directive) => directive.family === 'lexical-gravity'
      );
      if (active) {
        openWidgetConfig(active.widgetConfigId);
      } else {
        setLexicalGravityOpening({ kind: 'new' });
      }
    }
  }, [openWidgetConfig, standingDirectives]);

  const openWidgetRecommendation = React.useCallback(
    (
      recommendation: NonNullable<WorkshopTurn['widgetRecommendation']>,
      personaLabel?: string,
      personaId?: WorkshopPersonaId
    ) => {
      const receivedWidgetId = recommendation.widgetId;
      switch (recommendation.widgetId) {
        case 'gesture-playground':
          setGesturePlaygroundOpening({
            kind: 'seed',
            seed: recommendation.seed ?? {},
            personaLabel: personaLabel ?? 'the persona'
          });
          return;
        case 'lexical-gravity':
          setLexicalGravityOpening({
            kind: 'seed',
            seed: recommendation.seed ?? {},
            personaLabel: personaLabel ?? 'the persona'
          });
          return;
        case 'creative-variations':
          if (pendingWidgetConfigId) {
            onError('Wait for the requested widget configuration before opening a prefill.');
            return;
          }
          if (creativeVariationsOpening) {
            onError('Close the current Creative Variations sheet before opening a prefill.');
            return;
          }
          if (!personaId) {
            onError('That Creative Variations prefill has no persona identity and cannot open.');
            return;
          }
          setCreativeVariationsOpening({
            kind: 'seed',
            seed: recommendation.seed ?? {},
            personaId,
            personaLabel: personaLabel ?? 'the persona'
          });
          return;
        case 'show-vs-tell':
          if (pendingWidgetConfigId) {
            onError('Wait for the requested widget configuration before opening a prefill.');
            return;
          }
          if (showVsTellOpening) {
            onError('Close the current Show vs. Tell sheet before opening a prefill.');
            return;
          }
          if (!personaId) {
            onError('That Show vs. Tell prefill has no persona identity and cannot open.');
            return;
          }
          setShowVsTellOpening({
            kind: 'seed',
            seed: recommendation.seed,
            personaId,
            personaLabel: personaLabel ?? 'the persona'
          });
          return;
        default: {
          const exhaustive: never = recommendation;
          console.warn(
            `[Workshop] ${receivedWidgetId} recommendation can't be opened in this version.`
          );
          onError(`${receivedWidgetId} recommendation can't be opened in this version.`);
          return exhaustive;
        }
      }
    },
    [creativeVariationsOpening, onError, pendingWidgetConfigId, showVsTellOpening]
  );

  const closeGesturePlayground = React.useCallback(() => {
    setGesturePlaygroundOpening(null);
    setPendingWidgetConfigId(null);
    host.clearWidgetConfigData();
    onCloseGesturePlayground();
  }, [host.clearWidgetConfigData, onCloseGesturePlayground]);

  const closeLexicalGravity = React.useCallback(() => {
    setLexicalGravityOpening(null);
    setPendingWidgetConfigId(null);
    host.clearWidgetConfigData();
    onCloseLexicalGravity();
  }, [host.clearWidgetConfigData, onCloseLexicalGravity]);

  const closeCreativeVariations = React.useCallback(() => {
    setCreativeVariationsOpening(null);
    setPendingWidgetConfigId(null);
    host.clearWidgetConfigData();
    onCloseCreativeVariations();
  }, [host.clearWidgetConfigData, onCloseCreativeVariations]);

  const closeShowVsTell = React.useCallback(() => {
    setShowVsTellOpening(null);
    setPendingWidgetConfigId(null);
    host.clearWidgetConfigData();
    onCloseShowVsTell();
  }, [host.clearWidgetConfigData, onCloseShowVsTell]);

  React.useEffect(() => {
    if (!pendingWidgetConfigId || host.widgetConfigResponseId !== pendingWidgetConfigId) {
      return;
    }

    const config = host.widgetConfigData;
    if (config?.id === pendingWidgetConfigId) {
      // The wire may be ahead of this webview's discriminated union.
      const receivedWidgetId = String(config.widgetId);
      if (config.widgetId === 'gesture-playground') {
        setGesturePlaygroundOpening({ kind: 'clone', config });
      } else if (config.widgetId === 'creative-variations') {
        if (creativeVariationsOpening) {
          onError(
            'Close the current widget sheet before reopening a committed configuration.'
          );
        } else {
          setCreativeVariationsOpening({ kind: 'clone', config });
        }
      } else if (config.widgetId === 'show-vs-tell') {
        if (showVsTellOpening) {
          onError(
            'Close the current widget sheet before reopening a committed configuration.'
          );
        } else {
          setShowVsTellOpening({ kind: 'clone', config });
        }
      } else if (config.widgetId === 'lexical-gravity') {
        const active = standingDirectives.some(
          (directive) => directive.widgetConfigId === config.id
        );
        setLexicalGravityOpening(
          active ? { kind: 'edit', config } : { kind: 'new', seed: config.draft }
        );
      } else {
        const message = `${receivedWidgetId} can't be opened in this version.`;
        console.warn(`[Workshop] ${message}`);
        onError(message);
      }
      setPendingWidgetConfigId(null);
      host.clearWidgetConfigData();
      return;
    }

    if (host.widgetConfigError) {
      onError(host.widgetConfigError);
      setPendingWidgetConfigId(null);
      host.clearWidgetConfigData();
    }
  }, [
    host.clearWidgetConfigData,
    host.widgetConfigData,
    host.widgetConfigError,
    host.widgetConfigResponseId,
    creativeVariationsOpening,
    showVsTellOpening,
    onError,
    pendingWidgetConfigId,
    standingDirectives
  ]);

  return {
    gesturePlaygroundOpening,
    lexicalGravityOpening,
    creativeVariationsOpening,
    showVsTellOpening,
    pendingWidgetConfigId,
    openWidgetConfig,
    launchWidget,
    openWidgetRecommendation,
    closeGesturePlayground,
    closeLexicalGravity,
    closeCreativeVariations,
    closeShowVsTell,
    persistedState: {}
  };
}
