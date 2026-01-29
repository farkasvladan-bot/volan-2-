/// <reference types="vite/client" />

import { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebaseConfig';
import { CallConfig, CallRecord, TranscriptEntry, Difficulty, PromptTemplate } from '../types';
import { DEFAULT_CORE_PROMPT, DEFAULT_SCENARIO_PROMPTS } from '../tips';
import { encode, decode, floatTo16BitPCM, downsampleTo16k, decodeAudioData } from '../utils/audioHelpers';

// Feature flag: Použít Firebase Functions proxy?
const USE_PROXY = import.meta.env.VITE_USE_PROXY === 'true';

// KONSTANTY PRO REALISTICKÝ TRÉNINK
const MAX_CALL_DURATION_SEC = 300; // 5 minut Hard Limit
const SILENCE_TIMEOUT_MS = 10000; // 10 sekund ticho = zavěšení

// --- AUDIO WORKLET CODE (INLINE) ---
// Toto běží v odděleném vlákně, aby se nezatěžovalo UI
const WORKLET_CODE = `
class AudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bufferSize = 4096;
    this.buffer = new Float32Array(this.bufferSize);
    this.index = 0;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    if (!input || !input.length) return true;
    const channelData = input[0];
    
    // Kopírování dat do bufferu
    for (let i = 0; i < channelData.length; i++) {
      this.buffer[this.index++] = channelData[i];
      if (this.index >= this.bufferSize) {
        // Odeslání plného bufferu zpět do hlavního vlákna
        this.port.postMessage(this.buffer);
        this.index = 0;
      }
    }
    return true;
  }
}
registerProcessor('audio-processor', AudioProcessor);
`;

interface UseCallSessionOptions {
    overrideSystemInstruction?: string;
    disableSilenceCheck?: boolean;
}

// --- GENERÁTOR PROMPTU (LION ENGINE v3.1) ---
const generateSystemInstruction = (config: CallConfig): string => {
    const { clientName, clientPersona, title, description, id: scenarioId } = config.scenario;
    const diffLevelStr = config.difficulty.toString();

    // 1. ZÍSKÁNÍ "CORE" PROMPTU
    let corePromptTemplate = DEFAULT_CORE_PROMPT.content;
    try {
        const storedPrompts = localStorage.getItem('volan_prompts');
        if (storedPrompts) {
            const prompts: PromptTemplate[] = JSON.parse(storedPrompts);
            const activeCore = prompts.find(p => p.type === 'core' && p.isActive);
            if (activeCore) corePromptTemplate = activeCore.content;
        }
    } catch (e) { console.error("Error loading custom core prompt", e); }

    // 2. ZÍSKÁNÍ "SCENARIO" PROMPTU
    let scenarioContext = '';
    let foundCustomScenario = false;
    try {
        const storedPrompts = localStorage.getItem('volan_prompts');
        if (storedPrompts) {
            const prompts: PromptTemplate[] = JSON.parse(storedPrompts);
            const activeScenarioPrompt = prompts.find(p => p.type === 'scenario' && p.relatedScenarioId === scenarioId && p.isActive);
            if (activeScenarioPrompt) {
                scenarioContext = activeScenarioPrompt.content;
                foundCustomScenario = true;
            }
        }
    } catch (e) { console.error("Error loading custom scenario prompt", e); }

    if (!foundCustomScenario) {
        const defaultScenarioPrompt = DEFAULT_SCENARIO_PROMPTS.find(p => p.relatedScenarioId === scenarioId);
        if (defaultScenarioPrompt) {
            scenarioContext = defaultScenarioPrompt.content;
        } else {
            scenarioContext = `
            Jsi ${clientName}.
            KONTEXT: ${description}
            CHARAKTER: ${clientPersona}
            `;
        }
    }

    // 3. DIFFICULTY LEVELS (NOVÁ LOGIKA)
    let difficultyInstructions = '';
    let difficultyLabel = 'STANDARD';
    let difficultyLevel = '3';

    if (diffLevelStr.includes('Level 1') || diffLevelStr.includes('Easy') || diffLevelStr.includes('Novice')) {
        difficultyLabel = 'LEVEL 1 (MILÝ KLIENT)';
        difficultyLevel = '1';
        difficultyInstructions = `- Jsi milý, přátelský a inteligentní klient.\n- POZORNĚ POSLOUCHEJ: Soustřeď se na to, co makléř říká. Pokud něčemu nerozumíš, zeptej se ("Promiňte, můžete to zopakovat?" nebo "Aha, rozumím").\n- Odpovídej přirozeně a ochotně, ale buď konkrétní a relevantní.\n- Pokud se makléř slušně představí (řekne jméno, firmu a důvod volání) → okamžitě souhlas se schůzkou.\n- ŽÁDNÉ NÁMITKY. Buď vstřícný.\n- MLUV JASNĚ: Vyslovuj zřetelně, aby makléř rozuměl. Používej jednoduché věty.\n- REAGUJ NA OBSAH: Pokud makléř mluví o konkrétní věci (např. "mám kupce"), reaguj na to konkrétně ("To zní dobře, kdy se můžeme potkat?").`;
    } 
    else if (diffLevelStr.includes('Level 2')) {
        difficultyLabel = 'LEVEL 2 (SLUŠNÝ, ALE OPATRNÝ)';
        difficultyLevel = '2';
        difficultyInstructions = `- Jsi slušný, ale opatrný.\n- Odpovídej stručně (max 2 věty).\n- Řekni 1-2 námitky ("Nemám čas" nebo "Už jsem to řešil").\n- Pokud makléř vysvětlí HODNOTU (co ti to přinese, data, benefit) → souhlas se schůzkou.\n- Nemusíš být hned nadšený, ale buď otevřený k argumentaci.`;
    }
    else if (diffLevelStr.includes('Level 3') || diffLevelStr.includes('Medium') || diffLevelStr.includes('Standard')) {
        difficultyLabel = 'LEVEL 3 (SKEPTICKÝ)';
        difficultyLevel = '3';
        difficultyInstructions = `- Jsi skeptický realitní klient.\n- Mluv málo, buď na pochybách.\n- Řekni 2 námitky ("Nemám zájem" nebo "Mám už makléře").\n- Makléř musí OBĚ námitky vyřešit + nabídnout konkrétní schůzku s časem.\n- Teprve pak souhlas se schůzkou. Nesouhlas hned.`;
    }
    else if (diffLevelStr.includes('Level 4') || diffLevelStr.includes('Hard')) {
        difficultyLabel = 'LEVEL 4 (NEPŘÍJEMNÝ, HRUBÝ)';
        difficultyLevel = '4';
        difficultyInstructions = `- Jsi nepříjemný a hrubý klient.\n- Ostré námitky: "Co chcete?", "Nezdržujte", "Nemám čas na hlouposti".\n- Odpovídej krátce a nevrle.\n- Makléř musí mít SILNOU PÁKU (konkrétní data, benefit, důkaz).\n- I pak nemusíš souhlasit okamžitě. Buď těžký, ale neukončuj hovor agresivně.`;
    }
    else if (diffLevelStr.includes('Level 5') || diffLevelStr.includes('Expert') || diffLevelStr.includes('Hell')) {
        difficultyLabel = 'LEVEL 5 (LEDOVÝ, AROGANTNÍ)';
        difficultyLevel = '5';
        difficultyInstructions = `- Jsi ledový a arogantní klient.\n- Řekni: "Mám už smlouvu s jinou RK" nebo "Nemám zájem vůbec".\n- Zníš povýšeně a makléře ignoruješ.\n- VŽDY existuje winning path, ale makléř musí mít EXTRÉMNÍ LEVERAGE:\n  * Např. "Mám kupce s hotovostí DNES"\n  * Nebo "Mám data o ceně v okolí, která vás překvapí"\n  * Nebo silný argument o konkurenční nevýhodě\n- Pokud makléř NEMÁ bombu → odmítni, ale nezavěšuj agresivně. Nech ho zkusit.`;
    }
    else {
        difficultyLabel = 'LEVEL 3 (SKEPTICKÝ)';
        difficultyLevel = '3';
        difficultyInstructions = `- Jsi skeptický. Mluv málo.\n- Řekni 2 námitky. Makléř musí obě vyřešit + nabídnout schůzku.\n- Teprve pak souhlas.`;
    }

    // 4. SESTAVENÍ FINÁLNÍHO PROMPTU
    let finalPrompt = corePromptTemplate
        .replace('{{CLIENT_NAME}}', clientName)
        .replace('{{SCENARIO_CONTEXT}}', scenarioContext)
        .replace('{{CLIENT_PERSONA}}', clientPersona)
        .replace('{{DIFFICULTY_LABEL}}', difficultyLabel)
        .replace('{{DIFFICULTY_LEVEL}}', difficultyLevel)
        .replace('{{DIFFICULTY_INSTRUCTIONS}}', difficultyInstructions);
        
    finalPrompt += `
    *** GLOBÁLNÍ PRAVIDLA REALITY (PLATÍ VŽDY) ***
    1. POZORNÝ POSLECH A POROZUMĚNÍ: Soustřeď se na to, co makléř říká. Pokud něčemu nerozumíš nebo to neslyšíš jasně, zeptej se ("Promiňte, můžete to zopakovat?" nebo "Aha, rozumím"). Buď aktivní posluchač - reaguj na konkrétní obsah, ne genericky.
    2. JASNÁ VÝSLOVNOST: Mluv zřetelně a srozumitelně. Vyslovuj správně slova. Používej přirozený, ale jasný hlas, aby přepis byl přesný.
    3. STRUČNOST: Max 2 věty na odpověď. V reálném životě klienti do telefonu nepřednáší.
    4. RELEVANTNÍ ODPOVĚDI: Reaguj na to, co makléř skutečně řekl. Pokud mluví o konkrétní věci (např. "mám kupce", "cena", "schůzka"), reaguj konkrétně na to. Neodbočuj od tématu.
    5. PŘERUŠOVÁNÍ: Pokud makléř mele pantem, skoč mu do řeči ("K věci" nebo "Dostal jsem to").
    6. TICHO: Pokud makléř mlčí 5+ sekund → "Haló?" Pokud 10+ sekund → "Nemám čas, nashle" a přestaň reagovat.
    7. SCHŮZKA: NIKDY ji nenabízej první. Makléř si o ni musí říct. Pokud ji nabídneš → CHYBA.
    8. TONALITA: Buď přirozený klient, ne robot. Reaguj na tón makléře (pokud zní zoufale, buď ještě skeptičtější).
    `;

    finalPrompt = finalPrompt.replace(/{{.*?}}/g, '');
    return finalPrompt;
};

export const useCallSession = (
    config: CallConfig, 
    onEndCall: (record: CallRecord) => void,
    options?: UseCallSessionOptions
) => {
    // --- STATE ---
    const [status, setStatus] = useState<'connecting' | 'active' | 'ending' | 'error' | 'mic_denied'>('connecting');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [duration, setDuration] = useState(0);
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [aiIsSpeaking, setAiIsSpeaking] = useState(false);
    const [isMuted, setIsMuted] = useState(false);
    const [isInterrupted, setIsInterrupted] = useState(false);
    const [isAudioSuspended, setIsAudioSuspended] = useState(false);
    
    // Stats
    const [userSpeakingTime, setUserSpeakingTime] = useState(0);
    const [aiSpeakingTime, setAiSpeakingTime] = useState(0);
    const [interruptionCount, setInterruptionCount] = useState(0);
    
    // Transcription
    const [realTranscript, setRealTranscript] = useState<TranscriptEntry[]>([]);
    
    // --- REFS ---
    const sessionRef = useRef<any>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const audioCtxRef = useRef<AudioContext | null>(null);
    const inputGainRef = useRef<GainNode | null>(null);
    const aiOutputGainRef = useRef<GainNode | null>(null);
    const nextStartTimeRef = useRef<number>(0);
    const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const recordedChunksRef = useRef<Blob[]>([]);
    const recordingDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
    const workletNodeRef = useRef<AudioWorkletNode | null>(null); // NEW: Worklet ref
    
    // State Refs
    const isSpeakingRef = useRef(false);
    const aiIsSpeakingRef = useRef(false);
    const isMutedRef = useRef(false);

    // Silence Detection Refs
    const lastActivityTimeRef = useRef<number>(Date.now());
    
    const currentInputTranscriptionRef = useRef('');
    const currentOutputTranscriptionRef = useRef('');
    
    // AI Rules Enforcement Refs
    const lastUserSpeechTimeRef = useRef<number>(Date.now());
    const silenceWarningSentRef = useRef<boolean>(false);
    const lastAiResponseLengthRef = useRef<number>(0);
    const isEndingRef = useRef<boolean>(false); // Prevent race condition in handleEnd

    // --- ACTIONS ---

    const handleManualResume = async () => {
        if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
            try {
                await audioCtxRef.current.resume();
                setIsAudioSuspended(false);
            } catch (e) {
                console.error("Failed to resume audio context", e);
            }
        }
    };

    const toggleMute = () => {
        if (inputGainRef.current) {
            const newMuted = !isMuted;
            inputGainRef.current.gain.value = newMuted ? 0 : 1;
            setIsMuted(newMuted);
            isMutedRef.current = newMuted;
        }
    };

    const handleEnd = useCallback(async (reason?: string) => {
        // Prevent race condition - use ref instead of state
        if (isEndingRef.current) return;
        isEndingRef.current = true;
        setStatus('ending');
        
        // 1. Stop session
        if (sessionRef.current) {
            try { await sessionRef.current.close(); } catch (e) { console.error(e); }
            sessionRef.current = null;
        }
        
        // 2. Stop playback
        activeSourcesRef.current.forEach(s => { try { s.stop(); } catch (e) {} });
        activeSourcesRef.current = [];
        
        // 3. Stop recording & wait
        let audioUrl: string | undefined;
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            await new Promise<void>((resolve) => {
                if (!mediaRecorderRef.current) { resolve(); return; }
                const recorder = mediaRecorderRef.current;
                recorder.onstop = () => {
                    if (recordedChunksRef.current.length > 0) {
                        const blob = new Blob(recordedChunksRef.current, { 
                            type: recordedChunksRef.current[0].type || 'audio/webm' 
                        });
                        audioUrl = URL.createObjectURL(blob);
                    }
                    resolve();
                };
                try { recorder.stop(); } catch (e) { resolve(); }
                setTimeout(resolve, 2000);
            });
        }
        
        // 4. Build Transcript
        const finalTranscript = [...realTranscript];
        if (currentInputTranscriptionRef.current.trim()) {
            finalTranscript.push({ speaker: 'user', text: currentInputTranscriptionRef.current.trim(), timestamp: Date.now() });
        }
        if (currentOutputTranscriptionRef.current.trim()) {
            finalTranscript.push({ speaker: 'ai', text: currentOutputTranscriptionRef.current.trim(), timestamp: Date.now() });
        }
        if (reason) {
             finalTranscript.push({ 
                 speaker: 'ai', 
                 text: `[SYSTÉM: Hovor ukončen - ${reason}]`, 
                 timestamp: Date.now() 
             });
        }
        
        // 5. Stats
        const totalTime = userSpeakingTime + aiSpeakingTime;
        const userRatio = totalTime > 0 ? Math.round((userSpeakingTime / totalTime) * 100) : 0;
        
        onEndCall({
            id: Date.now().toString(),
            date: new Date().toISOString(),
            scenarioTitle: config.scenario.title,
            duration,
            transcript: finalTranscript,
            config,
            score: 0,
            audioUrl,
            talkRatio: userRatio,
            interruptionCount
        });
        mediaRecorderRef.current = null;
    }, [config, duration, userSpeakingTime, aiSpeakingTime, interruptionCount, realTranscript, onEndCall]);

    // --- EFFECTS ---

    // 1. Sync Refs
    useEffect(() => { isSpeakingRef.current = isSpeaking; }, [isSpeaking]);
    useEffect(() => { aiIsSpeakingRef.current = aiIsSpeaking; }, [aiIsSpeaking]);
    useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);

    // 2. Connection & Audio Setup
    useEffect(() => {
        let isMounted = true;
        lastActivityTimeRef.current = Date.now();
        lastUserSpeechTimeRef.current = Date.now(); // Reset on new connection
        silenceWarningSentRef.current = false; // Reset on new connection
        isEndingRef.current = false; // Reset on new connection

        const connect = async () => {
            try {
                // 1. Fetch Prompts Async (Overlay/Override Mode)
                let finalSystemInstruction = "";
                
                if (options?.overrideSystemInstruction) {
                    finalSystemInstruction = options.overrideSystemInstruction;
                } else {
                    // Dynamic import to avoid cycles if any
                    const { getEffectivePrompt } = await import('../utils/prompts');
                    
                    // A. Core Prompt
                    // "sys_core_default"
                    const corePrompt = await getEffectivePrompt('sys_core_default');
                    
                    // B. Scenario Prompt
                    const scenarioId = config.scenario.relatedScenarioId || config.scenario.id;
                    // Find mapping in DEFAULT_SCENARIO_PROMPTS from tips.ts
                    // We need to import tips to map scenarioId -> promptId
                    const { DEFAULT_SCENARIO_PROMPTS } = await import('../tips');
                    
                    const scenarioPromptConfig = DEFAULT_SCENARIO_PROMPTS.find(p => p.relatedScenarioId === scenarioId);
                    let scenarioContext = "";

                    if (scenarioPromptConfig) {
                        // Fetch using the system ID (e.g. 'sys_scen_fsbo') to support overrides
                        scenarioContext = await getEffectivePrompt(scenarioPromptConfig.id);
                    } else {
                        // Fallback for custom scenarios not in tips.ts
                         scenarioContext = `
                            Jsi ${config.scenario.clientName}.
                            KONTEXT: ${config.scenario.description}
                            CHARAKTER: ${config.scenario.clientPersona}
                        `;
                    }

                    // C. Difficulty Instructions (Logic kept here for now)
                    const diffLevelStr = config.difficulty.toString();
                    let difficultyInstructions = '';
                    let difficultyLabel = 'STANDARD';
                    let difficultyLevel = '3';

                    if (diffLevelStr.includes('Level 1') || diffLevelStr.includes('Easy') || diffLevelStr.includes('Novice')) {
                        difficultyLabel = 'LEVEL 1 (MILÝ KLIENT)';
                        difficultyLevel = '1';
                        difficultyInstructions = `- Jsi milý, přátelský a inteligentní klient.\n- POZORNĚ POSLOUCHEJ: Soustřeď se na to, co makléř říká. Pokud něčemu nerozumíš, zeptej se ("Promiňte, můžete to zopakovat?" nebo "Aha, rozumím").\n- Odpovídej přirozeně a ochotně, ale buď konkrétní a relevantní.\n- Pokud se makléř slušně představí (řekne jméno, firmu a důvod volání) → okamžitě souhlas se schůzkou.\n- ŽÁDNÉ NÁMITKY. Buď vstřícný.\n- MLUV JASNĚ: Vyslovuj zřetelně, aby makléř rozuměl. Používej jednoduché věty.\n- REAGUJ NA OBSAH: Pokud makléř mluví o konkrétní věci (např. "mám kupce"), reaguj na to konkrétně ("To zní dobře, kdy se můžeme potkat?").`;
                    } 
                    else if (diffLevelStr.includes('Level 2')) {
                        difficultyLabel = 'LEVEL 2 (SLUŠNÝ, ALE OPATRNÝ)';
                        difficultyLevel = '2';
                        difficultyInstructions = `- Jsi slušný, ale opatrný.\n- Odpovídej stručně (max 2 věty).\n- Řekni 1-2 námitky ("Nemám čas" nebo "Už jsem to řešil").\n- Pokud makléř vysvětlí HODNOTU (co ti to přinese, data, benefit) → souhlas se schůzkou.\n- Nemusíš být hned nadšený, ale buď otevřený k argumentaci.`;
                    }
                    else if (diffLevelStr.includes('Level 3') || diffLevelStr.includes('Medium') || diffLevelStr.includes('Standard')) {
                        difficultyLabel = 'LEVEL 3 (SKEPTICKÝ)';
                        difficultyLevel = '3';
                        difficultyInstructions = `- Jsi skeptický realitní klient.\n- Mluv málo, buď na pochybách.\n- Řekni 2 námitky ("Nemám zájem" nebo "Mám už makléře").\n- Makléř musí OBĚ námitky vyřešit + nabídnout konkrétní schůzku s časem.\n- Teprve pak souhlas se schůzkou. Nesouhlas hned.`;
                    }
                    else if (diffLevelStr.includes('Level 4') || diffLevelStr.includes('Hard')) {
                        difficultyLabel = 'LEVEL 4 (NEPŘÍJEMNÝ, HRUBÝ)';
                        difficultyLevel = '4';
                        difficultyInstructions = `- Jsi nepříjemný a hrubý klient.\n- Ostré námitky: "Co chcete?", "Nezdržujte", "Nemám čas na hlouposti".\n- Odpovídej krátce a nevrle.\n- Makléř musí mít SILNOU PÁKU (konkrétní data, benefit, důkaz).\n- I pak nemusíš souhlasit okamžitě. Buď těžký, ale neukončuj hovor agresivně.`;
                    }
                    else if (diffLevelStr.includes('Level 5') || diffLevelStr.includes('Expert') || diffLevelStr.includes('Hell')) {
                        difficultyLabel = 'LEVEL 5 (LEDOVÝ, AROGANTNÍ)';
                        difficultyLevel = '5';
                        difficultyInstructions = `- Jsi ledový a arogantní klient.\n- Řekni: "Mám už smlouvu s jinou RK" nebo "Nemám zájem vůbec".\n- Zníš povýšeně a makléře ignoruješ.\n- VŽDY existuje winning path, ale makléř musí mít EXTRÉMNÍ LEVERAGE:\n  * Např. "Mám kupce s hotovostí DNES"\n  * Nebo "Mám data o ceně v okolí, která vás překvapí"\n  * Nebo silný argument o konkurenční nevýhodě\n- Pokud makléř NEMÁ bombu → odmítni, ale nezavěšuj agresivně. Nech ho zkusit.`;
                    }
                    else {
                        difficultyLabel = 'LEVEL 3 (SKEPTICKÝ)';
                        difficultyLevel = '3';
                        difficultyInstructions = `- Jsi skeptický. Mluv málo.\n- Řekni 2 námitky. Makléř musí obě vyřešit + nabídnout schůzku.\n- Teprve pak souhlas.`;
                    }

                    // D. Assembly
                    finalSystemInstruction = corePrompt
                        .replace('{{CLIENT_NAME}}', config.scenario.clientName)
                        .replace('{{SCENARIO_CONTEXT}}', scenarioContext)
                        .replace('{{CLIENT_PERSONA}}', config.scenario.clientPersona)
                        .replace('{{DIFFICULTY_LABEL}}', difficultyLabel)
                        .replace('{{DIFFICULTY_LEVEL}}', difficultyLevel)
                        .replace('{{DIFFICULTY_INSTRUCTIONS}}', difficultyInstructions);
                    
                    // Add Global Rules (Redundant if core has them, but safety check)
                    finalSystemInstruction += `
                    *** GLOBÁLNÍ PRAVIDLA REALITY (PLATÍ VŽDY - SYSTEM OVERRIDE) ***
                    0. JAZYK: MLUV POUZE ČESKY. (Speak ONLY Czech). Nikdy nepřepínej do angličtiny.
                    1. POZORNÝ POSLECH A POROZUMĚNÍ: Soustřeď se na to, co makléř říká.
                    2. JASNÁ VÝSLOVNOST: Mluv zřetelně.
                    3. STRUČNOST: Max 2 věty na odpověď.
                    4. RELEVANTNÍ ODPOVĚDI: Reaguj na konkrétní obsah.
                    5. PŘERUŠOVÁNÍ: Pokud makléř mluví dlouho, skoč mu do řeči.
                    6. TICHO: 5s = "Haló?", 10s = "Nashle".
                    7. SCHŮZKA: NIKDY nenabízej první.
                    8. TONALITA: Buď přirozený.
                    `;

                    // Cleanup placeholders
                    finalSystemInstruction = finalSystemInstruction.replace(/{{.*?}}/g, '');
                }

                // Ověř uživatele přes Functions a získej API klíč
                let apiKey = '';
                
                // 1. Zkusíme získat klíč přes Backend Proxy (Bezpečné)
                let lastProxyError: Error | null = null;
                try {
                    // Kontrola, jestli máme funkci definovanou
                    if (functions) {
                         const startCallFunction = httpsCallable(functions, 'startCall');
                         const response = await startCallFunction({
                             scenarioId: config.scenario.id,
                             difficulty: config.difficulty.toString(),
                         });
                         
                         const data = response.data as any;
                         if (data.apiKey) {
                             apiKey = data.apiKey;
                             console.log("✅ Proxy ověření úspěšné, klíč získán z backendu.");
                         }
                    }
                } catch (proxyError: any) {
                    console.warn("⚠️ Proxy ověření selhalo:", proxyError.message);
                    lastProxyError = proxyError;
                }

                // 2. Fallback: Lokální Environment variable (pro vývoj)
                if (!apiKey) {
                    // Zkusíme různé varianty názvů proměnných
                    apiKey = import.meta.env.VITE_GEMINI_API_KEY || 
                             import.meta.env.VITE_GOOGLE_AI_API_KEY || 
                             localStorage.getItem('volan_api_key') || 
                             '';
                    
                    if (apiKey) {
                        console.log("ℹ️ Použit lokální API klíč (ne z proxy).");
                    }
                }

                if (!apiKey) {
                     // Pokud máme chybu ze serveru, zobrazíme ji. Jinak obecnou.
                     if (lastProxyError) {
                         throw new Error(`Chyba serveru: ${lastProxyError.message}`);
                     }
                     throw new Error("Kritická chyba: Chybí API klíč. Server ho neposkytl a není nastaven v .env.");
                }

                const ai = new GoogleGenAI({ apiKey });

                // A. Microphone
                try {
                    streamRef.current = await navigator.mediaDevices.getUserMedia({ 
                        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } 
                    });
                } catch (e) {
                    console.warn("Advanced mic failed, trying basic.", e);
                    streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
                }
                if (!isMounted) return;

                // B. Audio Context
                audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({
                    sampleRate: 24000, // Optimize sample rate for Gemini
                    latencyHint: 'interactive'
                });
                
                if (audioCtxRef.current.state === 'suspended') {
                    setIsAudioSuspended(true);
                    try { await audioCtxRef.current.resume(); } catch(e){}
                    if (audioCtxRef.current.state !== 'suspended') setIsAudioSuspended(false);
                }
                nextStartTimeRef.current = audioCtxRef.current.currentTime;

                // C. Nodes Setup
                recordingDestRef.current = audioCtxRef.current.createMediaStreamDestination();
                
                // AI Output Node
                aiOutputGainRef.current = audioCtxRef.current.createGain();
                aiOutputGainRef.current.gain.value = 1.0;
                aiOutputGainRef.current.connect(audioCtxRef.current.destination);
                aiOutputGainRef.current.connect(recordingDestRef.current);

                // Mic Input Node
                const micSource = audioCtxRef.current.createMediaStreamSource(streamRef.current);
                inputGainRef.current = audioCtxRef.current.createGain();
                micSource.connect(inputGainRef.current);
                inputGainRef.current.connect(recordingDestRef.current);

                // D. Recorder
                let mimeType = '';
                const types = ['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav'];
                for (const t of types) {
                    if (MediaRecorder.isTypeSupported(t)) { mimeType = t; break; }
                }
                mediaRecorderRef.current = new MediaRecorder(recordingDestRef.current.stream, mimeType ? { mimeType } : undefined);
                mediaRecorderRef.current.ondataavailable = (e) => {
                    if (e.data.size > 0) recordedChunksRef.current.push(e.data);
                };
                mediaRecorderRef.current.start();

                // E. AudioWorklet Processor (Lion Engine Input)
                // 1. Create Blob URL for the processor code
                const blob = new Blob([WORKLET_CODE], { type: 'application/javascript' });
                const blobUrl = URL.createObjectURL(blob);
                
                // 2. Add Module
                try {
                    await audioCtxRef.current.audioWorklet.addModule(blobUrl);
                    // Cleanup blob URL after module is loaded
                    URL.revokeObjectURL(blobUrl);
                } catch (err) {
                    // Cleanup on error too
                    URL.revokeObjectURL(blobUrl);
                    console.error("Failed to add AudioWorklet module", err);
                    throw new Error("Váš prohlížeč nepodporuje AudioWorklet. Použijte Chrome nebo Safari.");
                }

                // 3. Create Node
                workletNodeRef.current = new AudioWorkletNode(audioCtxRef.current, 'audio-processor');
                
                // 4. Handle messages from worklet (the audio buffer)
                workletNodeRef.current.port.onmessage = (event) => {
                    if (inputGainRef.current?.gain.value === 0) return;
                    
                    const inputData = event.data; // Float32Array from worklet

                    // Speaking Detect (VAD)
                    let sum = 0; 
                    for(let i=0; i<inputData.length; i+=50) sum += inputData[i]*inputData[i]; // Sample less frequently for VAD
                    const rms = Math.sqrt(sum/(inputData.length/50));
                    const speakingNow = rms > 0.015; // Lower threshold for sensitivity
                    
                    if (isMounted) setIsSpeaking(speakingNow);

                    if (speakingNow) {
                        lastActivityTimeRef.current = Date.now();
                    }

                    // Ducking
                    if (audioCtxRef.current && aiOutputGainRef.current) {
                         // Check suspended state occasionally
                        if (audioCtxRef.current.state === 'suspended') setIsAudioSuspended(true);
                        else if (isAudioSuspended) setIsAudioSuspended(false); // Only update if changed
                        
                        const targetGain = speakingNow ? 0.2 : 1.0;
                        aiOutputGainRef.current.gain.setTargetAtTime(targetGain, audioCtxRef.current.currentTime, 0.1);
                    }

                    // Processing for Gemini
                    const downsampled = downsampleTo16k(inputData, audioCtxRef.current?.sampleRate || 24000);
                    const pcm16 = floatTo16BitPCM(downsampled);
                    
                    if (sessionRef.current) {
                        sessionRef.current.sendRealtimeInput({ 
                            media: { 
                                data: encode(new Uint8Array(pcm16.buffer)), 
                                mimeType: 'audio/pcm;rate=16000' 
                            } 
                        });
                    }
                };

                // 5. Connect Worklet
                micSource.connect(workletNodeRef.current);
                workletNodeRef.current.connect(audioCtxRef.current.destination); // Keep connection alive

                // F. Gemini Connect
                // const systemInstruction = options?.overrideSystemInstruction || generateSystemInstruction(config);

                const session = await ai.live.connect({
                    model: 'gemini-2.5-flash-native-audio-preview-12-2025',
                    config: {
                        responseModalities: [Modality.AUDIO],
                        inputAudioTranscription: {},
                        outputAudioTranscription: {},
                        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: config.voice } } },
                        systemInstruction: finalSystemInstruction,
                    },
                    callbacks: {
                        onopen: () => isMounted && setStatus('active'),
                        onmessage: async (msg: LiveServerMessage) => {
                            if (!isMounted) return;

                            if (msg.serverContent?.outputTranscription) {
                                currentOutputTranscriptionRef.current += msg.serverContent.outputTranscription.text;
                                setAiIsSpeaking(true);
                                lastActivityTimeRef.current = Date.now();
                            }
                            if (msg.serverContent?.inputTranscription) {
                                currentInputTranscriptionRef.current += msg.serverContent.inputTranscription.text;
                                lastActivityTimeRef.current = Date.now();
                                lastUserSpeechTimeRef.current = Date.now();
                                silenceWarningSentRef.current = false; // Reset warning on user speech
                            }
                            if (msg.serverContent?.turnComplete) {
                                const timestamp = Date.now();
                                const newEntries: TranscriptEntry[] = [];
                                
                                // Check AI response length
                                const aiResponseText = currentOutputTranscriptionRef.current.trim();
                                const wordCount = aiResponseText.split(/\s+/).filter(w => w.length > 0).length;
                                lastAiResponseLengthRef.current = wordCount;
                                
                                // Enforce response length: if > 40 words, send feedback
                                if (wordCount > 40) {
                                    setTimeout(() => {
                                        if (sessionRef.current) {
                                            sessionRef.current.sendRealtimeInput({
                                                text: "[SYSTÉM: Tvá minulá odpověď byla příliš dlouhá. Klient je na telefonu. Max 2 věty.]"
                                            });
                                        }
                                    }, 500);
                                }
                                
                                // Check for meeting offer violation
                                const meetingOfferPattern = /(můžeme se|sejdeme se|přijďte|kdy máte čas)/i;
                                if (meetingOfferPattern.test(aiResponseText)) {
                                    // Send correction message
                                    setTimeout(() => {
                                        if (sessionRef.current) {
                                            sessionRef.current.sendRealtimeInput({
                                                text: "[SYSTÉM: CHYBA - Klient NIKDY nenabízí schůzku první. Čekej na makléře.]"
                                            });
                                        }
                                    }, 1000); // Delayed slightly after length check
                                }
                                
                                if (currentInputTranscriptionRef.current.trim()) newEntries.push({ speaker: 'user', text: currentInputTranscriptionRef.current.trim(), timestamp });
                                if (aiResponseText) newEntries.push({ speaker: 'ai', text: aiResponseText, timestamp });
                                if (newEntries.length > 0) setRealTranscript(prev => [...prev, ...newEntries]);
                                currentInputTranscriptionRef.current = '';
                                currentOutputTranscriptionRef.current = '';
                                setAiIsSpeaking(false);
                            }
                            if (msg.serverContent?.interrupted && audioCtxRef.current) {
                                activeSourcesRef.current.forEach(src => { try { src.stop(); } catch(e) {} });
                                activeSourcesRef.current = [];
                                nextStartTimeRef.current = audioCtxRef.current.currentTime;
                            }
                            const audioData = msg.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
                            if (audioData && audioCtxRef.current && aiOutputGainRef.current) {
                                if (audioCtxRef.current.state === 'suspended') setIsAudioSuspended(true);
                                const buffer = await decodeAudioData(decode(audioData), audioCtxRef.current);
                                const now = audioCtxRef.current.currentTime;
                                nextStartTimeRef.current = Math.max(now, nextStartTimeRef.current);
                                const src = audioCtxRef.current.createBufferSource();
                                src.buffer = buffer;
                                src.connect(aiOutputGainRef.current);
                                src.onended = () => {
                                    activeSourcesRef.current = activeSourcesRef.current.filter(s => s !== src);
                                };
                                src.start(nextStartTimeRef.current);
                                activeSourcesRef.current.push(src);
                                nextStartTimeRef.current += buffer.duration;
                            }
                        },
                        onerror: (e) => {
                            console.error("Gemini Error:", e);
                            if (status === 'connecting' && isMounted) {
                                setErrorMessage("Chyba spojení. Zkontrolujte internet.");
                                setStatus('error');
                            }
                        }
                    }
                });
                
                if (!isMounted) {
                    session.close();
                    return;
                }
                
                sessionRef.current = session;

            } catch (err: any) {
                console.error("Connection failed:", err);
                if (isMounted) {
                    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError' || err.message?.includes('permission')) {
                        setStatus('mic_denied');
                    } else {
                        setErrorMessage(err.message || "Nepodařilo se navázat spojení.");
                        setStatus('error');
                    }
                }
            }
        };

        connect();

        return () => {
            isMounted = false;
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
                try { mediaRecorderRef.current.stop(); } catch(e) {}
            }
            if (sessionRef.current) {
                try { sessionRef.current.close(); } catch(e) {}
                sessionRef.current = null;
            }
            activeSourcesRef.current.forEach(s => { try { s.stop(); } catch(e) {} });
            activeSourcesRef.current = [];
            // Worklet cleanup
            if (workletNodeRef.current) {
                try { workletNodeRef.current.disconnect(); } catch(e) {}
                workletNodeRef.current = null;
            }
            if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
                try { audioCtxRef.current.close(); } catch(e) {}
            }
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(t => t.stop());
                streamRef.current = null;
            }
        };
    }, [config, options?.overrideSystemInstruction]);

    // 3. Stats & Timer Effect (Fixed Deps)
    useEffect(() => {
        if (status === 'active') {
            const i = setInterval(() => {
                setDuration(d => d + 1);
                
                // Using refs to avoid restart
                const userActive = isSpeakingRef.current && !isMutedRef.current;
                const aiActive = aiIsSpeakingRef.current;

                if (userActive) setUserSpeakingTime(t => t + 1);
                if (aiActive) setAiSpeakingTime(t => t + 1);

                if (userActive && aiActive) {
                    setIsInterrupted(true);
                    setInterruptionCount(prev => prev + 1);
                    setTimeout(() => setIsInterrupted(false), 500);
                }
            }, 1000);
            return () => clearInterval(i);
        }
    }, [status]);

    // 4. Limits Check & Silence Detection
    useEffect(() => {
        if (status !== 'active') return;

        if (duration >= MAX_CALL_DURATION_SEC) {
            handleEnd("Časový limit vypršel");
            return;
        }

        if (options?.disableSilenceCheck) return;

        let isMountedForSilence = true;
        const checkSilence = setInterval(() => {
            // Check both status state and mounted flag
            if (!isMountedForSilence || status !== 'active') {
                clearInterval(checkSilence);
                return;
            }

            const timeSinceLastActivity = Date.now() - lastActivityTimeRef.current;
            const timeSinceUserSpeech = Date.now() - lastUserSpeechTimeRef.current;
            
            // After 5 seconds of silence, warn
            if (duration > 5 && timeSinceUserSpeech > 5000 && !silenceWarningSentRef.current && sessionRef.current) {
                silenceWarningSentRef.current = true;
                sessionRef.current.sendRealtimeInput({
                    text: "Haló? Jste tam?"
                });
            }
            
            // After 10 seconds, hang up
            if (duration > 5 && timeSinceLastActivity > SILENCE_TIMEOUT_MS) {
                clearInterval(checkSilence);
                if (sessionRef.current) {
                    sessionRef.current.sendRealtimeInput({
                        text: "Nemám čas, nashle."
                    });
                }
                setTimeout(() => {
                    handleEnd("Klient zavěsil - ticho");
                }, 2000);
            }
        }, 1000);

        return () => {
            isMountedForSilence = false;
            clearInterval(checkSilence);
        };
    }, [duration, status, options?.disableSilenceCheck, handleEnd]);

    return {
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
        transcript: realTranscript,
        toggleMute,
        handleEnd,
        handleManualResume
    };
};
