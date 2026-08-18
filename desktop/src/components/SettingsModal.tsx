import React, { useState, useEffect } from 'react';
import { AppSettings, LLMProviderInfo } from '../types';
import { api, getBaseUrl, setBaseUrl } from '../services/api';
import { Settings, X, Server, Cpu, Key, Sliders, MessageSquare, Check } from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSaveSettings: (newSettings: AppSettings) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSaveSettings,
}) => {
  const [localSettings, setLocalSettings] = useState<AppSettings>(settings);
  const [providers, setProviders] = useState<LLMProviderInfo[]>([]);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (isOpen) {
      api.getProviders()
        .then((res) => {
          setProviders(res.providers);
        })
        .catch((err) => {
          console.warn('Failed to load dynamic providers:', err);
        });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setBaseUrl(localSettings.serverUrl);
    onSaveSettings(localSettings);
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 600);
  };

  const selectedProvider = providers.find((p) => p.id === localSettings.provider);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-3 sm:p-4 animate-in fade-in duration-150">
      <div className="w-[94%] sm:w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
          <div className="flex items-center gap-2 text-slate-100 font-semibold text-base">
            <Settings className="w-5 h-5 text-indigo-400" />
            <span>Application Settings</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Settings Body */}
        <form onSubmit={handleSave} className="p-6 space-y-5 overflow-y-auto">
          {/* Server URL */}
          <div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
              <Server className="w-4 h-4 text-indigo-400" />
              <span>FastAPI Backend Server URL</span>
            </label>
            <input
              type="url"
              value={localSettings.serverUrl}
              onChange={(e) => setLocalSettings({ ...localSettings, serverUrl: e.target.value })}
              placeholder="http://localhost:8000"
              className="w-full bg-slate-950/80 border border-slate-700/70 rounded-xl px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              WebSocket connection will automatically target <code>/ws/chat</code> on this host.
            </p>
          </div>

          {/* LLM Provider */}
          <div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
              <Cpu className="w-4 h-4 text-indigo-400" />
              <span>AI Provider</span>
            </label>
            <select
              value={localSettings.provider}
              onChange={(e) => {
                const provId = e.target.value;
                const prov = providers.find((p) => p.id === provId);
                setLocalSettings({
                  ...localSettings,
                  provider: provId,
                  model: prov && prov.models.length > 0 ? prov.models[0] : localSettings.model,
                });
              }}
              className="w-full bg-slate-950/80 border border-slate-700/70 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            >
              <option value="mock">Mock Simulated AI (Zero Key Setup)</option>
              <option value="openai">OpenAI (GPT-4o, GPT-4o-mini)</option>
              <option value="anthropic">Anthropic Claude (Claude 3.5 Sonnet)</option>
              <option value="gemini">Google Gemini (Gemini 1.5 Flash)</option>
              <option value="ollama">Local Ollama (Local LLM)</option>
            </select>
          </div>

          {/* Model Name */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
              Model Identifier
            </label>
            {selectedProvider && selectedProvider.models.length > 0 ? (
              <select
                value={localSettings.model}
                onChange={(e) => setLocalSettings({ ...localSettings, model: e.target.value })}
                className="w-full bg-slate-950/80 border border-slate-700/70 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              >
                {selectedProvider.models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={localSettings.model}
                onChange={(e) => setLocalSettings({ ...localSettings, model: e.target.value })}
                placeholder="e.g. gpt-4o-mini"
                className="w-full bg-slate-950/80 border border-slate-700/70 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              />
            )}
          </div>

          {/* API Key Override (if not Mock/Ollama) */}
          {localSettings.provider !== 'mock' && localSettings.provider !== 'ollama' && (
            <div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                <Key className="w-4 h-4 text-indigo-400" />
                <span>API Key Override (Optional)</span>
              </label>
              <input
                type="password"
                value={localSettings.apiKey}
                onChange={(e) => setLocalSettings({ ...localSettings, apiKey: e.target.value })}
                placeholder="sk-..."
                className="w-full bg-slate-950/80 border border-slate-700/70 rounded-xl px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 font-mono text-xs"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                If omitted, the backend server's configured environment key will be used.
              </p>
            </div>
          )}

          {/* Temperature Slider */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                <Sliders className="w-4 h-4 text-indigo-400" />
                <span>Temperature</span>
              </label>
              <span className="text-xs font-mono text-indigo-400 font-medium">
                {localSettings.temperature}
              </span>
            </div>
            <input
              type="range"
              min="0.0"
              max="1.0"
              step="0.05"
              value={localSettings.temperature}
              onChange={(e) =>
                setLocalSettings({ ...localSettings, temperature: parseFloat(e.target.value) })
              }
              className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
            />
          </div>

          {/* System Prompt */}
          <div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
              <MessageSquare className="w-4 h-4 text-indigo-400" />
              <span>System Prompt Instructions</span>
            </label>
            <textarea
              rows={3}
              value={localSettings.systemPrompt}
              onChange={(e) => setLocalSettings({ ...localSettings, systemPrompt: e.target.value })}
              placeholder="You are a helpful, expert AI software engineering assistant..."
              className="w-full bg-slate-950/80 border border-slate-700/70 rounded-xl p-3 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 resize-none font-mono"
            />
          </div>

          {/* Footer Buttons */}
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all"
            >
              {savedSuccess ? (
                <>
                  <Check className="w-4 h-4 text-white" />
                  <span>Saved!</span>
                </>
              ) : (
                <span>Save Changes</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
