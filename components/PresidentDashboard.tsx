import React, { useState, useEffect, useRef } from 'react';
import { AppView, User, Branch } from '../types';
import { db, functions } from '../firebaseConfig';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

interface PresidentDashboardProps {
    user: User;
    onNavigate: (view: AppView) => void;
    onViewDirector?: (directorId: string) => void;
    onViewBranch?: (branchId: string) => void;
    onViewMakler?: (maklerId: string) => void;
    viewingPresidentId?: string | null; // NEW: Support for impersonation
}

interface DirectorStats {
    director: User;
    branchCount: number;
    maklerCount: number;
    callCount: number;
    avgScore: number;
}

const PresidentDashboard: React.FC<PresidentDashboardProps> = ({ user, onNavigate, onViewDirector, onViewBranch, onViewMakler, viewingPresidentId }) => {
    const [directors, setDirectors] = useState<User[]>([]);
    const [directorStats, setDirectorStats] = useState<DirectorStats[]>([]);
    const [branches, setBranches] = useState<Branch[]>([]);
    const [maklers, setMaklers] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);
    const [totalCalls, setTotalCalls] = useState(0);
    const [avgScore, setAvgScore] = useState(0);

    // Target President determined by impersonation or current user
    const targetPresidentId = viewingPresidentId || user.id;

    // Add Director Modal State
    const [showAddDirectorModal, setShowAddDirectorModal] = useState(false);
    const [newDirectorName, setNewDirectorName] = useState('');
    const [newDirectorEmail, setNewDirectorEmail] = useState('');
    const [isCreatingDirector, setIsCreatingDirector] = useState(false);

    // Refs for scrolling
    const directorsRef = useRef<HTMLDivElement>(null);
    const branchesRef = useRef<HTMLDivElement>(null);
    const maklersRef = useRef<HTMLDivElement>(null);

    const scrollToSection = (ref: React.RefObject<HTMLDivElement>) => {
        if (ref.current) {
            ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    const handleCreateDirector = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newDirectorName || !newDirectorEmail) return;

        try {
            setIsCreatingDirector(true);
            const createDirectorFn = httpsCallable(functions, 'createDirector');
            
            await createDirectorFn({
                email: newDirectorEmail,
                displayName: newDirectorName,
                presidentId: targetPresidentId // Use target ID (usually self)
            });

            alert(`Ředitel ${newDirectorName} byl vytvořen a pozvánka odeslána na ${newDirectorEmail}.`);
            
            // Reset and refresh (simple page reload for now to fetch new data)
            setShowAddDirectorModal(false);
            setNewDirectorName('');
            setNewDirectorEmail('');
            window.location.reload(); 

        } catch (error: any) {
            console.error('Error creating director:', error);
            alert('Chyba při vytváření ředitele: ' + (error.message || 'Neznámá chyba'));
        } finally {
            setIsCreatingDirector(false);
        }
    };

    useEffect(() => {
        if (!db) return;
        // Allow if role is president OR if we are impersonating (admin viewing president)
        const isAuthorized = user.role === 'president' || (user.role === 'admin' && viewingPresidentId);
        if (!isAuthorized) return;

        const loadData = async () => {
            try {
                setLoading(true);

                // 1. Načti všechny ředitele (Prezident vidí VŠECHNY, ne jen své)
                const directorsQuery = query(
                    collection(db, 'users'),
                    where('role', '==', 'director')
                );
                
                const directorsSnapshot = await getDocs(directorsQuery);
                const directorsData = directorsSnapshot.docs.map(doc => ({
                    ...doc.data(),
                    id: doc.id
                })) as User[];
                setDirectors(directorsData);

                // 2. Načti všechny pobočky (přes ředitele)
                let allBranches: Branch[] = [];
                
                for (const director of directorsData) {
                    const branchesQuery = query(
                        collection(db, 'branches'),
                        where('directorId', '==', director.id)
                    );
                    const branchesSnapshot = await getDocs(branchesQuery);
                    const branchesData = branchesSnapshot.docs.map(doc => ({
                        ...doc.data(),
                        id: doc.id
                    })) as Branch[];
                    allBranches = [...allBranches, ...branchesData];
                }
                setBranches(allBranches);

                // 3. Načti všechny makléře (přes pobočky)
                const branchIdsForMaklers = allBranches.map(b => b.id);
                let allMaklers: User[] = [];
                
                for (const branchId of branchIdsForMaklers) {
                    const maklersQuery = query(
                        collection(db, 'users'),
                        where('role', '==', 'makler'),
                        where('branchId', '==', branchId)
                    );
                    const maklersSnapshot = await getDocs(maklersQuery);
                    const maklersData = maklersSnapshot.docs.map(doc => ({
                        ...doc.data(),
                        id: doc.id
                    })) as User[];
                    allMaklers = [...allMaklers, ...maklersData];
                }
                setMaklers(allMaklers);

                // 4. Načti statistiky pro každého ředitele
                const statsPromises = directorsData.map(async (director) => {
                    // Pobočky ředitele
                    const directorBranchesQuery = query(
                        collection(db, 'branches'),
                        where('directorId', '==', director.id)
                    );
                    const directorBranchesSnapshot = await getDocs(directorBranchesQuery);
                    const directorBranches = directorBranchesSnapshot.docs.map(doc => doc.id);
                    const branchCount = directorBranches.length;

                    // Makléři ředitele
                    let maklerCount = 0;
                    for (const branchId of directorBranches) {
                        const maklersQuery = query(
                            collection(db, 'users'),
                            where('role', '==', 'makler'),
                            where('branchId', '==', branchId)
                        );
                        const maklersSnapshot = await getDocs(maklersQuery);
                        maklerCount += maklersSnapshot.size;
                    }

                    // Hovory ředitele - načti z calls kolekce přes všechny pobočky
                    let allCalls: any[] = [];
                    for (const branchId of directorBranches) {
                        const callsQuery = query(
                            collection(db, 'calls'),
                            where('branchId', '==', branchId)
                        );
                        const callsSnapshot = await getDocs(callsQuery);
                        const calls = callsSnapshot.docs.map(doc => doc.data());
                        allCalls = [...allCalls, ...calls];
                    }
                    const callCount = allCalls.length;
                    const totalScore = allCalls.reduce((sum, call) => sum + (call.score || 0), 0);
                    const avgScore = callCount > 0 ? totalScore / callCount : 0;

                    return {
                        director,
                        branchCount,
                        maklerCount,
                        callCount,
                        avgScore
                    } as DirectorStats;
                });

                const stats = await Promise.all(statsPromises);
                setDirectorStats(stats);

                // 5. Celkové statistiky - načti všechny hovory přes všechny pobočky
                let allCalls: any[] = [];
                for (const branch of allBranches) {
                    const callsQuery = query(
                        collection(db, 'calls'),
                        where('branchId', '==', branch.id)
                    );
                    const callsSnapshot = await getDocs(callsQuery);
                    const calls = callsSnapshot.docs.map(doc => doc.data());
                    allCalls = [...allCalls, ...calls];
                }
                
                const totalCallCount = allCalls.length;
                const totalScoreSum = allCalls.reduce((sum, call) => sum + (call.score || 0), 0);
                const avgScoreValue = totalCallCount > 0 ? totalScoreSum / totalCallCount : 0;
                
                setTotalCalls(totalCallCount);
                setAvgScore(avgScoreValue);

            } catch (error) {
                console.error('Error loading president dashboard data:', error);
            } finally {
                setLoading(false);
            }
        };

        loadData();
    }, [user, db]);

    if (loading) {
        return (
            <div className="space-y-6 pb-32">
                <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-lg">
                    <h1 className="text-3xl font-black text-slate-800 mb-4">👑 Prezident Sítě</h1>
                    <p className="text-slate-600">Načítání dat...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-32">
            <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-lg">
                <h1 className="text-3xl font-black text-slate-800 mb-4">👑 Prezident Sítě</h1>
                <p className="text-slate-600 mb-6">
                    Přehled všech ředitelů, poboček a makléřů.
                </p>

                {/* Statistiky */}
                {/* Statistiky */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                    <div 
                        className="bg-slate-50 rounded-xl p-4 cursor-pointer hover:bg-slate-100 transition-colors border border-slate-100"
                        onClick={() => scrollToSection(directorsRef)}
                    >
                        <div className="text-2xl font-black text-slate-800">{directors.length}</div>
                        <div className="text-sm text-slate-600">Ředitelů</div>
                    </div>
                    <div 
                        className="bg-slate-50 rounded-xl p-4 cursor-pointer hover:bg-slate-100 transition-colors border border-slate-100"
                        onClick={() => scrollToSection(branchesRef)}
                    >
                        <div className="text-2xl font-black text-slate-800">{branches.length}</div>
                        <div className="text-sm text-slate-600">Poboček</div>
                    </div>
                    <div 
                        className="bg-slate-50 rounded-xl p-4 cursor-pointer hover:bg-slate-100 transition-colors border border-slate-100"
                        onClick={() => scrollToSection(maklersRef)}
                    >
                        <div className="text-2xl font-black text-slate-800">{maklers.length}</div>
                        <div className="text-sm text-slate-600">Makléřů</div>
                    </div>
                </div>

                {/* Seznam ředitelů */}
                <div className="mt-8" ref={directorsRef}>
                    <h2 className="text-xl font-bold text-slate-800 mb-4">📊 Ředitelé</h2>
                    {directorStats.length === 0 ? (
                        <div className="p-4 bg-slate-50 rounded-xl text-slate-500">
                            Zatím nejsou žádní ředitelé.
                        </div>
                    ) : (
                        <div className="space-y-3">
                             {/* Add Director Button */}
                            <button
                                onClick={() => setShowAddDirectorModal(true)}
                                className="w-full bg-slate-50 border-2 border-dashed border-slate-300 rounded-xl p-4 flex items-center justify-center text-slate-500 hover:text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50 transition-all group"
                            >
                                <span className="font-bold text-lg group-hover:scale-110 transition-transform">➕ Přidat Ředitele</span>
                            </button>

                            {directorStats.map((stat) => (
                                <div
                                    key={stat.director.id}
                                    className="bg-slate-50 rounded-xl p-4 hover:bg-slate-100 transition-colors cursor-pointer border border-slate-200"
                                    onClick={() => {
                                        if (onViewDirector) {
                                            onViewDirector(stat.director.id);
                                        }
                                    }}
                                >
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <div className="font-bold text-slate-800">
                                                {stat.director.displayName}
                                            </div>
                                            <div className="text-sm text-slate-600 mt-1">
                                                {stat.branchCount} poboček • {stat.maklerCount} makléřů
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <div className="text-sm text-slate-500">
                                                {stat.callCount} hovorů
                                            </div>
                                            <div className="text-sm text-slate-500">
                                                Ø {stat.avgScore > 0 ? stat.avgScore.toFixed(1) : '0'} skóre
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Seznam poboček */}
                {branches.length > 0 && (
                    <div className="mt-8" ref={branchesRef}>
                        <h2 className="text-xl font-bold text-slate-800 mb-4">🏢 Pobočky ({branches.length})</h2>
                        <div className="space-y-2">
                            {branches.map((branch) => (
                                <div
                                    key={branch.id}
                                    className="bg-slate-50 rounded-xl p-3 hover:bg-slate-100 transition-colors cursor-pointer border border-slate-200"
                                    onClick={() => {
                                        if (onViewBranch) {
                                            onViewBranch(branch.id);
                                        }
                                    }}
                                >
                                    <div className="font-medium text-slate-800">
                                        {branch.name}
                                    </div>
                                    <div className="text-xs text-slate-500 mt-1">
                                        {branch.inviteCode}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Seznam makléřů */}
                {maklers.length > 0 && (
                    <div className="mt-8" ref={maklersRef}>
                        <h2 className="text-xl font-bold text-slate-800 mb-4">👥 Makléři ({maklers.length})</h2>
                        <div className="space-y-2">
                            {maklers.map((makler) => (
                                <div
                                    key={makler.id}
                                    className="bg-slate-50 rounded-xl p-3 hover:bg-slate-100 transition-colors cursor-pointer border border-slate-200"
                                    onClick={() => {
                                        if (onViewMakler) {
                                            onViewMakler(makler.id);
                                        }
                                    }}
                                >
                                    <div className="font-medium text-slate-800">
                                        {makler.displayName}
                                    </div>
                                    <div className="text-xs text-slate-500 mt-1">
                                        {makler.email}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>


            {/* Add Director Modal */}
            {showAddDirectorModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl">
                        <h3 className="text-xl font-bold text-slate-800 mb-4">Přidat Ředitele</h3>
                        <p className="text-sm text-slate-500 mb-6">
                            Vytvoříte nový účet ředitele, který bude spadat pod vás.
                            Na email mu přijde pozvánka s instrukcemi.
                        </p>
                        <form onSubmit={handleCreateDirector} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Jméno a Příjmení
                                </label>
                                <input
                                    type="text"
                                    value={newDirectorName}
                                    onChange={(e) => setNewDirectorName(e.target.value)}
                                    placeholder="Jan Novák"
                                    required
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Email
                                </label>
                                <input
                                    type="email"
                                    value={newDirectorEmail}
                                    onChange={(e) => setNewDirectorEmail(e.target.value)}
                                    placeholder="jan.novak@email.cz"
                                    required
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                />
                            </div>
                            <div className="flex gap-3 mt-6">
                                <button
                                    type="submit"
                                    disabled={isCreatingDirector}
                                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-lg transition-colors disabled:opacity-50"
                                >
                                    {isCreatingDirector ? 'Vytvářím...' : 'Vytvořit a Pozvat'}
                                </button>
                                <button
                                    type="button"
                                    disabled={isCreatingDirector}
                                    onClick={() => {
                                        setShowAddDirectorModal(false);
                                        setNewDirectorName('');
                                        setNewDirectorEmail('');
                                    }}
                                    className="flex-1 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold py-2 px-4 rounded-lg transition-colors"
                                >
                                    Zrušit
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PresidentDashboard;
