
import React, { useState, useEffect } from 'react';
import { SCENARIOS, Profession, Scenario, UserTier, Objection, PromptTemplate } from '../types';
import { GoogleGenAI, Type } from '@google/genai';
import { MANUAL_STANDARD, MANUAL_2026, OBJECTIONS_DB, DEFAULT_CORE_PROMPT, DEFAULT_SCENARIO_PROMPTS } from '../tips';

const BookOpenIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path d="M11.25 4.533A9.707 9.707 0 006 3.75a9.707 9.707 0 00-5.25.783v13.283A3.75 3.75 0 016 17.25a3.75 3.75 0 015.25 1.317V4.533zM12.75 4.533V18.567A3.75 3.75 0 0118 17.25a3.75 3.75 0 015.25.567V4.533a9.707 9.707 0 00-5.25-.783 9.707 9.707 0 00-5.25.783z" /></svg>;
const SparklesIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path d="M12 2.25a.75.75 0 0 1 .75.75v3a.75.75 0 0 1-1.5 0v-3a.75.75 0 0 1 .75-.75ZM16.036 4.964a.75.75 0 0 1 1.06 0l2.122 2.121a.75.75 0 0 1-1.06 1.06l-2.122-2.12a.75.75 0 0 1 0-1.061ZM21.75 12a.75.75 0 0 1-.75.75h-3a.75.75 0 0 1 0-1.5h3a.75.75 0 0 1 .75.75ZM16.036 19.036a.75.75 0 0 1 0 1.06l-2.121 2.122a.75.75 0 0 1-1.06-1.06l2.12-2.122a.75.75 0 0 1 1.061 0ZM12 21.75a.75.75 0 0 1-.75-.75v-3a.75.75 0 0 1 1.5 0v3a.75.75 0 0 1-.75-.75ZM7.964 19.036a.75.75 0 0 1-1.06 0l-2.122-2.121a.75.75 0 0 1 1.06-1.06l2.122 2.12a.75.75 0 0 1 0 1.061ZM2.25 12a.75.75 0 0 1 .75-.75h3a.75.75 0 0 1 0 1.5h-3a.75.75 0 0 1-.75-.75ZM7.964 4.964a.75.75 0 0 1 0-1.06l2.121-2.122a.75.75 0 0 1 1.06 1.06l-2.12 2.122a.75.75 0 0 1-1.061 0Z" /></svg>;
const ShieldExclamationIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path fillRule="evenodd" d="M11.484 2.17a.75.75 0 0 1 1.032 0 11.209 11.209 0 0 0 7.877 3.08.75.75 0 0 1 .722.515 12.74 12.74 0 0 1 .635 3.985c0 5.942-4.064 10.933-9.563 12.348a.749.749 0 0 1-.374 0C6.314 20.683 2.25 15.692 2.25 9.75c0-1.39.223-2.73.635-3.985a.75.75 0 0 1 .722-.516 11.208 11.208 0 0 0 7.877-3.08ZM12 10.5a.75.75 0 0 1 .75.75v3.75a.75.75 0 0 1-1.5 0v-3a.75.75 0 0 1 .75-.75Zm0-2.25a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5Z" clipRule="evenodd" /></svg>;
const HeadphonesIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path fillRule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75v6.75c0 .414.336.75.75.75h2.25a.75.75 0 0 0 .75-.75v-6a.75.75 0 0 0-.75-.75H2.25a8.25 8.25 0 0 1 16.5 0h-3a.75.75 0 0 0-.75.75v6c0 .414.336.75.75.75h2.25c.414 0 .75-.336.75-.75v-6.75c0-5.385-4.365-9.75-9.75-9.75ZM4.75 11.5a.75.75 0 0 0-.75.75v5.25c0 .414.336.75.75.75h2.25a.75.75 0 0 0 .75-.75v-5.25a.75.75 0 0 0-.75-.75h-2.25Zm14.5 0a.75.75 0 0 0-.75.75v5.25c0 .414.336.75.75.75h2.25a.75.75 0 0 0 .75-.75v-5.25a.75.75 0 0 0-.75-.75h-2.25Z" clipRule="evenodd" /></svg>;
const CodeBracketIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path fillRule="evenodd" d="M14.447 3.027a.75.75 0 0 1 .527.92l-4.5 16.5a.75.75 0 0 1-1.448-.394l4.5-16.5a.75.75 0 0 1 .92-.526ZM16.72 6.22a.75.75 0 0 1 1.06 0l5.25 5.25a.75.75 0 0 1 0 1.06l-5.25 5.25a.75.75 0 1 1-1.06-1.06L21.44 12l-4.72-4.72a.75.75 0 0 1 0-1.06Zm-9.44 0a.75.75 0 0 1 0 1.06L2.56 12l4.72 4.72a.75.75 0 0 1-1.06 1.06L1.5 12.53a.75.75 0 0 1 0-1.06l5.25-5.25a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>;
const LockClosedIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path fillRule="evenodd" d="M12 1.5a5.25 5.25 0 0 0-5.25 5.25v3a3 3 0 0 0-3 3v6.75a3 3 0 0 0 3 3h10.5a3 3 0 0 0 3-3v-6.75a3 3 0 0 0-3-3v-3A5.25 5.25 0 0 0 12 1.5Zm-3.75 5.25a3.75 3.75 0 1 0 7.5 0v3h-7.5v-3Z" clipRule="evenodd" /></svg>;

interface LibraryProps {
  profession: Profession;
  customScenarios: Scenario[];
  onAddScenario: (s: Scenario) => void;
  tier: UserTier;
}

type Tab = 'manual' | 'scenarios' | 'objections' | 'prompts' | 'podcast';
type ManualVersion = 'standard' | '2026';

const Library: React.FC<LibraryProps> = ({ profession, customScenarios, onAddScenario, tier }) => {
    const [activeTab, setActiveTab] = useState<Tab>('manual');
    const [manualVersion, setManualVersion] = useState<ManualVersion>('standard');
    const [isGenerating, setIsGenerating] = useState(false);
    const [promptText, setPromptText] = useState('');
    const [showModal, setShowModal] = useState(false);
    const [openObjectionId, setOpenObjectionId] = useState<string | null>(null);

    // --- PROMPT LIBRARY STATE ---
    const [allPrompts, setAllPrompts] = useState<PromptTemplate[]>([]);
    const [selectedPrompt, setSelectedPrompt] = useState<PromptTemplate | null>(null);
    const [editContent, setEditContent] = useState('');
    
    // Load prompts on mount
    useEffect(() => {
        const loadPrompts = () => {
            // 1. Get system defaults
            const defaults = [DEFAULT_CORE_PROMPT, ...DEFAULT_SCENARIO_PROMPTS];
            
            // 2. Get local custom prompts
            try {
                const stored = localStorage.getItem('volan_prompts');
                if (stored) {
                    const custom = JSON.parse(stored);
                    setAllPrompts([...defaults, ...custom]);
                } else {
                    setAllPrompts(defaults);
                }
            } catch (e) {
                console.error("Error loading prompts", e);
                setAllPrompts(defaults);
            }
        };
        loadPrompts();
    }, []);
    
    // Auto-select first prompt when tab changes to prompts
    useEffect(() => {
        if (activeTab === 'prompts' && allPrompts.length > 0 && !selectedPrompt) {
            setSelectedPrompt(allPrompts[0]);
            setEditContent(allPrompts[0].content);
        }
    }, [activeTab, allPrompts]);

    // Handle prompt selection
    const handleSelectPrompt = (p: PromptTemplate) => {
        setSelectedPrompt(p);
        setEditContent(p.content);
    };

    // Duplicate Prompt
    const handleDuplicatePrompt = (p: PromptTemplate) => {
        const newPrompt: PromptTemplate = {
            ...p,
            id: `custom_prompt_${Date.now()}`,
            title: `${p.title} (Kopie)`,
            isLocked: false,
            isActive: false, // Don't activate by default
        };
        
        const newPrompts = [...allPrompts, newPrompt];
        setAllPrompts(newPrompts);
        
        // Save to storage (filter out locked)
        const customToSave = newPrompts.filter(item => !item.isLocked);
        localStorage.setItem('volan_prompts', JSON.stringify(customToSave));
        
        // Select the new one
        handleSelectPrompt(newPrompt);
    };

    // Delete Prompt
    const handleDeletePrompt = (id: string) => {
        if (!confirm("Opravdu chcete smazat tento prompt?")) return;
        
        const newPrompts = allPrompts.filter(p => p.id !== id);
        setAllPrompts(newPrompts);
        
        const customToSave = newPrompts.filter(item => !item.isLocked);
        localStorage.setItem('volan_prompts', JSON.stringify(customToSave));
        
        if (selectedPrompt?.id === id) {
            setSelectedPrompt(newPrompts[0] || null);
        }
    };

    // Save Prompt Changes
    const handleSavePrompt = () => {
        if (!selectedPrompt) return;
        
        const updatedPrompt = { ...selectedPrompt, content: editContent };
        const newPrompts = allPrompts.map(p => p.id === selectedPrompt.id ? updatedPrompt : p);
        
        setAllPrompts(newPrompts);
        const customToSave = newPrompts.filter(item => !item.isLocked);
        localStorage.setItem('volan_prompts', JSON.stringify(customToSave));
        alert("Změny uloženy.");
    };

    // Toggle Active Status
    const handleToggleActive = (p: PromptTemplate) => {
        if (p.isLocked) return; // Cannot activate locked prompts (they are fallback)

        // Logic: Only one prompt of a certain type/scenario can be active at a time
        // If we activate this one, we must deactivate others of same type/scenarioId
        const newPrompts = allPrompts.map(item => {
            if (item.id === p.id) {
                return { ...item, isActive: !item.isActive };
            }
            // If we are activating, deactivate siblings
            if (!p.isActive) {
                if (item.type === p.type) {
                     if (p.type === 'core') return { ...item, isActive: false };
                     if (p.type === 'scenario' && item.relatedScenarioId === p.relatedScenarioId) return { ...item, isActive: false };
                }
            }
            return item;
        });
        
        setAllPrompts(newPrompts);
        const customToSave = newPrompts.filter(item => !item.isLocked);
        localStorage.setItem('volan_prompts', JSON.stringify(customToSave));
    };

    const baseScenarios = SCENARIOS[profession];

    const handleGenerateScenario = async () => {
        if (!promptText.trim()) return;
        const apiKey = localStorage.getItem('volan_api_key') || process.env.API_KEY;
        if (!apiKey) {
            alert("API Key not configured");
            return;
        }

        setIsGenerating(true);
        try {
            const ai = new GoogleGenAI({ apiKey });
            const response = await ai.models.generateContent({
                model: 'gemini-2.5-flash',
                contents: `Jsi expert na tvorbu obchodních scénářů. Analyzuj následující text od uživatele, který popisuje obchodní situaci. Vytvoř z něj strukturovaný JSON objekt pro tréninkový scénář.
                
                Vstupní text: "${promptText}"
                
                Výstupní JSON musí odpovídat tomuto schématu:
                {
                    "title": "Krátký úderný název (max 3 slova)",
                    "subtitle": "Podtitul (např. 'Studený kontakt' nebo 'Vyjednávání')",
                    "description": "Popis situace pro obchodníka (cca 2 věty)",
                    "tags": ["Tag1", "Tag2"],
                    "clientName": "Jméno klienta (české)",
                    "propertyDetails": "Co se prodává/kupuje (pokud není uvedeno, vymysli realisticky pro realitní trh)",
                    "price": "Cena nebo budget (pokud není uvedeno, vymysli realisticky)",
                    "location": "Lokalita (pokud není uvedeno, vymysli realisticky)"
                }
                `,
                config: {
                    responseMimeType: 'application/json',
                    responseSchema: {
                        type: Type.OBJECT,
                        properties: {
                            title: { type: Type.STRING },
                            subtitle: { type: Type.STRING },
                            description: { type: Type.STRING },
                            tags: { type: Type.ARRAY, items: { type: Type.STRING } },
                            clientName: { type: Type.STRING },
                            propertyDetails: { type: Type.STRING },
                            price: { type: Type.STRING },
                            location: { type: Type.STRING },
                        },
                        required: ['title', 'subtitle', 'description', 'tags', 'clientName', 'propertyDetails', 'price', 'location']
                    }
                }
            });

            // DATA INTEGRITY FIX: Aggressive JSON cleaning
            let jsonText = response.text;
            // Remove Markdown code blocks AND any other surrounding text
            jsonText = jsonText.replace(/```json/g, '').replace(/```/g, '').trim();
            
            // Find start and end braces to handle any extra text preamble
            const firstBrace = jsonText.indexOf('{');
            const lastBrace = jsonText.lastIndexOf('}');
            
            // CRASH FIX: Ensure we have valid braces order to prevent substring error
            if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
                jsonText = jsonText.substring(firstBrace, lastBrace + 1);
            }

            let data;
            try {
                data = JSON.parse(jsonText);
            } catch (parseError) {
                 console.error("Failed to parse AI response:", jsonText);
                 alert("AI vygenerovala neplatný formát dat. Zkuste to prosím znovu.");
                 return;
            }

            const newScenario: Scenario = {
                id: `custom_${Date.now()}`,
                ...data,
                isCustom: true
            };

            onAddScenario(newScenario);
            setShowModal(false);
            setPromptText('');

        } catch (error) {
            console.error("Generation failed", error);
            alert("Generování selhalo. Zkontrolujte připojení nebo API klíč.");
        } finally {
            setIsGenerating(false);
        }
    };

    const currentManualContent = manualVersion === 'standard' ? MANUAL_STANDARD : MANUAL_2026;

    return (
        <div className="bg-white/50 rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-200 min-h-[80vh]">
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
                <h2 className="text-3xl font-bold text-emerald-950 flex items-center gap-3">
                    <BookOpenIcon className="w-8 h-8 text-emerald-600" />
                    3. Znalostní Báze
                </h2>
                <div className="flex bg-slate-100 rounded-lg p-1 border border-slate-200 overflow-x-auto">
                    <button onClick={() => setActiveTab('manual')} className={`whitespace-nowrap px-4 py-2 rounded-md text-sm font-bold transition-colors ${activeTab === 'manual' ? 'bg-white text-emerald-700 shadow-sm ring-1 ring-slate-200' : 'text-slate-500 hover:text-slate-800'}`}>3.1 Manuál</button>
                    <button onClick={() => setActiveTab('scenarios')} className={`whitespace-nowrap px-4 py-2 rounded-md text-sm font-bold transition-colors ${activeTab === 'scenarios' ? 'bg-white text-emerald-700 shadow-sm ring-1 ring-slate-200' : 'text-slate-500 hover:text-slate-800'}`}>3.2 Scénáře</button>
                    <button onClick={() => setActiveTab('objections')} className={`whitespace-nowrap px-4 py-2 rounded-md text-sm font-bold transition-colors ${activeTab === 'objections' ? 'bg-white text-emerald-700 shadow-sm ring-1 ring-slate-200' : 'text-slate-500 hover:text-slate-800'}`}>3.3 Námitky</button>
{/* 3.4 Prompty Hidden */}
                    <button onClick={() => setActiveTab('podcast')} className={`whitespace-nowrap px-4 py-2 rounded-md text-sm font-bold transition-colors ${activeTab === 'podcast' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                         Audio Akademie
                    </button>
                </div>
            </div>

            {/* MANUAL TAB */}
            {activeTab === 'manual' && (
                <div className="space-y-4">
                    {/* Version Toggle */}
                    <div className="flex justify-center mb-4">
                        <div className="inline-flex bg-slate-200 p-1 rounded-full">
                             <button 
                                onClick={() => setManualVersion('standard')}
                                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${manualVersion === 'standard' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                             >
                                Ověřená klasika
                             </button>
                             <button 
                                onClick={() => setManualVersion('2026')}
                                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1 ${manualVersion === '2026' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                             >
                                <SparklesIcon className="w-3 h-3" />
                                Metodika 2026 (Beta)
                             </button>
                        </div>
                    </div>

                    <div className="bg-white p-8 rounded-xl border border-slate-200 overflow-y-auto max-h-[65vh] prose prose-slate prose-headings:text-emerald-950 prose-strong:text-emerald-800 prose-li:text-slate-600 max-w-none">
                        <div dangerouslySetInnerHTML={{ 
                            __html: currentManualContent
                                .replace(/^# (.*$)/gim, '<h1 class="text-3xl font-bold mb-4 border-b border-slate-100 pb-2">3.1 $1</h1>')
                                .replace(/^## (.*$)/gim, '<h2 class="text-2xl font-bold mt-8 mb-4 text-emerald-700">$1</h2>')
                                .replace(/^\- (.*$)/gim, '<li class="ml-4 list-disc mb-1">$1</li>')
                                .replace(/\*\*(.*?)\*\*/g, '<strong class="text-emerald-900">$1</strong>')
                                .replace(/\n/g, '<br />')
                        }} />
                    </div>
                </div>
            )}

            {/* SCENARIOS TAB */}
            {activeTab === 'scenarios' && (
                <div className="space-y-6">
                     <h2 className="text-2xl font-bold text-emerald-950 mb-2">3.2 Knihovna Scénářů</h2>
                     
                     <div className="bg-gradient-to-r from-emerald-50 to-teal-50 p-6 rounded-xl border border-emerald-100 flex justify-between items-center">
                        <div>
                            <h3 className="text-xl font-bold text-emerald-900 mb-2 flex items-center gap-2">
                                <SparklesIcon className="w-5 h-5 text-emerald-500" />
                                AI Generátor Scénářů
                            </h3>
                            <p className="text-slate-600 text-sm max-w-xl">
                                Potřebujete trénovat něco specifického? Napište, co vás trápí (např. "Klient, který zdědil zadlužený dům a nechce slevit"), a AI pro vás okamžitě vytvoří hratelný scénář.
                            </p>
                        </div>
                        <button 
                            onClick={() => setShowModal(true)}
                            className="bg-emerald-600 text-white hover:bg-emerald-700 font-bold py-3 px-6 rounded-full shadow-lg transition-transform hover:scale-105 flex items-center gap-2"
                        >
                            + Vytvořit Scénář
                        </button>
                     </div>

                     <div>
                        <h3 className="text-lg font-bold text-slate-800 mb-4">Vaše Vlastní Scénáře</h3>
                        {customScenarios.length > 0 ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {customScenarios.map(s => (
                                    <div key={s.id} className="bg-white p-4 rounded-xl border border-slate-200 hover:border-emerald-400 shadow-sm transition-colors relative group">
                                        <div className="absolute top-2 right-2 bg-emerald-100 text-emerald-700 text-[10px] font-bold px-2 py-1 rounded-full">CUSTOM</div>
                                        <h4 className="font-bold text-slate-900 text-lg">{s.title}</h4>
                                        <p className="text-xs text-emerald-600 uppercase font-bold mb-2">{s.subtitle}</p>
                                        <p className="text-sm text-slate-500 line-clamp-3 mb-3">{s.description}</p>
                                        <div className="flex flex-wrap gap-1">
                                            {s.tags.map(t => <span key={t} className="text-[10px] bg-slate-50 text-slate-500 px-1.5 py-0.5 rounded border border-slate-100">{t}</span>)}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-slate-500 italic text-center py-8 border border-dashed border-slate-300 rounded-xl">Zatím žádné vlastní scénáře. Klikněte na tlačítko nahoře a vytvořte první.</p>
                        )}
                     </div>
                    
                    <div className="pt-8 border-t border-slate-200">
                        <h3 className="text-lg font-bold text-slate-800 mb-4">Seznam Základních Scénářů</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {baseScenarios.map(s => (
                                <div key={s.id} className={`bg-slate-50 p-4 rounded-xl border opacity-80 hover:opacity-100 transition-opacity relative ${s.isBeta ? 'border-indigo-200 bg-indigo-50/50' : 'border-slate-200'}`}>
                                    <div className={`absolute -top-2 -left-2 w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs border border-white shadow-sm ${s.isBeta ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-200 text-slate-600'}`}>
                                        {s.displayNumber}
                                    </div>
                                    <h4 className="font-bold text-slate-700 text-lg ml-2">{s.title}</h4>
                                    <p className={`text-xs uppercase font-bold mb-2 ml-2 ${s.isBeta ? 'text-indigo-500' : 'text-slate-400'}`}>{s.subtitle}</p>
                                    <p className="text-sm text-slate-500 line-clamp-2 mb-2 ml-2">{s.description}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* OBJECTIONS TAB */}
            {activeTab === 'objections' && (
                <div className="space-y-4">
                    <h2 className="text-2xl font-bold text-emerald-950 mb-4">3.3 Databáze Námitek</h2>
                    <div className="bg-amber-50 p-4 rounded-lg border border-amber-200 mb-6 flex items-start gap-3">
                        <ShieldExclamationIcon className="w-6 h-6 text-amber-500 flex-shrink-0 mt-1" />
                        <div>
                            <h3 className="font-bold text-amber-800">Databáze Námitek</h3>
                            <p className="text-sm text-amber-700">
                                Námitka není odmítnutí. Je to žádost o více informací nebo test vaší jistoty. 
                                Použijte techniku: <strong>1. Souhlas (Neutralizace) {'->'} 2. Otázka (Pochopení) {'->'} 3. Argument (Řešení).</strong>
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3">
                        {OBJECTIONS_DB.map((obj) => {
                            const isOpen = openObjectionId === obj.id;
                            return (
                                <div key={obj.id} className="bg-white rounded-lg border border-slate-200 overflow-hidden hover:border-emerald-300 transition-colors shadow-sm">
                                    <button 
                                        onClick={() => setOpenObjectionId(isOpen ? null : obj.id)}
                                        className="w-full flex items-center justify-between p-4 text-left"
                                    >
                                        <div className="flex items-center gap-3">
                                            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2 py-1 rounded border border-slate-200 w-24 text-center">{obj.category}</span>
                                            <span className={`font-semibold ${isOpen ? 'text-emerald-700' : 'text-slate-800'}`}>"{obj.text}"</span>
                                        </div>
                                        <span className="text-slate-400">{isOpen ? '−' : '+'}</span>
                                    </button>
                                    {isOpen && (
                                        <div className="p-4 pt-0 bg-emerald-50/50 border-t border-emerald-100">
                                            <div className="flex items-start gap-3 mt-3">
                                                <div className="mt-1 bg-emerald-100 p-1 rounded">
                                                    <SparklesIcon className="w-4 h-4 text-emerald-600" />
                                                </div>
                                                <div>
                                                    <p className="text-xs text-emerald-700 font-bold uppercase mb-1">Doporučená reakce</p>
                                                    <p className="text-slate-700 italic leading-relaxed">"{obj.rebuttal}"</p>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
            
{/* 3.4 Prompty Content Hidden */}

            {/* PODCAST TAB */}
            {activeTab === 'podcast' && (
                <div className="space-y-6">
                    <h2 className="text-2xl font-bold text-emerald-950 flex items-center gap-3">
                         <HeadphonesIcon className="w-7 h-7 text-emerald-600" />
                         Audio Akademie
                    </h2>
                    <p className="text-slate-600">Poslouchejte lekce na cestách. Vzdělávání pro moderní makléře.</p>
                    
                    <div className="bg-slate-900 rounded-3xl overflow-hidden shadow-2xl shadow-emerald-900/20 relative">
                        {/* Background accent */}
                        <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/20 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none"></div>
                        
                        <div className="p-8 md:p-12 flex flex-col items-center text-center relative z-10">
                            <div className="w-24 h-24 bg-gradient-to-br from-emerald-400 to-cyan-500 rounded-2xl flex items-center justify-center shadow-lg mb-6 rotate-3">
                                <HeadphonesIcon className="w-12 h-12 text-white" />
                            </div>
                            
                            <h3 className="text-2xl md:text-3xl font-bold text-white mb-2">Mistrovství v Cold Callingu</h3>
                            <p className="text-emerald-300 font-medium mb-8">Lekce 1: Psychologie prvních 7 sekund</p>
                            
                            <div className="w-full max-w-md bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/10">
                                <audio 
                                    controls 
                                    className="w-full [&::-webkit-media-controls-panel]:bg-slate-200"
                                    src="/lekce1.mp3" 
                                />
                                <p className="text-[10px] text-emerald-600/70 mt-3 text-center font-mono bg-emerald-50 py-1 px-2 rounded inline-block mx-auto">
                                    Systém hledá soubor: /public/lekce1.mp3
                                </p>
                            </div>
                        </div>

                        {/* Playlist / Chapters Placeholder */}
                        <div className="bg-slate-800/50 border-t border-white/5 p-6">
                             <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4">Další kapitoly</h4>
                             <div className="space-y-2">
                                <div className="flex items-center p-3 rounded-lg bg-white/5 hover:bg-white/10 cursor-pointer transition-colors border border-transparent hover:border-emerald-500/30">
                                    <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs text-white font-bold mr-3">02</div>
                                    <div className="flex-1">
                                        <p className="text-sm font-bold text-slate-200">Práce s tonalitou hlasu</p>
                                        <p className="text-xs text-slate-500">12 min</p>
                                    </div>
                                    <div className="w-6 h-6 rounded-full border border-slate-500 flex items-center justify-center">
                                        <div className="w-0 h-0 border-t-[4px] border-t-transparent border-l-[6px] border-l-slate-400 border-b-[4px] border-b-transparent ml-0.5"></div>
                                    </div>
                                </div>
                                <div className="flex items-center p-3 rounded-lg bg-white/5 hover:bg-white/10 cursor-pointer transition-colors border border-transparent hover:border-emerald-500/30">
                                    <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs text-white font-bold mr-3">03</div>
                                    <div className="flex-1">
                                        <p className="text-sm font-bold text-slate-200">Jak obejít asistentku (Gatekeeper)</p>
                                        <p className="text-xs text-slate-500">8 min</p>
                                    </div>
                                    <div className="w-6 h-6 rounded-full border border-slate-500 flex items-center justify-center">
                                         <div className="w-0 h-0 border-t-[4px] border-t-transparent border-l-[6px] border-l-slate-400 border-b-[4px] border-b-transparent ml-0.5"></div>
                                    </div>
                                </div>
                             </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Generate Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl p-6 max-w-lg w-full border border-slate-200 shadow-2xl">
                        <h3 className="text-xl font-bold text-slate-900 mb-4">Vytvořit vlastní scénář</h3>
                        <textarea 
                            value={promptText}
                            onChange={(e) => setPromptText(e.target.value)}
                            placeholder="Např.: Volám majiteli, který prodává chatu na Slapech za 5 milionů. Je arogantní a myslí si, že nepotřebuje realitku. Chci ho přesvědčit na schůzku..."
                            className="w-full h-32 bg-slate-50 border border-slate-300 rounded-lg p-3 text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-emerald-500 focus:border-transparent mb-4 resize-none"
                        />
                        <div className="flex justify-end gap-3">
                            <button 
                                onClick={() => setShowModal(false)}
                                className="px-4 py-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                            >
                                Zrušit
                            </button>
                            <button 
                                onClick={handleGenerateScenario}
                                disabled={isGenerating || !promptText.trim()}
                                className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-2 px-6 rounded-lg flex items-center gap-2"
                            >
                                {isGenerating ? 'Generuji...' : 'Generovat Scénář'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Library;