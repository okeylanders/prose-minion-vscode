/**
 * The one place a reply's content draws an `<img>` (ADR 2026-12-09 D3): its
 * source is a `HostImageSource`, which only `hostImageSource.ts` builds.
 */

import * as React from 'react';
import type { HostImageSource } from './hostImageSource';

interface HostSuppliedImageProps {
  source: HostImageSource;
  alt: string;
  className?: string;
}

export const HostSuppliedImage: React.FC<HostSuppliedImageProps> = ({ source, alt, className }) => (
  <img
    className={className}
    src={source.uri}
    alt={alt}
    data-pm-image-kind={source.kind}
    decoding="async"
    referrerPolicy="no-referrer"
    draggable={false}
  />
);
