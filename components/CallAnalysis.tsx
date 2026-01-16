
import React, { useEffect, useState, useRef } from 'react';
import { CallRecord, AnalysisResult } from '../types';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { getApp } from 'firebase/app';

interface CallAnalysisProps {
    record: CallRecord;
    onAnalysisComplete: (result: AnalysisResult) => void;
    onBack: () => void;
}

// Helper for Grades (0-10 scale)
const getGrade = (score: number) => {
    if (score >= 9) return { letter: 'S', color: 'text-yellow-500', bg: 'bg-yellow-50', label: 'LEGENDARY' };
    if (score >= 7) return { letter: 'A', color: 'text-emerald-500', bg: 'bg-emerald-50', label: 'EXCELLENT' };
    if (score >= 5) return { letter: 'B', color: 'text-sky-500', bg: 'bg-sky-50', label: 'GOOD' };
    if (score >= 3) return { letter: 'C', color: 'text-amber-500', bg: 'bg-amber-50', label: 'AVERAGE' };
    return { letter: 'F', color: 'text-rose-500', bg: 'bg-rose-50', label: 'ROOKIE' };
};

const CallAnalysis: React.FC<CallAnalysisProps> = ({ record, onAnalysisComplete, onBack }) => {
    const [analysis, setAnalysis] = useState<AnalysisResult | null>(record.analysis || null);
    const [loading, setLoading] = useState(!record.analysis);
    const [error, setError] = useState<string | null>(null);
    const [retryCount, setRetryCount] = useState(0);
    
    // Ref to track if analysis is currently being fetched to prevent double calls in Strict Mode
    const analysisInProgress = useRef(false);

    useEffect(() => {
        let isMounted = true;

        // If analysis already exists, don't generate again (P1.2 caching)
        if (record.analysis) {
            setAnalysis(record.analysis);
            setLoading(false);
            return;
        }
        
        // If analysis is already in local state, use it
        if (analysis) {
            setLoading(false);
            return;
        }

        // Prevent double invocation
        if (analysisInProgress.current) return;
        analysisInProgress.current = true;

        const generate = async () => {
            if (isMounted) {
                setLoading(true);
                setError(null);
            }
            
            try {
                // P1.1: Call server-side analyzeCall function instead of direct Gemini API
                const functions = getFunctions(getApp());
                const analyzeCallFn = httpsCallable(functions, 'analyzeCall');
                
                const response = await analyzeCallFn({
                    callId: record.id,
                    transcript: record.transcript,
                    scenarioTitle: record.scenarioTitle,
                    config: record.config
                });
                
                const data = response.data as { analysis: AnalysisResult; cached: boolean };
                const result = data.analysis;
                
                if (data.cached) {
                    console.log('✅ Analysis loaded from cache');
                }

                if (isMounted) {
                    setAnalysis(result);
                    onAnalysisComplete(result);
                }

            } catch (err: any) {
                console.error("Analysis generation error:", err);
                if (isMounted) {
                    const errorMsg = err.message || "Trenér si dal pauzu na kafe (Chyba spojení nebo analýzy).";
                    setError(errorMsg);
                }
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
                analysisInProgress.current = false;
            }
        };

        generate();

        return () => { isMounted = false; };
    }, [record.id, retryCount]); // Add retryCount dependency

    const handleRetry = () => {
        analysisInProgress.current = false; // Reset lock
        setRetryCount(prev => prev + 1); // Trigger effect
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-full animate-pulse min-h-[50vh]">
                <div className="w-16 h-16 border-4 border-emerald-200 border-t-emerald-500 rounded-full animate-spin mb-4"></div>
                <p className="text-emerald-800 font-bold text-lg">Volan Robotič přemýšlí...</p>
                <p className="text-emerald-600/60 text-sm mt-2">Ignoruji chyby přepisu, hledám obchodního ducha.</p>
            </div>
        );
    }

    if (error || !analysis) {
        const isApiKeyError = error?.includes("API klíč chybí");
        return (
            <div className="flex flex-col items-center justify-center h-full p-8 text-center min-h-[50vh]">
                <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 max-w-md shadow-sm">
                    <p className="text-rose-600 font-bold mb-2">Chyba analýzy</p>
                    <p className="text-slate-600 mb-6 text-sm">{error || "Nepodařilo se načíst data."}</p>
                    <div className="flex gap-3 justify-center">
                        <button 
                            onClick={onBack} 
                            className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold py-2 px-6 rounded-full transition-colors"
                        >
                            Zpět na přehled
                        </button>
                        {isApiKeyError ? (
                            <button 
                                onClick={() => {
                                    // Redirect to login by reloading app (will check auth state)
                                    window.location.reload();
                                }}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2 px-6 rounded-full transition-colors shadow-lg shadow-emerald-200"
                            >
                                Zpět do přihlášení
                            </button>
                        ) : (
                            <button 
                                onClick={handleRetry} 
                                className="bg-rose-600 hover:bg-rose-700 text-white font-semibold py-2 px-6 rounded-full transition-colors shadow-lg shadow-rose-200"
                            >
                                Zkusit znovu
                            </button>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    const grade = getGrade(analysis.score);
    const criteria = analysis.criteria || [];

    return (
        <div className="max-w-4xl mx-auto animate-fade-in">
            <button onClick={onBack} className="mb-6 text-slate-500 hover:text-emerald-600 flex items-center gap-2 transition-colors font-medium">
                ← Zpět na přehled
            </button>

            {/* Ethics Violation Banner */}
            {analysis.ethicsViolation && (
                <div className="bg-rose-600 text-white p-6 rounded-2xl mb-6 border-2 border-rose-700 shadow-lg">
                    <div className="flex items-start gap-4">
                        <div className="text-3xl shrink-0">⚠️</div>
                        <div>
                            <h3 className="font-black text-xl mb-2">ETICKÉ PORUŠENÍ: Lhaní o kupci</h3>
                            <p className="text-rose-50 leading-relaxed">
                                Makléř řekl "mám kupce" bez konkrétních detailů. To je neetické a poškozuje důvěru v celé odvětví. 
                                Nikdy nelžete o kupci - místo toho prodejte hodnotu (data, analýza, expertise).
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Score Header */}
            <div className="bg-white rounded-3xl shadow-xl border border-slate-100 overflow-hidden mb-8">
                <div className="p-8 sm:p-10">
                    {/* Score Gauge */}
                    <div className="flex flex-col sm:flex-row items-center gap-8 sm:gap-12 mb-8">
                        {/* Large Score Number */}
                        <div className="flex flex-col items-center">
                            <div className={`w-40 h-40 rounded-full flex flex-col items-center justify-center ${grade.bg} ${grade.color} shadow-inner border-4 border-white ring-4 ring-slate-100`}>
                                <span className="text-7xl font-black drop-shadow-sm">{analysis.score}</span>
                                <span className="text-xs font-bold tracking-widest uppercase mt-1 bg-white/50 px-3 py-1 rounded-full">/10</span>
                            </div>
                            <div className="mt-4 text-center">
                                <span className={`text-lg font-black ${grade.color}`}>{grade.label}</span>
                                <span className={`text-4xl font-black block ${grade.color}`}>{grade.letter}</span>
                            </div>
                        </div>
                        
                        <div className="text-center sm:text-left flex-1">
                            <h2 className="text-3xl font-bold text-slate-800 mb-4 leading-tight">{analysis.summary}</h2>
                            <div className="flex items-center justify-center sm:justify-start gap-4">
                                <div>
                                    <span className="block text-xs text-slate-400 uppercase font-bold">Trvání</span>
                                    <span className="text-xl font-mono text-slate-600">{Math.floor(record.duration / 60)}m {record.duration % 60}s</span>
                                </div>
                                <div className="w-px h-8 bg-slate-200"></div>
                                <div>
                                    <span className="block text-xs text-slate-400 uppercase font-bold">Váš čas</span>
                                    <span className="text-xl font-mono text-slate-600">{record.talkRatio || 0}%</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Criteria Progress Bars */}
                    {criteria.length > 0 && (
                        <div className="space-y-4 mb-6">
                            <h3 className="text-lg font-bold text-slate-800 mb-4">Hodnocení podle kritérií</h3>
                            {criteria.map((criterion, idx) => (
                                <div key={idx} className="space-y-2">
                                    <div className="flex justify-between items-center">
                                        <span className="font-semibold text-slate-700">{criterion.name}</span>
                                        <span className="text-sm font-mono text-slate-500">{criterion.score}/2</span>
                                    </div>
                                    <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden">
                                        <div 
                                            className={`h-full transition-all duration-500 ${
                                                criterion.score === 2 ? 'bg-emerald-500' :
                                                criterion.score === 1 ? 'bg-amber-500' : 'bg-rose-500'
                                            }`}
                                            style={{ width: `${(criterion.score / 2) * 100}%` }}
                                        />
                                    </div>
                                    <p className="text-sm text-slate-600">{criterion.note}</p>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
                
                {/* Actionable Tip Banner */}
                <div className="bg-slate-900 p-6 text-white flex items-start gap-4">
                    <div className="bg-amber-500 p-2 rounded-lg shrink-0 mt-1">
                         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 text-white"><path d="M12 18a3.75 3.75 0 01-3.75-3.75V5.25a3.75 3.75 0 017.5 0v9a3.75 3.75 0 01-3.75 3.75z" /><path d="M19.5 10.5a.75.75 0 00-1.5 0 6.75 6.75 0 01-12 0 .75.75 0 00-1.5 0 8.25 8.25 0 008.053 8.238A.75.75 0 0112 19.5a.75.75 0 01-.203-.762A8.25 8.25 0 0019.5 10.5z" /></svg>
                    </div>
                    <div>
                        <p className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-1">Pro příště:</p>
                        <p className="text-lg font-medium leading-relaxed">"{analysis.actionableTip}"</p>
                    </div>
                </div>
            </div>

            {/* Audio Player - Only for last call */}
            {record.audioUrl ? (
                <div className="bg-white p-6 rounded-2xl border border-slate-200 mb-8 shadow-sm">
                    <h3 className="font-bold text-slate-800 mb-3 flex items-center gap-2">
                         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 text-emerald-600"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.805l-1.067 3.557a1.704 1.704 0 0 0 1.703 2.138h3.966l4.5 4.5c.944.945 2.56.276 2.56-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 1 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.06Z" /></svg>
                         🔊 Záznam hovoru
                    </h3>
                    <audio controls src={record.audioUrl} className="w-full rounded-lg bg-slate-50" />
                </div>
            ) : (
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-8">
                    <p className="text-sm text-slate-500 italic">
                        Audio není k dispozici (uloženo jen pro poslední hovor)
                    </p>
                </div>
            )}

            {/* Grid Details */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-emerald-50 rounded-2xl p-6 border border-emerald-100">
                    <h3 className="font-bold text-emerald-800 mb-4 flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clipRule="evenodd" /></svg>
                        Co bylo super
                    </h3>
                    <ul className="space-y-3">
                        {analysis.strengths.map((s, i) => (
                            <li key={i} className="flex items-start gap-2 text-emerald-900 text-sm">
                                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                                {s}
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="bg-rose-50 rounded-2xl p-6 border border-rose-100">
                    <h3 className="font-bold text-rose-800 mb-4 flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" /></svg>
                        Pozor na tohle
                    </h3>
                    <ul className="space-y-3">
                        {analysis.weaknesses.map((w, i) => (
                            <li key={i} className="flex items-start gap-2 text-rose-900 text-sm">
                                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"></span>
                                {w}
                            </li>
                        ))}
                    </ul>
                </div>
            </div>

            {/* Transcript Toggle */}
            <div className="mt-8 border-t border-slate-200 pt-8">
                <h3 className="font-bold text-slate-800 mb-4">Přepis hovoru (bez úprav)</h3>
                <div className="bg-slate-50 rounded-xl p-4 max-h-60 overflow-y-auto border border-slate-200 space-y-3">
                    {record.transcript && record.transcript.length > 0 ? (
                        record.transcript.map((t, i) => (
                            <div key={i} className={`flex gap-3 ${t.speaker === 'user' ? 'flex-row-reverse' : ''}`}>
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${t.speaker === 'user' ? 'bg-indigo-100 text-indigo-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                    {t.speaker === 'user' ? 'TY' : 'AI'}
                                </div>
                                <div className={`p-3 rounded-2xl text-sm max-w-[80%] ${t.speaker === 'user' ? 'bg-indigo-600 text-white rounded-tr-none' : 'bg-white text-slate-700 border border-slate-200 rounded-tl-none'}`}>
                                    {t.text}
                                </div>
                            </div>
                        ))
                    ) : (
                         <p className="text-slate-400 text-sm italic text-center">Přepis hovoru není k dispozici (hovor byl příliš krátký nebo došlo k chybě).</p>
                    )}
                </div>
            </div>
             <style>{` .animate-fade-in { animation: fadeIn .5s ease-out; } @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } } `}</style>
        </div>
    );
};

export default CallAnalysis;
