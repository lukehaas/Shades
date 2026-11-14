import { useState, useEffect, useCallback } from 'react';
import { browser, type Browser } from 'wxt/browser';
import { useApp } from '../context/AppContext';
import { getFilterById, generateFilterCSS } from '../../utils/filters';
import type {
  FilterId,
  FilterSettings as FilterSettingsType,
} from '../../types/filters';
import { PREVIEW_PORT_PREFIX, type ContentMessage } from '../../types/messages';

interface FilterSettingsProps {
  filterId: FilterId;
  onCancel: () => void;
  onApply: () => void;
}

const FilterSettings = ({
  filterId,
  onCancel,
  onApply,
}: FilterSettingsProps) => {
  const {
    applyFilter,
    defaultFilter,
    filterSettings,
    setAsDefault,
    removeDefault,
    saveFilterSettings,
  } = useApp();
  const filter = getFilterById(filterId);
  const isCurrentDefault = defaultFilter === filterId;

  const [settings, setSettings] = useState<FilterSettingsType>(
    filter?.defaultSettings || { intensity: 50 }
  );
  const [makeDefault, setMakeDefault] = useState(isCurrentDefault);

  // Send preview to content script
  const sendPreview = useCallback(
    async (previewSettings: FilterSettingsType) => {
      try {
        const [tab] = await browser.tabs.query({
          active: true,
          currentWindow: true,
        });
        if (!tab?.id) return;

        const message: ContentMessage = {
          action: 'applyFilter',
          css: generateFilterCSS(filterId, previewSettings),
          filterId,
          settings: previewSettings,
        };
        await browser.tabs.sendMessage(tab.id, message);
      } catch (error) {
        console.error('Error sending preview:', error);
      }
    },
    [filterId]
  );

  useEffect(() => {
    // Load global filter settings, fall back to defaults
    if (filterSettings[filterId]) {
      setSettings(filterSettings[filterId]);
    } else if (filter) {
      setSettings(filter.defaultSettings);
    }
  }, [filterSettings, filterId, filter]);

  // Send preview whenever settings change
  useEffect(() => {
    sendPreview(settings);
  }, [settings, sendPreview]);

  // Hold a port to the background while this screen is open. When it closes,
  // the background re-applies the saved filter, undoing the preview. That
  // covers Cancel and also the popup closing (Escape, clicking elsewhere),
  // which the popup itself gets no chance to handle
  useEffect(() => {
    let port: Browser.runtime.Port | undefined;
    let unmounted = false;

    const connect = (tabId: number) => {
      port = browser.runtime.connect({
        name: `${PREVIEW_PORT_PREFIX}${tabId}`,
      });
      // Chrome stops an idle service worker, which drops the port
      port.onDisconnect.addListener(() => {
        if (!unmounted) connect(tabId);
      });
    };

    browser.tabs
      .query({ active: true, currentWindow: true })
      .then(([tab]) => {
        if (!unmounted && tab?.id) connect(tab.id);
      })
      .catch((error) => console.error('Error opening preview port:', error));

    return () => {
      unmounted = true;
      port?.disconnect();
    };
  }, []);

  if (!filter) {
    return <div>Filter not found</div>;
  }

  const handleReset = () => {
    setSettings(filter.defaultSettings);
  };

  const handleApply = async () => {
    // Save global filter settings
    await saveFilterSettings(filter.id, settings);
    // Apply filter to this site
    await applyFilter(filter.id);

    // Handle default filter setting
    if (makeDefault && !isCurrentDefault) {
      await setAsDefault(filter.id);
    } else if (!makeDefault && isCurrentDefault) {
      await removeDefault();
    }

    onApply();
  };

  const handleSettingChange = (key: string, value: number | boolean) => {
    setSettings((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  return (
    <div className="flex flex-col flex-1">
      <div className="flex-1 flex flex-col justify-around py-6">
        <div className="text-center">
          <img
            src={`/icons/filters/${filter.id}.svg`}
            alt={filter.name}
            className="w-48 h-auto mx-auto mb-4 drop-shadow-[0_10px_8px_rgba(0,0,0,0.3)]"
          />
          <h2 className="text-2xl font-bold text-slate-100">{filter.name}</h2>
        </div>
        <div className="space-y-4">
          {filter.availableSettings.map((setting) => (
            <div key={setting.key} className="space-y-2">
              {setting.type === 'slider' && (
                <>
                  <div className="flex justify-between items-center">
                    <label className="text-sm font-medium text-slate-200">
                      {setting.label}
                    </label>
                    <span className="text-sm text-slate-400">
                      {settings[setting.key]}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={setting.min}
                    max={setting.max}
                    step={setting.step}
                    value={settings[setting.key] as number}
                    onChange={(e) =>
                      handleSettingChange(setting.key, Number(e.target.value))
                    }
                    className="w-full h-2 bg-slate-600 rounded-lg appearance-none cursor-pointer accent-primary-500"
                  />
                </>
              )}

              {setting.type === 'checkbox' && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings[setting.key] as boolean}
                    onChange={(e) =>
                      handleSettingChange(setting.key, e.target.checked)
                    }
                    className="w-4 h-4 text-primary-500 bg-slate-600 border-slate-500 rounded focus:ring-primary-500"
                  />
                  <span className="text-sm font-medium text-slate-200">
                    {setting.label}
                  </span>
                </label>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-slate-600 pt-4 pb-4">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={makeDefault}
            onChange={(e) => setMakeDefault(e.target.checked)}
            className="w-4 h-4 text-primary-500 bg-slate-600 border-slate-500 rounded focus:ring-primary-500"
          />
          <span className="text-sm font-medium text-slate-200">
            Set as default
          </span>
        </label>
      </div>

      <div className="flex gap-3">
        <button
          onClick={onCancel}
          className="flex-1 px-4 py-2 text-slate-200 bg-slate-700 border border-slate-600 rounded-lg hover:bg-slate-600 transition font-medium"
        >
          Cancel
        </button>
        <button
          onClick={handleReset}
          className="flex-1 px-4 py-2 text-slate-200 bg-slate-700 border border-slate-600 rounded-lg hover:bg-slate-600 transition font-medium"
        >
          Reset
        </button>
        <button
          onClick={handleApply}
          className="flex-1 px-4 py-2 text-white bg-primary-600 rounded-lg hover:bg-primary-700 transition font-medium"
        >
          Apply
        </button>
      </div>
    </div>
  );
};

export default FilterSettings;
