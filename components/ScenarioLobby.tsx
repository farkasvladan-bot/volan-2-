
import React, { useState, useMemo } from 'react';
import { CORE_SCENARIOS, Scenario, CallConfig, Difficulty, Voice, Personality, CallRecord } from '../types';
import CallSetupModal from './CallSetupModal';

const CheckCircleIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path fillRule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12Zm13.36-1.814a.75.75 0 1 0-1.06-1.06l-3.103 3.103-1.537-1.537a.75.75 0 0 0-1.06 1.06l2.067 2.067a.75.75 0 0 0 1.06 0l3.633-3.633Z" clipRule="evenodd" /></svg>;

interface ScenarioLobbyProps {
    onStartCall: (config: CallConfig) => void;
    history?: CallRecord[];
}

const getGradient = (index: number, isBeta?: boolean) => {
    if (isBeta) return 'bg-gradient-to-br from-indigo-600 to-violet-600';
    const gradients = [
        'bg-gradient-to-br from-emerald-500 to-teal-600',
        'bg-gradient-to-br from-blue-500 to-cyan-600',
        'bg-gradient-to-br from-amber-500 to-orange-600',
        'bg-gradient-to-br from-rose-500 to-pink-600',
        'bg-gradient-to-br from-slate-600 to-slate-800',
    ];
    return gradients[index % gradients.length];
};

const ScenarioLobby: React.FC<ScenarioLobbyProps> = ({ onStartCall, history = [] }) => {
    const [selectedScenario, setSelectedScenario] = useState<Scenario | null>(null);

    const handleScenarioClick = (scenario: Scenario) => {
        setSelectedScenario(scenario);
    };

    const handleCloseModal = () => {
        setSelectedScenario(null);
    };

    const handleStartCall = (config: CallConfig) => {
        setSelectedScenario(null);
        onStartCall(config);
    };

    // OPTIMIZATION P1: Pre-compute statistics once using useMemo (O(n) instead of O(n²))
    const scenarioStats = useMemo(() => {
        const stats = new Map<string, { timesPlayed: number; bestScore: number }>();
        CORE_SCENARIOS.forEach(scenario => {
            const calls = history.filter(h => h.config?.scenario?.id === scenario.id);
            stats.set(scenario.id, {
                timesPlayed: calls.length,
                bestScore: calls.reduce((max, curr) => Math.max(max, curr.analysis?.score ?? 0), 0)
            });
        });
        return stats;
    }, [history]);

    // Default configuration for the modal
    const modalConfig: CallConfig | null = selectedScenario ? {
        scenario: selectedScenario,
        difficulty: Difficulty.Medium, // Default, user can change in modal
        voice: selectedScenario.gender === 'female' ? Voice.Kore : Voice.Fenrir,
        personality: Personality.Skeptical // Default
    } : null;

    // Check if user has played this scenario before
    const isFirstTime = selectedScenario ? !history.some(h => h.config.scenario.id === selectedScenario.id) : true;

    return (
        <div className="flex flex-col min-h-full relative">
            {/* Header */}
            <div className="flex-shrink-0 mb-6 px-2 animate-fade-in">
                <h2 className="text-3xl font-black text-slate-900 tracking-tight">
                    Vyber misi
                </h2>
                <p className="text-slate-500 font-medium">Kterého klienta dnes přesvědčíš?</p>
            </div>

            {/* Grid Container */}
            <div className="flex-grow px-2 animate-fade-in pb-12">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {CORE_SCENARIOS.map((scenario, idx) => {
                        const gradient = getGradient(idx, scenario.isBeta);
                        // OPTIMIZATION P1: Use pre-computed stats instead of filtering in loop
                        const stats = scenarioStats.get(scenario.id) || { timesPlayed: 0, bestScore: 0 };
                        const timesPlayed = stats.timesPlayed;
                        const bestScore = stats.bestScore;

                        return (
                            <div 
                                key={scenario.id}
                                onClick={() => handleScenarioClick(scenario)}
                                className={`
                                    group relative rounded-2xl cursor-pointer transition-all duration-300 overflow-hidden border-2 min-h-[240px] flex flex-col
                                    border-transparent hover:scale-[1.02] hover:shadow-xl hover:border-emerald-300/50
                                `}
                            >
                                {/* Backgrounds */}
                                <div className={`absolute inset-0 ${gradient} opacity-90 transition-opacity group-hover:opacity-100`}></div>
                                <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, white 1px, transparent 0)', backgroundSize: '20px 20px' }}></div>

                                {/* Content */}
                                <div className="relative p-5 h-full flex flex-col text-white z-10">
                                    <div className="flex justify-between items-start mb-4">
                                        <span className="font-mono text-xs opacity-60 border border-white/30 px-2 py-0.5 rounded-full backdrop-blur-sm">
                                            #{scenario.displayNumber}
                                        </span>
                                        {timesPlayed > 0 && (
                                             <div className="flex flex-col items-end">
                                                <span className="text-[10px] font-bold opacity-80">BEST: {bestScore}</span>
                                             </div>
                                        )}
                                    </div>

                                    <h3 className="text-xl font-black leading-tight mb-1 drop-shadow-md">
                                        {scenario.title}
                                    </h3>
                                    <p className="text-xs font-bold opacity-90 uppercase tracking-wider mb-4 text-white/80">
                                        {scenario.subtitle}
                                    </p>

                                    <div className="flex-grow"></div>

                                    <div className="bg-black/20 backdrop-blur-md rounded-xl p-3 border border-white/10 mt-2 transition-transform group-hover:translate-y-[-2px]">
                                        <div className="flex items-center gap-2 mb-1">
                                            <div className="w-2 h-2 rounded-full bg-white/50"></div>
                                            <span className="text-xs font-medium text-white/90">{scenario.clientName}</span>
                                        </div>
                                        <p className="text-[10px] text-white/70 line-clamp-2 leading-relaxed">
                                            {scenario.description}
                                        </p>
                                    </div>
                                </div>
                                
                                {scenario.isBeta && (
                                    <div className="absolute top-3 right-[-25px] rotate-45 bg-white text-indigo-600 text-[9px] font-black px-8 py-1 shadow-lg z-20">
                                        BETA
                                    </div>
                                )}
                                
                                {timesPlayed > 0 && (
                                     <div className="absolute bottom-2 right-2 text-white/20 z-0">
                                        <CheckCircleIcon className="w-16 h-16" />
                                     </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Modal Interaction */}
            {modalConfig && (
                <CallSetupModal 
                    config={modalConfig}
                    onClose={handleCloseModal}
                    onConfirm={handleStartCall}
                    isFirstTime={isFirstTime}
                />
            )}
        </div>
    );
};

export default ScenarioLobby;
