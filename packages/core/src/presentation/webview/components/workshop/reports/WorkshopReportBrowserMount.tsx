/**
 * The Reports tab as WorkshopApp mounts it (#86 phase 1; ADR 2026-12-15
 * addendum): the transport hook's state handed to the presentational list
 * and the report sheet. Open shows a report over the list; "Show the current
 * one" opens the walk's current version in its place.
 */

import * as React from 'react';
import type { UseWorkshopReportBrowserReturn } from '@hooks/domain/workshop/useWorkshopReportBrowser';
import { WorkshopReportBrowserModal } from './WorkshopReportBrowserModal';
import { WorkshopReportSheet } from './WorkshopReportSheet';

interface WorkshopReportBrowserMountProps {
  browser: UseWorkshopReportBrowserReturn;
  tabs?: React.ReactNode;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopReportBrowserMount: React.FC<WorkshopReportBrowserMountProps> = ({ browser, tabs }) => (
  <>
    <WorkshopReportBrowserModal browser={browser} tabs={tabs} />
    {browser.browserOpen && (
      <WorkshopReportSheet
        sheet={browser.sheet}
        onClose={browser.closeSheet}
        onCopy={browser.copyReport}
        onOpenFile={browser.openFile}
        onDelete={browser.deleteReport}
        onShowCurrent={browser.openReport}
      />
    )}
  </>
);
