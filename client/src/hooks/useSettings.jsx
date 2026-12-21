import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

const DEFAULT_SETTINGS = {
  preferredSpeechRate: 1.0,
  preferredVoiceName: '',
  dailyQuestionCount: 20,
  targetQuestionsPerWord: 5,
  soundEnabled: true,
};

const SettingsContext = createContext({
  settings: DEFAULT_SETTINGS,
  loading: true,
  refreshSettings: async () => {},
  saveSettings: async () => {},
});

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await api.getSettings();
      setSettings({ ...DEFAULT_SETTINGS, ...(res.data || {}) });
    } catch {
      // Keep defaults silently if API not yet reachable
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  const saveSettings = useCallback(async (patch) => {
    const res = await api.updateSettings(patch);
    const updated = { ...DEFAULT_SETTINGS, ...(res.data || {}) };
    setSettings(updated);
    return updated;
  }, []);

  return (
    <SettingsContext.Provider value={{ settings, loading, refreshSettings, saveSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
