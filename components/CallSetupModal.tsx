
import React, { useState } from 'react';
import { CallConfig, Difficulty, Personality } from '../types';

// Icons
const AdjustmentsIcon = ({className}: {className?:string}) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path d="M18.75 12.75h1.5a.75.75 0 000-1.5h-1.5a.75.75 0 000 1.5zM12 6a.75.75 0 01.75-.75h7.5a.75.75 0 010 1.5h-7.5A.75.75 0 0112 6zM12 18a.75.75 0 01.75-.75h7.5a.75.75 0 010 1.5h-7.5A.75.75 0 0112 18zM3.75 6.75h1.5a.75.75 0 100-1.5h-1.5a.75.75 0 000 1.5zM5.25 18.75h-1.5a.75.75 0 010-1.5h1.5a.75.75 0 010 1.5zM3 12a.75.75 0 01.75-.75h7.5a.75.75 0 010 1.5h-7.5A.75.75 0 013 12zM9 3.75a2.25 2.25 0 100 4.5 2.25 2.25 0 000-4.5zM12.75 12a2.25 2.25 0 114.5 0 2.25 2.25 0 01-4.5 0zM9 15.75a2.25 2.25 0 100 4.5 2.25 2.25 0 000-4.5z" /></svg>;
const TargetIcon = ({className}: {className?:string}) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path d="M18.001 12a6 6 0 11-12 0 6 6 0 0112 0zM21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;
const LightBulbIcon = ({className}: {className?:string}) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path d="M12 2.25a.75.75 0 01.75.75v2.25a.75.75 0 01-1.5 0V3a.75.75 0 01.75-.75zM7.5 12a4.5 4.5 0 119 0 4.5 4.5 0 01-9 0zM18.894 6.166a.75.75 0 00-1.06-1.06l-1.591 1.59a.75.75 0 101.06 1.061l1.591-1.59zM21.75 12a.75.75 0 01-.75.75h-2.25a.75.75 0 010-1.5H21a.75.75 0 01.75.75zM17.834 18.894a.75.75 0 001.06-1.06l-1.59-1.591a.75.75 0 10-1.061 1.06l1.59 1.591zM12 18a.75.75 0 01.75.75V21a.75.75 0 01-1.5 0v-2.25A.75.75 0 0112 18zM7.758 17.303a.75.75 0 00-1.061-1.06l-1.591 1.59a.75.75 0 001.06 1.061l1.591-1.59zM6 12a.75.75 0 01-.75.75H3a.75.75 0 010-1.5h2.25A.75.75 0 016 12zM6.697 7.757a.75.75 0 001.06-1.06l-1.59-1.591a.75.75 0 00-1.061 1.06l1.59 1.591z" /></svg>;
const InfoIcon = ({className}: {className?:string}) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path fillRule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12zm8.706-1.442c1.146-.573 2.437.463 2.126 1.706l-.709 2.836.042-.02a.75.75 0 01.67 1.34l-.04.022c-1.147.573-2.438-.463-2.127-1.706l.71-2.836-.042.02a.75.75 0 11-.671-1.34l.041-.022zM12 9a.75.75 0 100-1.5.75.75 0 000 1.5z" clipRule="evenodd" /></svg>;


interface CallSetupModalProps {
    config: CallConfig;
    onClose: () => void;
    onConfirm: (finalConfig: CallConfig) => void;
    isFirstTime?: boolean;
}

type ViewState = 'briefing' | 'setup';

const CallSetupModal: React.FC<CallSetupModalProps> = ({ config, onClose, onConfirm, isFirstTime = false }) => {
    // Initial view state depends on whether user is new to this scenario
    const [view, setView] = useState<ViewState>(isFirstTime ? 'briefing' : 'setup');
    const [isStarting, setIsStarting] = useState(false);
    
    // Difficulty Logic
    // UX FIX: Robust parsing for difficulty level
    const getInitialLevel = (diff: Difficulty) => {
        try {
            const num = parseInt(diff.toString().split(' - ')[0]);
            // SAFETY FIX: If format changes or fails, default to 3
            return isNaN(num) ? 3 : num;
        } catch {
            return 3;
        }
    };

    const [level, setLevel] = useState(getInitialLevel(config.difficulty));
    const [selectedPersonality, setSelectedPersonality] = useState<Personality>(config.personality);

    const difficultyMap: Record<number, Difficulty> = {
        1: Difficulty.Level1,
        2: Difficulty.Level2,
        3: Difficulty.Level3,
        4: Difficulty.Level4,
        5: Difficulty.Level5,
    };

    const difficultyDescriptions: Record<number, string> = {
        1: "Cíl: Zvednout sebevědomí. Klient je milý, souhlasí se schůzkou téměř okamžitě. Ideální pro začátečníky.",
        2: "Standardní lehký hovor. Klient má jednu malou námitku, ale je otevřený.",
        3: "Realita trhu. Klient je skeptický, srovnává vás s konkurencí. Musíte argumentovat.",
        4: "Těžká váha. Klient je arogantní, tlačí na cenu, zpochybňuje vaši provizi.",
        5: "Válečná zóna. Klient vás chce zničit. Jen pro mistry. Každé slovo se počítá."
    };

    const difficultyColors: Record<number, string> = {
        1: "text-emerald-500",
        2: "text-teal-500",
        3: "text-amber-500",
        4: "text-orange-500",
        5: "text-rose-600"
    };

    const handleStart = () => {
        if (isStarting) return; // RACE CONDITION FIX: Prevent double clicks
        setIsStarting(true);
        onConfirm({
            ...config,
            difficulty: difficultyMap[level] || Difficulty.Level3,
            personality: selectedPersonality
        });
    };
    
    // --- BRIEFING VIEW ---
    if (view === 'briefing') {
        const briefing = config.scenario.missionBriefing || {
            situation: config.scenario.description,
            objective: "Sjednejte schůzku.",
            strategy: "Buďte empatičtí a profesionální.",
            opening: "Dobrý den..."
        };

        return (
             <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
                <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden flex flex-col relative max-h-[90vh]">
                    {/* Mission Header */}
                    <div className="bg-slate-900 p-6 text-white relative overflow-hidden shrink-0">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/20 rounded-full blur-3xl -mr-10 -mt-10"></div>
                        <div className="relative z-10">
                            <div className="flex items-center gap-2 mb-2">
                                <span className="text-emerald-400 font-black text-xs tracking-widest uppercase">Mission Briefing</span>
                                {isFirstTime && <span className="bg-emerald-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full animate-pulse">NEW</span>}
                            </div>
                            <h2 className="text-2xl font-bold leading-tight">{config.scenario.title}</h2>
                            <p className="text-slate-400 text-sm mt-1">{config.scenario.subtitle}</p>
                        </div>
                    </div>
                    
                    {/* Briefing Content */}
                    <div className="p-6 space-y-6 overflow-y-auto">
                        {/* 1. Situation */}
                        <div className="flex gap-4">
                            <div className="mt-1 bg-blue-50 p-2 rounded-lg h-min">
                                <InfoIcon className="w-5 h-5 text-blue-600" />
                            </div>
                            <div>
                                <h3 className="font-bold text-slate-800 text-sm uppercase mb-1">Situace (Context)</h3>
                                <p className="text-slate-600 text-sm leading-relaxed">{briefing.situation}</p>
                            </div>
                        </div>

                        {/* 2. Objective */}
                        <div className="flex gap-4">
                            <div className="mt-1 bg-emerald-50 p-2 rounded-lg h-min">
                                <TargetIcon className="w-5 h-5 text-emerald-600" />
                            </div>
                            <div>
                                <h3 className="font-bold text-slate-800 text-sm uppercase mb-1">Cíl Mise (Why)</h3>
                                <p className="text-slate-600 text-sm leading-relaxed">{briefing.objective}</p>
                            </div>
                        </div>

                         {/* 3. Strategy */}
                         <div className="flex gap-4">
                            <div className="mt-1 bg-amber-50 p-2 rounded-lg h-min">
                                <LightBulbIcon className="w-5 h-5 text-amber-600" />
                            </div>
                            <div>
                                <h3 className="font-bold text-slate-800 text-sm uppercase mb-1">Strategie (How)</h3>
                                <p className="text-slate-600 text-sm leading-relaxed">{briefing.strategy}</p>
                            </div>
                        </div>
                        
                        {/* Opening Line Tip */}
                         <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                            <p className="text-xs font-bold text-slate-400 uppercase mb-2">Doporučený otvírák</p>
                            <p className="text-slate-800 font-medium italic">"{briefing.opening}"</p>
                        </div>
                    </div>
                    
                    {/* Footer */}
                    <div className="p-6 border-t border-slate-100 bg-white shrink-0 flex gap-3">
                        <button onClick={onClose} className="flex-1 py-3 text-slate-500 hover:bg-slate-50 rounded-xl font-semibold transition-colors">
                            Zrušit
                        </button>
                        <button onClick={() => setView('setup')} className="flex-[2] bg-slate-900 text-white hover:bg-slate-800 py-3 rounded-xl font-bold shadow-lg transition-transform hover:scale-[1.02] flex items-center justify-center gap-2">
                            Rozumím, jdeme na to
                            <span className="text-lg">→</span>
                        </button>
                    </div>
                </div>
             </div>
        );
    }

    // --- SETUP VIEW (Existing) ---
    return (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden flex flex-col">
                {/* Header with Scenario Info */}
                <div className="p-6 border-b border-slate-100 bg-slate-50 flex justify-between items-start">
                    <div>
                        <h2 className="text-2xl font-bold text-slate-900 mb-1">Nastavení</h2>
                        <div className="flex items-center gap-2 text-slate-500 text-sm">
                            <span className="bg-white px-2 py-0.5 rounded text-xs font-bold border border-slate-200 uppercase">{config.scenario.title}</span>
                        </div>
                    </div>
                    <button onClick={() => setView('briefing')} className="text-xs font-bold text-emerald-600 hover:text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-100 transition-colors">
                        ℹ️ Zobrazit Misi
                    </button>
                </div>

                <div className="p-6 space-y-8">
                    {/* Difficulty Selector */}
                    <div>
                        <div className="flex justify-between items-center mb-4">
                            <label className="text-slate-700 font-bold flex items-center gap-2">
                                <AdjustmentsIcon className="w-5 h-5 text-emerald-600"/>
                                Obtížnost
                            </label>
                            <span className={`text-xl font-black ${difficultyColors[level]}`}>Level {level}</span>
                        </div>
                        
                        <input 
                            type="range" 
                            min="1" 
                            max="5" 
                            step="1" 
                            value={level} 
                            onChange={(e) => setLevel(parseInt(e.target.value))}
                            className="w-full h-3 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-500 hover:accent-emerald-400 transition-all"
                        />
                        <div className="flex justify-between text-xs text-slate-400 font-mono mt-2 px-1">
                            <span>EASY</span>
                            <span>HARD</span>
                            <span>HELL</span>
                        </div>

                        <div className={`mt-4 p-4 rounded-xl border border-slate-200 bg-slate-50 transition-colors`}>
                            <p className={`text-sm font-medium ${difficultyColors[level]}`}>
                                {difficultyMap[level]}
                            </p>
                            <p className="text-slate-600 text-sm mt-2 leading-relaxed">
                                {difficultyDescriptions[level]}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Footer Actions */}
                <div className="p-6 border-t border-slate-100 bg-slate-50 flex gap-3">
                    <button 
                        onClick={onClose}
                        className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-500 hover:bg-slate-100 hover:text-slate-800 font-semibold transition-colors"
                        disabled={isStarting}
                    >
                        Zrušit
                    </button>
                    <button 
                        onClick={handleStart}
                        disabled={isStarting}
                        className="flex-[2] py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-600/70 disabled:cursor-wait text-white font-bold shadow-lg shadow-emerald-200 transition-all transform hover:scale-[1.02]"
                    >
                        {isStarting ? 'Načítám...' : 'Zahájit Simulaci'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default CallSetupModal;
