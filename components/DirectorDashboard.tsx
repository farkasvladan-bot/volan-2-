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

    const [showAddVPModal, setShowAddVPModal] = useState(false);
    const [selectedBranchForVP, setSelectedBranchForVP] = useState<string | null>(null);

    const [showCreateBranch, setShowCreateBranch] = useState(false);
    const [branchName, setBranchName] = useState('');
    const [vpEmail, setVpEmail] = useState('');
    const [vpName, setVpName] = useState('');
    const [refreshKey, setRefreshKey] = useState(0);

    // Edit Branch State
    const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
    const [showEditBranchModal, setShowEditBranchModal] = useState(false);
    const [editBranchName, setEditBranchName] = useState('');

    // Edit VP State
    const [editingVP, setEditingVP] = useState<User | null>(null);
    const [showEditVPModal, setShowEditVPModal] = useState(false);
    const [editVPName, setEditVPName] = useState('');
    const [editVPEmail, setEditVPEmail] = useState('');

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
                                ...{ id: vpDoc.id }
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
                                ...{ id: vpSnapshot.docs[0].id }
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

    // Funkce pro vytváření pobočky (jen Název)
    const handleCreateBranch = async (e: React.FormEvent) => {
        e.preventDefault();
        if ((!user.id || viewingDirectorId) && user.role !== 'admin') return; 

        try {
            const functions = getFunctions();
            const createBranchFunction = httpsCallable(functions, 'createBranch');
            const result = await createBranchFunction({ 
                name: branchName,
                directorId: viewingDirectorId || user.id 
            });
            console.log('Branch created:', result.data);
            alert(`Pobočka ${branchName} byla vytvořena. Nyní k ní můžete přidat Vedoucího (VP).`);
            setShowCreateBranch(false);
            setBranchName('');
            setRefreshKey(prev => prev + 1);
        } catch (error: any) {
            console.error('Error creating branch:', error);
            alert('Chyba: ' + (error.message || 'Neznámá chyba'));
        }
    };

    const handleAddVP = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedBranchForVP) return;

        try {
            const functions = getFunctions();
            const addVPFn = httpsCallable(functions, 'addVP');
            const result = await addVPFn({
                branchId: selectedBranchForVP,
                email: vpEmail,
                displayName: vpName
            });
            
            console.log('VP added:', result.data);
            const data = result.data as any;
            alert(`VP ${vpName} byl přidán.\nEmail: ${vpEmail}\n\n🔑 ZVACÍ KÓD: ${data.inviteCode}`);
            
            setShowAddVPModal(false);
            setVpName('');
            setVpEmail('');
            setSelectedBranchForVP(null);
            setRefreshKey(prev => prev + 1);
        } catch (error: any) {
             console.error('Error adding VP:', error);
             alert('Chyba: ' + (error.message || 'Neznámá chyba'));
        }
    };

    const handleRemoveVP = async (branch: Branch, vpUser: User, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!window.confirm(`Opravdu chcete odebrat VP "${vpUser.displayName}" z pobočky? Uživatel bude deaktivován.`)) return;

        try {
            const functions = getFunctions();
            const removeVPFn = httpsCallable(functions, 'removeVP');
            await removeVPFn({ 
                branchId: branch.id,
                vpUserId: vpUser.id
            });
            alert('VP byl odebrán.');
            setRefreshKey(prev => prev + 1);
        } catch (error: any) {
             console.error('Error removing VP:', error);
             alert('Chyba: ' + error.message);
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

    const handleEditVP = (vp: User, e: React.MouseEvent) => {
        e.stopPropagation();
        setEditingVP(vp);
        setEditVPName(vp.displayName || '');
        setEditVPEmail(vp.email || '');
        setShowEditVPModal(true);
    };

    const handleUpdateVP = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingVP) return;

        try {
            const functions = getFunctions();
            // Reuse updateUser function which we verified exists and allows Director to edit their VP
            const updateUserFn = httpsCallable(functions, 'updateUser');
            await updateUserFn({ 
                userId: editingVP.id,
                data: {
                    displayName: editVPName,
                    email: editVPEmail
                }
            });
            
            setShowEditVPModal(false);
            setEditingVP(null);
            alert('VP byl aktualizován.');
            setRefreshKey(prev => prev + 1);
        } catch (error: any) {
             console.error('Error updating VP:', error);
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
            <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-lg mb-8">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <h1 className="text-3xl font-black text-slate-800">Tréninkové centrum</h1>
                        <div className="text-slate-500 mt-1 flex items-center gap-2">
                             {displayUser.displayName}
                             <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full font-bold uppercase">
                                 {displayUser.role === 'admin' ? 'Admin' : 'Ředitel'}
                             </span>
                        </div>
                    </div>
                    
                    {/* Actions */}
                    <div className="flex gap-2">
                        {((!isViewingMode && user.role === 'director') || user.role === 'admin') && (
                            <button
                                onClick={() => setShowCreateBranch(true)}
                                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-lg flex items-center gap-2 transition-colors"
                            >
                                <span>+</span>
                                Vytvořit pobočku
                            </button>
                        )}
                    </div>
                </div>

                {/* Stats Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
                     <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                        <div className="text-slate-500 text-sm font-medium mb-1">Pobočky</div>
                        <div className="text-2xl font-black text-slate-800">{branches.length}</div>
                     </div>
                     <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                        <div className="text-slate-500 text-sm font-medium mb-1">Makléři</div>
                        <div className="text-2xl font-black text-slate-800">{maklers.length}</div>
                     </div>
                     <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                        <div className="text-slate-500 text-sm font-medium mb-1">Hovory</div>
                        <div className="text-2xl font-black text-slate-800">{totalCalls}</div>
                     </div>
                     <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                        <div className="text-slate-500 text-sm font-medium mb-1">Průměrné skóre</div>
                        <div className={`${avgScore >= 7 ? 'text-emerald-500' : avgScore >= 4 ? 'text-amber-500' : 'text-red-500'} text-2xl font-black`}>
                            {avgScore.toFixed(1)}
                        </div>
                     </div>
                </div>
            </div>

            {/* Formulář: Vytvořit Pobočku (Simplified) */}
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
                        {/* VP fields removed from here */}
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
                                }}
                                className="bg-slate-300 hover:bg-slate-400 text-slate-800 font-bold py-2 px-6 rounded-lg transition-colors"
                            >
                                Zrušit
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Add VP Modal */}
            {showAddVPModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl">
                        <h3 className="text-xl font-bold text-slate-800 mb-4">Přidat VP</h3>
                        <form onSubmit={handleAddVP} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Jméno VP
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
                                    Email VP
                                </label>
                                <input
                                    type="email"
                                    value={vpEmail}
                                    onChange={(e) => setVpEmail(e.target.value)}
                                    required
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                />
                            </div>
                            <div className="flex gap-3 mt-6">
                                <button
                                    type="submit"
                                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-lg transition-colors"
                                >
                                    Přidat VP
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowAddVPModal(false);
                                        setVpName('');
                                        setVpEmail('');
                                        setSelectedBranchForVP(null);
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

            {/* Seznam poboček */}
            <div className="mt-8">
                {/* ... Header ... */}
                {branchStats.length === 0 ? (
                    // ... empty state ...
                    <div className="p-4 bg-slate-50 rounded-xl text-slate-500">Zatím nejsou žádné pobočky.</div>
                ) : (
                    <div className="space-y-3">
                        {branchStats.map((stat) => (
                            <div 
                                key={stat.branch.id} 
                                className="bg-slate-50 rounded-xl p-4 border border-slate-200 hover:shadow-md transition-shadow cursor-pointer"
                                onClick={() => onViewBranch && onViewBranch(stat.branch.id)}
                            >
                                <div className="flex items-center justify-between">
                                    <div>
                                        <div className="font-bold text-slate-800 text-lg flex items-center gap-2">
                                            {stat.branch.name}
                                            {/* Edit Branch Button */}
                                            {(!isViewingMode || user.role === 'admin') && (
                                                <button
                                                    onClick={(e) => handleEditBranch(stat.branch, e)}
                                                    className="p-1 hover:bg-slate-200 rounded text-slate-400 hover:text-slate-600 transition-colors"
                                                >
                                                    ✏️
                                                </button>
                                            )}
                                        </div>
                                        
                                        {/* VP Section */}
                                        <div className="mt-2 flex items-center gap-2">
                                            <span className="text-sm text-slate-600 font-medium">VP:</span>
                                            {stat.vp ? (
                                                <div className="flex items-center gap-2 bg-white px-2 py-1 rounded border border-slate-200">
                                                    <span className="text-sm text-slate-800">{stat.vp.displayName}</span>
                                                    {stat.vp.inviteCode && !stat.vp.inviteCodeUsed && (
                                                        <div className="flex items-center gap-2">
                                                            <div className="text-xs bg-indigo-50 text-indigo-700 px-2 py-1 rounded font-mono border border-indigo-100">
                                                                Kód: {stat.vp.inviteCode}
                                                            </div>
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    const subject = encodeURIComponent(`Pozvánka do aplikace Volání - Role: Vedoucí Pobočky (VP)`);
                                                                    const body = encodeURIComponent(
                                                                        `Dobrý den,\n\nzvu Vás do tréninkové aplikace Volání.\n\n` +
                                                                        `1. Otevřete aplikaci zde: ${window.location.origin}\n` +
                                                                        `2. Přihlaste se přes Google.\n` +
                                                                        `3. Zadejte Váš unikátní vstupní kód: ${stat.vp.inviteCode}\n\n` +
                                                                        `Těšíme se na spolupráci!`
                                                                    );
                                                                    window.open(`mailto:${stat.vp.email}?subject=${subject}&body=${body}`);
                                                                }}
                                                                className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded border border-slate-300 flex items-center gap-1 transition-colors"
                                                                title="Otevřít email s pozvánkou"
                                                            >
                                                                ✉️
                                                            </button>
                                                        </div>
                                                    )}
                                                    {(!isViewingMode || user.role === 'admin') && (
                                                        <>
                                                            <button
                                                                onClick={(e) => handleEditVP(stat.vp!, e)}
                                                                className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-600 transition-colors"
                                                                title="Upravit VP"
                                                            >
                                                                ✏️
                                                            </button>
                                                            <button
                                                                onClick={(e) => handleRemoveVP(stat.branch, stat.vp!, e)}
                                                                className="text-xs text-red-500 hover:text-red-700 font-bold px-1"
                                                                title="Odebrat VP"
                                                            >
                                                                ✕
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            ) : (
                                                (!isViewingMode || user.role === 'admin') ? (
                                                    <button
                                                        onClick={() => {
                                                            setSelectedBranchForVP(stat.branch.id);
                                                            setShowAddVPModal(true);
                                                        }}
                                                        className="text-xs bg-emerald-100 hover:bg-emerald-200 text-emerald-700 font-bold px-2 py-1 rounded transition-colors"
                                                    >
                                                        + Přidat VP
                                                    </button>
                                                ) : (
                                                    <span className="text-sm text-slate-400 italic">Nepřiřazeno</span>
                                                )
                                            )}
                                        </div>

                                        <div className="text-sm text-slate-500 mt-1">
                                            {stat.maklerCount} makléřů
                                        </div>
                                        

                                    </div>

                                    {/* Stats & Actions */}
                                    <div className="text-right">
                                        <div className="text-sm font-bold text-slate-800">{stat.callCount} hovorů</div>
                                        <div className="text-xs text-slate-500">Ø {stat.avgScore > 0 ? stat.avgScore.toFixed(1) : '0'}</div>
                                        
                                        {(!isViewingMode || user.role === 'admin') && (
                                            <button 
                                                onClick={(e) => handleDeleteBranch(stat.branch, e)}
                                                className="mt-2 text-xs text-red-400 hover:text-red-600 underline"
                                            >
                                                Smazat pobočku
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
            
            {/* ... Existing Edit Branch Modal ... */}
            {showEditBranchModal && (
                 // ... existing modal code ...
                 <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl">
                         {/* ... */}
                        <form onSubmit={handleUpdateBranch} className="space-y-4">
                             {/* ... */}
                             <div className="flex gap-3 mt-6">
                                <button type="submit" className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-lg">Uložit</button>
                                <button type="button" onClick={() => setShowEditBranchModal(false)} className="flex-1 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold py-2 px-4 rounded-lg">Zrušit</button>
                            </div>
                        </form>
                    </div>
                 </div>
            )}

            {/* Edit VP Modal */}
            {showEditVPModal && editingVP && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl">
                        <h3 className="text-xl font-bold text-slate-800 mb-4">Upravit VP</h3>
                        <form onSubmit={handleUpdateVP} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Jméno VP
                                </label>
                                <input
                                    type="text"
                                    value={editVPName}
                                    onChange={(e) => setEditVPName(e.target.value)}
                                    required
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Email VP
                                </label>
                                <input
                                    type="email"
                                    value={editVPEmail}
                                    onChange={(e) => setEditVPEmail(e.target.value)}
                                    required
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                />
                            </div>
                            <div className="flex gap-3 mt-6">
                                <button
                                    type="submit"
                                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-lg transition-colors"
                                >
                                    Uložit
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowEditVPModal(false);
                                        setEditingVP(null);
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

export default DirectorDashboard;
