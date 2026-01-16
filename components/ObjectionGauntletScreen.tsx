
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Profession } from '../types';
import { OBJECTIONS_DB } from '../tips';

// Icons
const StopIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h12v12H6z"/></svg>
);
const MicrophoneIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.49 6-3.31 6-6.72h-1.7z"/></svg>
);
const LightningBoltIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M11.25 3.25a.75.75 0 0 1 .75.75v5.25h3a.75.75 0 0 1 .69.96l-3.75 10.5a.75.75 0 0 1-1.38-.46l3.75-10.5h-3a.75.75 0 0 1-.69-.96l3.75-5.25a.75.75 0 0 1 .63-.5Z" />
    </svg>
);
const PlayIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
        <path fillRule="evenodd" d="M4.5 5.653c0-1.426 1.529-2.33 2.779-1.643l11.54 6.348c1.295.712 1.295 2.573 0 3.285L7.28 19.991c-1.25.687-2.779-.217-2.779-1.643V5.653Z" clipRule="evenodd" />
    </svg>
);

const GAUNTLET_DURATION = 120; // 2 minutes

interface ObjectionGauntletScreenProps {
  profession: Profession;
  onEnd: () => void;
}

const ObjectionGauntletScreen: React.FC<ObjectionGauntletScreenProps> = ({ profession, onEnd }) => {
    const [isActive, setIsActive] = useState(false);
    const [timeLeft, setTimeLeft] = useState(GAUNTLET_DURATION);
    const [currentObjection, setCurrentObjection] = useState<string>("");
    const [score, setScore] = useState(0);
    const [isUserSpeaking, setIsUserSpeaking] = useState(false);
    const [statusText, setStatusText] = useState("Připraven");
    
    // Audio Refs
    const audioContextRef = useRef<AudioContext | null>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const microphoneRef = useRef<MediaStreamAudioSourceNode | null>(null);
    const silenceStartRef = useRef<number | null>(null);
    const isSpeakingRef = useRef(false);
    const animationFrameRef = useRef<number | null>(null);
    
    // Game Refs
    const usedObjectionsRef = useRef<Set<string>>(new Set());
    const isAiSpeakingRef = useRef(false);

    // --- LOGIC: Audio Context Management (Safari Fix) ---
    const initializeAudioParams = async () => {
        try {
            const AudioContextClass = (window.AudioContext || (window as any).webkitAudioContext);
            const ctx = new AudioContextClass();
            
            // Safari: Must be resumed inside a gesture
            if (ctx.state === 'suspended') {
                await ctx.resume();
            }
            
            audioContextRef.current = ctx;
            console.log("AudioContext initialized:", ctx.state);
            return ctx;
        } catch (e) {
             console.error("Audio Context Init Failed:", e);
             return null;
        }
    };

    // --- LOGIC: TTS Voice Loading (Safari Fix) ---
    const loadVoices = useCallback(() => {
        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
            console.log("Voices loaded:", voices.length);
            return;
        }
        // Safari needs this listener
        window.speechSynthesis.onvoiceschanged = () => {
             const v = window.speechSynthesis.getVoices();
             console.log("Voices loaded (delayed):", v.length);
        };
    }, []);

    useEffect(() => {
        loadVoices();
    }, [loadVoices]);


    // --- LOGIC: TTS (Text to Speech) ---
    const speakObjection = (text: string) => {
        if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel(); // Clear queue

            const utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = 'cs-CZ';
            utterance.rate = 1.0; 
            utterance.pitch = 1.0; 

            const voices = window.speechSynthesis.getVoices();
            const csVoice = voices.find(v => v.lang === 'cs-CZ' || v.lang.includes('cs'));
            if (csVoice) utterance.voice = csVoice;
            
            isAiSpeakingRef.current = true;
            setStatusText("Klient mluví...");

            utterance.onstart = () => {
                 console.log("TTS Started");
            };

            utterance.onend = () => {
                console.log("TTS Ended");
                isAiSpeakingRef.current = false;
                setStatusText("Teď vy! Reagujte...");
                silenceStartRef.current = null; 
            };
            
            utterance.onerror = (e) => {
                 console.error("TTS Error:", e);
                 isAiSpeakingRef.current = false;
            };

            window.speechSynthesis.speak(utterance);
        } else {
            console.error("TTS not supported");
            setTimeout(() => {
                 isAiSpeakingRef.current = false;
                 setStatusText("Teď vy! Reagujte...");
            }, 2000);
        }
    };

    // --- LOGIC: Game Loop ---
    const nextObjection = useCallback(() => {
        if (timeLeft <= 0) return;

        const allObjections = OBJECTIONS_DB;
        let available = allObjections.filter(o => !usedObjectionsRef.current.has(o.id));
        
        if (available.length === 0) {
            usedObjectionsRef.current.clear();
            available = allObjections;
        }

        const randomIndex = Math.floor(Math.random() * available.length);
        const selected = available[randomIndex];
        
        usedObjectionsRef.current.add(selected.id);
        setCurrentObjection(selected.text);
        
        speakObjection(selected.text);
    }, [timeLeft]);

    // --- LOGIC: VAD (Voice Activity Detection) ---
    const startAudioProcessing = async (): Promise<boolean> => {
        try {
            // 1. Get Mic FIRST (Explicit Permission Request)
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            
            // 2. Then Init Context (now that we have permission)
            let ctx = audioContextRef.current;
            if (!ctx) {
                ctx = await initializeAudioParams();
            }
            if (ctx?.state === 'suspended') await ctx?.resume();

            // 3. Setup Analyzer
            if (ctx) {
                const analyser = ctx.createAnalyser();
                analyser.fftSize = 512;
                analyser.smoothingTimeConstant = 0.3;
                
                const microphone = ctx.createMediaStreamSource(stream);
                microphone.connect(analyser);

                analyserRef.current = analyser;
                microphoneRef.current = microphone;

                checkAudioLevel();
            }
            return true;
        } catch (err) {
            console.error("Microphone access denied:", err);
            // Better error message
            if (err instanceof DOMException && err.name === 'NotAllowedError') {
                alert("Přístup k mikrofonu byl zamítnut. Prosím povolte jej v nastavení prohlížeče (ikona zámku v řádku adresy).");
            } else {
                alert("Chyba mikrofonu: " + err);
            }
            setIsActive(false);
            return false;
        }
    };

    const checkAudioLevel = () => {
        if (!analyserRef.current || !isActive) return;

        const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(dataArray);

        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
        }
        const average = sum / dataArray.length;
        
        const SPEAKING_THRESHOLD = 8; 
        const SILENCE_DURATION_TO_TRIGGER = 1200; 

        const isNowSpeaking = average > SPEAKING_THRESHOLD;
        setIsUserSpeaking(isNowSpeaking); 

        if (isAiSpeakingRef.current) {
            silenceStartRef.current = null; 
        } else {
            if (isNowSpeaking) {
                isSpeakingRef.current = true;
                silenceStartRef.current = null; 
                setStatusText("Slyším vάs...");
            } else {
                if (isSpeakingRef.current) {
                    if (!silenceStartRef.current) {
                        silenceStartRef.current = Date.now();
                    } else {
                        if (Date.now() - silenceStartRef.current > SILENCE_DURATION_TO_TRIGGER) {
                            console.log("Turn finished!");
                            isSpeakingRef.current = false; 
                            silenceStartRef.current = null;
                            setScore(s => s + 1); 
                            nextObjection(); 
                        }
                    }
                }
            }
        }

        if (isActive) {
            animationFrameRef.current = requestAnimationFrame(checkAudioLevel);
        }
    };

    // --- LIFECYCLE ---
    
    // Start Game
    const startDrill = async () => {
        // 1. First Get Permissions & Init Audio
        const audioSuccess = await startAudioProcessing();
        if (!audioSuccess) return; // Don't start if mic failed

        // 2. Only THEN start the game state
        setIsActive(true);
        setScore(0);
        usedObjectionsRef.current.clear();
        setTimeLeft(GAUNTLET_DURATION);
        
        // 3. Start first objection after short delay
        setTimeout(nextObjection, 1000);
    };

    // Stop Game
    const stopDrill = useCallback(() => {
        setIsActive(false);
        window.speechSynthesis.cancel();
        if (audioContextRef.current) audioContextRef.current.close();
        if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
        onEnd();
    }, [onEnd]);

    // Timer
    useEffect(() => {
        let interval: any;
        if (isActive && timeLeft > 0) {
            interval = setInterval(() => {
                setTimeLeft(prev => {
                    if (prev <= 1) {
                        stopDrill();
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [isActive, timeLeft, stopDrill]);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            window.speechSynthesis.cancel();
            if (audioContextRef.current) audioContextRef.current.close();
            if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
        };
    }, []);

    const formatTime = (s: number) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

    // --- RENDER: IDLE ---
    if (!isActive) {
        return (
            <div className="flex flex-col h-[85vh] max-h-[900px] bg-white/80 backdrop-blur-sm rounded-2xl p-8 shadow-xl border border-slate-200 items-center justify-center text-center">
                <div className="w-24 h-24 bg-amber-100 rounded-full flex items-center justify-center mb-6">
                    <LightningBoltIcon className="w-12 h-12 text-amber-500" />
                </div>
                <h2 className="text-3xl font-black text-slate-900 mb-4">Námitková Palba (Dril)</h2>
                <div className="bg-emerald-50 text-emerald-800 px-4 py-2 rounded-lg font-bold mb-6 text-sm flex items-center gap-2 border border-emerald-100">
                    <span>⚡ Rychlý offline režim bez AI</span>
                </div>
                <p className="text-slate-600 max-w-md mb-8">
                    120 sekund intenzivního drilu. Systém náhodně vybírá námitky. <br/>
                    <strong>Vaše reakce musí být okamžitá.</strong> Jakmile ztichnete, přichází další úder.
                </p>
                <button 
                    onClick={startDrill}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-4 px-12 rounded-full shadow-lg shadow-emerald-200 transition-transform hover:scale-105 flex items-center gap-3 text-lg"
                >
                    <PlayIcon className="w-6 h-6" />
                    SPUSTIT PALBU
                </button>
            </div>
        );
    }

    // --- RENDER: ACTIVE ---
    return (
        <div className="relative flex flex-col h-[85vh] max-h-[900px] bg-white/80 backdrop-blur-sm rounded-2xl p-6 shadow-xl border border-slate-200 text-slate-800 overflow-hidden">
            {/* Background Pulse Animation when User Speaks */}
            {isUserSpeaking && (
                <div className="absolute inset-0 bg-emerald-500/5 pointer-events-none animate-pulse"></div>
            )}

            {/* Header */}
            <div className="flex-shrink-0 flex justify-between items-center pb-6 border-b border-slate-200 relative z-10">
                <div className="text-left">
                    <h2 className="text-2xl font-bold text-emerald-950 flex items-center gap-2">
                        <LightningBoltIcon className="w-6 h-6 text-amber-500" />
                        Palba
                    </h2>
                    <p className="text-sm font-bold text-emerald-600">{statusText}</p>
                </div>
                <div className="flex items-center gap-6">
                     <div className="text-center">
                        <p className="text-xs text-slate-500 uppercase tracking-wider font-bold">Skóre</p>
                        <p className="text-3xl font-black text-slate-800">{score}</p>
                    </div>
                    <div className="text-right">
                        <p className="text-xs text-slate-500 uppercase tracking-wider font-bold">Čas</p>
                        <p className={`text-3xl font-mono tracking-wider ${timeLeft < 10 ? 'text-rose-600 animate-pulse' : 'text-slate-800'}`}>
                            {formatTime(timeLeft)}
                        </p>
                    </div>
                </div>
            </div>

            {/* Main Game Area */}
            <div className="flex-grow flex flex-col items-center justify-center text-center relative z-10 p-4">
                
                <div className="mb-8">
                     <p className="text-slate-400 text-sm font-bold uppercase tracking-widest mb-4">Klient říká:</p>
                     <div className="bg-white p-8 rounded-3xl shadow-lg border border-slate-100 max-w-2xl transform transition-all duration-300 hover:scale-[1.02]">
                        <p className="text-3xl md:text-4xl font-black text-slate-800 leading-tight">
                            "{currentObjection}"
                        </p>
                     </div>
                </div>

                {/* Visualizer / Status Indicator */}
                <div className="h-24 flex items-center justify-center">
                    {isUserSpeaking ? (
                       <div className="flex gap-1 h-12 items-center">
                            {[...Array(5)].map((_, i) => (
                                <div key={i} className="w-3 bg-emerald-500 rounded-full animate-[bounce_1s_infinite]" style={{ animationDelay: `${i * 0.1}s`, height: '100%' }}></div>
                            ))}
                       </div>
                    ) : (
                        <div className="text-slate-300 flex flex-col items-center">
                            <MicrophoneIcon className="w-12 h-12 mb-2" />
                            <p className="text-sm">Čekám na vaši reakci...</p>
                        </div>
                    )}
                </div>

            </div>



             {/* Controls */}
             <div className="flex-shrink-0 flex items-center justify-center pt-6 border-t border-slate-200 relative z-10">
                <button onClick={stopDrill} className="bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-600 font-bold py-3 px-8 rounded-full transition-colors flex items-center gap-2">
                    <StopIcon className="w-5 h-5"/>
                    Ukončit Trénink
                </button>
            </div>
        </div>
    );
};

export default ObjectionGauntletScreen;
