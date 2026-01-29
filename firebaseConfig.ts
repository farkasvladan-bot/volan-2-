import { initializeApp, getApps, FirebaseApp } from "firebase/app";
import { getAuth, Auth } from "firebase/auth";
import { getFirestore, Firestore } from "firebase/firestore";
import { getFunctions, Functions, httpsCallable } from "firebase/functions";

// Firebase konfigurace z environment variables
// DEBUG: Zkontrolovat, jestli se .env načítá
if (import.meta.env.DEV) {
  console.log('🔍 Firebase Config Debug:', {
    hasApiKey: !!import.meta.env.VITE_FIREBASE_API_KEY,
    hasAuthDomain: !!import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'volan-app (default)',
    allEnvKeys: Object.keys(import.meta.env).filter(k => k.startsWith('VITE_'))
  });
}

// Firebase konfigurace z environment variables
// Fallback pro produkci: pokud env variables nejsou dostupné, použij veřejné hodnoty
// POZNÁMKA: Tyto hodnoty jsou veřejné a bezpečné (nejsou to API klíče)
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "volan-app.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "volan-app",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "volan-app.appspot.com",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "",
};

// Helper: Zkontrolovat, jestli je Firebase správně nakonfigurovaný
// POZNÁMKA: apiKey je kritický - bez něj Firebase Auth nefunguje
// authDomain a projectId mají fallback hodnoty, takže jsou vždy dostupné
export const isFirebaseConfigured = (): boolean => {
  // Kritické: apiKey musí být nastavený (bez něj Auth nefunguje)
  // Ostatní hodnoty mají fallback, takže jsou vždy dostupné
  return !!(
    firebaseConfig.apiKey &&
    firebaseConfig.apiKey !== "" &&
    firebaseConfig.projectId
  );
};

// Initialize Firebase (jen pokud je správně nakonfigurovaný)
let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let functions: Functions | null = null;

if (isFirebaseConfigured()) {
  try {
    if (getApps().length === 0) {
      app = initializeApp(firebaseConfig);
    } else {
      app = getApps()[0];
    }
    
    // Initialize Firebase Auth
    auth = getAuth(app);
    
    // EXPLICIT PERSISTENCE: Ensure session survives redirect
    // This is critical for the redirect flow to work reliably
    import('firebase/auth').then(({ setPersistence, browserLocalPersistence }) => {
       if (auth) {
           setPersistence(auth, browserLocalPersistence)
               .then(() => console.log("Persistence set to LOCAL"))
               .catch((e) => console.error("Persistence Error:", e));
       }
    });

    // Initialize Firestore
    db = getFirestore(app);
    
    // Initialize Functions
    functions = getFunctions(app);
  } catch (error) {
    console.error("Firebase initialization error:", error);
    // Pokud inicializace selže, necháme hodnoty null
  }
}

// Export s fallbacky pro TypeScript
export { auth, db, functions };

// Export app pro případné další použití
// Export app pro případné další použití
export default app;

// Helper: Frontend Audit Logger
export const logFrontendAction = (action: string, targetType: string, targetId: string, details: any = {}) => {
    if (!functions) return;
    try {
        const logFn = httpsCallable(functions, 'logClientEvent');
        // Fire and forget - don't await
        logFn({ action, targetType, targetId, details }).catch(e => console.warn('Audit log failed:', e));
    } catch (e) {
        console.warn('Audit log init failed:', e);
    }
};
