
import React from 'react';
import { AppView } from '../types';

// Icons
const GridIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path fillRule="evenodd" d="M3 6a3 3 0 0 1 3-3h2.25a3 3 0 0 1 3 3v2.25a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6Zm9.75 0a3 3 0 0 1 3-3H18a3 3 0 0 1 3 3v2.25a3 3 0 0 1-3 3h-2.25a3 3 0 0 1-3-3V6ZM3 15.75a3 3 0 0 1 3-3h2.25a3 3 0 0 1 3 3V18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-2.25Zm9.75 0a3 3 0 0 1 3-3H18a3 3 0 0 1 3 3V18a3 3 0 0 1-3 3h-2.25a3 3 0 0 1-3-3v-2.25Z" clipRule="evenodd" /></svg>;
const PhoneIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path fillRule="evenodd" d="M1.5 4.5a3 3 0 0 1 3-3h1.372c.86 0 1.61.586 1.819 1.42l1.105 4.423a1.875 1.875 0 0 1-.694 1.955l-1.293.97c-.135.101-.164.249-.126.352a11.285 11.285 0 0 0 6.697 6.697c.103.038.25.009.352-.126l.97-1.293a1.875 1.875 0 0 1 1.955-.694l4.423 1.105c.834.209 1.42.959 1.42 1.82V19.5a3 3 0 0 1-3 3h-2.25C8.552 22.5 1.5 15.448 1.5 6.75V4.5Z" clipRule="evenodd" /></svg>;
const ChartBarIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path fillRule="evenodd" d="M2.25 13.5a8.25 8.25 0 0 1 8.25-8.25.75.75 0 0 1 .75.75v6.75H18a.75.75 0 0 1 .75.75 8.25 8.25 0 0 1-16.5 0Z" clipRule="evenodd" /><path fillRule="evenodd" d="M12.75 3a.75.75 0 0 1 .75-.75 8.25 8.25 0 0 1 8.25 8.25.75.75 0 0 1-.75.75h-7.5a.75.75 0 0 1-.75-.75V3Z" clipRule="evenodd" /></svg>;
const BookIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path d="M11.25 4.533A9.707 9.707 0 0 0 6 3.75a9.707 9.707 0 0 0-5.25.783v13.283A3.75 3.75 0 0 1 6 17.25a3.75 3.75 0 0 1 5.25 1.317V4.533Z" /><path d="M12.75 4.533V18.567A3.75 3.75 0 0 1 18 17.25a3.75 3.75 0 0 1 5.25.567V4.533a9.707 9.707 0 0 0-5.25-.783 9.707 9.707 0 0 0-5.25.783Z" /></svg>;
const LightningIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path fillRule="evenodd" d="M14.615 1.595a.75.75 0 0 1 .359.852L12.982 9.75h7.268a.75.75 0 0 1 .548 1.262l-10.5 11.25a.75.75 0 0 1-1.272-.71l1.992-7.302H3.75a.75.75 0 0 1-.548-1.262l10.5-11.25a.75.75 0 0 1 .914-.143Z" clipRule="evenodd" /></svg>;

interface SidebarProps {
    currentView: AppView;
    onNavigate: (view: AppView) => void;
}

const Sidebar: React.FC<SidebarProps> = ({ currentView, onNavigate }) => {
    const navItems = [
        { id: AppView.Dashboard, label: 'Přehled', icon: GridIcon, isLocked: false },
        { id: AppView.Simulator, label: '1. Trénink', icon: PhoneIcon, isLocked: false },
        { id: AppView.Analysis, label: '2. Analýza', icon: ChartBarIcon, isLocked: false },
        { id: AppView.Knowledge, label: '3. Báze', icon: BookIcon, isLocked: false },
        { id: AppView.ObjectionGauntlet, label: '4. Palba', icon: LightningIcon, isLocked: true },
    ];

    return (
        <aside className="w-20 lg:w-24 h-full bg-white border-r border-slate-200 flex flex-col items-center py-6 z-20 shadow-sm shrink-0">
            {/* Logo */}
            <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-500/20 mb-2">
                <span className="text-white font-black text-lg tracking-tighter">MM</span>
            </div>

            {/* Version - Moved Here */}
            <div className="flex flex-col items-center gap-1 mb-8">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider text-center leading-tight">Farky<br/>System</span>
                <div className="text-[9px] text-slate-400 font-mono">v2</div>
            </div>

            {/* Menu */}
            <nav className="flex-1 flex flex-col w-full gap-4 px-2">
                {navItems.map((item) => {
                    const isActive = currentView === item.id;
                    const isLocked = item.isLocked;
                    return (
                        <button
                            key={item.id}
                            onClick={() => !isLocked && onNavigate(item.id)}
                            disabled={isLocked}
                            className={`flex flex-col items-center justify-center p-3 rounded-xl transition-all duration-300 group relative ${
                                isLocked 
                                ? 'opacity-50 cursor-not-allowed text-slate-300' 
                                : isActive 
                                ? 'bg-emerald-50 text-emerald-600 shadow-sm ring-1 ring-emerald-100' 
                                : 'text-slate-400 hover:text-slate-600 hover:bg-slate-50'
                            }`}
                        >
                            {isActive && !isLocked && <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-emerald-500 rounded-r-full"></div>}
                            <item.icon className={`w-6 h-6 mb-1 transition-transform ${!isLocked && 'group-hover:scale-110'} ${isActive && !isLocked ? 'scale-110' : ''}`} />
                            <span className="text-[10px] font-bold tracking-wide">{item.label}</span>
                            {isLocked && <span className="text-[8px] text-slate-400 mt-0.5">SOON</span>}
                        </button>
                    );
                })}
            </nav>
        </aside>
    );
};

export default Sidebar;
