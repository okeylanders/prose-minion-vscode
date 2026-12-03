import { isSafeConfiguredResourcePath } from './configuredResourcePath';

/** Only relative display text belongs in an Assistant prompt. The URI never supplies the label. */
export function assistantSourceDisplayPath(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim() || /[\u0000-\u001f\u007f-\u009f<>]|[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    return undefined;
  }
  const relativePath = value.trim().replace(/\\/g, '/');
  return isSafeConfiguredResourcePath(relativePath) ? relativePath : undefined;
}
