import React, { useState } from 'react';
import { UserProfile, UserTier } from '../types';

interface ProfiDashboardProps {
  userProfile: UserProfile;
  onBack: () => void;
}

const UsersIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
        <path d="M15 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM10 8a2 2 0 1 0-4 0 2 2 0 0 0 4 0ZM1.5 13a3 3 0 0 0-3 3v4.5a3 3 0 0 0 3 3h15a3 3 0 0 0 3-3V16a3 3 0 0 0-3-3H1.5ZM21 16v4.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 20.5V16a1.5 1.5 0 0 1 1.5-1.5h15A1.5 1.5 0 0 1 21 16ZM14.5 13a3 3 0 0 0-3 3v4.5a3 3 0 0 0 3 3h4.5a3 3 0 0 0 3-3V16a3 3 0 0 0-3-3h-4.5Z" />
    </svg>
);

const InviteUserModal: React.FC<{ onClose: () => void; onInvite: (email: string, tier: UserTier.Free | UserTier.Pro) => void; }> = ({ onClose, onInvite }) => {
    const [email, setEmail] = useState('');
    const [tier, setTier] = useState<UserTier.Free | UserTier.Pro>(UserTier.Free);

    const validateEmail = (email: string) => {
        return String(email)
            .toLowerCase()
            .match(
                /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|.(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/
            );
    };

    const handleInvite = () => {
        if (validateEmail(email)) {
            onInvite(email, tier);
            onClose();
        } else {
            alert('Zadejte platnou e-mailovou adresu.');
        }
    };
    
    return (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl p-8 shadow-2xl max-w-md w-full relative">
                <button onClick={onClose} className="absolute top-4 right-4 text-slate-400 hover:text-slate-600">&times;</button>
                <h2 className="text-2xl font-bold text-slate-900 mb-4">Pozvat nového člena</h2>
                <div className="space-y-4">
                    <div>
                        <label htmlFor="email" className="block text-sm font-medium text-slate-600 mb-1">E-mail člena</label>
                        <input
                            type="email"
                            id="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="jmeno@firma.cz"
                            className="w-full bg-slate-50 border border-slate-300 rounded-md p-2 focus:ring-emerald-500 focus:border-emerald-500 text-slate-900"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-600 mb-1">Přiřadit tarif</label>
                        <div className="grid grid-cols-2 gap-2">
                           <button onClick={() => setTier(UserTier.Free)} className={`p-3 rounded-md text-center border ${tier === UserTier.Free ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'}`}>
                                Free
                           </button>
                           <button onClick={() => setTier(UserTier.Pro)} className={`p-3 rounded-md text-center border ${tier === UserTier.Pro ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'}`}>
                                Pro
                           </button>
                        </div>
                    </div>
                </div>
                <div className="mt-6 flex justify-end gap-3">
                    <button onClick={onClose} className="bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold py-2 px-4 rounded-md">Zrušit</button>
                    <button onClick={handleInvite} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-4 rounded-md">Odeslat pozvánku</button>
                </div>
            </div>
        </div>
    );
};


const ProfiDashboard: React.FC<ProfiDashboardProps> = ({ userProfile, onBack }) => {
    const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);

    const formatDuration = (seconds: number) => {
        if (seconds === 0) return '0m 0s';
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        let result = '';
        if (h > 0) result += `${h}h `;
        if (m > 0 || h > 0) result += `${m}m `;
        result += `${s}s`;
        return result.trim();
    };

    const handleInviteUser = (email: string, tier: UserTier.Free | UserTier.Pro) => {
        // In a real app, this would trigger a backend API call
        alert(`Pozvánka pro ${email} s tarifem ${tier} byla odeslána! (Simulace)`);
    };

    return (
        <div className="bg-white/50 backdrop-blur-sm rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-200">
             <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6">
                <div>
                    <h2 className="text-3xl font-bold text-emerald-950 flex items-center">
                        <UsersIcon className="w-8 h-8 mr-3 text-emerald-600" />
                        Přehled týmu: {userProfile.teamName || 'Můj tým'}
                    </h2>
                    <p className="text-slate-500 mt-1">Spravujte členy svého týmu a sledujte jejich pokrok.</p>
                </div>
                <div className="flex gap-3 mt-4 sm:mt-0">
                    <button
                        onClick={() => setIsInviteModalOpen(true)}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-4 rounded-lg transition-colors"
                    >
                        + Pozvat člena
                    </button>
                    <button
                        onClick={onBack}
                        className="bg-white hover:bg-slate-50 border border-slate-300 text-slate-600 font-semibold py-2 px-4 rounded-lg transition-colors"
                    >
                        Můj přehled
                    </button>
                </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left table-auto bg-white">
                    <thead className="border-b border-slate-200 bg-slate-50 text-sm text-slate-500">
                        <tr>
                            <th className="p-3">Jméno</th>
                            <th className="p-3">Tarif</th>
                            <th className="p-3 text-center">Počet hovorů</th>
                            <th className="p-3 text-center">Celkový čas</th>
                            <th className="p-3 text-center">Prům. skóre</th>
                            <th className="p-3">Akce</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {userProfile.teamMembers && userProfile.teamMembers.length > 0 ? (
                            userProfile.teamMembers.map(member => {
                                const scoreColor = member.avgScore >= 80 ? 'text-emerald-600' : member.avgScore >= 60 ? 'text-amber-500' : 'text-rose-500';
                                return (
                                <tr key={member.id} className="hover:bg-slate-50">
                                    <td className="p-3">
                                        <div className="font-semibold text-slate-800">{member.name}</div>
                                        <div className="text-xs text-slate-500">{member.email}</div>
                                    </td>
                                    <td className="p-3">
                                        <span className={`px-2 py-0.5 text-xs font-bold rounded-full ${member.tier === UserTier.Pro ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                                            {member.tier}
                                        </span>
                                    </td>
                                    <td className="p-3 text-center font-mono text-slate-600">{member.callCount}</td>
                                    <td className="p-3 text-center font-mono text-slate-600">{formatDuration(member.totalDuration)}</td>
                                    <td className={`p-3 text-center font-bold text-lg ${scoreColor}`}>
                                        {member.avgScore > 0 ? member.avgScore : '-'}
                                    </td>
                                    <td className="p-3">
                                        <button className="text-rose-500 hover:text-rose-600 text-xs font-semibold">Odebrat</button>
                                    </td>
                                </tr>
                            )})
                        ) : (
                            <tr>
                                <td colSpan={6} className="text-center p-8 text-slate-400">
                                    Váš tým zatím nemá žádné členy. Pozvěte je!
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {isInviteModalOpen && <InviteUserModal onClose={() => setIsInviteModalOpen(false)} onInvite={handleInviteUser} />}
        </div>
    );
};

export default ProfiDashboard;