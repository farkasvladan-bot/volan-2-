
import React, { useMemo, useState, useEffect } from 'react';
import { AppView, CallRecord, CORE_SCENARIOS, WeeklyStats } from '../types';
import { db } from '../firebaseConfig';
import { doc, onSnapshot } from 'firebase/firestore';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { auth } from '../firebaseConfig';
import { getWeekStart, getWeeklyStatsId } from '../utils/weeklyStats';

// OPTIMIZATION P1: Move safeFormatDate outside component (doesn't change)
const safeFormatDate = (dateVal: string | number) => {
    try {
        const d = new Date(dateVal);
        if (isNaN(d.getTime())) return "Neznámé datum";
        return d.toLocaleDateString('cs-CZ');
    } catch (e) {
        return "Chyba data";
    }
};

interface DashboardProps {
    history: CallRecord[];
    onNavigate: (view: AppView) => void;
    onClearHistory?: () => void;
}

const Dashboard: React.FC<DashboardProps> = ({ history, onNavigate, onClearHistory }) => {
    // Determine the state of the user
    // SAFARI FIX: Use robust checks
    const hasHistory = history && history.length > 0;
    
    // Get first mission for context
    const firstMission = (CORE_SCENARIOS && CORE_SCENARIOS.length > 0) 
        ? CORE_SCENARIOS[0] 
        : { clientName: 'Klient' };

    // OPTIMIZATION P1: Memoize sliced history to avoid recalculating on every render
    const displayedHistory = useMemo(() => history.slice(0, 5), [history]);

    // Weekly Stats state
    const [weeklyStats, setWeeklyStats] = useState<WeeklyStats | null>(null);
    const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);

    // Load weekly stats
    useEffect(() => {
        if (!auth) return;

        const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
            setCurrentUser(user);
        });

        return () => unsubscribeAuth();
    }, []);

    useEffect(() => {
        if (!currentUser || !db) return;
        
        const weekStart = getWeekStart();
        const statsId = getWeeklyStatsId(currentUser.uid, weekStart);
        const statsRef = doc(db, 'weeklyStats', statsId);
        
        const unsubscribe = onSnapshot(statsRef, (doc) => {
            if (doc.exists()) {
                setWeeklyStats({ id: doc.id, ...doc.data() } as WeeklyStats);
            } else {
                setWeeklyStats(null);
            }
        });
        
        return unsubscribe;
    }, [currentUser, db]);

    // Calculate weekly limit (default 80, can be from branch settings)
    const weeklyLimit = 80;
    const callCount = weeklyStats?.callCount || 0;
    const percentage = Math.min((callCount / weeklyLimit) * 100, 100);

    return (
        <div className="space-y-6 pb-32"> {/* Increased padding for mobile Safari scroll */}
            
            {/* Weekly Stats Progress Bar */}
            {weeklyStats && (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
                    <div className="flex justify-between items-center mb-2">
                        <span className="text-sm font-medium text-slate-700">Tento týden</span>
                        <span className="text-sm font-bold text-slate-800">{callCount}/{weeklyLimit} hovorů</span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-3 mb-2">
                        <div 
                            className={`h-3 rounded-full transition-all ${
                                percentage >= 100 ? 'bg-emerald-600' :
                                percentage >= 90 ? 'bg-amber-500' :
                                percentage >= 70 ? 'bg-blue-500' :
                                'bg-emerald-500'
                            }`}
                            style={{ width: `${percentage}%` }}
                        />
                    </div>
                    {callCount >= weeklyLimit && (
                        <p className="text-emerald-600 font-bold text-sm mt-2">
                            🏆 Perfect Week! Nový týden v pondělí.
                        </p>
                    )}
                    {callCount >= 72 && callCount < weeklyLimit && (
                        <p className="text-amber-600 text-sm mt-2">
                            ⚠️ Už jen {weeklyLimit - callCount} do Perfect Week!
                        </p>
                    )}
                    {callCount >= 56 && callCount < 72 && (
                        <p className="text-blue-600 text-sm mt-2">
                            📈 {callCount}/{weeklyLimit} - skvělé tempo!
                        </p>
                    )}
                </div>
            )}
            
            {/* UNIFIED HERO CARD - Always Visible */}
            {/* This replaces the conditional rendering that hid the 'Start Career' card */}
            <div 
                className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-lg shadow-slate-200/50 relative overflow-hidden group cursor-pointer transition-transform hover:scale-[1.01]" 
                onClick={() => onNavigate(AppView.Simulator)}
            >
                 {/* Decorative Background Elements */}
                <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl -mr-20 -mt-20 transition-opacity group-hover:bg-emerald-500/20 pointer-events-none"></div>
                <div className="absolute bottom-0 left-0 w-48 h-48 bg-blue-500/10 rounded-full blur-3xl -ml-10 -mb-10 pointer-events-none"></div>

                <div className="relative z-10 flex flex-col md:flex-row items-center gap-6 text-center md:text-left">
                    {/* Icon */}
                    <div className={`w-20 h-20 rounded-2xl flex items-center justify-center text-4xl shadow-inner shrink-0 ${hasHistory ? 'bg-indigo-50 text-indigo-600' : 'bg-emerald-50 text-emerald-600'}`}>
                        {hasHistory ? '🎯' : '🚀'}
                    </div>
                    
                    {/* Content */}
                    <div className="flex-1">
                        <div className="flex items-center justify-center md:justify-start gap-2 mb-2">
                             <span className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${hasHistory ? 'bg-indigo-100 text-indigo-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                {hasHistory ? 'Další Mise' : 'Začněte Zde'}
                             </span>
                        </div>
                        <h2 className="text-2xl md:text-3xl font-black text-slate-800 mb-2 leading-tight">
                            {hasHistory ? 'Pokračovat v Tréninku' : 'Začněte Svou Kariéru'}
                        </h2>
                        <p className="text-slate-500 text-sm md:text-base leading-relaxed max-w-xl">
                            {hasHistory 
                                ? `Máte za sebou ${history.length} hovorů. Trh se mění, udržujte se ve formě a zkuste překonat své skóre.`
                                : `Váš první klient je ${firstMission.clientName}. Prodává nemovitost a myslí si, že vás nepotřebuje. Přesvědčte ho.`
                            }
                        </p>
                    </div>

                    {/* Button */}
                    <div className="shrink-0 mt-4 md:mt-0">
                        <button 
                            className={`px-8 py-4 rounded-full font-bold text-white shadow-xl flex items-center gap-3 transition-all transform group-hover:scale-105 ${hasHistory ? 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-200' : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200'}`}
                        >
                            <span>{hasHistory ? 'Jít na Scénáře' : 'Zahájit První Hovor'}</span>
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                                <path fillRule="evenodd" d="M12.97 3.97a.75.75 0 0 1 1.06 0l7.5 7.5a.75.75 0 0 1 0 1.06l-7.5 7.5a.75.75 0 1 1-1.06-1.06l6.22-6.22H3a.75.75 0 0 1 0-1.5h16.19l-6.22-6.22a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
                            </svg>
                        </button>
                    </div>
                </div>
            </div>

            {/* Quick Actions Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div 
                    onClick={() => onNavigate(AppView.ObjectionGauntlet)}
                    className="bg-amber-50 border border-amber-200 rounded-2xl p-6 cursor-pointer hover:bg-amber-100 transition-colors relative group"
                >
                    <div className="absolute top-6 right-6 text-amber-500 group-hover:scale-110 transition-transform">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-8 h-8">
                            <path fillRule="evenodd" d="M14.615 1.595a.75.75 0 0 1 .359.852L12.982 9.75h7.268a.75.75 0 0 1 .548 1.262l-10.5 11.25a.75.75 0 0 1-1.272-.71l1.992-7.302H3.75a.75.75 0 0 1-.548-1.262l10.5-11.25a.75.75 0 0 1 .914-.143Z" clipRule="evenodd" />
                        </svg>
                    </div>
                    <h3 className="text-lg font-bold text-amber-900 mb-1">Námitková Palba ⚡</h3>
                    <p className="text-amber-700 text-sm opacity-90">Rychlý dril reakcí. 120 sekund pod tlakem.</p>
                </div>

                <div 
                    onClick={() => onNavigate(AppView.Knowledge)}
                    className="bg-indigo-50 border border-indigo-200 rounded-2xl p-6 cursor-pointer hover:bg-indigo-100 transition-colors relative group"
                >
                    <div className="absolute top-6 right-6 text-indigo-500 group-hover:scale-110 transition-transform">
                       <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-8 h-8">
                          <path d="M11.25 4.533A9.707 9.707 0 0 0 6 3.75a9.707 9.707 0 0 0-5.25.783v13.283A3.75 3.75 0 0 1 6 17.25a3.75 3.75 0 0 1 5.25 1.317V4.533Z" />
                          <path d="M12.75 4.533V18.567A3.75 3.75 0 0 1 18 17.25a3.75 3.75 0 0 1 5.25.567V4.533a9.707 9.707 0 0 0-5.25-.783 9.707 9.707 0 0 0-5.25.783Z" />
                        </svg>
                    </div>
                    <h3 className="text-lg font-bold text-indigo-900 mb-1">Znalostní Báze 📚</h3>
                    <p className="text-indigo-700 text-sm opacity-90">Metodika 2026 a vzorové scénáře.</p>
                </div>
            </div>

            {/* Recent History - Only if history exists */}
            {hasHistory && (
                <div>
                    <div className="flex items-center justify-between mb-4 px-1">
                        <h3 className="text-lg font-bold text-slate-800">Historie ({history.length}/15)</h3>
                        <div className="flex gap-2">
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    const exportData = {
                                        exportDate: new Date().toISOString(),
                                        totalCalls: history.length,
                                        calls: history.map(call => ({
                                            ...call,
                                            audioUrl: undefined // Don't export audio URLs
                                        }))
                                    };
                                    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
                                    const url = URL.createObjectURL(blob);
                                    const a = document.createElement('a');
                                    a.href = url;
                                    a.download = `volan-historie-${new Date().toISOString().split('T')[0]}.json`;
                                    a.click();
                                    URL.revokeObjectURL(url);
                                }}
                                className="text-xs px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold transition-colors flex items-center gap-1"
                            >
                                📥 Stáhnout
                            </button>
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    if (window.confirm('Opravdu chcete smazat celou historii? Tuto akci nelze vrátit zpět.')) {
                                        if (onClearHistory) {
                                            onClearHistory();
                                        } else {
                                            // Fallback for isolated usage
                                            try {
                                                localStorage.removeItem('volan_history');
                                                window.location.reload();
                                            } catch (err) {
                                                console.error("Failed to clear history", err);
                                            }
                                        }
                                    }
                                }}
                                className="text-xs px-3 py-1.5 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg font-semibold transition-colors flex items-center gap-1"
                            >
                                🗑️ Vyčistit
                            </button>
                        </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                        {displayedHistory.map((call, idx) => (
                            <div key={call.id || idx} onClick={() => {
                                // Navigate to analysis view with this call
                                onNavigate(AppView.Analysis);
                                // Store the call ID in sessionStorage for App.tsx to pick up
                                sessionStorage.setItem('volan_view_call_id', call.id);
                            }} className="p-4 border-b border-slate-100 last:border-0 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer group">
                                <div className="flex items-center gap-4">
                                    <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0 shadow-sm ${
                                        (call.analysis?.score || 0) >= 7 ? 'bg-emerald-100 text-emerald-700' : 
                                        (call.analysis?.score || 0) >= 5 ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700'
                                    }`}>
                                        {(call.analysis?.score || 0) >= 9 ? 'S' : 
                                         (call.analysis?.score || 0) >= 7 ? 'A' : 
                                         (call.analysis?.score || 0) >= 5 ? 'B' : 
                                         (call.analysis?.score || 0) >= 3 ? 'C' : 'F'}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-bold text-slate-800 text-sm truncate group-hover:text-emerald-700 transition-colors">{call.scenarioTitle}</p>
                                        <p className="text-xs text-slate-500 truncate">
                                            {safeFormatDate(call.date)} • {Math.floor((call.duration || 0) / 60)}m {(call.duration || 0) % 60}s
                                            {idx === 0 && call.audioUrl && ' • 🔊'}
                                        </p>
                                    </div>
                                </div>
                                <div className="text-right pl-2">
                                    <span className={`font-black text-lg ${
                                        (call.analysis?.score || 0) >= 7 ? 'text-emerald-600' : 
                                        (call.analysis?.score || 0) >= 5 ? 'text-amber-500' : 'text-rose-500'
                                    }`}>
                                        {call.analysis?.score !== undefined ? `${call.analysis.score}/10` : '?'}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export default Dashboard;
