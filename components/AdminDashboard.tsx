import React, { useState, useEffect } from 'react';
import { AppView, User, Branch, Invoice } from '../types';
import { db } from '../firebaseConfig';
import { collection, query, where, getDocs, addDoc, serverTimestamp, orderBy, limit } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import PromptEditor from './admin/PromptEditor';

interface AdminDashboardProps {
    user?: User | null;
    onNavigate: (view: AppView) => void;
    onViewPresident?: (presidentId: string) => void; // NEW
    onViewBranch?: (branchId: string) => void;
    onViewDirector?: (directorId: string) => void;
    onViewMakler?: (maklerId: string) => void;
}

const AdminDashboard: React.FC<AdminDashboardProps> = ({ user, onNavigate, onViewBranch, onViewDirector, onViewMakler, onViewPresident }) => {
    const [presidents, setPresidents] = useState<User[]>([]);
    const [directors, setDirectors] = useState<User[]>([]);
    const [branches, setBranches] = useState<Branch[]>([]);
    const [vps, setVps] = useState<User[]>([]); // NEW: Load VPs
    const [auditLogs, setAuditLogs] = useState<any[]>([]); // Audit Logs
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null); // NEW ERROR STATE
    const [showPromptEditor, setShowPromptEditor] = useState(false);
    
    // Statistics
    const [totalCalls, setTotalCalls] = useState(0);
    const [totalCost, setTotalCost] = useState(0);
    const [totalRevenue, setTotalRevenue] = useState(0);
    const [overdueInvoices, setOverdueInvoices] = useState<Invoice[]>([]);
    const [branchStats, setBranchStats] = useState<Record<string, { calls: number; cost: number; revenue: number }>>({});

    // Form states
    const [showCreatePresident, setShowCreatePresident] = useState(false);
    const [showCreateDirector, setShowCreateDirector] = useState(false);
    const [showCreateBranch, setShowCreateBranch] = useState(false);

    // Create President form
    const [presidentEmail, setPresidentEmail] = useState('');
    const [presidentName, setPresidentName] = useState('');

    // Create Director form
    const [directorEmail, setDirectorEmail] = useState('');
    const [directorName, setDirectorName] = useState('');
    const [selectedPresidentId, setSelectedPresidentId] = useState('');

    // Create Branch form
    const [branchName, setBranchName] = useState('');
    const [selectedDirectorId, setSelectedDirectorId] = useState('');
    
    // Add VP form (New)
    const [showAddVPModal, setShowAddVPModal] = useState(false);
    const [selectedBranchForVP, setSelectedBranchForVP] = useState<string | null>(null);
    const [vpEmail, setVpEmail] = useState('');
    const [vpName, setVpName] = useState('');
    
    // Edit User state
    const [editingUser, setEditingUser] = useState<User | null>(null);
    const [showEditUserModal, setShowEditUserModal] = useState(false);
    const [editName, setEditName] = useState('');
    const [editEmail, setEditEmail] = useState('');
    
    const [refreshKey, setRefreshKey] = useState(0);

    // Refs for scrolling
    const presidentsRef = React.useRef<HTMLDivElement>(null);
    const directorsRef = React.useRef<HTMLDivElement>(null);
    const branchesRef = React.useRef<HTMLDivElement>(null);

    const scrollToSection = (ref: React.RefObject<HTMLDivElement>) => {
        if (ref.current) {
            ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    useEffect(() => {
        if (!db || !user || user.role !== 'admin') return;

        const loadData = async () => {
            try {
                setLoading(true);
                setError(null);

                // Načti prezidenty
                const presidentsQuery = query(
                    collection(db, 'users'),
                    where('role', '==', 'president')
                );
                const presidentsSnapshot = await getDocs(presidentsQuery);
                const presidentsData = presidentsSnapshot.docs.map(doc => ({
                    ...doc.data(),
                    id: doc.id
                })) as User[];
                setPresidents(presidentsData);

                // Načti ředitele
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

                // Načti pobočky
                const branchesQuery = query(collection(db, 'branches'));
                const branchesSnapshot = await getDocs(branchesQuery);
                const branchesData = branchesSnapshot.docs.map(doc => ({
                    ...doc.data(),
                    id: doc.id
                })) as Branch[];
                setBranches(branchesData);

                // Načti VP
                const vpsQuery = query(
                    collection(db, 'users'),
                    where('role', '==', 'vp')
                );
                const vpsSnapshot = await getDocs(vpsQuery);
                const vpsData = vpsSnapshot.docs.map(doc => ({
                    ...doc.data(),
                    id: doc.id
                })) as User[];
                setVps(vpsData);

                // Načti statistiky hovorů pro všechny pobočky
                const callsQuery = query(collection(db, 'calls'));
                const callsSnapshot = await getDocs(callsQuery);
                const calls = callsSnapshot.docs.map(doc => doc.data());
                // ... calc stats ...
                
                let totalCallsCount = 0;
                let totalCostValue = 0;
                const branchStatsMap: Record<string, { calls: number; cost: number; revenue: number }> = {};
                
                calls.forEach(call => {
                    totalCallsCount++;
                    const cost = call.cost || 0; // Use 0 if cost not set (time-based pricing)
                    totalCostValue += cost;
                    
                    const branchId = call.branchId;
                    if (branchId) {
                        if (!branchStatsMap[branchId]) {
                            branchStatsMap[branchId] = { calls: 0, cost: 0, revenue: 0 };
                        }
                        branchStatsMap[branchId].calls++;
                        branchStatsMap[branchId].cost += cost;
                    }
                });
                
                setTotalCalls(totalCallsCount);
                setTotalCost(totalCostValue);
                setBranchStats(branchStatsMap);

                // Načti faktury
                const invoicesQuery = query(collection(db, 'invoices'));
                const invoicesSnapshot = await getDocs(invoicesQuery);
                const invoices = invoicesSnapshot.docs.map(doc => ({
                    ...doc.data(),
                    id: doc.id
                })) as Invoice[];
                
                let totalRevenueValue = 0;
                const overdue: Invoice[] = [];
                const now = new Date();
                
                invoices.forEach(invoice => {
                    if (invoice.status === 'paid') {
                        totalRevenueValue += invoice.totalAmount;
                    }
                    if (invoice.status === 'sent' && invoice.dueDate) {
                        const dueDate = invoice.dueDate.toDate ? invoice.dueDate.toDate() : new Date(invoice.dueDate);
                        // ...
                        const sevenDaysAgo = new Date(now);
                        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
                        if (dueDate < sevenDaysAgo) {
                            overdue.push(invoice);
                        }
                    }
                    if (invoice.branchId && invoice.status === 'paid') {
                        if (!branchStatsMap[invoice.branchId]) {
                            branchStatsMap[invoice.branchId] = { calls: 0, cost: 0, revenue: 0 };
                        }
                        branchStatsMap[invoice.branchId].revenue += invoice.totalAmount;
                    }
                });
                
                setTotalRevenue(totalRevenueValue);
                setOverdueInvoices(overdue);
                setBranchStats(branchStatsMap);

            } catch (error: any) {
                console.error('Error loading admin dashboard data:', error);
                setError(error.message || "Chyba při načítání dat.");
            } finally {
                setLoading(false);
            }
        };

        loadData();
    }, [user, db, refreshKey]);



    const handleCreatePresident = async (e: React.FormEvent) => {
        e.preventDefault();

        try {
            const functions = getFunctions();
            const createPresidentFunction = httpsCallable(functions, 'createPresident');
            const result = await createPresidentFunction({ 
                email: presidentEmail, 
                displayName: presidentName 
            });
            console.log('President created:', result.data);
            const data = result.data as any;
            alert(`Prezident ${presidentName} byl vytvořen.\nEmail: ${presidentEmail}\n\n🔑 ZVACÍ KÓD: ${data.inviteCode}`);
            setShowCreatePresident(false);
            setPresidentEmail('');
            setPresidentName('');
            // Trigger reload
            setRefreshKey(prev => prev + 1);
        } catch (error: any) {
            console.error('Error creating president:', error);
            alert('Chyba: ' + (error.message || 'Neznámá chyba'));
        }
    };

    const handleCreateDirector = async (e: React.FormEvent) => {
        e.preventDefault();
        // President is now optional


        try {
            const functions = getFunctions();
            const createDirectorFunction = httpsCallable(functions, 'createDirector');
            const result = await createDirectorFunction({ 
                email: directorEmail, 
                displayName: directorName,
                presidentId: selectedPresidentId
            });
            console.log('Director created:', result.data);
            const data = result.data as any;
            alert(`Ředitel ${directorName} byl vytvořen.\nEmail: ${directorEmail}\n\n🔑 ZVACÍ KÓD: ${data.inviteCode}`);
            setShowCreateDirector(false);
            setDirectorEmail('');
            setDirectorName('');
            setSelectedPresidentId('');
            // Trigger reload
            setRefreshKey(prev => prev + 1);
        } catch (error: any) {
            console.error('Error creating director:', error);
            alert('Chyba: ' + (error.message || 'Neznámá chyba'));
        }
    };

    const handleCreateBranch = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedDirectorId) return;

        try {
            const functions = getFunctions();
            const createBranchFunction = httpsCallable(functions, 'createBranch');
            const result = await createBranchFunction({ 
                name: branchName,
                directorId: selectedDirectorId
            });
            console.log('Branch created:', result.data);
            alert(`Pobočka ${branchName} byla vytvořena. Nyní k ní můžete přidat Vedoucího (VP).`);
            setShowCreateBranch(false);
            setBranchName('');
            setSelectedDirectorId('');
            // Trigger reload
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

    const handleRemoveVP = async (branchId: string, vpUserId: string, vpName: string) => {
        if (!window.confirm(`Opravdu chcete odebrat VP "${vpName}" z pobočky? Uživatel bude deaktivován.`)) return;

        try {
            const functions = getFunctions();
            const removeVPFn = httpsCallable(functions, 'removeVP');
            await removeVPFn({ 
                branchId: branchId,
                vpUserId: vpUserId
            });
            alert('VP byl odebrán.');
            setRefreshKey(prev => prev + 1);
        } catch (error: any) {
             console.error('Error removing VP:', error);
             alert('Chyba: ' + error.message);
        }
    };

    const handleToggleUserStatus = async (targetUser: User) => {
        if (!window.confirm(`Opravdu chcete ${targetUser.isActive ? 'deaktivovat' : 'aktivovat'} uživatele ${targetUser.displayName}?`)) {
            return;
        }

        try {
            const functions = getFunctions();
            const toggleFn = httpsCallable(functions, 'toggleUserStatus');
            await toggleFn({ 
                userId: targetUser.id, 
                isActive: !targetUser.isActive 
            });
            
            // Refresh
            setRefreshKey(prev => prev + 1);
        } catch (error: any) {
            console.error('Error toggling user status:', error);
            alert('Chyba: ' + (error.message || 'Neznámá chyba'));
        }
    };

    const  openEditModal = (user: User) => {
        setEditingUser(user);
        setEditName(user.displayName);
        setEditEmail(user.email);
        setShowEditUserModal(true);
    };

    const handleUpdateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingUser) return;

        try {
            const functions = getFunctions();
            const updateFn = httpsCallable(functions, 'updateUser');
            await updateFn({ 
                userId: editingUser.id, 
                data: {
                    displayName: editName,
                    email: editEmail
                }
            });
            
            setShowEditUserModal(false);
            setEditingUser(null);
            alert('Uživatel byl aktualizován.');
            setRefreshKey(prev => prev + 1);
        } catch (error: any) {
            console.error('Error updating user:', error);
            alert('Chyba: ' + (error.message || 'Neznámá chyba'));
        }
    };

    if (loading) {
        return (
            <div className="space-y-6 pb-32">
                <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-lg">
                    <h1 className="text-3xl font-black text-slate-800 mb-4">💼 Admin Dashboard</h1>
                    <p className="text-slate-600">Načítání dat...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-32">
            <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-lg">
                <h1 className="text-3xl font-black text-slate-800 mb-4">💼 Admin Dashboard</h1>
                
                {/* Error Banner */}
                {error && (
                    <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl mb-6 flex items-center gap-3">
                        <span className="text-2xl">⚠️</span>
                        <div>
                            <p className="font-bold">Chyba při načítání dat</p>
                            <p className="text-sm">{error}</p>
                            <p className="text-xs mt-1 text-red-500">Zkontrolujte pravidla databáze (Firestore Rules).</p>
                        </div>
                    </div>
                )}
                
                <p className="text-slate-600 mb-6">
                    Správa hierarchie: Prezidenti → Ředitelé → Pobočky → VP → Makléři
                </p>

                {/* Statistiky */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                    <div 
                        className="bg-slate-50 rounded-xl p-4 cursor-pointer hover:bg-slate-100 transition-colors border border-transparent hover:border-slate-200"
                        onClick={() => scrollToSection(presidentsRef)}
                    >
                        <div className="flex justify-between items-center">
                            <div>
                                <div className="text-2xl font-black text-slate-800">{presidents.length}</div>
                                <div className="text-sm text-slate-600">Prezidentů</div>
                            </div>
                            <span className="text-lg opacity-50">↓</span>
                        </div>
                    </div>
                    <div 
                        className="bg-slate-50 rounded-xl p-4 cursor-pointer hover:bg-slate-100 transition-colors border border-transparent hover:border-slate-200"
                        onClick={() => scrollToSection(directorsRef)}
                    >
                        <div className="flex justify-between items-center">
                            <div>
                                <div className="text-2xl font-black text-slate-800">{directors.length}</div>
                                <div className="text-sm text-slate-600">Ředitelů</div>
                            </div>
                            <span className="text-lg opacity-50">↓</span>
                        </div>
                    </div>
                    <div 
                        className="bg-slate-50 rounded-xl p-4 cursor-pointer hover:bg-slate-100 transition-colors border border-transparent hover:border-slate-200"
                        onClick={() => scrollToSection(branchesRef)}
                    >
                        <div className="flex justify-between items-center">
                            <div>
                                <div className="text-2xl font-black text-slate-800">{branches.length}</div>
                                <div className="text-sm text-slate-600">Poboček</div>
                            </div>
                            <span className="text-lg opacity-50">↓</span>
                        </div>
                    </div>
                </div>

                {/* Finance přehled */}
                <div 
                    className="bg-gradient-to-r from-emerald-50 to-blue-50 border border-emerald-200 rounded-xl p-6 mb-6 cursor-pointer hover:shadow-md transition-shadow relative overflow-hidden group"
                    onClick={() => onNavigate(AppView.Finance)}
                >
                    <div className="absolute top-4 right-4 bg-white/50 p-2 rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
                         <span className="text-xl">↗️</span>
                    </div>
                    <h2 className="text-xl font-bold text-slate-800 mb-4 flex items-center gap-2">
                        <span>💰</span> Finance
                        <span className="text-xs font-normal text-slate-500 bg-white px-2 py-1 rounded-full border border-slate-200">Klikni pro detail</span>
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <div className="text-sm text-slate-600 mb-1">Celkem hovorů</div>
                            <div className="text-2xl font-black text-slate-800">{totalCalls}</div>
                        </div>
                        <div>
                            <div className="text-sm text-slate-600 mb-1">Náklad Google</div>
                            <div className="text-2xl font-black text-rose-600">{totalCost.toFixed(2)} Kč</div>
                        </div>
                        <div>
                            <div className="text-sm text-slate-600 mb-1">Fakturace</div>
                            <div className="text-2xl font-black text-emerald-600">{totalRevenue.toFixed(2)} Kč</div>
                        </div>
                    </div>
                    <div className="mt-4 pt-4 border-t border-emerald-200">
                        <div className="flex justify-between items-center">
                            <span className="text-sm font-medium text-slate-700">Zisk</span>
                            <span className={`text-xl font-black ${totalRevenue - totalCost >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                {(totalRevenue - totalCost).toFixed(2)} Kč
                            </span>
                        </div>
                    </div>
                </div>

                {/* Alerty */}
                {overdueInvoices.length > 0 && (
                    <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 mb-6">
                        <h3 className="text-lg font-bold text-rose-800 mb-2">⚠️ Faktury po splatnosti</h3>
                        <p className="text-sm text-rose-700">
                            {overdueInvoices.length} faktur je po splatnosti. Pobočky byly degradovány.
                        </p>
                    </div>
                )}

                
                {/* Sekce: Prezidenti (NEW) */}
                <div className="mb-8" ref={presidentsRef}>
                    <h2 className="text-xl font-bold text-slate-800 mb-4 flex items-center gap-2">
                        <span>👑</span>
                        <span>Prezidenti</span>
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {presidents.map((president) => (
                            <div key={president.id} className={`bg-white border rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow ${!president.isActive ? 'opacity-70 bg-slate-50 border-slate-300' : 'border-slate-200'}`}>
                                <div className="flex justify-between items-start mb-3">
                                    <div>
                                        <h3 className="font-bold text-slate-900">{president.displayName}</h3>
                                        <p className="text-sm text-slate-500">{president.email}</p>
                                        
                                        {/* Invite Code Display */}
                                        {president.inviteCode && (
                                            <div className="mt-2 inline-flex items-center gap-2 bg-purple-50 px-2 py-1 rounded-lg border border-purple-100">
                                                <span className="text-xs font-bold text-purple-700">Kód:</span>
                                                <code className={`text-sm font-mono font-black text-purple-800 bg-white px-2 rounded border border-purple-100 select-all ${president.inviteCodeUsed ? 'line-through opacity-50' : ''}`}>
                                                    {president.inviteCode}
                                                </code>
                                                {president.inviteCodeUsed && <span title="Kód použit">✅</span>}
                                                
                                                {/* Invite Button */}
                                                {!president.inviteCodeUsed && (
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            const subject = encodeURIComponent(`Pozvánka do aplikace Volání - Role: Prezident Sítě`);
                                                            const body = encodeURIComponent(
                                                                `Dobrý den,\n\nvytvořil jsem pro Vás účet s rolí PREZIDENT SÍTĚ.\n\n` +
                                                                `1. Otevřete aplikaci zde: ${window.location.origin}\n` +
                                                                `2. Přihlaste se přes Google.\n` +
                                                                `3. Zadejte Váš unikátní vstupní kód: ${president.inviteCode}\n\n` +
                                                                `Vítejte v týmu!`
                                                            );
                                                            window.open(`mailto:${president.email}?subject=${subject}&body=${body}`);
                                                        }}
                                                        className="text-xs bg-white hover:bg-purple-100 text-purple-700 px-2 py-1 rounded border border-purple-200 flex items-center gap-1 transition-colors"
                                                        title="Odeslat pozvánku emailem"
                                                    >
                                                        ✉️
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    <div className="bg-purple-100 text-purple-700 text-xs font-bold px-2 py-1 rounded-full">
                                        PREZIDENT
                                    </div>
                                </div>
                                <div className="mt-4 flex gap-2">
                                     {onViewPresident && (
                                        <button 
                                            onClick={() => onViewPresident(president.id)}
                                            className="flex-1 bg-purple-50 hover:bg-purple-100 text-purple-700 text-sm font-medium py-2 px-3 rounded-lg transition-colors flex items-center justify-center gap-2"
                                            title="Zobrazit dashboard prezidenta"
                                        >
                                            <span>👁️</span> Pohled prezidenta
                                        </button>
                                     )}
                                    <button 
                                        onClick={() => openEditModal(president)}
                                        className="bg-slate-100 hover:bg-slate-200 text-slate-600 p-2 rounded-lg transition-colors"
                                        title="Upravit"
                                    >
                                        ✏️
                                    </button>
                                     <button 
                                        onClick={() => handleToggleUserStatus(president)}
                                        className={`p-2 rounded-lg transition-colors ${president.isActive ? 'bg-rose-100 hover:bg-rose-200 text-rose-700' : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-700'}`}
                                        title={president.isActive ? "Deaktivovat" : "Aktivovat"}
                                    >
                                        {president.isActive ? '⛔' : '✅'}
                                    </button>
                                </div>
                            </div>
                        ))}
                        {presidents.length === 0 && (
                            <div className="col-span-full text-center py-8 bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-slate-500">
                                Zatím žádní prezidenti. Vytvořte prvního níže.
                            </div>
                        )}
                    </div>
                </div>

                {/* Sekce: Ředitelé (NEW) */}
                <div className="mb-8" ref={directorsRef}>
                    <h2 className="text-xl font-bold text-slate-800 mb-4 flex items-center gap-2">
                        <span>👔</span>
                        <span>Ředitelé</span>
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {directors.map((director) => (
                            <div key={director.id} className={`bg-white border rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow ${!director.isActive ? 'opacity-70 bg-slate-50 border-slate-300' : 'border-slate-200'}`}>
                                <div className="flex justify-between items-start mb-3">
                                    <div>
                                        <h3 className="font-bold text-slate-900">{director.displayName}</h3>
                                        <p className="text-sm text-slate-500">{director.email}</p>
                                        {/* Invite Code Display */}
                                        {/* Invite Code Display */}
                                        {director.inviteCode && (
                                            <div className="mt-2 inline-flex items-center gap-2 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-100">
                                                <span className="text-xs font-bold text-emerald-700">Zvací kód:</span>
                                                <code className={`text-sm font-mono font-black text-emerald-800 bg-white px-2 rounded border border-emerald-100 select-all ${director.inviteCodeUsed ? 'line-through opacity-50' : ''}`}>
                                                    {director.inviteCode}
                                                </code>
                                                {director.inviteCodeUsed && (
                                                    <span className="text-xs text-blue-500 font-medium flex items-center gap-1" title="Kód již byl použit">
                                                        ✅
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    <div className="bg-blue-100 text-blue-700 text-xs font-bold px-2 py-1 rounded-full">
                                        ŘEDITEL
                                    </div>
                                </div>
                                
                                <div className="mt-4 flex gap-2">
                                     {onViewDirector && (
                                        <button 
                                            onClick={() => onViewDirector(director.id)}
                                            className="flex-1 bg-blue-50 hover:bg-blue-100 text-blue-700 text-sm font-medium py-2 px-3 rounded-lg transition-colors flex items-center justify-center gap-2"
                                        >
                                            <span>👁️</span> Pohled ředitele
                                        </button>
                                     )}
                                    <button 
                                        onClick={() => openEditModal(director)}
                                        className="bg-slate-100 hover:bg-slate-200 text-slate-600 p-2 rounded-lg transition-colors"
                                        title="Upravit"
                                    >
                                        ✏️
                                    </button>
                                     <button 
                                        onClick={() => handleToggleUserStatus(director)}
                                        className={`p-2 rounded-lg transition-colors ${director.isActive ? 'bg-rose-100 hover:bg-rose-200 text-rose-700' : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-700'}`}
                                        title={director.isActive ? "Deaktivovat" : "Aktivovat"}
                                    >
                                        {director.isActive ? '⛔' : '✅'}
                                    </button>
                                 </div>
                            </div>
                        ))}
                        {directors.length === 0 && (
                            <div className="col-span-full text-center py-8 bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-slate-500">
                                Zatím žádní ředitelé. Vytvořte prvního níže.
                            </div>
                        )}
                    </div>
                </div>

                <div className="mb-8" ref={branchesRef}>
                    <h2 className="text-xl font-bold text-slate-800 mb-4 flex items-center gap-2">
                        <span>🏢</span>
                        <span>Pobočky</span>
                    </h2>
                    <div className="space-y-3">
                        {branches.map((branch) => {
                            const stats = branchStats[branch.id] || { calls: 0, cost: 0, revenue: 0 };
                            // Find VP for this branch
                            const vp = vps.find(v => v.branchId === branch.id) || (branch.vpUserId ? vps.find(v => v.id === branch.vpUserId) : undefined);

                            return (
                                <div
                                    key={branch.id}
                                    className="bg-white border border-slate-200 rounded-xl p-4 hover:shadow-md transition-shadow cursor-pointer"
                                    onClick={() => onViewBranch && onViewBranch(branch.id)}
                                >
                                    <div className="flex justify-between items-start">
                                        <div className="flex-1">
                                            <div className="flex items-center gap-2 mb-2">
                                                <h3 className="text-lg font-bold text-slate-800">{branch.name}</h3>
                                                {branch.status === 'degraded' && (
                                                    <span className="text-xs px-2 py-1 bg-rose-100 text-rose-700 rounded-full font-semibold">
                                                        Degradovaná
                                                    </span>
                                                )}
                                            </div>
                                            
                                            {/* VP INFO */}
                                            <div className="mb-3 flex items-center gap-2" onClick={e => e.stopPropagation()}>
                                                <span className="text-sm text-slate-500">VP:</span>
                                                {vp ? (
                                                    <div className="flex items-center gap-2 bg-slate-50 px-2 py-1 rounded border border-slate-200">
                                                        <span className="text-sm font-medium text-slate-800">{vp.displayName}</span>
                                                        
                                                        {/* Invite Code Logic - UPRAVENO: Zobrazujeme status kódu */}
                                                        {vp.inviteCode ? (
                                                            <div className="flex items-center gap-2">
                                                                <div className={`text-xs px-2 py-1 rounded font-mono border ${vp.inviteCodeUsed ? 'bg-slate-100 text-slate-400 border-slate-200 line-through' : 'bg-indigo-50 text-indigo-700 border-indigo-100'}`}>
                                                                    {vp.inviteCode}
                                                                </div>
                                                                {!vp.inviteCodeUsed && (
                                                                    <button
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            const subject = encodeURIComponent(`Pozvánka do aplikace Volání - Role: Vedoucí Pobočky (VP)`);
                                                                            const body = encodeURIComponent(
                                                                                `Dobrý den,\n\nzvu Vás do tréninkové aplikace Volání.\n\n` +
                                                                                `1. Otevřete aplikaci zde: ${window.location.origin}\n` +
                                                                                `2. Přihlaste se přes Google.\n` +
                                                                                `3. Zadejte Váš unikátní vstupní kód: ${vp.inviteCode}\n\n` +
                                                                                `Těšíme se na spolupráci!`
                                                                            );
                                                                            window.open(`mailto:${vp.email}?subject=${subject}&body=${body}`);
                                                                        }}
                                                                        className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded border border-slate-300 flex items-center gap-1 transition-colors"
                                                                        title="Otevřít email s pozvánkou"
                                                                    >
                                                                        ✉️
                                                                    </button>
                                                                )}
                                                                {vp.inviteCodeUsed && (
                                                                    <span className="text-xs text-emerald-600 font-medium" title="Kód již byl použit">
                                                                        ✅
                                                                    </span>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <span className="text-xs text-slate-400 italic">Bez kódu</span>
                                                        )}

                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                openEditModal(vp);
                                                            }}
                                                            className="p-1 hover:bg-slate-200 rounded text-slate-400 hover:text-slate-600 transition-colors"
                                                            title="Upravit VP"
                                                        >
                                                            ✏️
                                                        </button>
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleRemoveVP(branch.id, vp.id, vp.displayName);
                                                            }}
                                                            className="text-xs text-red-500 hover:text-red-700 font-bold px-1"
                                                            title="Odebrat VP"
                                                        >
                                                            ✕
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setSelectedBranchForVP(branch.id);
                                                            setShowAddVPModal(true);
                                                        }}
                                                        className="text-xs bg-emerald-100 hover:bg-emerald-200 text-emerald-700 font-bold px-2 py-1 rounded transition-colors"
                                                    >
                                                        + Přidat VP
                                                    </button>
                                                )}
                                            </div>

                                            <div className="grid grid-cols-3 gap-4 text-sm">
                                                <div>
                                                    <div className="text-slate-600">Hovorů</div>
                                                    <div className="font-bold text-slate-800">{stats.calls}</div>
                                                </div>
                                                <div>
                                                    <div className="text-slate-600">Náklad</div>
                                                    <div className="font-bold text-rose-600">{stats.cost.toFixed(2)} Kč</div>
                                                </div>
                                                <div>
                                                    <div className="text-slate-600">Fakturace</div>
                                                    <div className="font-bold text-emerald-600">{stats.revenue.toFixed(2)} Kč</div>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="text-slate-400">
                                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                                                <path fillRule="evenodd" d="M16.28 11.47a.75.75 0 0 1 0 1.06l-7.5 7.5a.75.75 0 0 1-1.06-1.06L14.69 12 7.72 5.03a.75.75 0 0 1 1.06-1.06l7.5 7.5Z" clipRule="evenodd" />
                                            </svg>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Akce */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                    <button
                        onClick={() => setShowCreatePresident(true)}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-xl transition-colors"
                    >
                        ➕ Přidat Prezidenta
                    </button>
                    <button
                        onClick={() => setShowCreateDirector(true)}
                        className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-xl transition-colors"
                    >
                        ➕ Přidat Ředitele
                    </button>
                    <button
                        onClick={() => setShowCreateBranch(true)}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-6 rounded-xl transition-colors"
                    >
                        ➕ Přidat Pobočku
                    </button>
                    <button
                        onClick={() => setShowPromptEditor(true)}
                        className="bg-slate-800 hover:bg-slate-900 text-white font-bold py-3 px-6 rounded-xl transition-colors border-2 border-slate-700 shadow-lg flex items-center justify-center gap-2"
                    >
                        <span>⚙️</span>
                        <span>AI Konfigurace</span>
                    </button>
                </div>

                {/* Prompt Editor Modal */}
                {showPromptEditor && <PromptEditor onClose={() => setShowPromptEditor(false)} adminId={user?.id || 'admin'} />}

                {/* Formulář: Vytvořit Prezidenta */}
                {showCreatePresident && (
                    <div className="mt-6 p-6 bg-slate-50 rounded-xl border border-slate-200">
                        <h3 className="text-xl font-bold text-slate-800 mb-4">Vytvořit Prezidenta</h3>
                        <form onSubmit={handleCreatePresident} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Jméno
                                </label>
                                <input
                                    type="text"
                                    value={presidentName}
                                    onChange={(e) => setPresidentName(e.target.value)}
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
                                    value={presidentEmail}
                                    onChange={(e) => setPresidentEmail(e.target.value)}
                                    required
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                                />
                            </div>
                            <div className="flex gap-3">
                                <button
                                    type="submit"
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-6 rounded-lg transition-colors"
                                >
                                    Vytvořit
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowCreatePresident(false);
                                        setPresidentEmail('');
                                        setPresidentName('');
                                    }}
                                    className="bg-slate-300 hover:bg-slate-400 text-slate-800 font-bold py-2 px-6 rounded-lg transition-colors"
                                >
                                    Zrušit
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {/* Formulář: Vytvořit Ředitele */}
                {showCreateDirector && (
                    <div className="mt-6 p-6 bg-slate-50 rounded-xl border border-slate-200">
                        <h3 className="text-xl font-bold text-slate-800 mb-4">Vytvořit Ředitele</h3>
                        <form onSubmit={handleCreateDirector} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Prezident
                                </label>
                                <select
                                    value={selectedPresidentId}
                                    onChange={(e) => setSelectedPresidentId(e.target.value)}
                                    // required - REMOVED
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                >
                                    <option value="">Bez prezidenta (Volitelné)</option>
                                    {presidents.map((president) => (
                                        <option key={president.id} value={president.id}>
                                            {president.displayName} ({president.email})
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Jméno
                                </label>
                                <input
                                    type="text"
                                    value={directorName}
                                    onChange={(e) => setDirectorName(e.target.value)}
                                    required
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Email
                                </label>
                                <input
                                    type="email"
                                    value={directorEmail}
                                    onChange={(e) => setDirectorEmail(e.target.value)}
                                    required
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                />
                            </div>
                            <div className="flex gap-3">
                                <button
                                    type="submit"
                                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-6 rounded-lg transition-colors"
                                >
                                    Vytvořit
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowCreateDirector(false);
                                        setDirectorEmail('');
                                        setDirectorName('');
                                        setSelectedPresidentId('');
                                    }}
                                    className="bg-slate-300 hover:bg-slate-400 text-slate-800 font-bold py-2 px-6 rounded-lg transition-colors"
                                >
                                    Zrušit
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {/* Formulář: Vytvořit Pobočku */}
                {showCreateBranch && (
                    <div className="mt-6 p-6 bg-slate-50 rounded-xl border border-slate-200">
                        <h3 className="text-xl font-bold text-slate-800 mb-4">Vytvořit Pobočku</h3>
                        <form onSubmit={handleCreateBranch} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Ředitel
                                </label>
                                <select
                                    value={selectedDirectorId}
                                    onChange={(e) => setSelectedDirectorId(e.target.value)}
                                    required
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                >
                                    <option value="">Vyberte ředitele</option>
                                    <option value={user?.id}>Já (Admin)</option>
                                    {directors.map((director) => (
                                        <option key={director.id} value={director.id}>
                                            {director.displayName} ({director.email})
                                        </option>
                                    ))}
                                </select>
                            </div>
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
                                        setSelectedDirectorId('');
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

                

                {/* AUDIT LOG SECTION (Big Brother) */}
                <div className="mt-12 mb-8">
                    <h2 className="text-2xl font-black text-slate-800 mb-4 flex items-center gap-2">
                        🛡️ Audit Log <span className="text-sm font-normal text-slate-500">(Posledních 50 akcí)</span>
                    </h2>
                    
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase tracking-wider">
                                        <th className="p-4 font-bold">Čas</th>
                                        <th className="p-4 font-bold">Akce</th>
                                        <th className="p-4 font-bold">Aktér</th>
                                        <th className="p-4 font-bold">Cíl</th>
                                        <th className="p-4 font-bold">Detaily</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-sm">
                                    {auditLogs.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="p-8 text-center text-slate-500">
                                                Zatím žádné záznamy v logu.
                                            </td>
                                        </tr>
                                    ) : (
                                        auditLogs.map((log) => (
                                            <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                                                <td className="p-4 text-slate-600 whitespace-nowrap">
                                                    {log.timestamp?.toDate ? log.timestamp.toDate().toLocaleString('cs-CZ') : 'N/A'}
                                                </td>
                                                <td className="p-4 font-bold text-slate-800">
                                                    <span className={`px-2 py-1 rounded text-xs border ${
                                                        log.action.includes('DELETE') ? 'bg-red-50 text-red-700 border-red-100' :
                                                        log.action.includes('CREATE') ? 'bg-emerald-50 text-emerald-700 border-emerald-100' :
                                                        log.action.includes('UPDATE') ? 'bg-blue-50 text-blue-700 border-blue-100' :
                                                        'bg-slate-100 text-slate-700 border-slate-200'
                                                    }`}>
                                                        {log.action}
                                                    </span>
                                                </td>
                                                <td className="p-4 text-slate-600 font-mono text-xs">
                                                    {log.actorId ? log.actorId.substring(0, 8) : 'System'}...
                                                </td>
                                                <td className="p-4 text-slate-600">
                                                    <span className="font-bold">{log.targetType}</span> / <span className="font-mono text-xs">{log.targetId ? log.targetId.substring(0, 8) : ''}...</span>
                                                </td>
                                                <td className="p-4 text-slate-500 text-xs font-mono max-w-md truncate">
                                                    {JSON.stringify(log.details)}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* Edit User Modal */}
                {showEditUserModal && editingUser && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
                        <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl">
                            <h3 className="text-xl font-bold text-slate-800 mb-4">Upravit uživatele</h3>
                            <form onSubmit={handleUpdateUser} className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Jméno</label>
                                    <input
                                        type="text"
                                        value={editName}
                                        onChange={(e) => setEditName(e.target.value)}
                                        className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                                    <input
                                        type="email"
                                        value={editEmail}
                                        onChange={(e) => setEditEmail(e.target.value)}
                                        className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                                        required
                                    />
                                </div>
                                <div className="flex justify-end gap-3 mt-6">
                                    <button
                                        type="button"
                                        onClick={() => setShowEditUserModal(false)}
                                        className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                                    >
                                        Zrušit
                                    </button>
                                    <button
                                        type="submit"
                                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-colors"
                                    >
                                        Uložit změny
                                    </button>
                                </div>
                            </form>
                        </div>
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
            </div>
        </div>
    );
};

export default AdminDashboard;
