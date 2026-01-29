import * as functions from "firebase-functions";
import * as admin from "firebase-admin";
import { getWeekStart, getWeekEnd, getWeeklyStatsId } from "./utils/weeklyStats";
// @ts-ignore: pdfkit types missing
import PDFDocument from "pdfkit";
import { Storage } from "@google-cloud/storage";
import { GoogleGenAI, Type } from "@google/genai";

// Initialize Firebase Admin
admin.initializeApp();

// Initialize Google Cloud Storage
const storage = new Storage();

// Audit Log Helper
const logAudit = async (
  actorId: string, 
  action: string, 
  targetType: 'user' | 'branch' | 'system' | 'call', 
  targetId: string, 
  details: any
) => {
  try {
    await admin.firestore().collection('audit_logs').add({
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      actorId,
      action,
      targetType,
      targetId,
      details
    });
    console.log(`🛡️ Audit: ${action} by ${actorId} on ${targetType}/${targetId}`);
  } catch (error) {
    console.error('❌ Audit Log Failed:', error);
  }
};

// Helper: Získání dat uživatele s podporou Linked Accounts (Smart Lookup)
const getUserData = async (userId: string): Promise<{ ref: admin.firestore.DocumentReference, data: admin.firestore.DocumentData }> => {
  // 1. Zkusit přímé ID (Standardní flow)
  const userRef = admin.firestore().collection('users').doc(userId);
  const userDoc = await userRef.get();
  
  if (userDoc.exists) {
    return { ref: userRef, data: userDoc.data()! };
  }

  // 2. Zkusit Linked Account (Pokud se přihlašuje přes Google ID, ale má účet pod jiným ID)
  // Toto řeší problém, kdy Invite Code vytvoří účet s random ID, a pak se k němu připne Auth UID
  const linkedSnapshot = await admin.firestore().collection('users')
    .where('authUid', '==', userId)
    .limit(1)
    .get();

  if (!linkedSnapshot.empty) {
    const doc = linkedSnapshot.docs[0];
    console.log(`Smart Lookup: User found via authUid link (AuthID: ${userId} -> DocID: ${doc.id})`);
    return { ref: doc.ref, data: doc.data() };
  }

  // 3. Nenalezen
  throw new functions.https.HttpsError(
    "failed-precondition", // Změna z 'not-found' na detailnější chybu
    "Váš účet není aktivní nebo není přiřazen k pobočce. Kontaktujte administrátora."
  );
};

// Helper: Ověření Firebase Auth tokenu
const verifyAuth = async (context: functions.https.CallableContext): Promise<string> => {
  if (!context.auth) {
    throw new functions.https.HttpsError(
      "unauthenticated",
      "Musíš být přihlášený."
    );
  }
  return context.auth.uid;
};

// Helper: Ověření, že uživatel je Admin
const verifyAdmin = async (context: functions.https.CallableContext): Promise<string> => {
  const userId = await verifyAuth(context);
  const { data } = await getUserData(userId); // Use Smart Lookup
  
  if (data.role !== 'admin') {
    throw new functions.https.HttpsError(
      "permission-denied",
      "Pouze Admin může provést tuto akci."
    );
  }
  return userId;
};

// Helper: Ověření, že uživatel je Admin nebo Ředitel
const verifyAdminOrDirector = async (context: functions.https.CallableContext): Promise<string> => {
  const userId = await verifyAuth(context);
  const { data } = await getUserData(userId); // Use Smart Lookup

  const role = data.role;
  if (role !== 'admin' && role !== 'director') {
    throw new functions.https.HttpsError(
      "permission-denied",
      "Pouze Admin nebo Ředitel může provést tuto akci."
    );
  }
  return userId;
};

// Helper: Získání API klíče z environment variables
const getGeminiApiKey = (): string => {
  const apiKey = functions.config().gemini?.api_key;
  if (!apiKey) {
    throw new functions.https.HttpsError(
      "internal",
      "Gemini API klíč není nastavený na serveru."
    );
  }
  return apiKey;
};

// Helper: Kontrola týdenního limitu
const checkWeeklyLimit = async (userId: string): Promise<void> => {
  const { data: userData } = await getUserData(userId); // Use Smart Lookup
  
  // 1. Bypass limits for Management (Centrala)
  if (['admin', 'president', 'director'].includes(userData.role)) {
      return; // No limits for management
  }

  const branchId = userData.branchId;
  
  // Získat limit z branch settings (nebo default 80)
  let weeklyLimit = 80;
  if (branchId) {
    const branchDoc = await admin.firestore().collection('branches').doc(branchId).get();
    if (branchDoc.exists) {
      const branchData = branchDoc.data()!;
      // Zkontrolovat, jestli pobočka není degradovaná
      if (branchData.status === 'degraded') {
        weeklyLimit = branchData.settings?.degradedLimitCalls || 10;
      } else {
        weeklyLimit = branchData.settings?.weeklyLimitCalls || 80;
      }
    }
  }

  // Výpočet týdenního období
  const weekStart = getWeekStart();
  const statsId = getWeeklyStatsId(userId, weekStart);
  const statsDoc = await admin.firestore().collection('weeklyStats').doc(statsId).get();
  
  if (statsDoc.exists) {
    const stats = statsDoc.data()!;
    if (stats.limitReached || stats.callCount >= weeklyLimit) {
      throw new functions.https.HttpsError(
        'resource-exhausted',
        `Týdenní limit dosažen (${stats.callCount}/${weeklyLimit}). Nový týden začíná v pondělí.`
      );
    }
  }
};

// Helper: Aktualizace WeeklyStats (ATOMIC - v transaction)
const updateWeeklyStats = async (
  userId: string,
  branchId: string | null,
  duration: number,
  cost: number,
  billedAmount: number
): Promise<void> => {
  const weekStart = getWeekStart();
  const weekEnd = getWeekEnd(weekStart);
  const statsId = getWeeklyStatsId(userId, weekStart);
  const statsRef = admin.firestore().collection('weeklyStats').doc(statsId);
  
  // Použít transaction pro atomic update
  await admin.firestore().runTransaction(async (transaction) => {
    const statsDoc = await transaction.get(statsRef);
    
    if (statsDoc.exists) {
      const current = statsDoc.data()!;
      const newCallCount = (current.callCount || 0) + 1;
      const newTotalMinutes = (current.totalMinutes || 0) + Math.round(duration / 60);
      const newTotalCost = (current.totalCost || 0) + cost;
      const newTotalBilled = (current.totalBilled || 0) + billedAmount;
      
      // Zkontrolovat limit (80 hovorů)
      const limitReached = newCallCount >= 80;
      
      transaction.update(statsRef, {
        callCount: newCallCount,
        totalMinutes: newTotalMinutes,
        totalCost: newTotalCost,
        totalBilled: newTotalBilled,
        limitReached,
        limitReachedAt: limitReached && !current.limitReached 
          ? admin.firestore.FieldValue.serverTimestamp() 
          : (current.limitReachedAt || null),
      });
    } else {
      transaction.set(statsRef, {
        userId,
        branchId,
        weekStart: admin.firestore.Timestamp.fromDate(weekStart),
        weekEnd: admin.firestore.Timestamp.fromDate(weekEnd),
        callCount: 1,
        totalMinutes: Math.round(duration / 60),
        totalCost: cost,
        totalBilled: billedAmount,
        limitReached: false,
      });
    }
  });
};

/**
 * API Proxy: Start Call
 * 
 * Ověří uživatele, zkontroluje limity a vytvoří session credentials pro Gemini Live API.
 * 
 * @param data - { scenarioId: string, difficulty: number }
 * @param context - Firebase Auth context
 * @returns Session credentials pro frontend
 */
export const startCall = functions.https.onCall(async (data, context) => {
  try {
    // 1. Ověření autentizace
    const userId = await verifyAuth(context);
    
    // 2. Validace vstupních dat
    const { scenarioId, difficulty } = data;
    if (!scenarioId || !difficulty) {
      throw new functions.https.HttpsError(
        "invalid-argument",
        "Chybí scenarioId nebo difficulty."
      );
    }

    // 3. Zkontrolovat limity PŘED začátkem hovoru
    await checkWeeklyLimit(userId);

    // 4. Získání Gemini API klíče (z tvého účtu)
    const apiKey = getGeminiApiKey(); 

    // 5. Vytvoření session credentials
    // Poznámka: Gemini Live API vyžaduje přímé WebSocket spojení z frontendu
    // Tento endpoint jen ověří uživatele a vrátí klíč pro session
    
    // Pro teď vrátíme "povolení" - později můžeme přidat session token
    const sessionId = `session_${userId}_${Date.now()}`;
    
    // 6. TODO: Vytvoření CallRecord draft v Firestore (bude v FÁZI 4)
    // await admin.firestore().collection('calls').doc(sessionId).set({
    //   userId,
    //   scenarioId,
    //   difficulty,
    //   status: 'active',
    //   createdAt: admin.firestore.FieldValue.serverTimestamp(),
    // });

    // 6. Audit Log
    await logAudit(userId, 'START_CALL', 'call', sessionId, { scenarioId, difficulty });

    return {
      success: true,
      sessionId,
      apiKey, // Vracíme klíč klientovi (Vending Machine pattern)
      message: "Session připravena. Frontend může začít hovor.",
    };
  } catch (error: any) {
    console.error("startCall error:", error);
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }
    throw new functions.https.HttpsError(
      "internal",
      "Chyba při vytváření session: " + error.message
    );
  }
});

/**
 * API Proxy: End Call
 * 
 * Uloží výsledky hovoru do Firestore a spočítá náklady.
 * 
 * @param data - { sessionId: string, duration: number, transcript: TranscriptEntry[], score: number, analysis: AnalysisResult, scenarioId: string, scenarioTitle: string, config: { difficulty, voice, personality } }
 * @param context - Firebase Auth context
 * @returns CallRecord ID
 */
export const endCall = functions.https.onCall(async (data, context) => {
  try {
    // 1. Ověření autentizace
    const userId = await verifyAuth(context);
    
    // 2. Validace vstupních dat
    const { sessionId, duration, transcript, score, analysis, scenarioId, scenarioTitle, config } = data;
    if (!sessionId || !duration || !transcript) {
      throw new functions.https.HttpsError('invalid-argument', 'Chybí povinná data');
    }
    
    // 3. Zkontrolovat limity PŘED uložením
    await checkWeeklyLimit(userId);
    
    // 4. Načíst User dokument (pro branchId, tenantId, presidentId, directorId)
    const { data: userData } = await getUserData(userId); // Use Smart Lookup
    
    // 5. Vytvořit CallRecord
    const callRef = admin.firestore().collection('calls').doc();
    await callRef.set({
      userId,
      // Pokud nemá pobočku, spadá pod CENTRÁLU (virtuální branch)
      branchId: userData.branchId || 'HEADQUARTERS',
      tenantId: userData.tenantId || null,
      presidentId: userData.presidentId || null,
      directorId: userData.directorId || null,
      scenarioId: scenarioId || null,
      scenarioTitle: scenarioTitle || '',
      datetime: admin.firestore.FieldValue.serverTimestamp(),
      duration,
      config: {
        difficulty: config?.difficulty || 1,
        voice: config?.voice || 'Zephyr',
        personality: config?.personality || 'Friendly',
      },
      score: score || 0,
      grade: score >= 9 ? 'S' : score >= 7 ? 'A' : score >= 5 ? 'B' : score >= 3 ? 'C' : 'F',
      strengths: analysis?.strengths || [],
      weaknesses: analysis?.weaknesses || [],
      summary: analysis?.summary || '',
      actionableTip: analysis?.actionableTip || '',
      transcript: transcript,
      talkRatio: analysis?.talkRatio || 0,
      interruptionCount: analysis?.interruptionCount || 0,
      // Pricing will be set after fetching from settings
    });
    
    // 6. Fetch Pricing Settings
    const settingsDoc = await admin.firestore().collection('settings').doc('pricing').get();
    let costPerMinute = 1.50; // Default fallback
    let pricePerMinute = 3.75; // Default fallback
    
    if (settingsDoc.exists) {
      const settingsData = settingsDoc.data();
      costPerMinute = settingsData?.costPerMinute || 1.50;
      pricePerMinute = settingsData?.pricePerMinute || 3.75;
    }
    
    // Calculate cost and billed amount
    const durationMinutes = Math.ceil(duration / 60);
    const cost = Number((durationMinutes * costPerMinute).toFixed(2));
    const billedAmount = Number((durationMinutes * pricePerMinute).toFixed(2));
    
    // Update the call record with pricing
    await callRef.update({
      cost,
      billedAmount
    });
    
    // 7. Aktualizovat WeeklyStats (ATOMIC - v transaction)
    // Pokud je to Centrála (HEADQUARTERS), billedAmount pro statistiky je 0 (neúčtujeme sami sobě do výnosů),
    // ale cost počítáme.
    const effectiveBilledAmount = userData.branchId ? billedAmount : 0;

    await updateWeeklyStats(userId, userData.branchId || 'HEADQUARTERS', duration, cost, effectiveBilledAmount);
    
    // 8. Audit Log
    await logAudit(userId, 'END_CALL', 'call', callRef.id, { duration, score, cost, billedAmount });

    return {
      success: true,
      callId: callRef.id,
      message: 'Hovor uložen.',
    };
  } catch (error: any) {
    console.error('endCall error:', error);
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }
    throw new functions.https.HttpsError('internal', 'Chyba při ukládání hovoru: ' + error.message);
  }
});

/**
 * Cloud Function: Analyze Call (P1.1 + P1.2)
 * 
 * Přesunuto z frontendu na server pro bezpečnost (API klíč) a rychlost.
 * Výsledek se ukládá do CallRecord pro caching.
 * 
 * @param data - { callId: string, transcript: TranscriptEntry[], scenarioTitle: string, config: any }
 * @param context - Firebase Auth context
 * @returns Analysis result
 */
export const analyzeCall = functions.https.onCall(async (data, context) => {
  try {
    // 1. Ověření autentizace
    const userId = await verifyAuth(context);
    
    // 2. Validace vstupních dat
    const { callId, transcript, scenarioTitle, config } = data;
    if (!callId) {
      throw new functions.https.HttpsError('invalid-argument', 'Chybí callId');
    }
    
    // 3. Zkontrolovat, jestli už analýza neexistuje (caching)
    const callDoc = await admin.firestore().collection('calls').doc(callId).get();
    if (!callDoc.exists) {
      throw new functions.https.HttpsError('not-found', 'Hovor nenalezen');
    }
    const callData = callDoc.data()!;
    
    // Pokud už analýza existuje, vrátit ji
    if (callData.analysis) {
      console.log(`✅ analyzeCall: Returning cached analysis for ${callId}`);
      return { analysis: callData.analysis, cached: true };
    }
    
    // 4. Ověřit vlastnictví hovoru
    if (callData.userId !== userId) {
      // Admin může analyzovat jakýkoliv hovor
      const { data: userData } = await getUserData(userId); // Use Smart Lookup
      if (userData.role !== 'admin') {
        throw new functions.https.HttpsError('permission-denied', 'Nemáte oprávnění analyzovat tento hovor');
      }
    }
    
    // 5. Získat API klíč a inicializovat Gemini
    const apiKey = getGeminiApiKey();
    const ai = new GoogleGenAI({ apiKey });
    
    // 6. Připravit přepis a detekci etického porušení
    const transcriptText = transcript && transcript.length > 0 
      ? transcript.map((t: any) => `${t.speaker === 'user' ? 'Makléř' : 'Klient'}: ${t.text}`).join('\n')
      : "(Hovor neobsahuje žádný text. Pravděpodobně chyba spojení.)";
    
    const hasEthicsViolation = /mám kupce/i.test(transcriptText) && 
      !/mám kupce[^.]*s (hotovostí|hotovost|připraveným|schválenou hypotékou|doklady|prověřil|napsal|konkrétní)/i.test(transcriptText);
    
    // 7. Prompt pro analýzu (přeneseno z CallAnalysis.tsx)
    const prompt = `Jsi Volan Robotič, zkušený Sales Trenér. Analyzuj tento hovor podle STRUKTUROVANÝCH KRITÉRIÍ.
    
    KONTEXT:
    Scénář: ${scenarioTitle || callData.scenarioTitle}
    Klient: ${config?.scenario?.clientName || 'Klient'} (${config?.scenario?.clientPersona || ''})
    
    PŘEPIS HOVORU:
    ${transcriptText}
    
    *** KRITÉRIA HODNOCENÍ (KAŽDÉ 0-2 BODY) ***
    
    1. PŘEDSTAVENÍ (0-2 body):
       - 2 body: Jasně řekl jméno, firmu/název a důvod volání
       - 1 bod: Řekl jméno a firmu, ale důvod nejasný
       - 0 bodů: Zapomněl se představit nebo bylo to zmatené
    
    2. HODNOTA (0-2 body):
       - 2 body: Vysvětlil PROČ volá (konkrétní benefit, data, příležitost)
       - 1 bod: Naznačil hodnotu, ale nekonkrétně
       - 0 bodů: Jen nabízel službu bez vysvětlení hodnoty
    
    3. NÁMITKY (0-2 body):
       - 2 body: Zvládl odmítnutí/obavu, přesvědčil pokračovat
       - 1 bod: Zkusil reagovat na námitku, ale neúspěšně
       - 0 bodů: Vzdal se při první námitce nebo námitku ignoroval
    
    4. CLOSING (0-2 body):
       - 2 body: Nabídl konkrétní schůzku s časem (ne jen "kdy máte čas?")
       - 1 bod: Zkusil si říct o schůzku, ale nekonkrétně
       - 0 bodů: Nezkusil uzavřít nebo nedal další krok
    
    5. TONALITA (0-2 body):
       - 2 body: Profesionální, sebevědomý tón (ne prosebný, ne agresivní)
       - 1 bod: OK tón, ale občas nejistý nebo příliš agresivní
       - 0 bodů: Zněl zoufale, agresivně nebo neprofesionálně
    
    ETICKÁ KONTROLA:
    ${hasEthicsViolation ? '⚠️ DETEKOVÁNO: Makléř řekl "mám kupce" bez konkrétních detailů. To je etické porušení (lhaní).' : 'Žádné etické porušení detekováno.'}
    
    POZNÁMKY:
    - IGNORUJ chyby přepisu (strojový text)
    - Toleruj nářečí a hovorový jazyk
    - Soustřeď se na OBSAH, ne formu
    - Buď lidský, ale objektivní
    
    VÝSTUP (JSON):
    {
      "criteria": [
        {"name": "Představení", "score": 0-2, "note": "Krátký komentář"},
        {"name": "Hodnota", "score": 0-2, "note": "Krátký komentář"},
        {"name": "Námitky", "score": 0-2, "note": "Krátký komentář"},
        {"name": "Closing", "score": 0-2, "note": "Krátký komentář"},
        {"name": "Tonalita", "score": 0-2, "note": "Krátký komentář"}
      ],
      "ethicsViolation": ${hasEthicsViolation ? 'true' : 'false'},
      "summary": "Shrnutí (2-3 věty)",
      "strengths": ["Silná stránka 1", "Silná stránka 2"],
      "weaknesses": ["Co zlepšit 1", "Co zlepšit 2"],
      "actionableTip": "Jedna konkrétní rada"
    }
    
    POZOR: "score" se VYPOČÍTÁ automaticky = součet všech criteria scores (0-10)${hasEthicsViolation ? ' MINUS 3 body za etické porušení' : ''}. NENASTAVUJ ho ručně.
    `;
    
    // 8. Volání Gemini API
    console.log(`🔄 analyzeCall: Calling Gemini API for ${callId}`);
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            criteria: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  score: { type: Type.NUMBER },
                  note: { type: Type.STRING }
                },
                required: ['name', 'score', 'note']
              }
            },
            ethicsViolation: { type: Type.BOOLEAN },
            summary: { type: Type.STRING },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
            actionableTip: { type: Type.STRING }
          },
          required: ['criteria', 'ethicsViolation', 'summary', 'strengths', 'weaknesses', 'actionableTip']
        }
      }
    });
    
    // 9. Zpracovat odpověď
    let jsonText = response.text || '';
    jsonText = jsonText.replace(/```json/g, '').replace(/```/g, '').trim();
    
    const firstBrace = jsonText.indexOf('{');
    const lastBrace = jsonText.lastIndexOf('}');
    
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      jsonText = jsonText.substring(firstBrace, lastBrace + 1);
    }
    
    let result;
    try {
      result = JSON.parse(jsonText);
      
      // Spočítat skóre
      const criteriaSum = result.criteria?.reduce((sum: number, c: any) => sum + (c.score || 0), 0) || 0;
      const ethicsPenalty = (result.ethicsViolation || hasEthicsViolation) ? 3 : 0;
      result.score = Math.max(0, criteriaSum - ethicsPenalty);
      
      if (!result.criteria || !Array.isArray(result.criteria)) {
        throw new Error("Invalid criteria format");
      }
    } catch (e) {
      console.error("analyzeCall JSON Parse Error:", jsonText);
      // Fallback
      result = {
        criteria: [
          { name: "Představení", score: 0, note: "Chyba analýzy" },
          { name: "Hodnota", score: 0, note: "Chyba analýzy" },
          { name: "Námitky", score: 0, note: "Chyba analýzy" },
          { name: "Closing", score: 0, note: "Chyba analýzy" },
          { name: "Tonalita", score: 0, note: "Chyba analýzy" }
        ],
        ethicsViolation: hasEthicsViolation,
        summary: "Trenér si nepřečetl zápis správně, ale hovor proběhl. (Chyba AI formátování)",
        strengths: ["Dokončení hovoru"],
        weaknesses: ["Chyba analýzy dat"],
        actionableTip: "Zkuste hovor znovu, došlo k chybě AI.",
        score: 0
      };
    }
    
    // 10. Uložit výsledek do CallRecord (P1.2 - caching)
    await admin.firestore().collection('calls').doc(callId).update({
      analysis: result,
      score: result.score,
      grade: result.score >= 9 ? 'S' : result.score >= 7 ? 'A' : result.score >= 5 ? 'B' : result.score >= 3 ? 'C' : 'F',
      strengths: result.strengths,
      weaknesses: result.weaknesses,
      summary: result.summary,
      actionableTip: result.actionableTip
    });
    
    console.log(`✅ analyzeCall: Analysis saved for ${callId}, score: ${result.score}`);
    
    return { analysis: result, cached: false };
    
  } catch (error: any) {
    console.error('analyzeCall error:', error);
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }
    throw new functions.https.HttpsError('internal', 'Chyba při analýze hovoru: ' + error.message);
  }
});

/**
 * Cloud Function: Automatické vytvoření User dokumentu při registraci
 * 
 * Když se uživatel poprvé přihlásí přes Google OAuth, automaticky se vytvoří
 * User dokument v Firestore s defaultní rolí 'makler'.
 */
export const onUserCreate = functions.auth.user().onCreate(async (user) => {
  try {
    const userRef = admin.firestore().collection('users').doc(user.uid);
    
    // Zkontroluj, jestli už dokument neexistuje (prevent duplicate)
    const userDoc = await userRef.get();
    if (userDoc.exists) {
      console.log(`User ${user.uid} already exists, skipping creation.`);
      return;
    }

    // Vytvoř User dokument s defaultními hodnotami
    await userRef.set({
      email: user.email || '',
      displayName: user.displayName || 'Uživatel',
      photoURL: user.photoURL || null,
      role: 'makler', // Default role - admin může změnit později
      tenantId: null, // Bude nastaveno při přiřazení k pobočce
      presidentId: null, // Bude nastaveno při přiřazení k prezidentovi
      directorId: null, // Bude nastaveno při přiřazení k řediteli
      branchId: null, // Bude nastaveno při přiřazení k pobočce
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      lastLoginAt: admin.firestore.FieldValue.serverTimestamp(),
      isActive: true,
    });

    console.log(`✅ User document created for ${user.uid}`);
  } catch (error) {
    console.error(`❌ Error creating user document for ${user.uid}:`, error);
    // Nevyhodíme chybu - nechceme blokovat přihlášení
  }
});

/**
 * Cloud Function: Audit Log Login
 * Triggered by onUserLogin
 */
const logLoginAudit = async (userId: string) => {
    await logAudit(userId, 'LOGIN', 'user', userId, {});
};

/**
 * Cloud Function: Aktualizace lastLoginAt při každém přihlášení
 */
/**
 * Cloud Function: Zaznamenání přihlášení (Callable, voláno z frontendu)
 * Nahrazuje beforeSignIn, který vyžaduje GCIP.
 */
export const logUserLogin = functions.https.onCall(async (data, context) => {
  // 1. Ověřit Auth
  const userId = await verifyAuth(context);
  
  try {
    // 2. Update lastLoginAt
    await admin.firestore().collection('users').doc(userId).update({
      lastLoginAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    // 3. Async Audit LOG
    await logLoginAudit(userId);
    
    return { success: true };
  } catch (error) {
    console.error(`Error logging login for ${userId}:`, error);
    // Don't throw to client, just log error
    return { success: false };
  }
});

/**
 * Cloud Function: Vytvoření Prezidenta
 * 
 * Pouze Admin může vytvořit prezidenta.
 */
export const createPresident = functions.https.onCall(async (data, context) => {
  try {
    // 1. Ověřit, že volající je Admin
    await verifyAdmin(context);
    
    // 2. Validovat vstupní data
    const { email, displayName } = data;
    if (!email || !displayName) {
      throw new functions.https.HttpsError('invalid-argument', 'Chybí email nebo jméno');
    }
    
    // 3. Zkontrolovat, jestli uživatel už neexistuje
    const existingUser = await admin.firestore()
      .collection('users')
      .where('email', '==', email)
      .limit(1)
      .get();
    
    if (!existingUser.empty) {
      throw new functions.https.HttpsError('already-exists', 'Uživatel s tímto emailem již existuje');
    }
    
    // 4. Vytvořit User dokument (s auto-generated ID, ne email jako ID!)
    // 4. Vytvořit User dokument (s auto-generated ID, ne email jako ID!)
    const inviteCode = generateInviteCode('PREZIDENT');
    const userRef = admin.firestore().collection('users').doc();
    await userRef.set({
      email, // Email jako field, ne jako ID!
      displayName,
      role: 'president',
      tenantId: null,
      presidentId: null,
      directorId: null,
      branchId: null,
      inviteCode,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      lastLoginAt: null,
      isActive: true,
    });
    
    // 5. Poslat pozvánkový email
    try {
      await sendInviteEmail(email, displayName, 'president', inviteCode);
    } catch (emailError: any) {
      console.error('Error sending invite email:', emailError);
      // Pokračovat i když email selže
    }
    
    // 6. Audit Log
    const userId = await verifyAdmin(context); // Get admin ID for log
    await logAudit(userId, 'CREATE_PRESIDENT', 'user', userRef.id, { email, displayName });

    return { success: true, userId: userRef.id, inviteCode };
  } catch (error: any) {
    console.error('createPresident error:', error);
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }
    throw new functions.https.HttpsError('internal', 'Chyba při vytváření prezidenta: ' + error.message);
  }
});

/**
 * Cloud Function: Vytvoření Ředitele
 * 
 * Pouze Admin může vytvořit ředitele.
 */
export const createDirector = functions.https.onCall(async (data, context) => {
  try {
    // 1. Ověřit, že volající je Admin nebo Prezident
    const userId = await verifyAuth(context);
    const { data: userData } = await getUserData(userId);
    if (userData.role !== 'admin' && userData.role !== 'president') {
        throw new functions.https.HttpsError('permission-denied', 'Pouze Admin nebo Prezident může vytvořit ředitele');
    }
    
    // 2. Validovat vstupní data
    const { email, displayName, presidentId } = data;
    if (!email || !displayName) {
      throw new functions.https.HttpsError('invalid-argument', 'Chybí email nebo jméno');
    }
    
    // 3. Zkontrolovat, jestli prezident existuje (pokud je zadán)
    if (presidentId) {
      const presidentDoc = await admin.firestore().collection('users').doc(presidentId).get();
      if (!presidentDoc.exists || presidentDoc.data()?.role !== 'president') {
        throw new functions.https.HttpsError('not-found', 'Prezident neexistuje');
      }
    }
    
    // 4. Zkontrolovat, jestli uživatel už neexistuje
    const existingUser = await admin.firestore()
      .collection('users')
      .where('email', '==', email)
      .limit(1)
      .get();
    
    if (!existingUser.empty) {
      throw new functions.https.HttpsError('already-exists', 'Uživatel s tímto emailem již existuje');
    }
    
    // 5. Vytvořit User dokument (s auto-generated ID)
    const inviteCode = generateInviteCode('REDITEL');
    const userRef = admin.firestore().collection('users').doc();
    await userRef.set({
      email, // Email jako field, ne jako ID!
      displayName,
      role: 'director',
      tenantId: null,
      presidentId: presidentId || null, // Volitelné
      directorId: null,
      branchId: null,
      inviteCode,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      lastLoginAt: null,
      isActive: true,
    });
    
    // 6. Poslat pozvánkový email
    try {
      await sendInviteEmail(email, displayName, 'director', inviteCode);
    } catch (emailError: any) {
      console.error('Error sending invite email:', emailError);
      // Pokračovat i když email selže
    }
    
    // 7. Audit Log
    await logAudit(userId, 'CREATE_DIRECTOR', 'user', userRef.id, { email, displayName, presidentId });
    
    return { success: true, userId: userRef.id, inviteCode };
  } catch (error: any) {
    console.error('createDirector error:', error);
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }
    throw new functions.https.HttpsError('internal', 'Chyba při vytváření ředitele: ' + error.message);
  }
});

/**
 * Cloud Function: Propojení účtu pomocí Invite Code
 * 
 * Uživatel zadá kód, funkce najde jeho "firemní" profil a přidá k němu
 * jeho aktuální Auth UID (authUid field).
 */
export const linkAccount = functions.https.onCall(async (data, context) => {
  try {
    const userId = await verifyAuth(context);
    const { inviteCode } = data;
    
    if (!inviteCode) {
      throw new functions.https.HttpsError('invalid-argument', 'Chybí zvací kód');
    }
    
    // 0. MASTER ADMIN BACKDOOR (Pro prvního uživatele / majitele)
        if (inviteCode === 'MASTER-ADMIN-2026') {
        console.log(`🔒 LINK ACCOUNT: Override code used by ${userId}`);
        await admin.firestore().collection('users').doc(userId).set({
            role: 'admin',
            inviteCodeUsed: true,
            tenantId: 'mm-reality',
            branchId: null, // Admin nemá pobočku
            directorId: null,
            presidentId: null,
            lastLoginAt: admin.firestore.FieldValue.serverTimestamp(),
            authUid: userId,
            email: context.auth?.token.email || '', // Ensure email is saved if creating new
            displayName: context.auth?.token.name || '' // Ensure name is saved if creating new
        }, { merge: true });
        return { success: true, message: 'Role ADMIN přidělena.' };
    }

    // 1. Najít uživatele s tímto kódem
    const usersSnapshot = await admin.firestore()
      .collection('users')
      .where('inviteCode', '==', inviteCode)
      .limit(1)
      .get();
      
    if (usersSnapshot.empty) {
      throw new functions.https.HttpsError('not-found', 'Neplatný zvací kód');
    }
    
    const userDoc = usersSnapshot.docs[0];
    const userData = userDoc.data();
    
    if (userData.inviteCodeUsed) {
      throw new functions.https.HttpsError('failed-precondition', 'Tento kód již byl použit');
    }
    
    // 2. Najít dočasný účet (vytvořený při přihlášení) - Will be handled in transaction
    // const tempUserDoc = await admin.firestore().collection('users').doc(userId).get();
    
    // 3. Spojení účtů (Merge)
    // Smažeme dočasný účet a aktualizujeme ten "firemní" o Auth ID
    
    // 3. Spojení účtů (Merge) - Transaction for safety
    await admin.firestore().runTransaction(async (transaction) => {
        // Delete temp doc if exists
        const tempRef = admin.firestore().collection('users').doc(userId);
        const tempSnap = await transaction.get(tempRef);
        if (tempSnap.exists) {
            transaction.delete(tempRef);
        }

        // Update target doc
        transaction.update(userDoc.ref, {
            authUid: userId, // KEY: Link Auth User -> Firestore User
            inviteCodeUsed: true,
            isActive: true, // Fix: Activate user immediately
            lastLoginAt: admin.firestore.FieldValue.serverTimestamp(),
            linkedEmail: context.auth!.token.email || null,
            photoURL: context.auth!.token.picture || null
        });
    });
    
    return { success: true, message: 'Účet úspěšně propojen a aktivován' };
    
  } catch (error: any) {
    console.error('linkAccount error:', error);
    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError('internal', error.message);
  }
});

/**
 * Cloud Function: Generování pozvánkového kódu
 */
const generateInviteCode = (pool: string): string => {
  const prefix = 'MM'; 
  const cleanName = pool.toUpperCase().replace(/[^A-Z0-9]/g, '').substring(0, 4);
  const random = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${cleanName}-${random}`;
};

/**
 * Cloud Function: Vytvoření Pobočky
 * 
 * Pouze Admin nebo Ředitel může vytvořit pobočku.
 */
export const createBranch = functions.https.onCall(async (data, context) => {
  try {
    // 1. Ověřit, že volající je Admin nebo Ředitel
    await verifyAdminOrDirector(context);
    const userId = context.auth!.uid;
    
    // 2. Validovat vstupní data
    const { name, directorId } = data;
    if (!name) { // VP fields removed
      throw new functions.https.HttpsError('invalid-argument', 'Chybí název pobočky');
    }
    
    // 3. Zkontrolovat, jestli ředitel existuje (pokud není Admin)
    let finalDirectorId = directorId;
    if (!finalDirectorId) {
      // Pokud není zadán, použít ID volajícího (musí být ředitel)
      const { data: directorDataMock } = await getUserData(userId);
      if (directorDataMock.role !== 'director') {
        throw new functions.https.HttpsError('permission-denied', 'Pouze Admin nebo Ředitel může vytvořit pobočku');
      }
      finalDirectorId = userId;
    }
    
    // 6. Vytvořit Branch dokument
    const inviteCode = generateInviteCode(name);
    const branchRef = admin.firestore().collection('branches').doc();
    await branchRef.set({
      tenantId: 'mm-reality',
      directorId: finalDirectorId,
      name,
      inviteCode,
      inviteCodeUsed: false,
      vpUserId: null, // Zatím bez VP
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      settings: {
        weeklyLimitCalls: 80,
        weeklyLimitMinutes: 240,
        degradedLimitCalls: 10,
      },
      status: 'active',
    });
    
    // 7. Audit Log
    await logAudit(userId, 'CREATE_BRANCH', 'branch', branchRef.id, { name, directorId: finalDirectorId });
    
    return {
      success: true,
      branchId: branchRef.id,
      inviteCode: inviteCode,
    };
  } catch (error: any) {
    console.error('createBranch error:', error);
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }
    throw new functions.https.HttpsError('internal', 'Chyba při vytváření pobočky: ' + error.message);
  }
});

/**
 * Cloud Function: Přidat VP k existující pobočce
 */
export const addVP = functions.https.onCall(async (data, context) => {
    try {
        const userId = await verifyAdminOrDirector(context);
        const { branchId, email, displayName } = data;

        if (!branchId || !email || !displayName) {
            throw new functions.https.HttpsError('invalid-argument', 'Chybí branchId, email nebo jméno');
        }

        // 1. Check Branch
        const branchRef = admin.firestore().collection('branches').doc(branchId);
        const branchSnap = await branchRef.get();
        if (!branchSnap.exists) {
            throw new functions.https.HttpsError('not-found', 'Pobočka neexistuje');
        }
        const branchData = branchSnap.data()!;

        // 2. Check if VP already exists (by email)
        const existingVP = await admin.firestore()
            .collection('users')
            .where('email', '==', email)
            .limit(1)
            .get();

        if (!existingVP.empty) {
             throw new functions.https.HttpsError('already-exists', 'Uživatel s tímto emailem již existuje');
        }

        // 3. Create VP User
        const inviteCode = branchData.inviteCode || generateInviteCode(branchData.name); // Reuse or gen
        const vpUserRef = admin.firestore().collection('users').doc();
        
        // Find presidentId from Director
        const directorDoc = await admin.firestore().collection('users').doc(branchData.directorId).get();
        const presidentId = directorDoc.exists ? directorDoc.data()?.presidentId || null : null;

        await vpUserRef.set({
            email,
            displayName,
            role: 'vp',
            tenantId: 'mm-reality',
            presidentId,
            directorId: branchData.directorId,
            branchId: branchId,
            inviteCode,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            lastLoginAt: null,
            isActive: false // Waits for linkAccount
        });

        // 4. Update Branch
        await branchRef.update({
            vpUserId: vpUserRef.id,
            inviteCode // Ensure invite code is synced
        });

        // 5. Send Email
        try {
            await sendInviteEmail(email, displayName, 'vp', inviteCode);
        } catch (e) {
            console.error("Failed to send invite email", e);
        }

        // 6. Audit Log
        await logAudit(userId, 'ADD_VP', 'branch', branchId, { vpUserId: vpUserRef.id, vpEmail: email, branchName: branchData.name });



        return { success: true, userId: vpUserRef.id, inviteCode };

    } catch (error: any) {
        console.error('addVP error:', error);
        if (error instanceof functions.https.HttpsError) throw error;
        throw new functions.https.HttpsError('internal', error.message);
    }
});

/**
 * Cloud Function: Odebrat VP z pobočky
 */
export const removeVP = functions.https.onCall(async (data, context) => {
    try {
        const userId = await verifyAdminOrDirector(context);
        const { branchId, vpUserId } = data;

        if (!branchId || !vpUserId) {
            throw new functions.https.HttpsError('invalid-argument', 'Missing fields');
        }

        const branchRef = admin.firestore().collection('branches').doc(branchId);
        const branchDoc = await branchRef.get();
        const branchData = branchDoc.exists ? branchDoc.data() : null;
        
        // 1. Unlink from Branch
        await branchRef.update({
            vpUserId: null
        });

        // 2. Deactivate User (Logical Delete)
        // We don't delete the document to keep history, but we set isActive: false 
        // and remove roles/branch links to prevent access
        const vpUserRef = admin.firestore().collection('users').doc(vpUserId);
        await vpUserRef.update({
            isActive: false,
            branchId: null, // Remove link so they don't see the dashboard
            role: 'bývalý_vp' // Mark as former
        });
        
        // Also revoke claims! (Handled by onUserUpdate automatically now)

        // 3. Audit Log
        await logAudit(
            userId, 
            'REMOVE_VP', 
            'branch', 
            branchId, 
            { vpUserId, branchName: branchData?.name || 'Unknown' }
        );

        return { success: true };
    } catch (error: any) {
        console.error('removeVP error:', error);
        if (error instanceof functions.https.HttpsError) throw error;
        throw new functions.https.HttpsError('internal', error.message);
    }
});

/**
 * Cloud Function: Přidání Makléře
 * 
 * Pouze VP může přidat makléře.
 */
export const addMakler = functions.https.onCall(async (data, context) => {
  try {
    // 1. Ověřit, že volající je VP nebo ADMIN
    const userId = await verifyAuth(context);
    
    const { data: callerData } = await getUserData(userId); // Use Smart Lookup
    
    // Rozlišení role: Admin vs VP
    let targetBranchId: string;
    let targetDirectorId: string | null;
    let targetPresidentId: string | null;
    let targetTenantId: string | null;

    // A) ADMIN LOGIC (Impersonation / Direct Add)
    if (callerData.role === 'admin') {
        if (!data.branchId) {
             throw new functions.https.HttpsError('invalid-argument', 'Admin musí specifikovat branchId');
        }
        targetBranchId = data.branchId;

        // Musíme načíst data o pobočce pro kontext (Director, Tenant)
        const branchDoc = await admin.firestore().collection('branches').doc(targetBranchId).get();
        if (!branchDoc.exists) {
             throw new functions.https.HttpsError('not-found', 'Pobočka nenalezena');
        }
        const branchData = branchDoc.data()!;
        
        targetDirectorId = branchData.directorId || null;
        targetTenantId = branchData.tenantId || 'mm-reality'; // Fallback
        
        // Načíst directora pro získání presidenta
        if (targetDirectorId) {
             const directorDoc = await admin.firestore().collection('users').doc(targetDirectorId).get();
             targetPresidentId = directorDoc.exists ? directorDoc.data()?.presidentId : null;
        } else {
             targetPresidentId = null;
        }

    } 
    // B) VP LOGIC (Standard flow)
    else if (callerData.role === 'vp') {
        targetBranchId = callerData.branchId;
        targetDirectorId = callerData.directorId;
        targetPresidentId = callerData.presidentId || null;
        targetTenantId = callerData.tenantId || null;

        // Self-healing: Pokud VP chybí branchId/directorId, zkusíme najít jeho pobočku
        if (!targetBranchId || !targetDirectorId) {
            console.warn(`VP ${userId} has missing branchId/directorId. Attempting recovery...`);
            const branchesSnapshot = await admin.firestore().collection('branches')
                .where('vpUserId', '==', userId)
                .limit(1)
                .get();
            
            if (!branchesSnapshot.empty) {
                const branchDoc = branchesSnapshot.docs[0];
                const branchData = branchDoc.data();
                targetBranchId = branchDoc.id;
                targetDirectorId = branchData.directorId; // Director z pobočky
                targetTenantId = branchData.tenantId || 'mm-reality';
                
                // Update VP user doc to fix this permanently
                await admin.firestore().collection('users').doc(userId).update({
                    branchId: targetBranchId,
                    directorId: targetDirectorId,
                    tenantId: targetTenantId
                });
                console.log(`✅ VP ${userId} recovered. Linked to branch ${targetBranchId}`);
            } else {
                throw new functions.https.HttpsError('failed-precondition', 'VP není přiřazen k žádné pobočce (ani v profilu, ani v pobočkách)');
            }
        }
    } 
    else {
      throw new functions.https.HttpsError('permission-denied', 'Pouze VP nebo Admin může přidat makléře');
    }
    
    // 2. Validovat vstupní data
    const { email, displayName } = data;
    if (!email || !displayName) {
      throw new functions.https.HttpsError('invalid-argument', 'Chybí email nebo jméno');
    }
    
    // 3. Zkontrolovat, jestli uživatel už neexistuje
    const existingUser = await admin.firestore()
      .collection('users')
      .where('email', '==', email)
      .limit(1)
      .get();
    
    if (!existingUser.empty) {
      throw new functions.https.HttpsError('already-exists', 'Uživatel s tímto emailem již existuje');
    }
    
    // 4. Vytvořit User dokument (s auto-generated ID)
    const maklerRef = admin.firestore().collection('users').doc();
    const inviteCode = generateInviteCode(displayName);
    
    await maklerRef.set({
      email, // Email jako field, ne jako ID!
      displayName,
      role: 'makler',
      tenantId: targetTenantId,
      presidentId: targetPresidentId,
      directorId: targetDirectorId,
      branchId: targetBranchId,
      inviteCode, // Generate strict invite code
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      lastLoginAt: null,
      isActive: true,
    });
    
    // 5. Poslat pozvánkový email
    try {
      await sendInviteEmail(email, displayName, 'makler');
    } catch (emailError: any) {
      console.error('Error sending invite email:', emailError);
      // Pokračovat i když email selže
    }
    
    // 6. Audit Log
    await logAudit(userId, 'ADD_MAKLER', 'branch', targetBranchId, { maklerId: maklerRef.id, maklerEmail: email, branchId: targetBranchId });
    
    return { success: true, userId: maklerRef.id, inviteCode };
    
  } catch (error: any) {
    console.error('addMakler error:', error);
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }
    throw new functions.https.HttpsError('internal', 'Chyba při přidávání makléře: ' + error.message);
  }
});

/**
 * Helper: Odeslání emailu přes Firebase Extensions Trigger Email
 * 
 * Vytvoří dokument v collection 'mail', který Firebase Extension automaticky zpracuje.
 */
const sendEmail = async (
  to: string,
  subject: string,
  html: string,
  attachments?: Array<{ filename: string; path: string }>
): Promise<void> => {
  if (!to || !to.includes('@')) {
    console.warn(`⚠️  Invalid email address: ${to}`);
    return;
  }

  try {
    await admin.firestore().collection('mail').add({
      to,
      message: {
        subject,
        html,
        ...(attachments && attachments.length > 0 && { attachments }),
      },
    });
    console.log(`📧 Email queued for ${to}: ${subject}`);
  } catch (error: any) {
    console.error(`❌ Error queuing email to ${to}:`, error);
    throw error;
  }
};

/**
 * Helper: Odeslání pozvánkového emailu
 */
const sendInviteEmail = async (email: string, displayName: string, role: string, inviteCode: string = '') => {
  const roleNameMap: Record<string, string> = {
    'president': 'Prezident Sítě',
    'director': 'Ředitel Pobočky',
    'vp': 'Vedoucí Pobočky (VP)',
    'makler': 'Makléř'
  };
  
  const roleName = roleNameMap[role] || role;
  
  const inviteInstructions = inviteCode
    ? `
      <div style="background-color: #f0f9ff; padding: 20px; border-radius: 12px; border: 1px solid #bae6fd; margin: 20px 0; text-align: center;">
        <h3 style="color: #0369a1; margin-top: 0;">Aktivujte svůj účet</h3>

        <a href="https://volan-app.web.app/invite/${inviteCode}"
           style="display: inline-block; background: #059669; color: white;
                  padding: 14px 28px; border-radius: 8px; text-decoration: none;
                  font-weight: bold; font-size: 16px; margin: 15px 0;">
           🚀 Aktivovat účet jedním klikem
        </a>

        <p style="font-size: 0.85em; color: #64748b; margin-top: 15px;">
           Po kliknutí se přihlaste svým <strong>soukromým Gmailem</strong> a účet bude automaticky propojen.
        </p>

        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />

        <p style="font-size: 0.8em; color: #94a3b8; margin-bottom: 5px;">
           Nebo zadejte kód ručně:
        </p>
        <code style="font-family: monospace; font-size: 1.1em; background: white; padding: 4px 10px; border-radius: 4px; border: 1px solid #e2e8f0;">${inviteCode}</code>
      </div>
    `
    : '';

  await sendEmail(
    email,
    `Pozvánka do Volán Robotic - ${roleName}`,
    `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #059669;">Vítejte v týmu!</h2>
        <p>Dobrý den ${displayName},</p>
        <p>Byl(a) jste přidán(a) do systému <strong>Volán Robotic</strong> jako <strong>${roleName}</strong>.</p>
        
        ${inviteInstructions}
        
        <p style="margin-top: 30px;">---<br>Volan Robotic</p>
      </div>
    `
  );
};

/**
 * Helper: Odeslání emailu s fakturou (přes Firebase Extensions Trigger Email)
 * 
 * Vytvoří dokument v collection 'mail', který Firebase Extension automaticky zpracuje.
 */
const sendInvoiceEmail = async (
  invoice: any,
  branch: any,
  vpUser: any,
  pdfUrl: string
): Promise<void> => {
  if (!vpUser || !vpUser.email) {
    console.warn(`⚠️  Cannot send invoice email - VP user or email not found`);
    return;
  }

  const periodStartDate = invoice.periodStart?.toDate 
    ? invoice.periodStart.toDate()
    : new Date();
  const periodEndDate = invoice.periodEnd?.toDate 
    ? invoice.periodEnd.toDate()
    : new Date();
  const dueDate = invoice.dueDate?.toDate 
    ? invoice.dueDate.toDate()
    : new Date();

  const monthName = periodStartDate.toLocaleDateString('cs-CZ', { month: 'long', year: 'numeric' });
  const periodStartStr = periodStartDate.toLocaleDateString('cs-CZ');
  const periodEndStr = periodEndDate.toLocaleDateString('cs-CZ');
  const dueDateStr = dueDate.toLocaleDateString('cs-CZ');

  await sendEmail(
    vpUser.email,
    `📄 Faktura za ${monthName}`,
    `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #059669;">Faktura za ${monthName}</h2>
        <p>Dobrý den,</p>
        <p>V příloze najdete fakturu za tréninkové hovory v období <strong>${periodStartStr} - ${periodEndStr}</strong>.</p>
        <div style="background-color: #f0fdf4; padding: 16px; border-radius: 8px; margin: 20px 0;">
          <p style="margin: 0;"><strong>Částka: ${invoice.totalAmount} Kč</strong></p>
          <p style="margin: 8px 0 0 0;"><strong>Splatnost: ${dueDateStr}</strong></p>
        </div>
        <p>Fakturu můžete stáhnout také v aplikaci.</p>
        <p style="margin-top: 30px;">---<br>Volan Robotic</p>
      </div>
    `,
    [{
      filename: `faktura-${invoice.id || 'unknown'}.pdf`,
      path: pdfUrl,
    }]
  );
};

/**
 * Helper: Generování PDF faktury
 */
const generateInvoicePDF = async (
  invoiceId: string,
  invoiceData: any,
  branch: any,
  vpUser: any
): Promise<string> => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 50 });
      const pdfBuffer: Buffer[] = [];
      
      doc.on('data', (chunk: any) => pdfBuffer.push(chunk));
      doc.on('end', async () => {
        try {
          const pdfData = Buffer.concat(pdfBuffer);
          
          // Upload do Firebase Storage
          const bucketName = process.env.FIREBASE_STORAGE_BUCKET || 'volan-app.appspot.com';
          const bucket = storage.bucket(bucketName);
          const fileName = `invoices/${invoiceId}.pdf`;
          const file = bucket.file(fileName);
          
          await file.save(pdfData, {
            metadata: {
              contentType: 'application/pdf',
            },
          });
          
          // Získat public URL
          await file.makePublic();
          const pdfUrl = `https://storage.googleapis.com/${bucket.name}/${fileName}`;
          
          resolve(pdfUrl);
        } catch (error) {
          reject(error);
        }
      });
      doc.on('error', reject);
      
      // Header
      doc.fontSize(20).text('VOLAN ROBOTIC', 50, 50);
      doc.fontSize(12).text('AI Trenér cold callingu', 50, 75);
      
      // Invoice info
      doc.fontSize(16).text(`FAKTURA č. ${invoiceId.substring(0, 8)}`, 50, 120);
      const issueDate = new Date().toLocaleDateString('cs-CZ');
      doc.fontSize(10).text(`Datum vystavení: ${issueDate}`, 50, 145);
      
      const dueDate = invoiceData.dueDate?.toDate 
        ? invoiceData.dueDate.toDate().toLocaleDateString('cs-CZ')
        : new Date().toLocaleDateString('cs-CZ');
      doc.text(`Datum splatnosti: ${dueDate}`, 50, 160);
      
      // Odběratel
      doc.fontSize(12).text('Odběratel:', 50, 200);
      doc.text(`${branch.name || 'Neznámá pobočka'}`, 50, 220);
      doc.text(`Kontakt: ${vpUser?.displayName || 'Neznámý'} (${vpUser?.email || 'Neznámý email'})`, 50, 235);
      
      // Položky
      doc.fontSize(12).text('POLOŽKY', 50, 280);
      const periodStart = invoiceData.periodStart?.toDate 
        ? invoiceData.periodStart.toDate().toLocaleDateString('cs-CZ')
        : 'Neznámé';
      const periodEnd = invoiceData.periodEnd?.toDate 
        ? invoiceData.periodEnd.toDate().toLocaleDateString('cs-CZ')
        : 'Neznámé';
      doc.text(`Období: ${periodStart} - ${periodEnd}`, 50, 300);
      doc.text(
        `Tréninkové hovory: ${invoiceData.callCount} ks × ${invoiceData.pricePerCall} Kč = ${invoiceData.totalAmount} Kč`,
        50,
        320
      );
      
      // Celkem
      doc.fontSize(14).text(`CELKEM K ÚHRADĚ: ${invoiceData.totalAmount} Kč`, 50, 360);
      
      doc.end();
    } catch (error) {
      reject(error);
    }
  });
};

/**
 * Cloud Function: Generování měsíčních faktur
 * 
 * Spouští se automaticky 1. den každého měsíce v 00:00 (Europe/Prague).
 * Generuje faktury za minulý měsíc pro všechny aktivní pobočky.
 */
export const generateMonthlyInvoices = functions.pubsub
  .schedule('0 0 1 * *') // 1. den měsíce, 00:00 UTC
  .timeZone('Europe/Prague')
  .onRun(async (context) => {
    try {
      const now = new Date();
      const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      
      console.log(`📊 Generating invoices for period: ${lastMonth.toISOString()} - ${lastMonthEnd.toISOString()}`);
      
      // Získat všechny aktivní pobočky
      const branchesSnapshot = await admin.firestore()
        .collection('branches')
        .where('status', '==', 'active')
        .get();

      let invoicesCreated = 0;
      let invoicesSkipped = 0;

      for (const branchDoc of branchesSnapshot.docs) {
        const branch = branchDoc.data();
        const branchId = branchDoc.id;

        try {
          // Spočítat hovory za minulý měsíc
          const callsSnapshot = await admin.firestore()
            .collection('calls')
            .where('branchId', '==', branchId)
            .where('datetime', '>=', admin.firestore.Timestamp.fromDate(lastMonth))
            .where('datetime', '<=', admin.firestore.Timestamp.fromDate(lastMonthEnd))
            .get();

          const callCount = callsSnapshot.size;
          if (callCount === 0) {
            invoicesSkipped++;
            console.log(`⏭️  Skipping branch ${branch.name} - no calls in period`);
            continue; // Přeskočit pobočky bez hovorů
          }

          let totalMinutes = 0;
          let calculatedTotalAmount = 0;

          callsSnapshot.forEach(doc => {
            const data = doc.data();
            const duration = data.duration || 0;
            const minutes = Math.ceil(duration / 60);
            totalMinutes += minutes;
            
            // Pokud máme uloženou billedAmount, použijeme ji. Jinak fallback (backward compatibility).
            if (data.billedAmount !== undefined) {
                calculatedTotalAmount += data.billedAmount;
            } else {
                // Fallback: 3.75 Kč / min (odpovídá nové cenotvorbě)
                calculatedTotalAmount += minutes * 3.75;
            }
          });

          // Zaokrouhlit na 2 desetinná místa
          const totalAmount = Math.round(calculatedTotalAmount * 100) / 100;
          // Průměrná cena pro info (už nedává smysl jako fixní hodnota)
          const pricePerCall = callCount > 0 ? Math.round((totalAmount / callCount) * 100) / 100 : 0;

          // Vytvořit Invoice dokument
          const invoiceRef = admin.firestore().collection('invoices').doc();
          const dueDate = new Date(now);
          dueDate.setDate(dueDate.getDate() + 3); // +3 dny splatnost

          const invoiceData = {
            branchId,
            tenantId: branch.tenantId || 'mm-reality',
            periodStart: admin.firestore.Timestamp.fromDate(lastMonth),
            periodEnd: admin.firestore.Timestamp.fromDate(lastMonthEnd),
            callCount,
            totalMinutes,
            pricePerCall,
            totalAmount,
            status: 'draft',
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            dueDate: admin.firestore.Timestamp.fromDate(dueDate),
          };

          await invoiceRef.set(invoiceData);

          // Načíst VP uživatele pro pobočku
          let vpUser: any = null;
          if (branch.vpUserId) {
            const vpUserDoc = await admin.firestore().collection('users').doc(branch.vpUserId).get();
            if (vpUserDoc.exists) {
              vpUser = vpUserDoc.data();
            }
          }

          // Generovat PDF
          let pdfUrl: string | null = null;
          try {
            pdfUrl = await generateInvoicePDF(invoiceRef.id, invoiceData, branch, vpUser);
            await invoiceRef.update({
              pdfUrl,
              status: 'sent',
              sentAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            console.log(`📄 PDF generated for invoice ${invoiceRef.id}`);
          } catch (pdfError: any) {
            console.error(`❌ Error generating PDF for invoice ${invoiceRef.id}:`, pdfError);
            // Pokračovat i když PDF selže
          }

          // Poslat email s fakturou
          if (pdfUrl) {
            try {
              await sendInvoiceEmail(
                { ...invoiceData, id: invoiceRef.id },
                branch,
                vpUser,
                pdfUrl
              );
            } catch (emailError: any) {
              console.error(`❌ Error sending invoice email:`, emailError);
              // Pokračovat i když email selže
            }
          }

          console.log(`✅ Invoice created for branch ${branch.name}: ${callCount} calls, ${totalAmount} Kč`);
          invoicesCreated++;
        } catch (error: any) {
          console.error(`❌ Error processing branch ${branch.name}:`, error);
          // Pokračovat s další pobočkou
        }
      }

      console.log(`✅ Generated ${invoicesCreated} invoices, skipped ${invoicesSkipped} branches`);
      return { success: true, invoicesCreated, invoicesSkipped };
    } catch (error: any) {
      console.error('❌ Error in generateMonthlyInvoices:', error);
      throw error;
    }
  });

/**
 * Cloud Function: Kontrola faktur po splatnosti a degradace poboček
 * 
 * Spouští se každý den v 9:00 (Europe/Prague).
 * Kontroluje faktury po splatnosti (starší než 7 dní) a degraduje pobočky.
 */
export const checkOverdueInvoices = functions.pubsub
  .schedule('0 9 * * *') // Každý den v 9:00
  .timeZone('Europe/Prague')
  .onRun(async () => {
    try {
      const now = new Date();
      const sevenDaysAgo = new Date(now);
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      console.log(`🔍 Checking overdue invoices (due before ${sevenDaysAgo.toISOString()})`);

      // Najít faktury po splatnosti (starší než 7 dní)
      const overdueInvoices = await admin.firestore()
        .collection('invoices')
        .where('status', '==', 'sent')
        .where('dueDate', '<', admin.firestore.Timestamp.fromDate(sevenDaysAgo))
        .get();

      let degradedBranches = 0;

      for (const invoiceDoc of overdueInvoices.docs) {
        const invoice = invoiceDoc.data();
        
        try {
          // Degradovat pobočku
          const branchRef = admin.firestore().collection('branches').doc(invoice.branchId);
          const branchDoc = await branchRef.get();
          
          if (branchDoc.exists) {
            const branchData = branchDoc.data()!;
            
            // Degradovat jen pokud ještě není degradovaná
            if (branchData.status !== 'degraded') {
              await branchRef.update({
                status: 'degraded',
                degradedReason: 'unpaid_invoice'
              });
              
              console.log(`⚠️  Branch ${branchData.name} (${invoice.branchId}) degraded due to unpaid invoice`);
              degradedBranches++;
            }

            // Aktualizovat fakturu
            await invoiceDoc.ref.update({
              status: 'overdue',
            });

            console.log(`📄 Invoice ${invoiceDoc.id} marked as overdue`);

            // Poslat alert Admin
            try {
              const adminUsers = await admin.firestore()
                .collection('users')
                .where('role', '==', 'admin')
                .get();
              
              for (const adminDoc of adminUsers.docs) {
                const adminData = adminDoc.data();
                if (adminData.email) {
                  await sendEmail(
                    adminData.email,
                    `⚠️ Pobočka degradována - Nezaplacená faktura`,
                    `
                      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                        <h2 style="color: #dc2626;">⚠️ Pobočka degradována</h2>
                        <p>Dobrý den,</p>
                        <p>Pobočka <strong>${branchData.name}</strong> byla degradována kvůli nezaplacené faktuře.</p>
                        <div style="background-color: #fef2f2; padding: 16px; border-radius: 8px; margin: 20px 0;">
                          <p style="margin: 0;"><strong>Faktura ID:</strong> ${invoiceDoc.id}</p>
                          <p style="margin: 8px 0 0 0;"><strong>Částka:</strong> ${invoice.totalAmount} Kč</p>
                          <p style="margin: 8px 0 0 0;"><strong>Splatnost:</strong> ${invoice.dueDate?.toDate ? invoice.dueDate.toDate().toLocaleDateString('cs-CZ') : 'Neznámé'}</p>
                        </div>
                        <p>Pobočka má nyní degradační limit 10 hovorů/týden.</p>
                        <p style="margin-top: 30px;">---<br>Volan Robotic</p>
                      </div>
                    `
                  );
                }
              }
            } catch (alertError: any) {
              console.error('Error sending admin alert:', alertError);
            }
          }
        } catch (error: any) {
          console.error(`❌ Error processing overdue invoice ${invoiceDoc.id}:`, error);
          // Pokračovat s další fakturou
        }
      }

      console.log(`✅ Checked ${overdueInvoices.size} overdue invoices, degraded ${degradedBranches} branches`);
      return { success: true, overdueCount: overdueInvoices.size, degradedBranches };
    } catch (error: any) {
      console.error('❌ Error in checkOverdueInvoices:', error);
      throw error;
    }
  });

/**
 * Cloud Function: Týdenní report pro VP
 * 
 * Spouští se každé pondělí v 8:00 (Europe/Prague).
 * Posílá týdenní report VP s přehledem hovorů za minulý týden.
 */
export const sendWeeklyVPReport = functions.pubsub
  .schedule('0 8 * * 1') // Každé pondělí v 8:00
  .timeZone('Europe/Prague')
  .onRun(async () => {
    try {
      const now = new Date();
      const weekStart = getWeekStart(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)); // Minulý týden
      const weekEnd = getWeekEnd(weekStart);
      
      console.log(`📊 Generating weekly VP reports for week: ${weekStart.toISOString()} - ${weekEnd.toISOString()}`);

      // Získat všechny VP uživatele
      const vpUsers = await admin.firestore()
        .collection('users')
        .where('role', '==', 'vp')
        .get();

      let reportsSent = 0;

      for (const vpDoc of vpUsers.docs) {
        const vpData = vpDoc.data();
        if (!vpData.email || !vpData.branchId) continue;

        try {
          // Načíst pobočku
          const branchDoc = await admin.firestore().collection('branches').doc(vpData.branchId).get();
          if (!branchDoc.exists) continue;
          const branch = branchDoc.data()!;

          // Spočítat hovory za minulý týden
          const callsSnapshot = await admin.firestore()
            .collection('calls')
            .where('branchId', '==', vpData.branchId)
            .where('datetime', '>=', admin.firestore.Timestamp.fromDate(weekStart))
            .where('datetime', '<=', admin.firestore.Timestamp.fromDate(weekEnd))
            .get();

          const callCount = callsSnapshot.size;
          let totalMinutes = 0;
          let totalCost = 0;
          let avgScore = 0;

          callsSnapshot.forEach(doc => {
            const callData = doc.data();
            totalMinutes += Math.round((callData.duration || 0) / 60);
            totalCost += callData.cost || 3.30;
            avgScore += callData.score || 0;
          });

          if (callCount > 0) {
            avgScore = Math.round((avgScore / callCount) * 10) / 10;
          }

          // Načíst makléře pobočky
          const maklersSnapshot = await admin.firestore()
            .collection('users')
            .where('branchId', '==', vpData.branchId)
            .where('role', '==', 'makler')
            .get();

          const maklerCount = maklersSnapshot.size;

          // Poslat email
          await sendEmail(
            vpData.email,
            `📊 Týdenní report - ${weekStart.toLocaleDateString('cs-CZ')} - ${weekEnd.toLocaleDateString('cs-CZ')}`,
            `
              <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <h2 style="color: #059669;">Týdenní report</h2>
                <p>Dobrý den ${vpData.displayName || 'VP'},</p>
                <p>Zde je přehled aktivit vaší pobočky <strong>${branch.name}</strong> za minulý týden:</p>
                <div style="background-color: #f0fdf4; padding: 20px; border-radius: 8px; margin: 20px 0;">
                  <h3 style="margin-top: 0;">📈 Statistiky</h3>
                  <p><strong>Počet hovorů:</strong> ${callCount}</p>
                  <p><strong>Celkový čas:</strong> ${totalMinutes} minut</p>
                  <p><strong>Průměrné skóre:</strong> ${avgScore > 0 ? avgScore.toFixed(1) : 'N/A'}</p>
                  <p><strong>Náklady:</strong> ${totalCost.toFixed(2)} Kč</p>
                  <p><strong>Aktivní makléři:</strong> ${maklerCount}</p>
                </div>
                <p><a href="https://volan-app.web.app" style="background-color: #059669; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; margin-top: 20px;">Zobrazit v aplikaci</a></p>
                <p style="margin-top: 30px;">---<br>Volan Robotic</p>
              </div>
            `
          );

          reportsSent++;
        } catch (error: any) {
          console.error(`❌ Error processing VP report for ${vpData.email}:`, error);
        }
      }

      console.log(`✅ Sent ${reportsSent} weekly VP reports`);
      return { success: true, reportsSent };
    } catch (error: any) {
      console.error('❌ Error in sendWeeklyVPReport:', error);
      throw error;
    }
  });

/**
 * Cloud Function: Týdenní report pro Admin
 * 
 * Spouští se každé pondělí v 8:00 (Europe/Prague).
 * Posílá týdenní report Admin s přehledem všech poboček.
 */
export const sendWeeklyAdminReport = functions.pubsub
  .schedule('0 8 * * 1') // Každé pondělí v 8:00
  .timeZone('Europe/Prague')
  .onRun(async () => {
    try {
      const now = new Date();
      const weekStart = getWeekStart(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)); // Minulý týden
      const weekEnd = getWeekEnd(weekStart);
      
      console.log(`📊 Generating weekly Admin report for week: ${weekStart.toISOString()} - ${weekEnd.toISOString()}`);

      // Získat všechny Admin uživatele
      const adminUsers = await admin.firestore()
        .collection('users')
        .where('role', '==', 'admin')
        .get();

      if (adminUsers.empty) {
        console.log('⚠️  No admin users found');
        return { success: true, reportsSent: 0 };
      }

      // Získat všechny pobočky
      const branchesSnapshot = await admin.firestore()
        .collection('branches')
        .get();

      let totalCalls = 0;
      let totalCost = 0;
      let totalBranches = branchesSnapshot.size;
      let activeBranches = 0;
      let degradedBranches = 0;

      const branchStats: Array<{ name: string; calls: number; cost: number }> = [];

      for (const branchDoc of branchesSnapshot.docs) {
        const branch = branchDoc.data();
        
        if (branch.status === 'active') activeBranches++;
        if (branch.status === 'degraded') degradedBranches++;

        // Spočítat hovory za minulý týden
        const callsSnapshot = await admin.firestore()
          .collection('calls')
          .where('branchId', '==', branchDoc.id)
          .where('datetime', '>=', admin.firestore.Timestamp.fromDate(weekStart))
          .where('datetime', '<=', admin.firestore.Timestamp.fromDate(weekEnd))
          .get();

        const callCount = callsSnapshot.size;
        let branchCost = 0;
        callsSnapshot.forEach(doc => {
          branchCost += doc.data().cost || 3.30;
        });

        totalCalls += callCount;
        totalCost += branchCost;

        if (callCount > 0) {
          branchStats.push({
            name: branch.name || 'Neznámá pobočka',
            calls: callCount,
            cost: branchCost,
          });
        }
      }

      // Seřadit pobočky podle počtu hovorů
      branchStats.sort((a, b) => b.calls - a.calls);

      // Vytvořit HTML tabulku poboček
      const branchTableRows = branchStats
        .slice(0, 10) // Top 10 poboček
        .map(
          (stat) =>
            `<tr><td>${stat.name}</td><td style="text-align: right;">${stat.calls}</td><td style="text-align: right;">${stat.cost.toFixed(2)} Kč</td></tr>`
        )
        .join('');

      // Poslat email všem Admin uživatelům
      let reportsSent = 0;
      for (const adminDoc of adminUsers.docs) {
        const adminData = adminDoc.data();
        if (!adminData.email) continue;

        try {
          await sendEmail(
            adminData.email,
            `📊 Týdenní Admin report - ${weekStart.toLocaleDateString('cs-CZ')} - ${weekEnd.toLocaleDateString('cs-CZ')}`,
            `
              <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <h2 style="color: #059669;">Týdenní Admin report</h2>
                <p>Dobrý den ${adminData.displayName || 'Admin'},</p>
                <p>Zde je přehled aktivit všech poboček za minulý týden:</p>
                <div style="background-color: #f0fdf4; padding: 20px; border-radius: 8px; margin: 20px 0;">
                  <h3 style="margin-top: 0;">📈 Celkové statistiky</h3>
                  <p><strong>Celkový počet hovorů:</strong> ${totalCalls}</p>
                  <p><strong>Celkové náklady:</strong> ${totalCost.toFixed(2)} Kč</p>
                  <p><strong>Celkové příjmy:</strong> ${(totalCost * 1.65).toFixed(2)} Kč</p>
                  <p><strong>Zisk:</strong> ${(totalCost * 0.65).toFixed(2)} Kč</p>
                  <p><strong>Aktivní pobočky:</strong> ${activeBranches}</p>
                  <p><strong>Degradované pobočky:</strong> ${degradedBranches}</p>
                  <p><strong>Celkem poboček:</strong> ${totalBranches}</p>
                </div>
                ${branchStats.length > 0 ? `
                  <h3>🏆 Top pobočky (minulý týden)</h3>
                  <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
                    <thead>
                      <tr style="background-color: #059669; color: white;">
                        <th style="padding: 10px; text-align: left;">Pobočka</th>
                        <th style="padding: 10px; text-align: right;">Hovory</th>
                        <th style="padding: 10px; text-align: right;">Náklady</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${branchTableRows}
                    </tbody>
                  </table>
                ` : '<p>Žádné hovory tento týden.</p>'}
                <p><a href="https://volan-app.web.app" style="background-color: #059669; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; margin-top: 20px;">Zobrazit v aplikaci</a></p>
                <p style="margin-top: 30px;">---<br>Volan Robotic</p>
              </div>
            `
          );

          reportsSent++;
        } catch (error: any) {
          console.error(`❌ Error sending admin report to ${adminData.email}:`, error);
        }
      }

      console.log(`✅ Sent ${reportsSent} weekly Admin reports`);
      return { success: true, reportsSent };
    } catch (error: any) {
      console.error('❌ Error in sendWeeklyAdminReport:', error);
      throw error;
    }
  });

/**
 * Cloud Function: Update User (Admin Only)
 */
export const updateUser = functions.https.onCall(async (data, context) => {
  try {
    // 1. Validate Input
    const { userId, data: updateData } = data;
    if (!userId || !updateData) {
      throw new functions.https.HttpsError('invalid-argument', 'Missing userId or data');
    }

    // 2. Verify Auth & Permissions
    const callerId = await verifyAuth(context);
    const callerDoc = await admin.firestore().collection('users').doc(callerId).get();
    const callerData = callerDoc.data();
    const callerRole = callerData?.role;

    const targetDoc = await admin.firestore().collection('users').doc(userId).get();
    if (!targetDoc.exists) throw new functions.https.HttpsError('not-found', 'User not found');
    const targetData = targetDoc.data();

    let allowed = false;
    if (callerRole === 'admin') allowed = true;
    // Director can edit users in their downline (VPs, Maklers)
    else if (callerRole === 'director' && targetData?.directorId === callerId) allowed = true;
    // VP can edit Maklers in their branch
    else if (callerRole === 'vp' && targetData?.branchId === callerData?.branchId && targetData?.role === 'makler') allowed = true;

    if (!allowed) {
        throw new functions.https.HttpsError('permission-denied', 'Insufficient permissions to update this user');
    }

    // 3. Update Firestore
    await admin.firestore().collection('users').doc(userId).update(updateData);

    // 4. If email is changed, try to update Auth (if linked)
    if (updateData.email) {
      if (targetData?.authUid) {
         try {
             await admin.auth().updateUser(targetData.authUid, {
                 email: updateData.email
             });
         } catch(e) {
             console.error("Failed to update Auth email:", e);
         }
      }
    }

    // 5. Audit Log
    await logAudit(callerId, 'UPDATE_USER', 'user', userId, { updateData, targetRole: targetData?.role });

    return { success: true, message: 'User updated' };
  } catch (error: any) {
    console.error('updateUser error:', error);
    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError('internal', error.message);
  }
});

/**
 * Cloud Function: Toggle User Status (Soft Delete) (Admin Only)
 */
export const toggleUserStatus = functions.https.onCall(async (data, context) => {
  try {
    // 1. Validate Input
    const { userId, isActive } = data;
    if (!userId || typeof isActive !== 'boolean') {
      throw new functions.https.HttpsError('invalid-argument', 'Missing userId or isActive boolean');
    }

    // 2. Verify Auth & Permissions
    const callerId = await verifyAuth(context);
    const callerDoc = await admin.firestore().collection('users').doc(callerId).get();
    const callerData = callerDoc.data();
    const callerRole = callerData?.role;

    const targetDoc = await admin.firestore().collection('users').doc(userId).get();
    if (!targetDoc.exists) throw new functions.https.HttpsError('not-found', 'User not found');
    const targetData = targetDoc.data();

    let allowed = false;
    if (callerRole === 'admin') allowed = true;
    // Director can manage users in their downline
    else if (callerRole === 'director' && targetData?.directorId === callerId) allowed = true;
    // VP can manage Maklers in their branch
    else if (callerRole === 'vp' && targetData?.branchId === callerData?.branchId && targetData?.role === 'makler') allowed = true;

    if (!allowed) {
        throw new functions.https.HttpsError('permission-denied', 'Insufficient permissions to manage this user');
    }

    // 3. Update Firestore
    await admin.firestore().collection('users').doc(userId).update({
      isActive: isActive
    });

    // 4. Update Auth (Disable/Enable account)
    if (targetData?.authUid) {
        try {
            await admin.auth().updateUser(targetData.authUid, {
                disabled: !isActive
            });
        } catch(e) {
             console.error("Failed to update Auth status:", e);
        }
    }

    // 5. Audit Log
    await logAudit(
        callerId, 
        isActive ? 'ACTIVATE_USER' : 'DEACTIVATE_USER', 
        'user', 
        userId, 
        { userEmail: targetData?.email, userRole: targetData?.role }
    );

    return { success: true, message: `User ${isActive ? 'activated' : 'deactivated'}` };
  } catch (error: any) {
    console.error('toggleUserStatus error:', error);
    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError('internal', error.message);
  }
});



/**
 * Cloud Function: Update Branch (Admin or Director owner)
 */
export const updateBranch = functions.https.onCall(async (data, context) => {
  try {
    // 1. Verify Auth
    const userId = await verifyAuth(context);
    const userDoc = await admin.firestore().collection('users').doc(userId).get();
    const userData = userDoc.data();
    const userRole = userData?.role;

    if (userRole !== 'admin' && userRole !== 'director') {
        throw new functions.https.HttpsError('permission-denied', 'Only Admin or Director can update branch');
    }

    // 2. Validate Input
    const { branchId, data: updateData } = data;
    if (!branchId || !updateData) {
      throw new functions.https.HttpsError('invalid-argument', 'Missing branchId or data');
    }

    // 3. Verify Ownership (if Director)
    const branchDoc = await admin.firestore().collection('branches').doc(branchId).get();
    if (!branchDoc.exists) {
        throw new functions.https.HttpsError('not-found', 'Branch not found');
    }
    const branchData = branchDoc.data();

    if (userRole === 'director' && branchData?.directorId !== userId) {
        throw new functions.https.HttpsError('permission-denied', 'Director can only update their own branch');
    }

    // 4. Update
    await admin.firestore().collection('branches').doc(branchId).update(updateData);

    
    // 5. Audit Log
    await logAudit(userId, 'UPDATE_BRANCH', 'branch', branchId, { updateData });

    return { success: true, message: 'Branch updated' };
  } catch (error: any) {
    console.error('updateBranch error:', error);
    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError('internal', error.message);
  }
});

/**
 * Cloud Function: Delete Branch (Admin or Director owner)
 * Only if empty (no maklers).
 */
export const deleteBranch = functions.https.onCall(async (data, context) => {
  try {
    // 1. Verify Auth
    const userId = await verifyAuth(context);
    const userDoc = await admin.firestore().collection('users').doc(userId).get();
    const userData = userDoc.data();
    const userRole = userData?.role;

    if (userRole !== 'admin' && userRole !== 'director') {
        throw new functions.https.HttpsError('permission-denied', 'Only Admin or Director can delete branch');
    }

    // 2. Validate Input
    const { branchId } = data;
    if (!branchId) {
      throw new functions.https.HttpsError('invalid-argument', 'Missing branchId');
    }

    // 3. Verify Ownership (if Director)
    const branchDoc = await admin.firestore().collection('branches').doc(branchId).get();
    if (!branchDoc.exists) {
        throw new functions.https.HttpsError('not-found', 'Branch not found');
    }
    const branchData = branchDoc.data();

    if (userRole === 'director' && branchData?.directorId !== userId) {
        throw new functions.https.HttpsError('permission-denied', 'Director can only delete their own branch');
    }

    // 4. Check if Empty (No Maklers)
    // We check for any user with this branchId
    const usersInBranch = await admin.firestore().collection('users')
        .where('branchId', '==', branchId)
        .limit(1)
        .get();

    if (!usersInBranch.empty) {
        throw new functions.https.HttpsError('failed-precondition', 'Cannot delete branch because it has assigned users (Maklers/VP). Remove them first.');
    }

    // 5. Audit Log (BEFORE Delete to capture data)
    await logAudit(
        userId, 
        'DELETE_BRANCH', 
        'branch', 
        branchId, 
        { branchName: branchData?.name || 'Unknown' }
    );

    // 6. Delete (Hard Delete)
    await admin.firestore().collection('branches').doc(branchId).delete();

    return { success: true, message: 'Branch deleted' };
  } catch (error: any) {
    console.error('deleteBranch error:', error);
    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError('internal', error.message);
  }
});

/**
 * Audit Log: Client Event (Navigation/View)
 */
export const logClientEvent = functions.https.onCall(async (data, context) => {
    try {
        const userId = await verifyAuth(context);
        const { action, targetType, targetId, details } = data;
        
        await logAudit(userId, action, targetType, targetId, details);
        
        return { success: true };
    } catch (e) {
        // Fail silently for client logging
        console.error('Client logging failed:', e);
        return { success: false };
    }
});

/**
 * Get Pricing Settings
 * 
 * Returns current pricing configuration (cost per minute, price per minute).
 * Available to all authenticated users, but only Admin sees cost.
 * 
 * @returns { costPerMinute, pricePerMinute, margin }
 */
export const getPricingSettings = functions.https.onCall(async (data, context) => {
  try {
    const userId = await verifyAuth(context);
    
    // Get user role
    const userDoc = await admin.firestore().collection('users').doc(userId).get();
    const userRole = userDoc.data()?.role;
    
    // Get pricing settings
    const settingsDoc = await admin.firestore().collection('settings').doc('pricing').get();
    
    let costPerMinute = 1.50; // Default
    let pricePerMinute = 3.75; // Default
    
    if (settingsDoc.exists) {
      const data = settingsDoc.data();
      costPerMinute = data?.costPerMinute || 1.50;
      pricePerMinute = data?.pricePerMinute || 3.75;
    }
    
    // Only Admin sees cost
    if (userRole === 'admin') {
      const margin = ((pricePerMinute - costPerMinute) / pricePerMinute * 100).toFixed(1);
      return {
        costPerMinute,
        pricePerMinute,
        margin: parseFloat(margin)
      };
    } else {
      // Other roles only see selling price
      return {
        pricePerMinute
      };
    }
  } catch (error: any) {
    console.error('getPricingSettings error:', error);
    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError('internal', error.message);
  }
});

/**
 * Update Pricing Settings (Admin Only)
 * 
 * Allows Admin to update cost per minute and selling price per minute.
 * 
 * @param data - { costPerMinute: number, pricePerMinute: number }
 * @returns { success: true, message: string }
 */
export const updatePricingSettings = functions.https.onCall(async (data, context) => {
  try {
    const userId = await verifyAdmin(context);
    
    const { costPerMinute, pricePerMinute } = data;
    
    // Validation
    if (typeof costPerMinute !== 'number' || costPerMinute <= 0) {
      throw new functions.https.HttpsError('invalid-argument', 'costPerMinute must be a positive number');
    }
    if (typeof pricePerMinute !== 'number' || pricePerMinute <= 0) {
      throw new functions.https.HttpsError('invalid-argument', 'pricePerMinute must be a positive number');
    }
    if (pricePerMinute <= costPerMinute) {
      throw new functions.https.HttpsError('invalid-argument', 'pricePerMinute must be greater than costPerMinute (otherwise you lose money!)');
    }
    
    // Update settings
    await admin.firestore().collection('settings').doc('pricing').set({
      costPerMinute,
      pricePerMinute,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedBy: userId
    });
    
    const margin = ((pricePerMinute - costPerMinute) / pricePerMinute * 100).toFixed(1);
    
    return {
      success: true,
      message: `Pricing updated: Cost ${costPerMinute} Kč/min, Price ${pricePerMinute} Kč/min (${margin}% margin)`
    };
  } catch (error: any) {
    console.error('updatePricingSettings error:', error);
    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError('internal', error.message);
  }
});

/**
 * F15: Report Problem
 * 
 * In-app formulář pro nahlášení problému. Posílá email adminovi.
 */
export const reportProblem = functions.https.onCall(async (data, context) => {
  try {
    const userId = await verifyAuth(context);
    
    const { title, description, screen } = data;
    if (!title || !description) {
      throw new functions.https.HttpsError('invalid-argument', 'Chybí název nebo popis problému');
    }
    
    // Načíst info o uživateli
    const userDoc = await admin.firestore().collection('users').doc(userId).get();
    const userData = userDoc.exists ? userDoc.data() : null;
    
    // Najít admin email
    const admins = await admin.firestore()
      .collection('users')
      .where('role', '==', 'admin')
      .limit(1)
      .get();
    
    if (admins.empty) {
      console.warn('⚠️ No admin found to report problem to');
      throw new functions.https.HttpsError('internal', 'Administrátor nenalezen');
    }
    
    const adminEmail = admins.docs[0].data()?.email;
    if (!adminEmail) {
      throw new functions.https.HttpsError('internal', 'Admin nemá nastavený email');
    }
    
    // Poslat email
    await sendEmail(
      adminEmail,
      `🐛 Problem Report: ${title}`,
      `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #dc2626;">🐛 Nahlášený problém</h2>
          <div style="background-color: #f1f5f9; padding: 16px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 0;"><strong>Titulek:</strong> ${title}</p>
            <p style="margin: 8px 0 0 0;"><strong>Obrazovka:</strong> ${screen || 'Nespecifikováno'}</p>
          </div>
          <div style="background-color: #fef3c7; padding: 16px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 0;"><strong>Popis:</strong></p>
            <p style="margin: 8px 0 0 0; white-space: pre-wrap;">${description}</p>
          </div>
          <div style="background-color: #e0e7ff; padding: 16px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 0;"><strong>Nahlásil:</strong> ${userData?.displayName || 'Neznámý'} (${userData?.email || userId})</p>
            <p style="margin: 8px 0 0 0;"><strong>Role:</strong> ${userData?.role || 'Neznámá'}</p>
            <p style="margin: 8px 0 0 0;"><strong>User ID:</strong> ${userId}</p>
          </div>
          <p style="margin-top: 30px; color: #64748b;">---<br>Volan Robotic - Automatický report</p>
        </div>
      `
    );
    
    console.log(`✅ Problem reported by ${userId}: ${title}`);
    
    return { success: true, message: 'Problém byl nahlášen. Děkujeme!' };
    
  } catch (error: any) {
    console.error('reportProblem error:', error);
    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError('internal', 'Chyba při nahlášení problému: ' + error.message);
  }
});

/**
 * F16: Delete Account (GDPR)
 * 
 * Smaže uživatelský účet. VP nemůže smazat účet dokud není nahrazen.
 * Statistiky zůstávají anonymizované (userId se nemění v calls, ale user doc je smazán).
 */
export const deleteAccount = functions.https.onCall(async (data, context) => {
  try {
    const userId = await verifyAuth(context);
    
    // Načíst uživatele
    const userDoc = await admin.firestore().collection('users').doc(userId).get();
    if (!userDoc.exists) {
      throw new functions.https.HttpsError('not-found', 'Uživatel nenalezen');
    }
    const userData = userDoc.data()!;
    
    // VP nemůže smazat účet dokud není nahrazen
    if (userData.role === 'vp') {
      // Zkontrolovat, jestli je jediný VP pobočky
      const branchId = userData.branchId;
      if (branchId) {
        const branchDoc = await admin.firestore().collection('branches').doc(branchId).get();
        if (branchDoc.exists && branchDoc.data()?.vpUserId === userId) {
          throw new functions.https.HttpsError(
            'failed-precondition', 
            'VP nemůže smazat účet dokud není nahrazen jiným VP. Kontaktujte administrátora.'
          );
        }
      }
    }
    
    // Admin nemůže smazat sám sebe (bezpečnostní opatření)
    if (userData.role === 'admin') {
      throw new functions.https.HttpsError(
        'failed-precondition', 
        'Admin nemůže smazat vlastní účet. Kontaktujte technickou podporu.'
      );
    }
    
    // Smazat Firestore dokument
    await admin.firestore().collection('users').doc(userId).delete();
    console.log(`✅ User document deleted: ${userId}`);
    
    // Smazat Firebase Auth účet
    try {
      await admin.auth().deleteUser(userId);
      console.log(`✅ Auth account deleted: ${userId}`);
    } catch (authError: any) {
      // Auth účet může být už smazaný nebo neexistovat
      console.warn(`⚠️ Could not delete auth account (may not exist): ${authError.message}`);
    }
    
    // Notifikovat admina
    try {
      const admins = await admin.firestore()
        .collection('users')
        .where('role', '==', 'admin')
        .limit(1)
        .get();
      
      if (!admins.empty) {
        const adminEmail = admins.docs[0].data()?.email;
        if (adminEmail) {
          await sendEmail(
            adminEmail,
            '🗑️ Uživatel smazal účet',
            `
              <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <h2 style="color: #64748b;">🗑️ Uživatel smazal účet</h2>
                <div style="background-color: #f1f5f9; padding: 16px; border-radius: 8px; margin: 20px 0;">
                  <p style="margin: 0;"><strong>Jméno:</strong> ${userData.displayName || 'Neznámé'}</p>
                  <p style="margin: 8px 0 0 0;"><strong>Email:</strong> ${userData.email || 'Neznámý'}</p>
                  <p style="margin: 8px 0 0 0;"><strong>Role:</strong> ${userData.role || 'Neznámá'}</p>
                  <p style="margin: 8px 0 0 0;"><strong>User ID:</strong> ${userId}</p>
                </div>
                <p style="color: #64748b; font-size: 0.875em;">Statistiky hovorů zůstávají v systému pro účely reportingu.</p>
                <p style="margin-top: 30px; color: #64748b;">---<br>Volan Robotic - Automatická notifikace</p>
              </div>
            `
          );
        }
      }
    } catch (notifyError: any) {
      console.warn('⚠️ Could not notify admin about account deletion:', notifyError.message);
    }
    
    return { success: true, message: 'Váš účet byl smazán.' };
    
  } catch (error: any) {
    console.error('deleteAccount error:', error);
    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError('internal', 'Chyba při mazání účtu: ' + error.message);
  }
});
/**
 * Trigger: Synchronizace Role a Pobočky do Auth Claims (Smart Auth)
 * 
 * Sleduje změny v kolekci 'users'. Pokud se změní klíčové pole (role, branchId, authUid),
 * aktualizuje Custom Claims na Firebase Auth uživateli.
 * 
 * Tím zajistíme, že Security Rules (firestore.rules) budou fungovat
 * i pro propojené účty, protože si data přečtou přímo z tokenu.
 */
export const onUserUpdate = functions.firestore
    .document('users/{userId}')
    .onWrite(async (change, context) => {
        const newData = change.after.exists ? change.after.data() : null;
        const oldData = change.before.exists ? change.before.data() : null;

        if (!newData) return; // Smazání uživatele neřešíme (Auth smazat ručně)

        // Získat Auth UID (buď je to přímo ID dokumentu, nebo pole authUid)
        const docId = context.params.userId;
        const targetAuthId = newData.authUid || (await isAuthUser(docId) ? docId : null);

        if (!targetAuthId) return; // Není spojen s Auth uživatelem

        // Check if claims need update
        const claimsChanged = 
            !oldData ||
            newData.role !== oldData.role ||
            newData.branchId !== oldData.branchId ||
            newData.tenantId !== oldData.tenantId ||
            newData.authUid !== oldData.authUid;

        if (claimsChanged) {
            console.log(`🔄 Syncing Claims for user ${targetAuthId} (Doc: ${docId})`);
            try {
                await admin.auth().setCustomUserClaims(targetAuthId, {
                    role: newData.role,
                    branchId: newData.branchId || null,
                    tenantId: newData.tenantId || null,
                    firestoreId: docId // Store link to Firestore Doc
                });
                console.log(`✅ Claims synced: role=${newData.role}, branch=${newData.branchId}`);
            } catch (error) {
                console.error("❌ Failed to sync claims:", error);
            }
        }
    });

// Helper to check if string looks like Auth UID (simple check)
async function isAuthUser(uid: string): Promise<boolean> {
    try {
        await admin.auth().getUser(uid);
        return true;
    } catch {
        return false;
    }
}
