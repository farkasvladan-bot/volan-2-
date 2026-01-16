import React, { useState, useEffect } from 'react';
import { AppView, User, Branch } from '../types';
import { db } from '../firebaseConfig';
import { collection, query, where, getDocs, addDoc, serverTimestamp, doc, getDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';

interface DirectorDashboardProps {
    user: User;
    onNavigate: (view: AppView) => void;
    viewingDirectorId?: string | null; // Pokud je nastaveno, zobrazí se tento ředitel (pro prezidenta/admina)
    onViewBranch?: (branchId: string) => void;
    onViewMakler?: (maklerId: string) => void;
    onBack?: () => void;
}

interface BranchStats {
    branch: Branch;
    vp?: User;
    maklerCount: number;
    callCount: number;
    avgScore: number;
}

const DirectorDashboard: React.FC<DirectorDashboardProps> = ({ 
    user, 
    onNavigate, 
    viewingDirectorId, 
    onViewBranch, 
    onViewMakler, 
    onBack 
}) => {
    const [branches, setBranches] = useState<Branch[]>([]);
    const [branchStats, setBranchStats] = useState<BranchStats[]>([]);
    const [maklers, setMaklers] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);
    const [totalCalls, setTotalCalls] = useState(0);
    const [avgScore, setAvgScore] = useState(0);
    const [viewingDirector, setViewingDirector] = useState<User | null>(null);

    const [showCreateBranch, setShowCreateBranch] = useState(false);
    const [branchName, setBranchName] = useState('');
    const [vpEmail, setVpEmail] = useState('');
    const [vpName, setVpName] = useState('');
    const [refreshKey, setRefreshKey] = useState(0);

    // Edit Branch State
    const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
    const [showEditBranchModal, setShowEditBranchModal] = useState(false);
    const [editBranchName, setEditBranchName] = useState('');

    useEffect(() => {
        // Pokud je viewingDirectorId nastaveno, načti data pro toho ředitele
        const directorId = viewingDirectorId || user.id;
        if (!db || !directorId) return;
        
        // Pokud je viewing mode, načti data ředitele
        if (viewingDirectorId && viewingDirectorId !== user.id) {
            const loadViewingDirector = async () => {
                try {
                    const directorDocRef = doc(db, 'users', viewingDirectorId);
                    const directorDoc = await getDoc(directorDocRef);
                    if (directorDoc.exists()) {
                        setViewingDirector({ ...directorDoc.data(), id: directorDoc.id } as User);
                    }
                } catch (error) {
                    console.error('Error loading viewing director:', error);
                }
            };
            loadViewingDirector();
        }

        const loadData = async () => {
            try {
                setLoading(true);

                // 1. Načti pobočky ředitele
                const branchesQuery = query(
                    collection(db, 'branches'),
                    where('directorId', '==', directorId)
                );
                const branchesSnapshot = await getDocs(branchesQuery);
                const branchesData = branchesSnapshot.docs.map(doc => ({
                    ...doc.data(),
                    id: doc.id
                })) as Branch[];
                setBranches(branchesData);

                // 2. Načti všechny makléře (přes všechny pobočky ředitele)
                let allMaklers: User[] = [];
                
                for (const branch of branchesData) {
                    const maklersQuery = query(
                        collection(db, 'users'),
                        where('role', '==', 'makler'),
                        where('branchId', '==', branch.id)
                    );
                    const maklersSnapshot = await getDocs(maklersQuery);
                    const maklersData = maklersSnapshot.docs.map(doc => ({
                        ...doc.data(),
                        id: doc.id
                    })) as User[];
                    allMaklers = [...allMaklers, ...maklersData];
                }
                setMaklers(allMaklers);

                // 3. Načti statistiky pro každou pobočku
                const statsPromises = branchesData.map(async (branch) => {
                    // VP pobočky
                    let vp: User | undefined;
                    if (branch.vpUserId) {
                        // Načti VP přímo podle ID
                        const vpDocRef = doc(db, 'users', branch.vpUserId);
                        const vpDoc = await getDoc(vpDocRef);
                        if (vpDoc.exists()) {
                            vp = {
                                ...vpDoc.data(),
                                id: vpDoc.id
                            } as User;
                        }
                    } else {
                        // Najdi VP podle branchId
                        const vpQuery = query(
                            collection(db, 'users'),
                            where('role', '==', 'vp'),
                            where('branchId', '==', branch.id)
                        );
                        const vpSnapshot = await getDocs(vpQuery);
                        if (!vpSnapshot.empty) {
                            vp = {
                                ...vpSnapshot.docs[0].data(),
                                id: vpSnapshot.docs[0].id
                            } as User;
                        }
                    }

                    // Makléři pobočky
                    const maklersQuery = query(
                        collection(db, 'users'),
                        where('role', '==', 'makler'),
                        where('branchId', '==', branch.id)
                    );
                    const maklersSnapshot = await getDocs(maklersQuery);
                    const maklerCount = maklersSnapshot.size;

                    // Hovory pobočky - načti z calls kolekce
                    const callsQuery = query(
                        collection(db, 'calls'),
                        where('branchId', '==', branch.id)
                    );
                    const callsSnapshot = await getDocs(callsQuery);
                    const calls = callsSnapshot.docs.map(doc => doc.data());
                    const callCount = calls.length;
                    const totalScore = calls.reduce((sum, call) => sum + (call.score || 0), 0);
                    const avgScore = callCount > 0 ? totalScore / callCount : 0;

                    return {
                        branch,
                        vp,
                        maklerCount,
                        callCount,
                        avgScore
                    } as BranchStats;
                });

                const stats = await Promise.all(statsPromises);
                setBranchStats(stats);

                // 4. Celkové statistiky - načti všechny hovory z poboček ředitele
                const allBranchIds = branchesData.map(b => b.id);
                let allCalls: any[] = [];
                
                for (const branchId of allBranchIds) {
                    const callsQuery = query(
                        collection(db, 'calls'),
                        where('branchId', '==', branchId)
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
                console.error('Error loading director dashboard data:', error);
            } finally {
                setLoading(false);
            }
        };

        loadData();
    }, [user, db, viewingDirectorId, refreshKey]);

    // Funkce pro vytváření pobočky (jen pro ředitele, ne v viewing mode - ledaze je to admin)
    const handleCreateBranch = async (e: React.FormEvent) => {
        e.preventDefault();
        // Allow if not viewing mode OR if user is admin (admin can create everywhere)
        if ((!user.id || viewingDirectorId) && user.role !== 'admin') return; 

        try {
            const functions = getFunctions();
            const createBranchFunction = httpsCallable(functions, 'createBranch');
            const result = await createBranchFunction({ 
                name: branchName,
                vpEmail: vpEmail,
                vpName: vpName,
                // If viewing, use viewed ID. If not/Admin self, use own ID.
                directorId: viewingDirectorId || user.id 
            });
            console.log('Branch created:', result.data);
            alert(`Pobočka ${branchName} byla vytvořena. Pozvánkový kód: ${(result.data as any).inviteCode}`);
            setShowCreateBranch(false);
            setBranchName('');
            setVpEmail('');
            setVpName('');
            // Trigger reload
            setRefreshKey(prev => prev + 1);
        } catch (error: any) {
            console.error('Error creating branch:', error);
            alert('Chyba: ' + (error.message || 'Neznámá chyba'));
        }
    };

    const handleEditBranch = (branch: Branch, e: React.MouseEvent) => {
        e.stopPropagation();
        setEditingBranch(branch);
        setEditBranchName(branch.name);
        setShowEditBranchModal(true);
    };

    const handleDeleteBranch = async (branch: Branch, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!window.confirm(`Opravdu chcete smazat pobočku "${branch.name}"? Tuto akci nelze vrátit.`)) return;

        try {
            const functions = getFunctions();
            const deleteFn = httpsCallable(functions, 'deleteBranch');
            await deleteFn({ branchId: branch.id });
            alert('Pobočka byla smazána.');
            setRefreshKey(prev => prev + 1);
        } catch (error: any) {
            console.error('Error deleting branch:', error);
            // Translate common errors
            let msg = error.message;
            if (msg.includes('assigned users')) msg = 'Nelze smazat pobočku, protože má přiřazené makléře nebo VP. Nejdříve je přesuňte nebo smažte.';
            alert('Chyba: ' + msg);
        }
    };

    const handleUpdateBranch = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingBranch) return;

        try {
            const functions = getFunctions();
            const updateFn = httpsCallable(functions, 'updateBranch');
            await updateFn({ 
                branchId: editingBranch.id,
                data: { name: editBranchName }
            });
            
            setShowEditBranchModal(false);
            setEditingBranch(null);
            alert('Pobočka byla aktualizována.');
            setRefreshKey(prev => prev + 1);
        } catch (error: any) {
            console.error('Error updating branch:', error);
            alert('Chyba: ' + (error.message || 'Neznámá chyba'));
        }
    };

    if (loading) {
        return (
            <div className="space-y-6 pb-32">
                <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-lg">
                    <h1 className="text-3xl font-black text-slate-800 mb-4">🏢 Ředitel</h1>
                    <p className="text-slate-600">Načítání dat...</p>
                </div>
            </div>
        );
    }

    const displayUser = viewingDirector || user;
    const isViewingMode = viewingDirectorId && viewingDirectorId !== user.id;

    return (
        <div className="space-y-6 pb-32">
            <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-lg">
                {isViewingMode && onBack && (
                    <button
                        onClick={onBack}
                        className="mb-4 text-sm text-slate-600 hover:text-slate-800 flex items-center gap-2"
                    >
                        ← Zpět na můj dashboard
                    </button>
                )}
                <h1 className="text-3xl font-black text-slate-800 mb-4">
                    🏢 Ředitel {isViewingMode && `(${displayUser.displayName})`}
                </h1>
                <p className="text-slate-600 mb-6">
                    Přehled poboček, VP a makléřů.
                </p>

                {/* Statistiky */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                    <div className="bg-slate-50 rounded-xl p-4">
                        <div className="text-2xl font-black text-slate-800">{branches.length}</div>
                        <div className="text-sm text-slate-600">Poboček</div>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-4">
                        <div className="text-2xl font-black text-slate-800">{maklers.length}</div>
                        <div className="text-sm text-slate-600">Makléřů</div>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-4">
                        <div className="text-2xl font-black text-slate-800">{totalCalls}</div>
                        <div className="text-sm text-slate-600">Hovorů (tento měsíc)</div>
                    </div>
                </div>

                {/* Akce - Vytvořit pobočku (jen pro ředitele nebo admina) */}
                {((!isViewingMode && user.role === 'director') || user.role === 'admin') && (
                    <div className="mb-6">
                        <button
                            onClick={() => setShowCreateBranch(true)}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-6 rounded-xl transition-colors"
                        >
                            ➕ Vytvořit Pobočku
                        </button>
                    </div>
                )}

                {/* Formulář: Vytvořit Pobočku */}
                {showCreateBranch && ((!isViewingMode && user.role === 'director') || user.role === 'admin') && (
                    <div className="mt-6 p-6 bg-slate-50 rounded-xl border border-slate-200">
                        <h3 className="text-xl font-bold text-slate-800 mb-4">Vytvořit Pobočku</h3>
                        <form onSubmit={handleCreateBranch} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Název pobočky
                                </label>
                                <input
                                    type="text"
                                    value={branchName}
                                    onChange={(e) => setBranchName(e.target.value)}
                                    required
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    VP - Jméno
                                </label>
                                <input
                                    type="text"
                                    value={vpName}
                                    onChange={(e) => setVpName(e.target.value)}
                                    required
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    VP - Email
                                </label>
                                <input
                                    type="email"
                                    value={vpEmail}
                                    onChange={(e) => setVpEmail(e.target.value)}
                                    required
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                />
                            </div>
                            <div className="flex gap-3">
                                <button
                                    type="submit"
                                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-6 rounded-lg transition-colors"
                                >
                                    Vytvořit
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowCreateBranch(false);
                                        setBranchName('');
                                        setVpEmail('');
                                        setVpName('');
                                    }}
                                    className="bg-slate-300 hover:bg-slate-400 text-slate-800 font-bold py-2 px-6 rounded-lg transition-colors"
                                >
                                    Zrušit
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {/* Seznam poboček */}
                <div className="mt-8">
                    <h2 className="text-xl font-bold text-slate-800 mb-4">📊 Pobočky</h2>
                    {branchStats.length === 0 ? (
                        <div className="p-4 bg-slate-50 rounded-xl text-slate-500">
                            Zatím nejsou žádné pobočky.
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {branchStats.map((stat) => (
                                <div
                                    key={stat.branch.id}
                                    className="bg-slate-50 rounded-xl p-4 hover:bg-slate-100 transition-colors cursor-pointer border border-slate-200"
                                    onClick={() => {
                                        if (onViewBranch) {
                                            onViewBranch(stat.branch.id);
                                        }
                                    }}
                                >
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <div className="font-bold text-slate-800">
                                                {stat.branch.name}
                                            </div>
                                            <div className="text-sm text-slate-600 mt-1">
                                                VP: {stat.vp?.displayName || 'Nepřiřazeno'} • {stat.maklerCount} makléřů
                                            </div>
                                            {/* Zobrazení Kódu pro nepřipojené VP */}
                                            {!stat.branch.inviteCodeUsed && stat.branch.inviteCode && (
                                                <div className="mt-2 flex items-center gap-2 flex-wrap">
                                                    <div className="text-xs bg-indigo-50 text-indigo-700 px-2 py-1 rounded inline-block font-mono border border-indigo-100">
                                                        Kód: <span className="font-bold select-all">{stat.branch.inviteCode}</span>
                                                    </div>
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            const vpEmail = stat.vp?.email || '';
                                                            const subject = encodeURIComponent(`Pozvánka do aplikace Volání - Role: VP`);
                                                            const body = encodeURIComponent(
                                                                `Dobrý den,\n\nzvu Vás do tréninkové aplikace Volání jako VP pro pobočku ${stat.branch.name}.\n\n` +
                                                                `1. Otevřete aplikaci zde: ${window.location.origin}\n` +
                                                                `2. Přihlaste se přes Google.\n` +
                                                                `3. Zadejte Váš unikátní vstupní kód: ${stat.branch.inviteCode}\n\n` +
                                                                `Těšíme se na spolupráci!`
                                                            );
                                                            window.open(`mailto:${vpEmail}?subject=${subject}&body=${body}`);
                                                        }}
                                                        className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded border border-slate-300 flex items-center gap-1 transition-colors"
                                                        title="Otevřít email s pozvánkou"
                                                    >
                                                        ✉️ Poslat pozvánku
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                        <div className="text-right">
                                            <div className="text-sm text-slate-500">
                                                {stat.callCount} hovorů
                                            </div>
                                            <div className="text-sm text-slate-500">
                                                Ø {stat.avgScore > 0 ? stat.avgScore.toFixed(1) : '0'} skóre
                                            </div>
                                            
                                            {(!isViewingMode || user.role === 'admin') && (
                                                <div className="flex gap-2 justify-end mt-2">
                                                    <button
                                                        onClick={(e) => handleEditBranch(stat.branch, e)}
                                                        className="p-2 hover:bg-slate-200 rounded-lg text-slate-600 transition-colors"
                                                        title="Upravit název"
                                                    >
                                                        ✏️
                                                    </button>
                                                    <button
                                                        onClick={(e) => handleDeleteBranch(stat.branch, e)}
                                                        className="p-2 hover:bg-red-100 rounded-lg text-red-600 transition-colors"
                                                        title="Smazat pobočku"
                                                    >
                                                        🗑️
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Seznam všech makléřů */}
                <div className="mt-8">
                    <h2 className="text-xl font-bold text-slate-800 mb-4">👥 Všichni Makléři ({maklers.length})</h2>
                    {maklers.length === 0 ? (
                        <div className="p-4 bg-slate-50 rounded-xl text-slate-500">
                            Zatím nejsou žádní makléři.
                        </div>
                    ) : (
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
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <div className="font-medium text-slate-800">
                                                {makler.displayName}
                                            </div>
                                            <div className="text-xs text-slate-500 mt-1">
                                                {makler.email}
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <div className="text-xs text-slate-500">
                                                {/* Zobrazení statistik makléře, pokud je máme */}
                                                {/* Poznámka: Makléř object zde zatím nemá statistiky, museli bychom je namapovat přes branchStats */}
                                                Detail
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Edit Branch Modal */}
                {showEditBranchModal && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
                        <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl">
                            <h3 className="text-xl font-bold text-slate-800 mb-4">Upravit pobočku</h3>
                            <form onSubmit={handleUpdateBranch} className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">
                                        Název pobočky
                                    </label>
                                    <input
                                        type="text"
                                        value={editBranchName}
                                        onChange={(e) => setEditBranchName(e.target.value)}
                                        required
                                        className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                    />
                                </div>
                                <div className="flex gap-3 mt-6">
                                    <button
                                        type="submit"
                                        className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-lg transition-colors"
                                    >
                                        Uložit změny
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowEditBranchModal(false);
                                            setEditingBranch(null);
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
        </div>
    );
};

export default DirectorDashboard;
