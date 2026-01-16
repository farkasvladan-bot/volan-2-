
import React, { useState, useMemo } from 'react';
import { CallConfig, CallRecord, Personality, Profession, Scenario, SCENARIOS, UserTier, Voice, Difficulty } from '../types';
import { TRAINING_PLANS } from '../plans';
import CallSetupModal from './CallSetupModal';

const CheckCircleIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
        <path fillRule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12Zm13.36-1.814a.75.75 0 1 0-1.06-1.06l-3.103 3.103-1.537-1.537a.75.75 0 0 0-1.06 1.06l2.067 2.067a.75.75 0 0 0 1.06 0l3.633-3.633Z" clipRule="evenodd" />
    </svg>
);

const LockClosedIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
        <path fillRule="evenodd" d="M12 1.5a5.25 5.25 0 0 0-5.25 5.25v3a3 3 0 0 0-3 3v6.75a3 3 0 0 0 3 3h10.5a3 3 0 0 0 3-3v-6.75a3 3 0 0 0-3-3v-3A5.25 5.25 0 0 0 12 1.5Zm-3.75 5.25a3.75 3.75 0 1 0 7.5 0v3h-7.5v-3Z" clipRule="evenodd" />
    </svg>
);

const PlayCircleIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
        <path fillRule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12Zm14.024-.983a1.125 1.125 0 0 1 0 1.966l-5.603 3.113A1.125 1.125 0 0 1 9 15.113V8.887c0-.857.921-1.4 1.671-.983l5.603 3.113Z" clipRule="evenodd" />
    </svg>
);


interface TrainingPlansProps {
    user: { name: string; tier: UserTier; profession: Profession };
    callHistory: CallRecord[];
    onStartCall: (config: CallConfig) => void;
}

const TrainingPlans: React.FC<TrainingPlansProps> = ({ user, callHistory, onStartCall }) => {
    const [setupConfig, setSetupConfig] = useState<CallConfig | null>(null);
    
    const plansForProfession = TRAINING_PLANS.filter(p => p.profession === user.profession);

    // OPTIMIZATION P2: Pre-compute all scenario scores once (O(n) instead of O(n²))
    const scenarioScores = useMemo(() => {
        const scores = new Map<string, number>();
        const allScenarioIds = new Set(
            callHistory.map(call => call.config?.scenario?.id).filter(Boolean)
        );
        
        allScenarioIds.forEach(scenarioId => {
            const calls = callHistory.filter(call => call.config?.scenario?.id === scenarioId);
            scores.set(scenarioId as string, calls.reduce((max, curr) => 
                Math.max(max, curr.analysis?.score ?? 0), 0
            ));
        });
        
        return scores;
    }, [callHistory]);

    const getBestScoreForScenario = (scenarioId: string): number => {
        return scenarioScores.get(scenarioId) ?? 0;
    };

    const handleStartPlanCall = (scenario: Scenario) => {
        setSetupConfig({
            profession: user.profession,
            scenario: scenario,
            difficulty: Difficulty.Level2, // Default starting difficulty for plans
            personality: Personality.Busy,
            voice: Voice.Zephyr,
        });
    };
    
    const handleSetupConfirm = (finalConfig: CallConfig) => {
        setSetupConfig(null);
        onStartCall(finalConfig);
    };

    return (
        <div className="bg-white/50 backdrop-blur-sm rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-200 animate-fade-in">
            <h2 className="text-2xl font-bold text-emerald-950">Moje tréninkové plány</h2>
            <p className="text-slate-500 mt-2">Postupujte krok za krokem a staňte se mistrem ve svém oboru.</p>

            <div className="mt-8 space-y-8">
                {plansForProfession.length > 0 ? (
                    plansForProfession.map(plan => {
                        let previousStepCompleted = true;

                        return (
                            <div key={plan.id} className="bg-white p-6 rounded-xl ring-1 ring-slate-200 shadow-sm">
                                <h3 className="text-xl font-bold text-slate-800">{plan.title}</h3>
                                <p className="text-slate-500 mt-1">{plan.description}</p>
                                <div className="mt-6 relative space-y-4">
                                    {/* Vertical line */}
                                    <div className="absolute left-5 top-2 bottom-2 w-0.5 bg-slate-200"></div>

                                    {plan.steps.map((step, index) => {
                                        const scenario = SCENARIOS[plan.profession].find(s => s.id === step.scenarioId);
                                        if (!scenario) return null;

                                        const bestScore = getBestScoreForScenario(step.scenarioId);
                                        const isCompleted = bestScore >= step.minScore;
                                        const isLocked = !previousStepCompleted;
                                        
                                        // For the next iteration
                                        if (!isCompleted) {
                                            previousStepCompleted = false;
                                        }

                                        const statusIcon = isLocked ? (
                                            <LockClosedIcon className="w-6 h-6 text-slate-300" />
                                        ) : isCompleted ? (
                                            <CheckCircleIcon className="w-6 h-6 text-emerald-500" />
                                        ) : (
                                            <PlayCircleIcon className="w-6 h-6 text-emerald-500" />
                                        );

                                        return (
                                            <div key={step.scenarioId} className="relative flex items-start gap-4">
                                                <div className={`z-10 w-10 h-10 rounded-full ring-4 ring-white flex items-center justify-center flex-shrink-0 ${isLocked ? 'bg-slate-100' : 'bg-emerald-50'}`}>
                                                    {statusIcon}
                                                </div>
                                                <div className={`pt-1.5 ${isLocked ? 'opacity-50' : ''}`}>
                                                    <h4 className="font-semibold text-slate-800">{scenario.title}</h4>
                                                    <p className="text-sm text-slate-500">{scenario.description}</p>
                                                    
                                                    {!isLocked && !isCompleted && (
                                                        <button 
                                                            onClick={() => handleStartPlanCall(scenario)}
                                                            className="mt-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold py-1.5 px-3 rounded-md transition-colors"
                                                        >
                                                            Zahájit hovor
                                                        </button>
                                                    )}
                                                    
                                                    {!isLocked && bestScore > 0 && (
                                                        <p className="text-xs text-slate-500 mt-2">
                                                            Nejlepší skóre: <span className="font-bold text-slate-700">{bestScore}</span> / {step.minScore} (požadované)
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })
                ) : (
                    <p className="text-slate-400 text-center">Pro vaši profesi zatím nejsou k dispozici žádné tréninkové plány.</p>
                )}
            </div>
            
            {/* Modal Injection */}
            {setupConfig && (
                <CallSetupModal 
                    config={setupConfig} 
                    onClose={() => setSetupConfig(null)} 
                    onConfirm={handleSetupConfirm} 
                />
            )}
        </div>
    );
};

export default TrainingPlans;
