import React, { useState, useEffect } from 'react';
import { AppView, User, Branch } from '../types';
import { db } from '../firebaseConfig';
import { collection, query, where, getDocs, addDoc, serverTimestamp, doc, getDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';

interface VPDashboardProps {
    user?: User | null;
    onNavigate: (view: AppView) => void;
    viewingBranchId?: string | null; // Pokud je nastaveno, zobrazí se tato pobočka (pro ředitele/prezidenta)
    viewingMaklerId?: string | null; // Pokud je nastaveno, zobrazí se detail makléře
    onViewMakler?: (maklerId: string) => void;
    onBack?: () => void;
}

const VPDashboard: React.FC<VPDashboardProps> = ({ 
    user, 
    onNavigate, 
    viewingBranchId, 
    viewingMaklerId,
    onViewMakler,
    onBack 
}) => {
    const [branch, setBranch] = useState<Branch | null>(null);
    const [maklers, setMaklers] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);
    const [totalCalls, setTotalCalls] = useState(0);
    const [avgScore, setAvgScore] = useState(0);
    const [totalCost, setTotalCost] = useState(0);
    const [maklerStats, setMaklerStats] = useState<Record<string, { calls: number; avgScore: number; cost: number }>>({});
    const [commonWeaknesses, setCommonWeaknesses] = useState<{ weakness: string; count: number }[]>([]);

    // Form state
    const [showAddMakler, setShowAddMakler] = useState(false);
    const [maklerEmail, setMaklerEmail] = useState('');
    const [maklerName, setMaklerName] = useState('');
    const [refreshKey, setRefreshKey] = useState(0);

    // Edit Makler State
    const [editingMakler, setEditingMakler] = useState<User | null>(null);
    const [showEditMaklerModal, setShowEditMaklerModal] = useState(false);
    const [editMaklerName, setEditMaklerName] = useState('');
    const [editMaklerEmail, setEditMaklerEmail] = useState('');

    useEffect(() => {
        if (!db) return;

        const loadData = async () => {
            try {
                setLoading(true);

                // Pokud je viewingMaklerId, načti makléře a jeho branchId
                if (viewingMaklerId) {
                    const maklerDocRef = doc(db, 'users', viewingMaklerId);
                    const maklerDoc = await getDoc(maklerDocRef);
                    if (maklerDoc.exists()) {
                        const maklerData = { ...maklerDoc.data(), id: maklerDoc.id } as User;
                        setMaklers([maklerData]);
                        
                        // Načti pobočku makléře
                        if (maklerData.branchId) {
                            const branchDocRef = doc(db, 'branches', maklerData.branchId);
                            const branchDoc = await getDoc(branchDocRef);
                            if (branchDoc.exists()) {
                                setBranch({ ...branchDoc.data(), id: branchDoc.id } as Branch);
                            }
                        }
                    }
                    setLoading(false);
                    return;
                }

                // Pokud je viewingBranchId nastaveno, použij ho místo user.branchId
                const branchId = viewingBranchId || user?.branchId;
                if (!branchId) {
                    setLoading(false);
                    return;
                }

                // 1. Načti pobočku
                const branchDocRef = doc(db, 'branches', branchId);
                const branchDoc = await getDoc(branchDocRef);
                if (branchDoc.exists()) {
                    setBranch({ ...branchDoc.data(), id: branchDoc.id } as Branch);
                }

                // 2. Načti makléře pobočky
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
                setMaklers(maklersData);

                // 3. Načti statistiky z calls kolekce
                const callsQuery = query(
                    collection(db, 'calls'),
                    where('branchId', '==', branchId)
                );
                const callsSnapshot = await getDocs(callsQuery);
                const calls = callsSnapshot.docs.map(doc => ({
                    ...doc.data(),
                    id: doc.id
                })) as any[];

                // Vypočti statistiky
                const callCount = calls.length;
                const totalScore = calls.reduce((sum, call) => sum + (call.score || 0), 0);
                const avgScoreValue = callCount > 0 ? totalScore / callCount : 0;
                const totalCostValue = calls.reduce((sum, call) => sum + (call.cost || 0), 0);

                setTotalCalls(callCount);
                setAvgScore(avgScoreValue);
                setTotalCost(totalCostValue);

                // Vypočti statistiky pro každého makléře
                const maklerStatsMap: Record<string, { calls: number; totalScore: number; cost: number }> = {};
                const weaknessesMap: Record<string, number> = {};

                calls.forEach(call => {
                    const userId = call.userId;
                    if (userId) {
                        if (!maklerStatsMap[userId]) {
                            maklerStatsMap[userId] = { calls: 0, totalScore: 0, cost: 0 };
                        }
                        maklerStatsMap[userId].calls++;
                        maklerStatsMap[userId].totalScore += call.score || 0;
                        maklerStatsMap[userId].cost += call.cost || 0; // Use 0 if cost not set
                    }

                    // Sběr weaknesses
                    if (call.weaknesses && Array.isArray(call.weaknesses)) {
                        call.weaknesses.forEach((weakness: string) => {
                            weaknessesMap[weakness] = (weaknessesMap[weakness] || 0) + 1;
                        });
                    }
                });

                // Převést na formát s avgScore
                const maklerStatsFormatted: Record<string, { calls: number; avgScore: number; cost: number }> = {};
                Object.keys(maklerStatsMap).forEach(userId => {
                    const stats = maklerStatsMap[userId];
                    maklerStatsFormatted[userId] = {
                        calls: stats.calls,
                        avgScore: stats.calls > 0 ? stats.totalScore / stats.calls : 0,
                        cost: stats.cost,
                    };
                });
                setMaklerStats(maklerStatsFormatted);

                // Seřadit weaknesses podle četnosti
                const weaknessesArray = Object.entries(weaknessesMap)
                    .map(([weakness, count]) => ({ weakness, count }))
                    .sort((a, b) => b.count - a.count)
                    .slice(0, 5); // Top 5
                setCommonWeaknesses(weaknessesArray);

            } catch (error) {
                console.error('Error loading VP dashboard data:', error);
            } finally {
                setLoading(false);
            }
        };

        loadData();
    }, [user, db, viewingBranchId, viewingMaklerId, refreshKey]);

    const handleAddMakler = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) return;

        try {
            const functions = getFunctions();
            const addMaklerFunction = httpsCallable(functions, 'addMakler');
            const result = await addMaklerFunction({ 
                email: maklerEmail, 
                displayName: maklerName,
                branchId: branch?.id // NEW: Explicitly pass branchId (required for Admin)
            });
            const data = result.data as any;
            console.log('Makler added:', data);
            
            let message = `Makléř ${maklerName} byl přidán. Email: ${maklerEmail}`;
            if (data.inviteCode) {
                message += `\n\n🔑 Zvací kód: ${data.inviteCode}\n(Předejte tento kód makléři pro dokončení registrace)`;
            }
            
            alert(message);
            setShowAddMakler(false);
            setMaklerEmail('');
            setMaklerName('');
            // Trigger reload
            setRefreshKey(prev => prev + 1);
        } catch (error: any) {
            console.error('Error adding makler:', error);
            alert('Chyba: ' + (error.message || 'Neznámá chyba'));
        }
    };

    const handleEditMakler = (makler: User, e: React.MouseEvent) => {
        e.stopPropagation();
        setEditingMakler(makler);
        setEditMaklerName(makler.displayName);
        setEditMaklerEmail(makler.email);
        setShowEditMaklerModal(true);
    };

    const handleToggleMaklerStatus = async (makler: User, e: React.MouseEvent) => {
        e.stopPropagation();
        const action = makler.isActive !== false ? 'deaktivovat' : 'aktivovat';
        if (!window.confirm(`Opravdu chcete ${action} makléře "${makler.displayName}"?`)) return;

        try {
            const functions = getFunctions();
            const toggleFn = httpsCallable(functions, 'toggleUserStatus');
            await toggleFn({ 
                userId: makler.id, 
                isActive: makler.isActive === false // Toggle logic: if false(inactive) -> set true, else false
            });
            alert(`Makléř byl ${makler.isActive !== false ? 'deaktivován' : 'aktivován'}.`);
            setRefreshKey(prev => prev + 1);
        } catch (error: any) {
            console.error('Error toggling makler status:', error);
            alert('Chyba: ' + error.message);
        }
    };

    const handleUpdateMakler = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingMakler) return;

        try {
            const functions = getFunctions();
            const updateFn = httpsCallable(functions, 'updateUser');
            await updateFn({ 
                userId: editingMakler.id,
                data: { 
                    displayName: editMaklerName,
                    email: editMaklerEmail
                }
            });
            
            setShowEditMaklerModal(false);
            setEditingMakler(null);
            alert('Makléř byl aktualizován.');
            setRefreshKey(prev => prev + 1);
        } catch (error: any) {
            console.error('Error updating makler:', error);
            alert('Chyba: ' + (error.message || 'Neznámá chyba'));
        }
    };

    if (loading) {
        return (
            <div className="space-y-6 pb-32">
                <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-lg">
                    <h1 className="text-3xl font-black text-slate-800 mb-4">📊 VP Dashboard</h1>
                    <p className="text-slate-600">Načítání dat...</p>
                </div>
            </div>
        );
    }

    if (!branch) {
        return (
            <div className="space-y-6 pb-32">
                <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-lg">
                    <h1 className="text-3xl font-black text-slate-800 mb-4">📊 VP Dashboard</h1>
                    <p className="text-slate-600">
                        Pobočka nebyla nalezena. Kontaktujte administrátora.
                    </p>
                </div>
            </div>
        );
    }

    const isViewingMode = viewingBranchId && viewingBranchId !== user?.branchId;
    const isMaklerView = viewingMaklerId !== null;

    // Pokud je viewingMaklerId, zobraz jen detail makléře
    if (isMaklerView && viewingMaklerId) {
        const makler = maklers.find(m => m.id === viewingMaklerId);
        if (makler) {
            return (

                <div className="space-y-6 pb-32">
                    <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-lg">
                        {onBack && (
                            <button
                                onClick={onBack}
                                className="mb-4 text-sm text-slate-600 hover:text-slate-800 flex items-center gap-2"
                            >
                                ← Zpět
                            </button>
                        )}
                        <h1 className="text-3xl font-black text-slate-800 mb-4">👤 Detail makléře</h1>
                        <div className="space-y-6">
                            <div className="flex items-center gap-4">
                                <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center text-2xl">
                                    👤
                                </div>
                                <div>
                                    <div className="font-bold text-slate-800 text-2xl">{makler.displayName}</div>
                                    <div className="text-slate-600">{makler.email}</div>
                                </div>
                            </div>
                            
                            {/* Detailní statistiky */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="bg-slate-50 p-4 rounded-xl">
                                    <div className="text-sm text-slate-500 mb-1">Počet hovorů</div>
                                    <div className="text-2xl font-black text-slate-800">
                                        {maklerStats[makler.id]?.calls || 0}
                                    </div>
                                </div>
                                <div className="bg-slate-50 p-4 rounded-xl">
                                    <div className="text-sm text-slate-500 mb-1">Průměrné skóre</div>
                                    <div className={`text-2xl font-black ${(maklerStats[makler.id]?.avgScore || 0) >= 7 ? 'text-emerald-600' : 'text-slate-800'}`}>
                                        {(maklerStats[makler.id]?.avgScore || 0).toFixed(1)}/10
                                    </div>
                                </div>
                                <div className="bg-slate-50 p-4 rounded-xl">
                                    <div className="text-sm text-slate-500 mb-1">Náklady (celkem)</div>
                                    <div className="text-2xl font-black text-rose-600">
                                        {(maklerStats[makler.id]?.cost || 0).toFixed(2)} Kč
                                    </div>
                                </div>
                            </div>

                            {/* Info */}
                            <div className="p-4 bg-blue-50 text-blue-800 rounded-xl text-sm border border-blue-100">
                                Detailní historie hovorů tohoto makléře je dostupná v sekci "Historie" filtrováním.
                            </div>
                        </div>
                    </div>
                </div>
            );

        }
    }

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
                <h1 className="text-3xl font-black text-slate-800 mb-4">📊 VP Dashboard</h1>
                <p className="text-slate-600 mb-2">
                    Pobočka: <span className="font-bold">{branch.name}</span>
                </p>
                <p className="text-slate-500 text-sm mb-6">
                    Přehled makléřů, statistiky a náklady pobočky.
                </p>

                {/* Statistiky */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                    <div className="bg-slate-50 rounded-xl p-4">
                        <div className="text-2xl font-black text-slate-800">{maklers.length}</div>
                        <div className="text-sm text-slate-600">Makléřů</div>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-4">
                        <div className="text-2xl font-black text-slate-800">{totalCalls}</div>
                        <div className="text-sm text-slate-600">Hovorů (tento měsíc)</div>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-4">
                        <div className="text-2xl font-black text-slate-800">{totalCost.toFixed(2)} Kč</div>
                        <div className="text-sm text-slate-600">Náklad (tento měsíc)</div>
                    </div>
                </div>

                {/* Průměrné skóre */}
                {avgScore > 0 && (
                    <div className="mb-6 p-4 bg-indigo-50 rounded-xl">
                        <div className="text-lg font-bold text-indigo-800">Ø Skóre: {avgScore.toFixed(1)}</div>
                    </div>
                )}

                {/* Akce - jen pokud není viewing mode a user je VP, nebo je user Admin */}
                {((!isViewingMode && user?.role === 'vp') || user?.role === 'admin') && (
                    <div className="mb-6">
                        <button
                            onClick={() => setShowAddMakler(true)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-xl transition-colors"
                        >
                            ➕ Přidat Makléře
                        </button>
                    </div>
                )}

                {/* Formulář: Přidat Makléře */}
                {showAddMakler && (
                    <div className="mt-6 p-6 bg-slate-50 rounded-xl border border-slate-200">
                        <h3 className="text-xl font-bold text-slate-800 mb-4">Přidat Makléře</h3>
                        <form onSubmit={handleAddMakler} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Jméno
                                </label>
                                <input
                                    type="text"
                                    value={maklerName}
                                    onChange={(e) => setMaklerName(e.target.value)}
                                    required
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Email
                                </label>
                                <input
                                    type="email"
                                    value={maklerEmail}
                                    onChange={(e) => setMaklerEmail(e.target.value)}
                                    required
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                                />
                            </div>
                            <div className="flex gap-3">
                                <button
                                    type="submit"
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-6 rounded-lg transition-colors"
                                >
                                    Přidat
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowAddMakler(false);
                                        setMaklerEmail('');
                                        setMaklerName('');
                                    }}
                                    className="bg-slate-300 hover:bg-slate-400 text-slate-800 font-bold py-2 px-6 rounded-lg transition-colors"
                                >
                                    Zrušit
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {/* Žebříček týmu */}
                {maklers.length > 0 && (
                    <div className="mt-8 mb-6">
                        <h2 className="text-xl font-bold text-slate-800 mb-4">🏆 Žebříček týmu</h2>
                        <div className="space-y-2">
                            {maklers
                                .map(makler => ({
                                    ...makler,
                                    stats: maklerStats[makler.id] || { calls: 0, avgScore: 0, cost: 0 }
                                }))
                                .sort((a, b) => b.stats.avgScore - a.stats.avgScore)
                                .slice(0, 5)
                                .map((makler, index) => (
                                    <div
                                        key={makler.id}
                                        className="bg-gradient-to-r from-slate-50 to-slate-100 rounded-xl p-4 border border-slate-200 hover:shadow-md transition-shadow cursor-pointer"
                                        onClick={() => {
                                            if (onViewMakler) {
                                                onViewMakler(makler.id);
                                            }
                                        }}
                                    >
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                                                    index === 0 ? 'bg-yellow-100 text-yellow-700' :
                                                    index === 1 ? 'bg-slate-200 text-slate-700' :
                                                    index === 2 ? 'bg-amber-100 text-amber-700' :
                                                    'bg-slate-100 text-slate-600'
                                                }`}>
                                                    {index + 1}
                                                </div>
                                                <div>
                                                    <div className="font-medium text-slate-800">
                                                        {makler.displayName}
                                                    </div>
                                                    <div className="text-xs text-slate-500">
                                                        {makler.stats.calls} hovorů
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-lg font-bold text-emerald-600">
                                                    {makler.stats.avgScore.toFixed(1)}
                                                </div>
                                                <div className="text-xs text-slate-500">Ø skóre</div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                        </div>
                    </div>
                )}

                {/* Časté chyby */}
                {commonWeaknesses.length > 0 && (
                    <div className="mt-6 mb-6">
                        <h2 className="text-xl font-bold text-slate-800 mb-4">⚠️ Oblasti ke zlepšení</h2>
                        <div className="space-y-2">
                            {commonWeaknesses.map((item, index) => (
                                <div key={index} className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-800 font-medium">{item.weakness}</span>
                                        <span className="text-sm font-bold text-amber-700">{item.count}×</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Seznam makléřů */}
                <div className="mt-8">
                    <h2 className="text-xl font-bold text-slate-800 mb-4">👥 Všichni makléři ({maklers.length})</h2>
                    {maklers.length === 0 ? (
                        <div className="p-4 bg-slate-50 rounded-xl text-slate-500">
                            Zatím nejsou žádní makléři. Přidejte prvního makléře pomocí tlačítka výše.
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {maklers.map((makler) => {
                                const stats = maklerStats[makler.id] || { calls: 0, avgScore: 0, cost: 0 };
                                return (
                                    <div
                                        key={makler.id}
                                        className="bg-slate-50 rounded-xl p-4 hover:bg-slate-100 transition-colors cursor-pointer border border-slate-200"
                                        onClick={() => {
                                            if (onViewMakler) {
                                                onViewMakler(makler.id);
                                            }
                                        }}
                                    >
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <div className="font-medium text-slate-800 flex items-center gap-2">
                                                    {makler.displayName}
                                                    {makler.isActive === false && (
                                                        <span className="px-2 py-0.5 bg-red-100 text-red-600 rounded-full text-xs">Neaktivní</span>
                                                    )}
                                                </div>
                                                <div className="text-xs text-slate-500 mt-1">
                                                    {makler.email}
                                                </div>
                                                {(!makler.authUid || !makler.inviteCodeUsed) && makler.inviteCode && (
                                                    <div className="mt-2 flex items-center gap-2 flex-wrap">
                                                        <div className="text-xs bg-indigo-50 text-indigo-700 px-2 py-1 rounded inline-block font-mono border border-indigo-100">
                                                            Kód: <span className="font-bold select-all">{makler.inviteCode}</span>
                                                        </div>
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                const subject = encodeURIComponent(`Pozvánka do aplikace Volání - Role: Makléř`);
                                                                const body = encodeURIComponent(
                                                                    `Dobrý den,\n\nzvu Vás do tréninkové aplikace Volání.\n\n` +
                                                                    `1. Otevřete aplikaci zde: ${window.location.origin}\n` +
                                                                    `2. Přihlaste se přes Google.\n` +
                                                                    `3. Zadejte Váš unikátní vstupní kód: ${makler.inviteCode}\n\n` +
                                                                    `Těšíme se na spolupráci!`
                                                                );
                                                                window.open(`mailto:${makler.email}?subject=${subject}&body=${body}`);
                                                            }}
                                                            className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded border border-slate-300 flex items-center gap-1 transition-colors"
                                                            title="Otevřít email s pozvánkou"
                                                        >
                                                            ✉️ Poslat pozvánku
                                                        </button>
                                                    </div>
                                                )}
                                                
                                                {(!isViewingMode || user?.role === 'admin') && (
                                                    <div className="flex gap-2 mt-2">
                                                        <button
                                                            onClick={(e) => handleEditMakler(makler, e)}
                                                            className="p-1.5 hover:bg-slate-200 rounded text-slate-600 transition-colors text-xs"
                                                            title="Upravit"
                                                        >
                                                            ✏️ Upravit
                                                        </button>
                                                        <button
                                                            onClick={(e) => handleToggleMaklerStatus(makler, e)}
                                                            className={`p-1.5 rounded transition-colors text-xs ${
                                                                makler.isActive === false 
                                                                ? 'hover:bg-emerald-100 text-emerald-600' 
                                                                : 'hover:bg-red-100 text-red-600'
                                                            }`}
                                                            title={makler.isActive === false ? 'Aktivovat' : 'Deaktivovat'}
                                                        >
                                                            {makler.isActive === false ? '✅ Aktivovat' : '⛔ Deaktivovat'}
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                            <div className="text-right">
                                                <div className="text-sm font-bold text-slate-800">
                                                    {stats.calls} hovorů
                                                </div>
                                                <div className="text-xs text-slate-500">
                                                    Ø {stats.avgScore.toFixed(1)}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
                {/* Edit Makler Modal */}
                {showEditMaklerModal && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
                        <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl">
                            <h3 className="text-xl font-bold text-slate-800 mb-4">Upravit makléře</h3>
                            <form onSubmit={handleUpdateMakler} className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">
                                        Jméno
                                    </label>
                                    <input
                                        type="text"
                                        value={editMaklerName}
                                        onChange={(e) => setEditMaklerName(e.target.value)}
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
                                        value={editMaklerEmail}
                                        onChange={(e) => setEditMaklerEmail(e.target.value)}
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
                                            setShowEditMaklerModal(false);
                                            setEditingMakler(null);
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

export default VPDashboard;
