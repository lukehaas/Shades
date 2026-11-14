import type { FilterId, FilterSettings } from './filters';

// Messages sent from the background/popup to the content script
export type ContentMessage =
  | {
      action: 'applyFilter';
      css: string;
      filterId: FilterId;
      settings: FilterSettings;
    }
  | { action: 'removeFilter' };

// Name prefix (followed by the tab id) of the port the popup holds open while
// previewing filter settings. When the port closes, however the popup went
// away, the background re-applies the saved filter to that tab
export const PREVIEW_PORT_PREFIX = 'filter-preview:';
