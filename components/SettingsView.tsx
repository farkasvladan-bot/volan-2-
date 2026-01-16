import React, { useState } from 'react';
import { User } from '../types';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { getApp } from 'firebase/app';
import { getAuth, signOut } from 'firebase/auth';

interface SettingsViewProps {
    user: User | null;
    onClose: () => void;
}

const SettingsView: React.FC<SettingsViewProps> = ({ user, onClose }) => {
    // Report Problem state
    const [showReportForm, setShowReportForm] = useState(false);
    const [reportTitle, setReportTitle] = useState('');
    const [reportDescription, setReportDescription] = useState('');
    const [reportScreen, setReportScreen] = useState(window.location.hash || 'Home');
    const [reportSubmitting, setReportSubmitting] = useState(false);
    
    // Delete Account state
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [deleteConfirmText, setDeleteConfirmText] = useState('');
    const [deleteSubmitting, setDeleteSubmitting] = useState(false);

    const handleReportProblem = async (e: React.FormEvent) => {
        e.preventDefault();
        setReportSubmitting(true);
        
        try {
            const functions = getFunctions(getApp());
            const reportProblemFn = httpsCallable(functions, 'reportProblem');
            await reportProblemFn({
                title: reportTitle,
                description: reportDescription,
                screen: reportScreen
            });
            
            alert('Problém byl nahlášen. Děkujeme za zpětnou vazbu!');
            setShowReportForm(false);
            setReportTitle('');
            setReportDescription('');
        } catch (error: any) {
            console.error('Error reporting problem:', error);
            alert('Chyba při nahlášení: ' + (error.message || 'Neznámá chyba'));
        } finally {
            setReportSubmitting(false);
        }
    };

    const handleDeleteAccount = async () => {
        if (deleteConfirmText !== 'SMAZAT') {
            alert('Pro smazání účtu napište "SMAZAT"');
            return;
        }
        
        setDeleteSubmitting(true);
        
        try {
            const functions = getFunctions(getApp());
            const deleteAccountFn = httpsCallable(functions, 'deleteAccount');
            await deleteAccountFn({});
            
            // Sign out after deletion
            const auth = getAuth(getApp());
            await signOut(auth);
            
            alert('Váš účet byl smazán.');
            window.location.reload();
        } catch (error: any) {
            console.error('Error deleting account:', error);
            alert('Chyba při mazání účtu: ' + (error.message || 'Neznámá chyba'));
        } finally {
            setDeleteSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl max-h-[90vh] overflow-y-auto">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-2xl font-black text-slate-800">⚙️ Nastavení</h2>
                    <button
                        onClick={onClose}
                        className="text-slate-400 hover:text-slate-600 text-2xl"
                    >
                        ×
                    </button>
                </div>

                {/* User Info */}
                <div className="bg-slate-50 rounded-xl p-4 mb-6">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center text-xl">
                            👤
                        </div>
                        <div>
                            <div className="font-bold text-slate-800">{user?.displayName || 'Uživatel'}</div>
                            <div className="text-sm text-slate-500">{user?.email}</div>
                            <div className="text-xs text-slate-400 mt-1">Role: {user?.role || 'Neznámá'}</div>
                        </div>
                    </div>
                </div>

                {/* Report Problem */}
                <div className="mb-6">
                    <h3 className="text-lg font-bold text-slate-800 mb-3 flex items-center gap-2">
                        🐛 Nahlásit problém
                    </h3>
                    
                    {!showReportForm ? (
                        <button
                            onClick={() => setShowReportForm(true)}
                            className="w-full bg-amber-50 hover:bg-amber-100 text-amber-800 font-medium py-3 px-4 rounded-xl border border-amber-200 transition-colors text-left"
                        >
                            Něco nefunguje? Dejte nám vědět →
                        </button>
                    ) : (
                        <form onSubmit={handleReportProblem} className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Co je problém?
                                </label>
                                <input
                                    type="text"
                                    value={reportTitle}
                                    onChange={(e) => setReportTitle(e.target.value)}
                                    placeholder="Např.: Analýza se nenačítá"
                                    required
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Popište problém podrobněji
                                </label>
                                <textarea
                                    value={reportDescription}
                                    onChange={(e) => setReportDescription(e.target.value)}
                                    placeholder="Co se stalo? Co jste očekávali?"
                                    required
                                    rows={3}
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500"
                                />
                            </div>
                            <div className="flex gap-2">
                                <button
                                    type="submit"
                                    disabled={reportSubmitting}
                                    className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-bold py-2 px-4 rounded-lg transition-colors disabled:opacity-50"
                                >
                                    {reportSubmitting ? 'Odesílám...' : 'Odeslat'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowReportForm(false)}
                                    className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg"
                                >
                                    Zrušit
                                </button>
                            </div>
                        </form>
                    )}
                </div>

                {/* Delete Account (GDPR) */}
                <div className="border-t border-slate-200 pt-6">
                    <h3 className="text-lg font-bold text-slate-800 mb-3 flex items-center gap-2">
                        🗑️ Smazat účet
                    </h3>
                    
                    {!showDeleteConfirm ? (
                        <button
                            onClick={() => setShowDeleteConfirm(true)}
                            className="w-full bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium py-3 px-4 rounded-xl border border-rose-200 transition-colors text-left"
                        >
                            Chci smazat svůj účet (GDPR) →
                        </button>
                    ) : (
                        <div className="bg-rose-50 border border-rose-300 rounded-xl p-4 space-y-3">
                            <p className="text-sm text-rose-800">
                                ⚠️ Tato akce je <strong>nevratná</strong>. Budou smazány:
                            </p>
                            <ul className="text-sm text-rose-700 list-disc list-inside space-y-1">
                                <li>Vaše přihlašovací údaje</li>
                                <li>Váš uživatelský profil</li>
                            </ul>
                            <p className="text-xs text-rose-600">
                                Anonymizované statistiky hovorů zůstanou pro účely reportingu.
                            </p>
                            
                            <div>
                                <label className="block text-sm font-medium text-rose-700 mb-1">
                                    Pro potvrzení napište "SMAZAT"
                                </label>
                                <input
                                    type="text"
                                    value={deleteConfirmText}
                                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                                    placeholder="SMAZAT"
                                    className="w-full px-4 py-2 border border-rose-300 rounded-lg focus:ring-2 focus:ring-rose-500"
                                />
                            </div>
                            
                            <div className="flex gap-2">
                                <button
                                    onClick={handleDeleteAccount}
                                    disabled={deleteSubmitting || deleteConfirmText !== 'SMAZAT'}
                                    className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-bold py-2 px-4 rounded-lg transition-colors disabled:opacity-50"
                                >
                                    {deleteSubmitting ? 'Mažu...' : '🗑️ Smazat účet'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowDeleteConfirm(false);
                                        setDeleteConfirmText('');
                                    }}
                                    className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg"
                                >
                                    Zrušit
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default SettingsView;
