import React, { useState, useEffect } from 'react';
import { db } from '../firebaseConfig';
import { collection, query, getDocs, orderBy, where, doc, updateDoc, Timestamp } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { Branch, Invoice, User } from '../types';

interface FinanceViewProps {
    onBack: () => void;
}

interface BrokerStat {
    id: string;
    name: string;
    calls: number;
    minutes: number;
    cost: number;
    billedAmount: number;
}

interface BranchStat {
    id: string;
    name: string;
    calls: number;
    minutes: number;
    cost: number;
    revenue: number;
    brokers: Record<string, BrokerStat>;
}

interface CentralaStat {
    calls: number;
    minutes: number;
    cost: number;
    users: Record<string, BrokerStat>;
}

// Call data from Firestore
interface CallData {
    duration?: number;
    cost?: number;
    billedAmount?: number;
    branchId?: string;
    userId?: string;
    datetime?: any;
}

const FinanceView: React.FC<FinanceViewProps> = ({ onBack }) => {
    const [loading, setLoading] = useState(true);
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [branches, setBranches] = useState<Branch[]>([]);

    // Data State
    const [branchStats, setBranchStats] = useState<Record<string, BranchStat>>({});
    const [centralaStats, setCentralaStats] = useState<CentralaStat>({ calls: 0, minutes: 0, cost: 0, users: {} });

    // UI State
    const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
    const [showCentralaDetail, setShowCentralaDetail] = useState(false);
    const [showPricingModal, setShowPricingModal] = useState(false);

    // Filter State
    const [filterPeriod, setFilterPeriod] = useState<'this_month' | 'last_month' | 'all'>('this_month');

    // Pricing State
    const [costPerMinute, setCostPerMinute] = useState(1.50);
    const [pricePerMinute, setPricePerMinute] = useState(3.75);
    const [savingPricing, setSavingPricing] = useState(false);

    // Totals
    const [totalCost, setTotalCost] = useState(0);
    const [totalRevenue, setTotalRevenue] = useState(0);

    // Get date range based on filter
    const getDateRange = () => {
        const now = new Date();
        if (filterPeriod === 'this_month') {
            const start = new Date(now.getFullYear(), now.getMonth(), 1);
            const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
            return { start, end };
        } else if (filterPeriod === 'last_month') {
            const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
            return { start, end };
        }
        return null; // All time
    };

    useEffect(() => {
        const loadData = async () => {
            try {
                setLoading(true);

                // 1. Load pricing settings
                const functions = getFunctions();
                try {
                    const getPricing = httpsCallable(functions, 'getPricingSettings');
                    const pricingResult = await getPricing({});
                    const pricingData = pricingResult.data as any;
                    if (pricingData.costPerMinute) setCostPerMinute(pricingData.costPerMinute);
                    if (pricingData.pricePerMinute) setPricePerMinute(pricingData.pricePerMinute);
                } catch (e) {
                    console.warn('Could not load pricing settings, using defaults');
                }

                // 2. Fetch Branches
                const branchesSnapshot = await getDocs(collection(db, 'branches'));
                const branchesData = branchesSnapshot.docs.map(doc => ({
                    ...doc.data(),
                    id: doc.id
                })) as Branch[];
                setBranches(branchesData);

                // 3. Fetch Users (for names)
                const usersSnapshot = await getDocs(collection(db, 'users'));
                const usersMap: Record<string, string> = {};
                usersSnapshot.docs.forEach(doc => {
                    const data = doc.data();
                    usersMap[doc.id] = data.displayName || data.email || 'Neznámý';
                });

                // 4. Fetch Calls (with date filter)
                const dateRange = getDateRange();
                let callsQuery;
                if (dateRange) {
                    callsQuery = query(
                        collection(db, 'calls'),
                        where('datetime', '>=', Timestamp.fromDate(dateRange.start)),
                        where('datetime', '<=', Timestamp.fromDate(dateRange.end))
                    );
                } else {
                    callsQuery = query(collection(db, 'calls'));
                }
                const callsSnapshot = await getDocs(callsQuery);
                const calls = callsSnapshot.docs.map(doc => doc.data());

                const statsMap: Record<string, BranchStat> = {};
                const centrala: CentralaStat = { calls: 0, minutes: 0, cost: 0, users: {} };
                let totalCostVal = 0;

                // Init stats for known branches
                branchesData.forEach(b => {
                    statsMap[b.id] = {
                        id: b.id,
                        name: b.name,
                        calls: 0,
                        minutes: 0,
                        cost: 0,
                        revenue: 0,
                        brokers: {}
                    };
                });

                calls.forEach((call: CallData) => {
                    const durationMins = Math.ceil((call.duration || 0) / 60);
                    const callCost = call.cost !== undefined ? call.cost : (durationMins * 1.50);
                    const callPrice = call.billedAmount !== undefined ? call.billedAmount : (durationMins * 3.75);

                    totalCostVal += callCost;

                    const branchId = call.branchId;
                    const userId = call.userId;

                    if (!branchId || branchId === 'HEADQUARTERS') {
                        // CENTRÁLA
                        centrala.calls++;
                        centrala.minutes += durationMins;
                        centrala.cost += callCost;

                        if (userId) {
                            if (!centrala.users[userId]) {
                                centrala.users[userId] = {
                                    id: userId,
                                    name: usersMap[userId] || 'Neznámý',
                                    calls: 0,
                                    minutes: 0,
                                    cost: 0,
                                    billedAmount: 0
                                };
                            }
                            centrala.users[userId].calls++;
                            centrala.users[userId].minutes += durationMins;
                            centrala.users[userId].cost += callCost;
                        }
                    } else {
                        // POBOČKA
                        if (!statsMap[branchId]) {
                            statsMap[branchId] = {
                                id: branchId,
                                name: 'Smazaná pobočka',
                                calls: 0,
                                minutes: 0,
                                cost: 0,
                                revenue: 0,
                                brokers: {}
                            };
                        }

                        const bStat = statsMap[branchId];
                        bStat.calls++;
                        bStat.minutes += durationMins;
                        bStat.cost += callCost;

                        if (userId) {
                            if (!bStat.brokers[userId]) {
                                bStat.brokers[userId] = {
                                    id: userId,
                                    name: usersMap[userId] || 'Neznámý makléř',
                                    calls: 0,
                                    minutes: 0,
                                    cost: 0,
                                    billedAmount: 0
                                };
                            }
                            bStat.brokers[userId].calls++;
                            bStat.brokers[userId].minutes += durationMins;
                            bStat.brokers[userId].cost += callCost;
                            bStat.brokers[userId].billedAmount += callPrice;
                        }
                    }
                });

                // 5. Fetch Invoices
                const invoicesQuery = query(collection(db, 'invoices'), orderBy('createdAt', 'desc'));
                const invoicesSnapshot = await getDocs(invoicesQuery);
                const invoicesData = invoicesSnapshot.docs.map(doc => ({
                    ...doc.data(),
                    id: doc.id,
                    createdAt: doc.data().createdAt?.toDate ? doc.data().createdAt.toDate() : new Date(doc.data().createdAt),
                    dueDate: doc.data().dueDate?.toDate ? doc.data().dueDate.toDate() : new Date(doc.data().dueDate),
                    periodStart: doc.data().periodStart?.toDate ? doc.data().periodStart.toDate() : new Date(doc.data().periodStart),
                    periodEnd: doc.data().periodEnd?.toDate ? doc.data().periodEnd.toDate() : new Date(doc.data().periodEnd),
                })) as Invoice[];

                setInvoices(invoicesData);

                let totalRevenueVal = 0;
                invoicesData.forEach(inv => {
                    if (inv.branchId && statsMap[inv.branchId]) {
                        statsMap[inv.branchId].revenue += inv.totalAmount;
                    }
                    totalRevenueVal += inv.totalAmount;
                });

                setCentralaStats(centrala);
                setBranchStats(statsMap);
                setTotalCost(totalCostVal);
                setTotalRevenue(totalRevenueVal);

            } catch (error) {
                console.error("Error loading finance data:", error);
            } finally {
                setLoading(false);
            }
        };

        loadData();
    }, [filterPeriod]);

    const handleSavePricing = async () => {
        setSavingPricing(true);
        try {
            const functions = getFunctions();
            const updatePricing = httpsCallable(functions, 'updatePricingSettings');
            await updatePricing({ costPerMinute, pricePerMinute });
            setShowPricingModal(false);
            alert('Cenotvorba uložena!');
        } catch (error: any) {
            alert('Chyba: ' + error.message);
        } finally {
            setSavingPricing(false);
        }
    };

    const handleMarkAsPaid = async (invoiceId: string) => {
        try {
            await updateDoc(doc(db, 'invoices', invoiceId), {
                status: 'paid',
                paidAt: Timestamp.now()
            });
            setInvoices(prev => prev.map(inv =>
                inv.id === invoiceId ? { ...inv, status: 'paid' as const } : inv
            ));
        } catch (error: any) {
            alert('Chyba: ' + error.message);
        }
    };

    const formatCurrency = (val: number) => {
        return new Intl.NumberFormat('cs-CZ', { style: 'currency', currency: 'CZK' }).format(val);
    };

    const formatDate = (date: any) => {
        if (!date) return '-';
        return new Date(date).toLocaleDateString('cs-CZ');
    };

    const margin = pricePerMinute > 0 ? ((pricePerMinute - costPerMinute) / pricePerMinute * 100).toFixed(0) : 0;
    const profit = totalRevenue - totalCost;

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[50vh]">
                <div className="w-12 h-12 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin"></div>
            </div>
        );
    }

    // View: Detail Pobočky
    if (selectedBranchId && branchStats[selectedBranchId]) {
        const branch = branchStats[selectedBranchId];
        const sortedBrokers = (Object.values(branch.brokers) as BrokerStat[]).sort((a, b) => b.billedAmount - a.billedAmount);

        return (
            <div className="space-y-6 pb-32">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => setSelectedBranchId(null)}
                        className="bg-white hover:bg-slate-50 text-slate-600 px-4 py-2 rounded-xl border border-slate-200 font-bold transition-colors flex items-center gap-2"
                    >
                        <span>⬅️</span> Zpět na přehled
                    </button>
                    <div>
                        <h1 className="text-2xl font-black text-slate-800">Detail: {branch.name}</h1>
                        <p className="text-slate-500 text-sm">Rozpad podle makléřů</p>
                    </div>
                </div>

                <div className="bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
                                <th className="p-4 font-bold">Makléř</th>
                                <th className="p-4 font-bold text-right">Hovorů</th>
                                <th className="p-4 font-bold text-right">Minut</th>
                                <th className="p-4 font-bold text-right">Náklad</th>
                                <th className="p-4 font-bold text-right">K fakturaci</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {sortedBrokers.map(broker => (
                                <tr key={broker.id} className="hover:bg-slate-50">
                                    <td className="p-4 font-bold text-slate-800">{broker.name}</td>
                                    <td className="p-4 text-right text-slate-600">{broker.calls}</td>
                                    <td className="p-4 text-right text-slate-600">{broker.minutes}</td>
                                    <td className="p-4 text-right font-mono text-rose-600">{formatCurrency(broker.cost)}</td>
                                    <td className="p-4 text-right font-mono text-blue-600 font-bold">{formatCurrency(broker.billedAmount)}</td>
                                </tr>
                            ))}
                            {sortedBrokers.length === 0 && (
                                <tr><td colSpan={5} className="p-8 text-center text-slate-400 italic">Žádní makléři</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        );
    }

    // Main View
    return (
        <div className="space-y-6 pb-32">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <button
                        onClick={onBack}
                        className="bg-white hover:bg-slate-50 text-slate-600 px-4 py-2 rounded-xl border border-slate-200 font-bold transition-colors"
                    >
                        ⬅️ Zpět
                    </button>
                    <h1 className="text-2xl font-black text-slate-800">💰 Finance</h1>
                </div>

                <div className="flex items-center gap-3">
                    {/* Filter */}
                    <select
                        value={filterPeriod}
                        onChange={(e) => setFilterPeriod(e.target.value as any)}
                        className="bg-white border border-slate-200 rounded-xl px-4 py-2 font-medium text-slate-700"
                    >
                        <option value="this_month">Tento měsíc</option>
                        <option value="last_month">Minulý měsíc</option>
                        <option value="all">Celkem</option>
                    </select>

                    {/* Pricing Settings */}
                    <button
                        onClick={() => setShowPricingModal(true)}
                        className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-xl font-bold transition-colors flex items-center gap-2"
                    >
                        ⚙️ Cenotvorba
                    </button>
                </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
                    <div className="text-xs text-slate-500 font-bold uppercase mb-1">Náklady (Google)</div>
                    <div className="text-2xl font-black text-rose-500">{formatCurrency(totalCost)}</div>
                </div>

                <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
                    <div className="text-xs text-slate-500 font-bold uppercase mb-1">Fakturace</div>
                    <div className="text-2xl font-black text-blue-600">{formatCurrency(totalRevenue)}</div>
                </div>

                <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
                    <div className="text-xs text-slate-500 font-bold uppercase mb-1">Zisk ({margin}%)</div>
                    <div className={`text-2xl font-black ${profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {formatCurrency(profit)}
                    </div>
                </div>

                <div className="bg-slate-50 p-5 rounded-2xl shadow-sm border border-slate-200">
                    <div className="text-xs text-slate-500 font-bold uppercase mb-1">Centrála (Režie)</div>
                    <div className="text-2xl font-black text-slate-600">{formatCurrency(centralaStats.cost)}</div>
                    <button
                        onClick={() => setShowCentralaDetail(!showCentralaDetail)}
                        className="text-xs text-blue-600 hover:underline mt-1"
                    >
                        {showCentralaDetail ? 'Skrýt' : 'Detail →'}
                    </button>
                </div>
            </div>

            {/* Centrala Detail */}
            {showCentralaDetail && (
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200">
                    <h3 className="font-bold text-slate-700 mb-3">🏢 Centrála - Detail</h3>
                    <div className="space-y-2">
                        {(Object.values(centralaStats.users) as BrokerStat[]).map(user => (
                            <div key={user.id} className="flex justify-between bg-white p-3 rounded-xl">
                                <span className="font-medium text-slate-700">{user.name}</span>
                                <span className="font-mono text-sm text-rose-600">{user.calls} hov. / {formatCurrency(user.cost)}</span>
                            </div>
                        ))}
                        {Object.keys(centralaStats.users).length === 0 && (
                            <p className="text-slate-400 italic text-sm">Žádné hovory z Centrály</p>
                        )}
                    </div>
                </div>
            )}

            {/* Branches Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
                <div className="p-4 border-b border-slate-100 bg-slate-50">
                    <h2 className="font-bold text-slate-800">🏢 Pobočky</h2>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="bg-slate-50 text-slate-500 text-xs uppercase">
                                <th className="p-4 font-bold">Pobočka</th>
                                <th className="p-4 font-bold text-right">Minut</th>
                                <th className="p-4 font-bold text-right">Náklad</th>
                                <th className="p-4 font-bold text-right">Fakturováno</th>
                                <th className="p-4 font-bold text-right">Zisk</th>
                                <th className="p-4"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {(Object.values(branchStats) as BranchStat[]).map(branch => {
                                const branchProfit = branch.revenue - branch.cost;
                                return (
                                    <tr key={branch.id} className="hover:bg-slate-50 cursor-pointer group" onClick={() => setSelectedBranchId(branch.id)}>
                                        <td className="p-4 font-bold text-slate-800">{branch.name}</td>
                                        <td className="p-4 text-right text-slate-600">{branch.minutes}</td>
                                        <td className="p-4 text-right font-mono text-rose-600">{formatCurrency(branch.cost)}</td>
                                        <td className="p-4 text-right font-mono text-blue-600">{formatCurrency(branch.revenue)}</td>
                                        <td className={`p-4 text-right font-mono font-bold ${branchProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                            {formatCurrency(branchProfit)}
                                        </td>
                                        <td className="p-4 text-right">
                                            <span className="text-slate-400 group-hover:text-blue-600 text-sm opacity-0 group-hover:opacity-100">Detail →</span>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Invoices Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
                <div className="p-4 border-b border-slate-100 bg-slate-50">
                    <h2 className="font-bold text-slate-800">📄 Faktury</h2>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="bg-slate-50 text-slate-500 text-xs uppercase">
                                <th className="p-4 font-bold">Pobočka</th>
                                <th className="p-4 font-bold">Období</th>
                                <th className="p-4 font-bold text-right">Částka</th>
                                <th className="p-4 font-bold text-center">Status</th>
                                <th className="p-4 font-bold text-right">Akce</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {invoices.slice(0, 10).map(invoice => (
                                <tr key={invoice.id} className="hover:bg-slate-50">
                                    <td className="p-4 font-bold text-slate-800">
                                        {branchStats[invoice.branchId]?.name || 'Neznámá'}
                                    </td>
                                    <td className="p-4 text-slate-500 text-sm">
                                        {formatDate(invoice.periodStart)} - {formatDate(invoice.periodEnd)}
                                    </td>
                                    <td className="p-4 text-right font-mono font-bold">{formatCurrency(invoice.totalAmount)}</td>
                                    <td className="p-4 text-center">
                                        <span className={`px-2 py-1 rounded-full text-xs font-bold uppercase ${
                                            invoice.status === 'paid' ? 'bg-emerald-100 text-emerald-700' :
                                            invoice.status === 'overdue' ? 'bg-rose-100 text-rose-700' :
                                            'bg-slate-100 text-slate-600'
                                        }`}>
                                            {invoice.status === 'paid' ? 'Zaplaceno' :
                                             invoice.status === 'overdue' ? 'Po splatnosti' : 'Čeká'}
                                        </span>
                                    </td>
                                    <td className="p-4 text-right">
                                        {invoice.status !== 'paid' && (
                                            <button
                                                onClick={() => handleMarkAsPaid(invoice.id)}
                                                className="text-emerald-600 hover:text-emerald-700 text-sm font-bold"
                                            >
                                                ✓ Zaplaceno
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                            {invoices.length === 0 && (
                                <tr><td colSpan={5} className="p-8 text-center text-slate-400 italic">Žádné faktury</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Pricing Modal */}
            {showPricingModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl">
                        <h2 className="text-xl font-bold text-slate-800 mb-4">⚙️ Nastavení Cenotvorby</h2>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-bold text-slate-600 mb-1">Nákladová cena (Google)</label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={costPerMinute}
                                        onChange={(e) => setCostPerMinute(parseFloat(e.target.value) || 0)}
                                        className="flex-1 border border-slate-300 rounded-xl px-4 py-2 text-lg font-mono"
                                    />
                                    <span className="text-slate-500">Kč/min</span>
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-slate-600 mb-1">Prodejní cena (Pobočky)</label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={pricePerMinute}
                                        onChange={(e) => setPricePerMinute(parseFloat(e.target.value) || 0)}
                                        className="flex-1 border border-slate-300 rounded-xl px-4 py-2 text-lg font-mono"
                                    />
                                    <span className="text-slate-500">Kč/min</span>
                                </div>
                            </div>

                            <div className="bg-slate-50 p-4 rounded-xl">
                                <div className="flex justify-between">
                                    <span className="text-slate-600">Marže:</span>
                                    <span className="font-bold text-emerald-600">{margin}%</span>
                                </div>
                            </div>
                        </div>

                        <div className="flex gap-3 mt-6">
                            <button
                                onClick={() => setShowPricingModal(false)}
                                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-3 rounded-xl font-bold"
                            >
                                Zrušit
                            </button>
                            <button
                                onClick={handleSavePricing}
                                disabled={savingPricing}
                                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-3 rounded-xl font-bold disabled:opacity-50"
                            >
                                {savingPricing ? 'Ukládám...' : 'Uložit'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default FinanceView;
