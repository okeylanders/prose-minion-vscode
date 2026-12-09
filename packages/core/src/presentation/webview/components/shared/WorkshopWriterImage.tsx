/**
 * The one place a writer's image draws an `<img>` (ADR 2026-12-09 D10), from
 * a `WriterImageSource` only `writerImageSource` builds. Decorative inside a
 * named control (design C27): `alt=""`, the button carries the name.
 */

import * as React from 'react';
import type { WriterImageSource } from './writerImageSource';

export const WorkshopWriterImage: React.FC<{ source: WriterImageSource; className?: string }> = ({ source, className }) => (
  <img
    className={className}
    src={source.uri}
    alt=""
    data-pm-image-kind={source.kind}
    decoding="async"
    referrerPolicy="no-referrer"
    draggable={false}
  />
);
