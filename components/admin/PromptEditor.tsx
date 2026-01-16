import React, { useState, useEffect } from 'react';
import { PromptTemplate, StoredPrompt } from '../../types';
import { DEFAULT_CORE_PROMPT, DEFAULT_SCENARIO_PROMPTS } from '../../tips';
import { getStoredPrompt, savePromptOverride, resetPromptToDefault, getDefaultPrompt } from '../../utils/prompts';

interface PromptEditorProps {
    onClose: () => void;
    adminId: string;
}

const PromptEditor: React.FC<PromptEditorProps> = ({ onClose, adminId }) => {
    const [selectedId, setSelectedId] = useState<string>(DEFAULT_CORE_PROMPT.id);
    const [mode, setMode] = useState<'append' | 'override'>('append');
    const [text, setText] = useState('');
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [hasOverride, setHasOverride] = useState(false);

    // List of all prompts
    const allPrompts = [DEFAULT_CORE_PROMPT, ...DEFAULT_SCENARIO_PROMPTS];

    // Load data when selection changes
    useEffect(() => {
        loadPromptData(selectedId);
    }, [selectedId]);

    const loadPromptData = async (id: string) => {
        setLoading(true);
        try {
            const stored = await getStoredPrompt(id);
            if (stored) {
                setHasOverride(true);
                setMode(stored.type);
                setText(stored.text);
            } else {
                setHasOverride(false);
                setMode('append'); // Default mode
                setText('');       // Empty for append
            }
        } catch (error) {
            console.error("Error loading prompt:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            await savePromptOverride(selectedId, text, mode, adminId);
            setHasOverride(true); // Now acts as saved
            alert("✅ Uloženo. Změny se projeví u dalšího hovoru.");
        } catch (error) {
            console.error("Error saving:", error);
            alert("Chyba při ukládání.");
        } finally {
            setSaving(false);
        }
    };

    const handleReset = async () => {
        if (!confirm("Opravdu chcete smazat úpravy a vrátit se k továrnímu nastavení?")) return;
        setSaving(true);
        try {
            await resetPromptToDefault(selectedId);
            setHasOverride(false);
            setMode('append');
            setText('');
            alert("✅ Vráceno do původního stavu.");
        } catch (error) {
            alert("Chyba při resetování.");
        } finally {
            setSaving(false);
        }
    };

    const handleModeChange = (newMode: 'append' | 'override') => {
        if (newMode === mode) return;
        
        if (newMode === 'override') {
            // Switching to Override -> Load default text if empty
            if (!hasOverride || mode === 'append') {
                const def = getDefaultPrompt(selectedId);
                setText(def?.content || "");
            }
        } else {
            // Switching to Append -> Clear text (unless we already had an append)
            if (!hasOverride || mode === 'override') {
                setText("");
            }
        }
        setMode(newMode);
    };

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl h-[85vh] flex overflow-hidden border border-slate-200">
                
                {/* SIDEBAR */}
                <div className="w-1/4 bg-slate-50 border-r border-slate-200 flex flex-col">
                    <div className="p-4 border-b border-slate-200">
                        <h2 className="font-black text-slate-800 text-lg">⚙️ AI Konfigurace</h2>
                        <p className="text-xs text-slate-500 mt-1">Vyberte scénář k úpravě</p>
                    </div>
                    <div className="flex-1 overflow-y-auto p-2 space-y-1">
                        {allPrompts.map(p => (
                            <button
                                key={p.id}
                                onClick={() => setSelectedId(p.id)}
                                className={`w-full text-left px-3 py-3 rounded-lg text-sm font-medium transition-colors ${
                                    selectedId === p.id 
                                    ? 'bg-blue-100 text-blue-700 border border-blue-200 shadow-sm' 
                                    : 'text-slate-600 hover:bg-slate-100'
                                }`}
                            >
                                <div className="truncate">{p.title}</div>
                                <div className="text-[10px] opacity-70 mt-0.5">{p.type === 'core' ? 'GLOBAL' : 'SCENARIO'}</div>
                            </button>
                        ))}
                    </div>
                    <div className="p-4 border-t border-slate-200">
                        <button onClick={onClose} className="w-full py-2 bg-slate-200 text-slate-700 font-bold rounded-lg hover:bg-slate-300">
                            Zavřít
                        </button>
                    </div>
                </div>

                {/* MAIN CONTENT */}
                <div className="flex-1 flex flex-col bg-white">
                    {/* Header */}
                    <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-white sticky top-0 z-10">
                        <div>
                            <h1 className="text-2xl font-black text-slate-800">
                                {allPrompts.find(p => p.id === selectedId)?.title}
                            </h1>
                            <p className="text-slate-500 text-sm mt-1">
                                {hasOverride 
                                    ? <span className="text-amber-600 font-bold flex items-center gap-1">⚠️ Upraveno uživatelem ({mode === 'append' ? 'Doladění' : 'Override'})</span> 
                                    : <span className="text-emerald-600 font-bold flex items-center gap-1">✅ Tovární nastavení</span>
                                }
                            </p>
                        </div>
                        
                        {/* Mode Switcher */}
                        <div className="bg-slate-100 p-1 rounded-lg flex text-sm font-bold shadow-inner">
                            <button
                                onClick={() => handleModeChange('append')}
                                className={`px-4 py-2 rounded-md transition-all ${
                                    mode === 'append' 
                                    ? 'bg-white text-indigo-600 shadow-sm ring-1 ring-black/5' 
                                    : 'text-slate-500 hover:text-slate-700'
                                }`}
                            >
                                ⚡ Rychlé Doladění
                            </button>
                            <button
                                onClick={() => handleModeChange('override')}
                                className={`px-4 py-2 rounded-md transition-all ${
                                    mode === 'override' 
                                    ? 'bg-white text-rose-600 shadow-sm ring-1 ring-black/5' 
                                    : 'text-slate-500 hover:text-slate-700'
                                }`}
                            >
                                🛠️ Expert Override
                            </button>
                        </div>
                    </div>

                    {/* Editor Area */}
                    <div className="flex-1 p-6 overflow-hidden flex flex-col">
                        {mode === 'append' ? (
                            <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 mb-4 text-sm text-indigo-800 flex gap-3">
                                <div className="text-2xl">💡</div>
                                <div>
                                    <strong>Režim Rychlé Doladění:</strong>
                                    <p className="mt-1 opacity-90">To, co napíšete níže, se "přilepí" na konec instrukcí pro AI. Je to nejbezpečnější způsob, jak upravit chování (např. "Buď přísnější" nebo "Neříkej dobrý den").</p>
                                </div>
                            </div>
                        ) : (
                            <div className="bg-rose-50 border border-rose-100 rounded-xl p-4 mb-4 text-sm text-rose-800 flex gap-3">
                                <div className="text-2xl">⚠️</div>
                                <div>
                                    <strong>Režim Expert Override:</strong>
                                    <p className="mt-1 opacity-90">Kompletně nahrazujete mozek AI pro tento scénář. Pokud smažete důležité instrukce, může přestat fungovat správně.</p>
                                </div>
                            </div>
                        )}

                        <div className="flex-1 relative">
                            {loading && (
                                <div className="absolute inset-0 bg-white/80 z-20 flex items-center justify-center">
                                    <div className="animate-spin text-4xl">⏳</div>
                                </div>
                            )}
                            <textarea
                                value={text}
                                onChange={(e) => setText(e.target.value)}
                                className={`w-full h-full p-4 rounded-xl border-2 resize-none font-mono text-sm leading-relaxed focus:outline-none focus:ring-4 transition-all ${
                                    mode === 'append' 
                                    ? 'border-indigo-200 focus:border-indigo-500 focus:ring-indigo-500/10 bg-white' 
                                    : 'border-rose-200 focus:border-rose-500 focus:ring-rose-500/10 bg-slate-50'
                                }`}
                                placeholder={mode === 'append' ? 'Např.: Neříkej "rozumím", zní to jako robot...' : 'Zde je kompletní prompt...'}
                            />
                        </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="p-6 border-t border-slate-100 bg-slate-50 flex justify-between items-center">
                        <div>
                            {hasOverride && (
                                <button
                                    onClick={handleReset}
                                    disabled={saving}
                                    className="text-rose-600 hover:text-rose-800 text-sm font-bold underline px-2 py-1"
                                >
                                    {saving ? 'Pracuji...' : '♻️ Vrátit tovární nastavení'}
                                </button>
                            )}
                        </div>
                        <div className="flex gap-3">
                            <button onClick={onClose} className="px-6 py-3 rounded-xl text-slate-600 font-bold hover:bg-slate-200 transition-colors">
                                Zrušit
                            </button>
                            <button
                                onClick={handleSave}
                                disabled={saving}
                                className={`px-8 py-3 rounded-xl text-white font-bold shadow-lg transition-transform hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed ${
                                    mode === 'append' ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-slate-800 hover:bg-slate-700'
                                }`}
                            >
                                {saving ? 'Ukládám...' : 'Uložit změny'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PromptEditor;
