/** Ephemeral references to sources the host has actually supplied to the Assistant.
 * A storage key is never an address in the report browser protocol. A URI is only the sidebar's claim about its
 * remembered excerpt once its reference is gone, checked by `SavedReports.browserSource` (ADR 2026-12-15 D5a).
 */
import { randomUUID } from 'node:crypto';
import { MessageType, type ExtensionToWebviewMessage } from '@messages';

export class SavedReportSources {
  private readonly sources = new Map<string, string>();

  private remember(uri: string): string {
    const reference = randomUUID();
    this.sources.set(reference, uri);
    // Keep recent choices across sidebar remounts without retaining an unbounded selection history.
    if (this.sources.size > 256) { this.sources.delete(this.sources.keys().next().value!); }
    return reference;
  }

  resolve(reference: unknown): string | undefined {
    return typeof reference === 'string' ? this.sources.get(reference) : undefined;
  }

  clear(): void { this.sources.clear(); }

  forSidebar(message: ExtensionToWebviewMessage): ExtensionToWebviewMessage {
    switch (message.type) {
      case MessageType.SELECTION_UPDATED:
        if (message.payload.target !== 'dictionary' && message.payload.sourceUri) {
          return { ...message, payload: { ...message.payload, reportSourceRef: this.remember(message.payload.sourceUri) } };
        }
        break;
      case MessageType.SELECTION_DATA: {
        const { target, sourceUri } = message.payload;
        if (sourceUri && (target === 'assistant_excerpt' || target === 'assistant_excerpt_verify')) {
          return { ...message, payload: { ...message.payload, reportSourceRef: this.remember(sourceUri) } };
        }
        break;
      }
      case MessageType.ASSISTANT_EXCERPT_FILE_REPLY:
        if (message.payload.kind === 'file') {
          const { source } = message.payload;
          return { ...message, payload: { ...message.payload, source: { ...source, reportSourceRef: this.remember(source.uri) } } };
        }
        break;
      case MessageType.ASSISTANT_EXCERPT_SOURCE_RESULT: {
        const places = message.payload.places.map(place => ({ ...place, reportSourceRef: this.remember(place.uri) }));
        return { ...message, payload: { ...message.payload, places } };
      }
    }
    return message;
  }
}
