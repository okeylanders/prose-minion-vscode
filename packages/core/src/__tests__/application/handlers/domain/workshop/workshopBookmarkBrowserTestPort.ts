/**
 * The Bookmarks screen's recall port for room-handler harnesses that never
 * open the screen: every read refuses, so a test that reaches one fails loudly.
 * The same for the helper's memory drafts (Helper Agent Slice 2), and for the
 * editor's selection snapshots (Selected Text): nothing is selected.
 */

import type { WorkshopBookmarkBrowserPort } from '@handlers/domain/workshop/WorkshopBookmarkBrowserHandler';
import type { WorkshopHelperPorts } from '@handlers/domain/workshop/WorkshopRouteContracts';
import type { WorkshopSelectedTextSnapshotsPort } from '@handlers/domain/workshop/WorkshopSelectedTextHandler';

export function unusedBookmarkBrowser(): WorkshopBookmarkBrowserPort {
  const unused = (name: string) => jest.fn(() => {
    throw new Error(`the Bookmarks screen's ${name} was not expected in this test`);
  });
  return {
    bookmarkPage: unused('bookmarkPage'),
    liveRoomBookmarks: unused('liveRoomBookmarks'),
    savedTurn: unused('savedTurn')
  } as unknown as WorkshopBookmarkBrowserPort;
}

/** The helper for harnesses that never ask it: drafting and Try again's correction are off, and the helper refuses if reached. */
export function unusedMemoryDrafts(): WorkshopHelperPorts {
  return {
    helper: {
      run: jest.fn(() => {
        throw new Error('the helper was not expected in this test');
      }) as WorkshopHelperPorts['helper']['run']
    },
    settings: {
      get: jest.fn((_section: string, key: string) => (key === 'workshop.toolCallRepair' ? 'off' : false)) as WorkshopHelperPorts['settings']['get'],
      levelOf: jest.fn(() => 'default' as const)
    }
  };
}

/** Selected Text's snapshots for harnesses that never select anything: no editor, no snapshot, a watch that never fires. */
export function unusedSelectedText(): WorkshopSelectedTextSnapshotsPort {
  return {
    capture: () => undefined,
    find: () => undefined,
    watch: () => ({ dispose: () => undefined })
  };
}
