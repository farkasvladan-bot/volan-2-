
import React from 'react';
import { CallConfig, CallRecord } from '../types';
import { useCallSession } from '../hooks/useCallSession';

// --- ICONS ---
const HangupIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path fillRule="evenodd" d="M1.5 4.5a3 3 0 0 1 3-3h1.372c.86 0 1.61.586 1.819 1.42l1.105 4.423a1.875 1.875 0 0 1-.694 1.955l-1.293.97c-.135.101-.164.249-.126.352a11.285 11.285 0 0 0 6.697 6.697c.103.038.25.009.352-.126l.97-1.293a1.875 1.875 0 0 1 1.955-.694l4.423 1.105c.834.209 1.42.959 1.42 1.82V19.5a3 3 0 0 1-3 3h-2.25C8.552 22.5 1.5 15.448 1.5 6.75V4.5Z" clipRule="evenodd" /></svg>;
const MuteIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path d="M12.403 5.187a.75.75 0 0 1 .844.764V8.5a.75.75 0 0 1-1.5 0V5.951a.75.75 0 0 1 .656-.764ZM12.75 12.75a.75.75 0 0 0-1.5 0v2.5a.75.75 0 0 0 1.5 0v-2.5ZM10.22 2.97a.75.75 0 0 1 1.06 0l10.5 10.5a.75.75 0 0 1-1.06 1.06l-1.985-1.985A6.703 6.703 0 0 1 12.75 17.209v2.291h3a.75.75 0 0 1 0 1.5h-7.5a.75.75 0 0 1 0-1.5h3v-2.291a6.74 6.74 0 0 1-4.37-2.035l-2.65 2.65a.75.75 0 0 1-1.06-1.06l10.5-10.5ZM8.25 11.394l-1.434-1.434A3.75 3.75 0 0 0 8.25 12.75v-1.356ZM11.25 3.182v1.597l1.5 1.5V4.5a3.75 3.75 0 0 0-3.545 3.71l-1.515-1.515a5.25 5.25 0 0 1 3.56-3.513Z" /></svg>;
const ExclamationTriangleIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path fillRule="evenodd" d="M9.401 3.003c1.155-2 4.043-2 5.197 0l7.355 12.748c1.154 2-.29 4.5-2.599 4.5H4.645c-2.309 0-3.752-2.5-2.598-4.5L9.4 3.003ZM12 8.25a.75.75 0 0 1 .75.75v3.75a.75.75 0 0 1-1.5 0V9a.75.75 0 0 1 .75-.75Zm0 8.25a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z" clipRule="evenodd" /></svg>;
const HeadphonesIcon = ({ className }: { className?: string }) => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}><path fillRule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75v6.75c0 .414.336.75.75.75h2.25a.75.75 0 0 0 .75-.75v-6a.75.75 0 0 0-.75-.75H2.25a8.25 8.25 0 0 1 16.5 0h-3a.75.75 0 0 0-.75.75v6c0 .414.336.75.75.75h2.25c.414 0 .75-.336.75-.75v-6.75c0-5.385-4.365-9.75-9.75-9.75ZM4.75 11.5a.75.75 0 0 0-.75.75v5.25c0 .414.336.75.75.75h2.25a.75.75 0 0 0 .75-.75v-5.25a.75.75 0 0 0-.75-.75h-2.25Zm14.5 0a.75.75 0 0 0-.75.75v5.25c0 .414.336.75.75.75h2.25a.75.75 0 0 0 .75-.75v-5.25a.75.75 0 0 0-.75-.75h-2.25Z" clipRule="evenodd" /></svg>;

interface CallScreenProps {
    config: CallConfig;
    onEndCall: (record: CallRecord) => void;
    onAbort: () => void;
}

const CallScreen: React.FC<CallScreenProps> = ({ config, onEndCall, onAbort }) => {
    // --- HOOK ---
    const {
        status,
        errorMessage,
        duration,
        isSpeaking,
        aiIsSpeaking,
        isMuted,
        isInterrupted,
        isAudioSuspended,
        userSpeakingTime,
        aiSpeakingTime,
        toggleMute,
        handleEnd,
        handleManualResume
    } = useCallSession(config, onEndCall);

    // --- HELPERS ---
    const formatTime = (s: number) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
    const totalTalkTime = Math.max(1, userSpeakingTime + aiSpeakingTime);
    const userPercent = (userSpeakingTime / totalTalkTime) * 100;
    const aiPercent = (aiSpeakingTime / totalTalkTime) * 100;
    const userTalkingTooMuch = userPercent > 60;

    // --- RENDER ---
    if (status === 'error') {
        return (
            <div className="flex flex-col items-center justify-center h-full p-8 text-center animate-fade-in">
                <div className="bg-rose-50 border border-rose-200 rounded-2xl p-8 max-w-md shadow-xl">
                    <ExclamationTriangleIcon className="w-16 h-16 text-rose-500 mx-auto mb-4" />
                    <h3 className="text-xl font-bold text-rose-800 mb-2">Spojení selhalo</h3>
                    <p className="text-slate-600 mb-6">{errorMessage}</p>
                    <button onClick={onAbort} className="bg-rose-600 hover:bg-rose-700 text-white font-bold py-3 px-8 rounded-full shadow-lg transition-colors">Zpět do menu</button>
                </div>
            </div>
        );
    }

    if (status === 'mic_denied') {
        const isMobile = window.innerWidth < 768; // Simple check
        const browser = navigator.userAgent.includes("Chrome") ? "Chrome" : "Safari";

        return (
            <div className="flex flex-col items-center justify-center h-full p-6 text-center animate-fade-in relative">
                {/* Arrow pointing to address bar */}
                <div className="absolute top-4 left-1/2 -translate-x-1/2 md:left-4 md:translate-x-0 md:top-4 text-emerald-500 animate-bounce">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-12 h-12 rotate-180 md:rotate-[-45deg]"><path d="M3.478 2.404a.75.75 0 0 0-.926.941l2.432 7.905H13.5a.75.75 0 0 1 0 1.5H4.984l-2.432 7.905a.75.75 0 0 0 .926.94 60.519 60.519 0 0 0 18.445-8.986.75.75 0 0 0 0-1.218A60.517 60.517 0 0 0 3.478 2.404Z" /></svg>
                </div>

                <div className="bg-white border border-slate-200 rounded-3xl p-8 max-w-lg shadow-2xl relative z-10">
                    <div className="w-20 h-20 bg-rose-100 rounded-full flex items-center justify-center mx-auto mb-6">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-10 h-10 text-rose-500"><path d="M8.25 4.5a3.75 3.75 0 1 1 7.5 0v8.25a3.75 3.75 0 1 1-7.5 0V4.5Z" /><path d="M6 10.5a.75.75 0 0 1 .75.75v1.5a5.25 5.25 0 1 0 10.5 0v-1.5a.75.75 0 0 1 1.5 0v1.5a6.751 6.751 0 0 1-6 6.709v2.291h3a.75.75 0 0 1 0 1.5h-7.5a.75.75 0 0 1 0-1.5h3v-2.291a6.751 6.751 0 0 1-6-6.709v-1.5A.75.75 0 0 1 6 10.5Z" /></svg>
                        {/* Strike through */}
                        <div className="absolute w-12 h-1 bg-rose-500 rotate-45"></div>
                    </div>

                    <h3 className="text-2xl font-bold text-slate-800 mb-2">Povolte prosím mikrofon</h3>
                    <p className="text-slate-600 mb-6">
                        Bez mikrofonu si nezavoláme. Prohlížeč ho zablokoval.
                    </p>

                    <div className="bg-slate-50 rounded-xl p-4 text-left text-sm text-slate-700 mb-8 space-y-3">
                        <div className="flex gap-3 items-start">
                             <div className="bg-slate-200 w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs shrink-0">1</div>
                             <p>V adresním řádku nahoře klikněte naikonku <span className="font-bold">Zámečku 🔒</span> nebo <span className="font-bold">Nastavení ⚙️</span>.</p>
                        </div>
                        <div className="flex gap-3 items-start">
                             <div className="bg-slate-200 w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs shrink-0">2</div>
                             <p>Najděte <span className="font-bold">Mikrofon</span> a přepněte na <span className="text-emerald-600 font-bold">Povolit</span>.</p>
                        </div>
                        <div className="flex gap-3 items-start">
                             <div className="bg-slate-200 w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs shrink-0">3</div>
                             <p>Klikněte na tlačítko níže pro obnovení.</p>
                        </div>
                    </div>

                    <button onClick={() => window.location.reload()} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-4 px-8 rounded-full shadow-lg transition-transform active:scale-95 text-lg">
                        Zkusit znovu
                    </button>
                    
                    <button onClick={onAbort} className="mt-4 text-slate-400 hover:text-slate-600 text-sm font-medium">
                        Zrušit hovor
                    </button>
                </div>
            </div>
        );
    }
    return (
        <div className="flex flex-col items-center justify-center h-full relative p-4">
            {/* SAFARI OVERLAY */}
            {isAudioSuspended && (
                <div className="absolute inset-0 bg-slate-900/80 z-[60] flex items-center justify-center backdrop-blur-sm animate-fade-in">
                    <button 
                        onClick={handleManualResume}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white text-xl font-bold py-6 px-12 rounded-full shadow-2xl animate-pulse hover:scale-105 transition-all flex items-center gap-3"
                    >
                         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-8 h-8"><path fillRule="evenodd" d="M4.5 5.653c0-1.426 1.529-2.33 2.779-1.643l11.54 6.348c1.295.712 1.295 2.573 0 3.285L7.28 19.991c-1.25.687-2.779-.217-2.779-1.643V5.653Z" clipRule="evenodd" /></svg>
                        KLIKNĚTE PRO ZVUK
                    </button>
                </div>
            )}
            
            {/* HEADPHONE WARNING */}
            <div className="absolute top-0 left-0 right-0 p-2 flex justify-center opacity-70 hover:opacity-100 transition-opacity z-20">
                 <div className="bg-slate-800/80 backdrop-blur-sm text-white text-xs px-3 py-1 rounded-full flex items-center gap-2">
                     <HeadphonesIcon className="w-3 h-3" />
                     <span>Pro nejlepší zážitek použijte sluchátka</span>
                 </div>
            </div>

            {/* INTERRUPTION WARNING */}
            {isInterrupted && (
                 <div className="absolute inset-0 bg-rose-500/20 pointer-events-none animate-pulse z-50 flex items-center justify-center">
                    <span className="bg-rose-600 text-white px-4 py-2 rounded-full font-bold shadow-lg">NEPŘERUŠOVAT!</span>
                 </div>
            )}

            {/* VISUALIZER */}
            <div className="relative mb-10 mt-16">
                {aiIsSpeaking && (
                    <div className="absolute -top-16 left-1/2 -translate-x-1/2 bg-emerald-600 text-white px-4 py-1 rounded-full text-xs font-bold shadow-lg animate-bounce whitespace-nowrap z-20">KLIENT MLUVÍ 🤫</div>
                )}

                <div className={`w-56 h-56 rounded-full flex items-center justify-center transition-all duration-300 ${isSpeaking && !isMuted ? 'bg-emerald-100 scale-105 shadow-2xl shadow-emerald-200' : 'bg-white shadow-xl'}`}>
                    <div className={`w-44 h-44 rounded-full flex flex-col items-center justify-center bg-slate-50 border-4 border-white shadow-inner relative overflow-hidden`}>
                        {status === 'connecting' ? (
                             <div className="flex flex-col items-center">
                                <div className="w-12 h-12 border-4 border-emerald-200 border-t-emerald-500 rounded-full animate-spin mb-3"></div>
                                <span className="text-emerald-600 font-bold tracking-widest text-[10px] animate-pulse">SPOJUJI...</span>
                             </div>
                        ) : (
                            <div className="text-center z-10 w-full px-4">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Doba hovoru</p>
                                <p className="text-3xl font-mono font-bold text-slate-800">{formatTime(duration)}</p>
                                
                                <div className="mt-3 w-full bg-slate-200 h-1.5 rounded-full overflow-hidden flex relative">
                                     <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-white z-10 opacity-50"></div>
                                     <div className="h-full bg-emerald-400 transition-all duration-1000" style={{ width: `${aiPercent}%` }}></div>
                                     <div className={`h-full transition-all duration-1000 ${userTalkingTooMuch ? 'bg-rose-500' : 'bg-sky-500'}`} style={{ width: `${userPercent}%` }}></div>
                                </div>
                                <div className="flex justify-between text-[8px] font-bold text-slate-400 mt-1 uppercase px-1">
                                    <span>AI</span>
                                    <span className={userTalkingTooMuch ? 'text-rose-500 animate-pulse' : ''}>{userTalkingTooMuch ? 'MOC MLUVÍŠ!' : 'TY'}</span>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* ACTION BUTTONS */}
            <div className="flex gap-8 items-center">
                 <button onClick={toggleMute} className={`w-16 h-16 rounded-full flex items-center justify-center shadow-lg transition-all transform hover:scale-105 ${isMuted ? 'bg-amber-500 text-white hover:bg-amber-600 ring-4 ring-amber-200' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>
                    <MuteIcon className="w-7 h-7" />
                </button>

                <button onClick={() => handleEnd()} className="w-24 h-24 rounded-full bg-rose-500 hover:bg-rose-600 flex items-center justify-center shadow-xl shadow-rose-200 transition-transform hover:scale-110 active:scale-95">
                    <HangupIcon className="w-10 h-10 text-white" />
                </button>
                
                <div className="w-16 h-16 opacity-0"></div> 
            </div>
            
            <p className="mt-8 text-slate-400 text-xs font-mono">{status === 'active' ? 'REC' : 'INIT'} • {config.scenario.title}</p>
        </div>
    );
};

export default CallScreen;
