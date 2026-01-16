
import React from 'react';

import { User } from '../types';

interface HeaderProps {
    title: string;
    user?: User | null;
    isRealAdmin?: boolean;
    onRoleChange?: (role: string | null) => void;
}

const Header: React.FC<HeaderProps> = ({ title, user, isRealAdmin, onRoleChange }) => {
    return (
        <header className="h-16 flex items-center justify-between px-6 lg:px-8 border-b border-slate-200 bg-white/80 backdrop-blur-md z-10 shrink-0 sticky top-0">
            <h1 className="text-xl font-bold text-emerald-950 tracking-tight">{title}</h1>
            <div className="flex items-center gap-3">
                <div className="hidden md:block text-right">
                    <p className="text-xs font-bold text-slate-700">{user?.displayName || 'Uživatel'}</p>
                    <p className="text-[10px] text-slate-500 uppercase tracking-wider">{user?.role || 'Guest'}</p>
                </div>
                
                {/* Role Switcher (Only for Real Admins) */}
                {isRealAdmin && onRoleChange && (
                    <select 
                        className="bg-slate-100 border border-emerald-200 text-xs rounded-lg px-2 py-1 text-slate-600 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                        value={user?.role || ''}
                        onChange={(e) => onRoleChange(e.target.value || null)}
                    >
                        <option value="admin">Admin</option>
                        <option value="president">Prezident</option>
                        <option value="director">Ředitel</option>
                        <option value="vp">Pobočka (VP)</option>
                        <option value="makler">Makléř</option>
                    </select>
                )}

                <div className="w-8 h-8 rounded-full bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-700 font-bold text-xs">
                    {user?.displayName?.charAt(0).toUpperCase() || '?'}
                </div>
            </div>
        </header>
    );
};

export default Header;
