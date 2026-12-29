/** Which view in this window is sounding (ADR 2026-12-29 D7). Pressing Play in one pauses the rest. */
export class ReadAloudPlayback {
  private readonly views = new Set<() => void>();

  /** `pause` is told whenever another view starts. The result says this one did. */
  join(pause: () => void): { playing(): void; dispose(): void } {
    // A view may pass a function another also passes, so each joins with its own.
    const view = () => pause();
    this.views.add(view);
    return {
      playing: () => { if (this.views.has(view)) { for (const other of this.views) { if (other !== view) { other(); } } } },
      dispose: () => { this.views.delete(view); }
    };
  }
}
