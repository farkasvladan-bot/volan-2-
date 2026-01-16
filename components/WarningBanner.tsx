import React, { useState, useEffect } from 'react';

const InfoIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className={className}>
    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
  </svg>
);

const CloseIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path fillRule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25Zm-1.72 6.97a.75.75 0 1 0-1.06 1.06L10.94 12l-1.72 1.72a.75.75 0 1 0 1.06 1.06L12 13.06l1.72 1.72a.75.75 0 1 0 1.06-1.06L13.06 12l1.72-1.72a.75.75 0 1 0-1.06-1.06L12 10.94l-1.72-1.72Z" clipRule="evenodd" />
    </svg>
);

const WARNING_BANNER_DISMISSED_KEY = 'volanRoboticWarningBannerDismissed_v2';

const WarningBanner: React.FC = () => {
    const [isVisible, setIsVisible] = useState(false);

    useEffect(() => {
        try {
            const dismissed = localStorage.getItem(WARNING_BANNER_DISMISSED_KEY);
            if (dismissed !== 'true') {
                setTimeout(() => setIsVisible(true), 1000);
            }
        } catch (error) {
            setIsVisible(true);
        }
    }, []);

    const handleDismiss = () => {
        setIsVisible(false);
        try {
            localStorage.setItem(WARNING_BANNER_DISMISSED_KEY, 'true');
        } catch (error) {
            console.error('Failed to write to localStorage', error);
        }
    };

    if (!isVisible) {
        return null;
    }

    return (
        <div className="fixed bottom-6 right-6 z-[100] max-w-sm w-full">
            <div className="bg-white/90 backdrop-blur-md border border-amber-200 p-4 rounded-xl shadow-2xl shadow-black/10 flex items-start gap-3 ring-1 ring-amber-100">
                <div className="bg-amber-50 p-2 rounded-full shrink-0">
                     <InfoIcon className="w-5 h-5 text-amber-500" />
                </div>
                <div className="flex-grow">
                    <h3 className="font-bold text-slate-800 text-sm">Doporučení pro trénink</h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        Aplikace používá mikrofon. Pro přesnou analýzu prosím trénujte v tichém prostředí.
                    </p>
                </div>
                <button
                    onClick={handleDismiss}
                    className="text-slate-400 hover:text-slate-600 transition-colors shrink-0"
                    aria-label="Zavřít"
                >
                    <CloseIcon className="w-5 h-5" />
                </button>
            </div>
        </div>
    );
};

export default WarningBanner;