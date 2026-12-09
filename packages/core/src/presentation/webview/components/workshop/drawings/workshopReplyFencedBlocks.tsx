/**
 * The fences a settled persona reply draws (ADR 2026-12-09 D1, D7).
 * Module-level and stable: `MarkdownRenderer` memoizes on it. Streaming
 * replies, capability cards and writer messages pass none.
 */

import * as React from 'react';
import type { MarkdownFencedBlocks } from '@components/shared/MarkdownRenderer';
import type { WorkshopDrawingFenceLanguage } from '@shared/constants/workshopDrawings';
import { WorkshopMermaidDrawingBlock, WorkshopSvgDrawingBlock } from './WorkshopDrawing';

const DRAWINGS: Readonly<Record<WorkshopDrawingFenceLanguage, MarkdownFencedBlocks[WorkshopDrawingFenceLanguage]>> = {
  svg: { render: (source) => <WorkshopSvgDrawingBlock source={source} /> },
  mermaid: { render: (source) => <WorkshopMermaidDrawingBlock source={source} /> }
};

export const WORKSHOP_REPLY_FENCED_BLOCKS: MarkdownFencedBlocks = Object.freeze({ ...DRAWINGS });
