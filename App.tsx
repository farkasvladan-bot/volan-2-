
import React, { useState, useEffect, lazy, Suspense } from 'react';
import { AppView, CallConfig, CallRecord, Profession, Scenario, UserTier, AnalysisResult, User as AppUser, UserRole } from './types';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { auth, isFirebaseConfigured, db, logFrontendAction } from './firebaseConfig';
import { doc, getDoc, collection, addDoc, serverTimestamp, setDoc, query, where, getDocs } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import AdminDashboard from './components/AdminDashboard';
import PresidentDashboard from './components/PresidentDashboard';
import DirectorDashboard from './components/DirectorDashboard';
import VPDashboard from './components/VPDashboard';
import ScenarioLobby from './components/ScenarioLobby';
import CallScreen from './components/CallScreen';
import CallAnalysis from './components/CallAnalysis';
import WarningBanner from './components/WarningBanner';
import Header from './components/Header';
import LoginScreen from './components/LoginScreen';
import ErrorBoundary from './components/ErrorBoundary';
import OfflineBanner from './components/OfflineBanner';
import FinanceView from './components/FinanceView';
import SettingsView from './components/SettingsView';
import { handleFirebaseError, isOnline } from './utils/errorHandling';

// OPTIMIZATION P3: Lazy loading pro PRO features (code-splitting)
// Tyto komponenty se načtou AŽ když jsou potřeba, ne při prvním načtení stránky
const Library = lazy(() => import('./components/Library'));
const ObjectionGauntletScreen = lazy(() => import('./components/ObjectionGauntletScreen'));

// UTILS: Safe Storage Wrapper
const safeStorage = {
    getItem: (key: string) => {
        try {
            return localStorage.getItem(key);
        } catch (e) {
            console.error("Storage access denied:", e);
            return null;
        }
    },
    setItem: (key: string, value: string) => {
        try {
            localStorage.setItem(key, value);
        } catch (e: any) {
            if (e.name === 'QuotaExceededError' || e.code === 22) {
                console.warn("LocalStorage full! Data not saved.");
                alert("Pozor: Paměť prohlížeče je plná. Historie hovorů se neuloží. Promažte staré záznamy.");
            } else {
                console.error("Storage write error:", e);
            }
        }
    }
};

const App: React.FC = () => {
  // -- AUTH STATE --
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [forcedRole, setForcedRole] = useState<UserRole | null>(null); // NEW: Role Switcher State
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  
  // -- INVITE SYSTEM STATE --
  const [showInviteInput, setShowInviteInput] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [linking, setLinking] = useState(false);
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(null); // Kód z URL

  // -- APP STATE --
  const [currentView, setCurrentView] = useState<AppView>(AppView.Dashboard);
  const [activeConfig, setActiveConfig] = useState<CallConfig | null>(null);
  
  // -- VIEWING MODE STATE (pro prokliky mezi dashboardy) --
  const [viewingPresidentId, setViewingPresidentId] = useState<string | null>(null);
  const [viewingDirectorId, setViewingDirectorId] = useState<string | null>(null);
  const [viewingBranchId, setViewingBranchId] = useState<string | null>(null);
  const [viewingMaklerId, setViewingMaklerId] = useState<string | null>(null);
  
  // -- SETTINGS / UI STATE --
  const [showSettings, setShowSettings] = useState(false);
  
  // DATA INTEGRITY FIX: Safe LocalStorage parsing and sanitization
  const [history, setHistory] = useState<CallRecord[]>(() => {
      const stored = safeStorage.getItem('volan_history');
      if (!stored) return [];
      try {
          const parsed = JSON.parse(stored);
          if (!Array.isArray(parsed)) return [];
          
          // Strict filtering to prevent crashes if data structure changed or is corrupt
          return parsed.filter(item => 
              item && 
              typeof item === 'object' && 
              typeof item.id === 'string' &&
              typeof item.scenarioTitle === 'string' &&
              // Critical: Date validation to prevent render crashes
              (typeof item.date === 'string' || typeof item.date === 'number') &&
              !isNaN(new Date(item.date).getTime()) &&
              // Critical: Config check
              item.config && typeof item.config === 'object' &&
              // Critical: Deep config check to prevent analysis crash
              item.config.scenario
          );
      } catch (e) { 
          console.error("Failed to parse history:", e);
          // Auto-recovery: If storage is corrupt, clear it to prevent persistent white screen
          try { localStorage.removeItem('volan_history'); } catch(err) {}
          return []; 
      }
  });
  
  const [currentAnalysisId, setCurrentAnalysisId] = useState<string | null>(null);
  const [customScenarios, setCustomScenarios] = useState<Scenario[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null); // DIAGNOSTIC STATE

  // Mock User Profile for Library Props
  const userProfession = Profession.RealEstate;
  const userTier = UserTier.Free; // Pilot = Free tier

  // -- EFFECTS --

  // INVITE LINK: Detekce kódu z URL při načtení stránky
  useEffect(() => {
    const path = window.location.pathname;
    const match = path.match(/^\/invite\/([A-Z0-9-]+)$/i);
    if (match) {
      const code = match[1].toUpperCase();
      console.log('📧 Invite link detected:', code);
      setPendingInviteCode(code);
      setInviteCode(code); // Pre-fill formulář
      // Clean URL bez reloadu (zachová historii)
      window.history.replaceState({}, '', '/');
    }
  }, []);

  // Firebase Auth state listener (prioritní)
  useEffect(() => {
      if (!isFirebaseConfigured()) {
          // Firebase není nakonfigurovaný - v produkci by to nemělo nastat
          console.error("Firebase not configured!");
          return;
      }

      // Firebase Auth listener (jen pokud je Firebase nakonfigurovaný)
      if (!auth) {
          console.error("Firebase Auth not initialized!");
          return;
      }

      const unsubscribe = onAuthStateChanged(auth, async (user) => {
          if (user) {
              setLoadError(null); // Reset error on new auth state
              setCurrentUser(user);
              setIsAuthenticated(true);

              // AUDIT LOG: Log Login & Update Last Login (Fire & Forget)
              if (isFirebaseConfigured()) {
                  try {
                      const functions = getFunctions();
                      const logLoginFn = httpsCallable(functions, 'logUserLogin');
                      logLoginFn().catch(e => console.warn('Login log failed:', e));
                  } catch (e) { console.warn('Login log init failed', e); }
              }
              
              // Načti User dokument z Firestore (role, branchId, atd.)
              if (!db) {
                  setUserRole('makler'); // Default role pokud není Firestore
                  return;
              }
              
              try {
                  // 1. Zkus najít podle Direct ID (Legacy/Admin)
                  const userDocRef = doc(db, 'users', user.uid);
                  const userDoc = await getDoc(userDocRef);
                  let userData = userDoc.exists() ? userDoc.data() as AppUser : null;
                  
                  // 2. Pokud nenalezeno, zkus najít podle authUid (Propojené účty)
                  if (!userData) {
                      console.log("DEBUG: Direct ID match failed, checking linked accounts...");
                      const q = query(collection(db, 'users'), where('authUid', '==', user.uid));
                      const querySnapshot = await getDocs(q);
                      if (!querySnapshot.empty) {
                          userData = querySnapshot.docs[0].data() as AppUser;
                          // DŮLEŽITÉ: Přidat ID dokumentu do dat (protože userData má jen fields)
                          userData.id = querySnapshot.docs[0].id;
                          console.log("DEBUG: User found via authUid link:", userData.id);
                      }
                  }
                  
                  if (userData) {
                      console.log("DEBUG: User found:", userData);
                      
                      const completeUserData: AppUser = {
                          ...userData,
                          id: userData.id || user.uid, // Fallback ID
                          email: userData.email || user.email || '',
                          displayName: userData.displayName || user.displayName || 'Uživatel',
                          role: userData.role || 'makler',
                          isActive: true
                      };

                      setAppUser(completeUserData);
                      setUserRole(completeUserData.role);
                      // Enforce Invite Code for Unassigned Users (Smart Onboarding)
                      // If user exists but is just a "default makler" without a branch, they need to link account.
                      if (completeUserData.role === 'makler' && !completeUserData.branchId && !completeUserData.tenantId) {
                          console.log("DEBUG: User is unassigned, showing Invite Input");
                          setShowInviteInput(true);
                      } else {
                          setShowInviteInput(false);
                      }
                  } else {
                      console.log("DEBUG: User document NOT found.");
                      // Místo chyby zobrazíme Invite Code Input
                      setShowInviteInput(true);
                  }
              } catch (error: any) {
                  console.error("Error loading user document:", error);
                  setLoadError(error.message || "Neznámá chyba při čtení databáze.");
              }
          } else {
              // Odhlášený
              setCurrentUser(null);
              setAppUser(null);
              setUserRole(null);
              setLoadError(null);
              setIsAuthenticated(false);
          }
      });

      return () => unsubscribe();
  }, []);

  // -- AUDIT LOGGING: Navigation --
  useEffect(() => {
      if (isAuthenticated && currentUser) {
          // Log general view change (less detailed)
          logFrontendAction('VIEW_CHANGE', 'app', 'navigation', { view: currentView });
      }
  }, [currentView, isAuthenticated]);

  // INVITE LINK: Auto-link účtu pokud přišel z invite linku
  useEffect(() => {
      if (pendingInviteCode && showInviteInput && isAuthenticated && !linking) {
          console.log('🔗 Auto-linking account with code:', pendingInviteCode);
          // Automaticky spustit propojení
          const autoLink = async () => {
              setLinking(true);
              try {
                  const functions = getFunctions();
                  const linkAccountFn = httpsCallable(functions, 'linkAccount');
                  await linkAccountFn({ inviteCode: pendingInviteCode });
                  console.log('✅ Auto-link successful!');
                  // Reload pro načtení uživatelských dat
                  window.location.reload();
              } catch (error: any) {
                  console.error('❌ Auto-link failed:', error);
                  // Při chybě nechat uživatele zadat kód ručně
                  setPendingInviteCode(null);
                  setLinking(false);
                  alert('Automatické propojení selhalo: ' + (error.message || 'Neznámá chyba') + '\n\nZadejte kód ručně.');
              }
          };
          autoLink();
      }
  }, [pendingInviteCode, showInviteInput, isAuthenticated, linking]);

  // --- DIAGNOSTIC UI (Enhanced) ---




  useEffect(() => {
      if (history.length > 0) {
          // Limit history to 15 calls max (FIFO)
          let trimmedHistory = history.slice(0, 15);
          
          // Audio only for last call - remove audioUrl from older calls
          trimmedHistory = trimmedHistory.map((call, index) => {
              if (index > 0 && call.audioUrl) {
                  // Not the latest call - remove audio to save space
                  // Cleanup blob URL to prevent memory leak
                  try {
                      URL.revokeObjectURL(call.audioUrl);
                  } catch (e) {
                      console.warn("Failed to revoke audio URL", e);
                  }
                  const { audioUrl, ...callWithoutAudio } = call;
                  return callWithoutAudio;
              }
              return call;
          });
          
          try {
              safeStorage.setItem('volan_history', JSON.stringify(trimmedHistory));
              // If history was trimmed, update state
              if (history.length > 15) {
                  setHistory(trimmedHistory);
              }
          } catch (e: any) {
              // QuotaExceededError - auto-trim to 10 calls
              if (e.name === 'QuotaExceededError' || e.code === 22) {
                  const emergencyTrim = trimmedHistory.slice(0, 10).map((call, index) => {
                      if (index > 0 && call.audioUrl) {
                          // Cleanup blob URL
                          try {
                              URL.revokeObjectURL(call.audioUrl);
                          } catch (e) {
                              console.warn("Failed to revoke audio URL", e);
                          }
                          const { audioUrl, ...callWithoutAudio } = call;
                          return callWithoutAudio;
                      }
                      return call;
                  });
                  try {
                      safeStorage.setItem('volan_history', JSON.stringify(emergencyTrim));
                      setHistory(emergencyTrim);
                  } catch (e2) {
                      console.error("Failed to save even after emergency trim", e2);
                  }
              }
          }
      }
  }, [history]);

  // -- HANDLERS --
  const handleStartCall = (config: CallConfig) => {
      setActiveConfig(config);
      setCurrentView(AppView.InCall);
  };

  const handleEndCall = async (record: CallRecord) => {
      // 1. Optimistic UI update (shows temp record initially)
      setHistory(prev => {
          const newHistory = [record, ...prev];
           if (prev.length > 0 && prev[0].audioUrl) {
              try { URL.revokeObjectURL(prev[0].audioUrl); } catch (e) {console.warn(e)}
              const updatedPrev = prev.map((call, index) => {
                  if (index === 0) { const { audioUrl, ...rest } = call; return rest; }
                  return call;
              });
              return [record, ...updatedPrev];
          }
          return newHistory;
      });

      let finalCallId = record.id;

      // 2. Save to Firestore (Wait for REAL ID)
      if (isFirebaseConfigured() && currentUser) {
          try {
              const functions = getFunctions();
              const endCallFunction = httpsCallable(functions, 'endCall');
              
              // We must await this to get the real ID for analysis
              const result = await endCallFunction({
                  sessionId: record.id,
                  duration: record.duration,
                  transcript: record.transcript,
                  score: record.score,
                  analysis: record.analysis,
                  scenarioId: record.config.scenario.id,
                  scenarioTitle: record.scenarioTitle,
                  config: {
                      difficulty: record.config.difficulty,
                      voice: record.config.voice,
                      personality: record.config.personality,
                  },
              });
              
              const data = result.data as any;
              if (data.callId) {
                  finalCallId = data.callId;
                  console.log('✅ Call saved with REAL ID:', finalCallId);
                  
                  // 3. Update local history with REAL ID
                  setHistory(prev => prev.map(call => 
                      call.id === record.id ? { ...call, id: finalCallId } : call
                  ));
              }

          } catch (error: any) {
              console.error('Error saving CallRecord:', error);
              // Handle offline/error - proceed with temp ID
              const appError = handleFirebaseError(error);
              if (appError.code === 'resource-exhausted') alert(appError.userMessage);
          }
      }

      // 4. Navigate to Analysis with (hopefully) real ID
      setCurrentAnalysisId(finalCallId);
      setActiveConfig(null);
      setCurrentView(AppView.Analysis);
  };

  // State lifting: Update history when analysis is complete
  const handleAnalysisComplete = (recordId: string, analysis: AnalysisResult) => {
      setHistory(prev => prev.map(call => 
          call.id === recordId ? { ...call, analysis } : call
      ));
  };

  const handleNavigate = (view: AppView) => {
      setCurrentView(view);
      // Reset viewing mode při změně view
      if (view !== AppView.Dashboard) {
          setViewingPresidentId(null);
          setViewingDirectorId(null);
          setViewingBranchId(null);
          setViewingMaklerId(null);
      }
  };

  // Callbacky pro prokliky mezi dashboardy
  const handleViewPresident = (presidentId: string) => {
      logFrontendAction('VIEW_PRESIDENT_DASHBOARD', 'user', presidentId, { role: userRole });
      setViewingPresidentId(presidentId);
      setViewingDirectorId(null);
      setViewingBranchId(null);
      setViewingMaklerId(null);
      setCurrentView(AppView.Dashboard);
  };

  const handleViewDirector = (directorId: string) => {
      logFrontendAction('VIEW_DIRECTOR_DASHBOARD', 'user', directorId, { role: userRole });
      setViewingDirectorId(directorId);
      setViewingPresidentId(null); // Clear others
      setViewingBranchId(null);
      setViewingMaklerId(null);
      setCurrentView(AppView.Dashboard);
  };

  const handleViewBranch = (branchId: string) => {
      logFrontendAction('VIEW_BRANCH_DASHBOARD', 'branch', branchId, { role: userRole });
      setViewingBranchId(branchId);
      setViewingDirectorId(null);
      setViewingMaklerId(null);
      setCurrentView(AppView.Dashboard);
  };

  const handleViewMakler = (maklerId: string) => {
      logFrontendAction('VIEW_MAKLER_DASHBOARD', 'user', maklerId, { role: userRole });
      setViewingMaklerId(maklerId);
      setViewingDirectorId(null);
      setViewingBranchId(null);
      setCurrentView(AppView.Dashboard);
  };

  const handleBackToMyDashboard = () => {
      setViewingPresidentId(null);
      setViewingDirectorId(null);
      setViewingBranchId(null);
      setViewingMaklerId(null);
      setCurrentView(AppView.Dashboard);
  };

  const handleAddScenario = (scenario: Scenario) => {
      setCustomScenarios(prev => [...prev, scenario]);
  };

  const handleClearHistory = () => {
      try {
          safeStorage.setItem('volan_history', JSON.stringify([]));
          setHistory([]);
      } catch (e) {
          console.error("Failed to clear history:", e);
      }
  };

  // Loading spinner pro lazy loaded komponenty
  const LoadingSpinner = () => (
    <div className="flex flex-col items-center justify-center min-h-[60vh]">
      <div className="w-16 h-16 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin mb-4"></div>
      <p className="text-slate-600 font-medium">Načítám...</p>
    </div>
  );

  // -- AUTH GATE --
  
  // --- DIAGNOSTIC UI (Enhanced) ---
  // Handler for Account Linking
  const handleLinkAccount = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!inviteCode) return;
      
      setLinking(true);
      try {
          const functions = getFunctions();
          const linkAccountFn = httpsCallable(functions, 'linkAccount');
          await linkAccountFn({ inviteCode });
          
          // On success, reload to trigger auth check
          window.location.reload();
      } catch (error: any) {
          console.error("Link failed:", error);
          alert("Chyba při propojování: " + (error.message || "Neznámá chyba"));
          setLinking(false);
      }
  };

  if (currentUser && !appUser && !showInviteInput) { // Original diagnostic UI condition
      const projectId = auth?.app.options.projectId || "Neznámý (Check Console)";
      
      return (
            <div className="min-h-screen bg-studio-dark flex flex-col items-center justify-center p-6 text-white text-center">
                <div className="bg-studio-panel p-8 rounded-2xl shadow-2xl max-w-2xl border border-red-500/50">
                    <h1 className="text-3xl font-bold text-red-400 mb-4">⚠️ Diagnostika Připojení</h1>
                    
                    <div className="bg-red-900/20 text-red-200 p-4 rounded-lg mb-6 border border-red-900/50">
                        <strong>Poslední chyba:</strong> {loadError || "Žádná chyba v logu (Document not found?)"}
                    </div>

                    <div className="grid grid-cols-2 gap-4 text-left font-mono text-sm mb-8">
                        <div className="bg-black/40 p-4 rounded-xl">
                            <p className="text-studio-gray text-xs uppercase tracking-wider mb-1">Připojeno k projektu</p>
                            <p className="text-blue-400 font-bold text-lg">{projectId}</p>
                            <p className="text-xs text-studio-gray mt-1">(Porovnejte s URL v konzoli)</p>
                        </div>
                        <div className="bg-black/40 p-4 rounded-xl">
                            <p className="text-studio-gray text-xs uppercase tracking-wider mb-1">Hledané ID uživatele</p>
                            <p className="text-yellow-400 font-bold text-lg break-all select-all">{currentUser.uid}</p>
                        </div>
                    </div>

                    <div className="text-sm text-studio-gray text-left space-y-2 bg-studio-dark/50 p-4 rounded-lg">
                        <p className="font-bold text-white mb-2">Checklist opravy:</p>
                        <ul className="list-disc pl-5 space-y-1">
                            <li>Odpovídá <strong>Projekt ID</strong> tomu, co vidíte v URL Firebase Console? (např. <code>volan-app</code>)</li>
                            <li>Pokud vidíte chybu <strong>permission-denied</strong>: Zkuste v Console v záložce <strong>Rules</strong> nastavit pravidla na testovací (<code>allow read, write: if true;</code>).</li>
                            <li>Pokud vidíte <strong>Dokument nebyl nalezen</strong>: ID v databázi se neshoduje s tímto žlutým.</li>
                        </ul>
                    </div>

                    <button 
                        onClick={() => window.location.reload()}
                        className="mt-8 w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-lg transition-colors"
                    >
                        Zkusit znovu (Refresh)
                    </button>
                    
                    <button 
                        onClick={() => auth.signOut()}
                        className="mt-4 w-full text-slate-500 hover:text-white text-sm"
                    >
                        Odhlásit (Přihlásit jiný účet)
                    </button>
                </div>
            </div>
      );
  }

  // INVITE CODE UI (Blocking)
  if (showInviteInput && isAuthenticated) {
      return (
          <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
              <div className="bg-white max-w-md w-full rounded-2xl p-8 shadow-xl border border-slate-200">
                  <div className="text-center mb-6">
                      <div className="text-4xl mb-2">👋</div>
                      <h1 className="text-2xl font-black text-slate-800">Vítejte ve Volán!</h1>
                      <p className="text-slate-600 mt-2">
                          Váš Gmail <strong>{auth.currentUser?.email}</strong> zatím není propojen s firemním profilem.
                      </p>
                  </div>
                  
                  <form onSubmit={handleLinkAccount} className="space-y-4">
                      <div>
                          <label className="block text-sm font-bold text-slate-700 mb-1">
                              Zadejte Zvací Kód
                          </label>
                          <input 
                              type="text" 
                              value={inviteCode}
                              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                              placeholder="MM-XXXX-XXXX"
                              className="w-full text-center text-xl font-mono tracking-wider p-3 border-2 border-slate-300 rounded-xl focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all uppercase"
                              disabled={linking}
                          />
                          <p className="text-xs text-slate-500 mt-2 text-center">
                              Kód najdete v pozvánkovém emailu od Admina.
                          </p>
                      </div>
                      
                      <button 
                          type="submit"
                          disabled={linking || !inviteCode}
                          className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                      >
                          {linking ? 'Propojuji...' : 'Propojit Účet'}
                      </button>
                      
                       <button 
                          type="button"
                          onClick={() => auth.signOut()}
                          className="w-full text-slate-500 hover:text-slate-700 text-sm font-medium py-2 transition-colors"
                      >
                          Odhlásit se
                      </button>
                  </form>
              </div>
          </div>
      );
  }

  // Diagnostic UI (Only if LOAD ERROR and NOT showing invite input)
  if (loadError && !showInviteInput) {
      return <LoginScreen onLoginSuccess={() => setIsAuthenticated(true)} />;
  }

  if (!isAuthenticated) {
      return <LoginScreen onLoginSuccess={() => setIsAuthenticated(true)} />;
  }

  // -- RENDER ROUTER --
  const renderContent = () => {
      switch (currentView) {
          case AppView.Dashboard:
              // VIEWING MODE: Pokud je nastaven viewing mode, zobraz příslušný dashboard
              if (viewingPresidentId && db) {
                   // Zobraz PresidentDashboard s konkrétním prezidentem
                   return (
                       <PresidentDashboard 
                           user={appUser} 
                           onNavigate={handleNavigate}
                           viewingPresidentId={viewingPresidentId}
                           onViewDirector={handleViewDirector}
                           onViewBranch={handleViewBranch}
                           onViewMakler={handleViewMakler}
                       />
                   );
              } else if (viewingDirectorId && db) {
                  // Zobraz DirectorDashboard s konkrétním ředitelem
                  return (
                      <DirectorDashboard 
                          user={appUser} 
                          onNavigate={handleNavigate}
                          viewingDirectorId={viewingDirectorId}
                          onBack={handleBackToMyDashboard}
                          onViewBranch={handleViewBranch}
                          onViewMakler={handleViewMakler}
                      />
                  );
              } else if (viewingBranchId && db) {
                  // Zobraz VPDashboard s konkrétní pobočkou
                  return (
                      <VPDashboard 
                          user={appUser} 
                          onNavigate={handleNavigate}
                          viewingBranchId={viewingBranchId}
                          onBack={handleBackToMyDashboard}
                          onViewMakler={handleViewMakler}
                      />
                  );
              } else if (viewingMaklerId && db) {
                  // Zobraz detail makléře - načti branchId makléře a zobraz VPDashboard
                  // VPDashboard sám načte makléře a zobrazí jeho detail
                  return (
                      <VPDashboard 
                          user={appUser} 
                          onNavigate={handleNavigate}
                          viewingMaklerId={viewingMaklerId}
                          onBack={handleBackToMyDashboard}
                      />
                  );
              }
              
              // NORMAL MODE: Role-based dashboardy podle BIBLE
              // Logic: Use FORCED role if set, otherwise real role
              const effectiveRole = forcedRole || userRole;
              console.log('Rendering Dashboard for Effective Role:', effectiveRole);

              if (effectiveRole === 'admin') {
                  return (
                      <AdminDashboard 
                          user={appUser} 
                          onNavigate={handleNavigate} 
                          onViewPresident={handleViewPresident} // NEW
                          onViewBranch={handleViewBranch} 
                          onViewDirector={handleViewDirector}
                          onViewMakler={handleViewMakler} 
                      />
                  );
              } else if (effectiveRole === 'president' && appUser) {
                  return (
                      <PresidentDashboard 
                          user={appUser} 
                          onNavigate={handleNavigate}
                          onViewDirector={handleViewDirector}
                          onViewBranch={handleViewBranch}
                          onViewMakler={handleViewMakler}
                      />
                  );
              } else if (effectiveRole === 'director' && appUser) {
                  return (
                      <DirectorDashboard 
                          user={appUser} 
                          onNavigate={handleNavigate}
                          onViewBranch={handleViewBranch}
                          onViewMakler={handleViewMakler}
                      />
                  );
              } else if (effectiveRole === 'vp') {
                  return (
                      <VPDashboard 
                          user={appUser} 
                          onNavigate={handleNavigate}
                          onViewMakler={handleViewMakler}
                      />
                  );
              } else {
                  // Makléř dashboard (default) - také pro null/undefined userRole
                  return <Dashboard history={history} onNavigate={handleNavigate} onClearHistory={handleClearHistory} />;
              }
          
          case AppView.Simulator:
              return <ScenarioLobby onStartCall={handleStartCall} history={history} />;
          
          case AppView.InCall:
              if (!activeConfig) return <Dashboard history={history} onNavigate={handleNavigate} onClearHistory={handleClearHistory} />;
              return <CallScreen config={activeConfig} onEndCall={handleEndCall} onAbort={() => setCurrentView(AppView.Simulator)} />;
          
          case AppView.Analysis:
              // Check if there's a specific call ID in sessionStorage (from Dashboard click)
              const viewCallId = sessionStorage.getItem('volan_view_call_id');
              if (viewCallId) {
                  sessionStorage.removeItem('volan_view_call_id');
                  // We only rely on state update, we don't force it here as it might conflict with handleEndCall flow
                  if (currentAnalysisId !== viewCallId) {
                      setCurrentAnalysisId(viewCallId);
                  }
              }
              
              const record = history.find(h => h.id === currentAnalysisId);
              
              // RACE CONDITION FIX: If we act expect to be analyzing (currentAnalysisId set) but record not found yet, 
              // it means state update is lagging. Show spinner instead of fallback to wrong call.
              if (currentAnalysisId && !record) {
                  return <LoadingSpinner />;
              }
              
              if (!record) return <Dashboard history={history} onNavigate={handleNavigate} onClearHistory={handleClearHistory} />;
              
              // KEY PROP ADDED: Forces component remount when record changes, preventing state staleness
              return (
                <CallAnalysis 
                    key={record.id} 
                    record={record} 
                    onAnalysisComplete={(res) => handleAnalysisComplete(record.id, res)}
                    onBack={() => setCurrentView(AppView.Dashboard)} 
                />
              );
          
          case AppView.Knowledge:
              // OPTIMIZATION P3: Lazy loading s Suspense fallback
              return (
                  <Suspense fallback={<LoadingSpinner />}>
                      <Library 
                        profession={userProfession} 
                        tier={userTier} 
                        customScenarios={customScenarios} 
                        onAddScenario={handleAddScenario} 
                      />
                  </Suspense>
              );


          case AppView.ObjectionGauntlet:
              // OPTIMIZATION P3: Lazy loading s Suspense fallback
              return (
                  <Suspense fallback={<LoadingSpinner />}>
                      <ObjectionGauntletScreen
                        profession={userProfession}
                        onEnd={() => setCurrentView(AppView.Dashboard)}
                      />
                  </Suspense>
              );
              


          case AppView.Finance:
              return <FinanceView onBack={() => setCurrentView(AppView.Dashboard)} />;
              
          default:
              return <Dashboard history={history} onNavigate={handleNavigate} onClearHistory={handleClearHistory} />;
      }
  };

  return (
    // SIMPLE WEB LAYOUT: Fixed sidebar, Main content with margin
    // SAFARI FIX: changed min-h-screen to min-h-[100dvh] for dynamic viewport height support
    <ErrorBoundary>
        <div className="min-h-[100dvh] bg-slate-50 text-slate-800 font-sans">
            <OfflineBanner />
            
            {/* Fixed Sidebar */}
            <div className="fixed top-0 left-0 h-full w-20 lg:w-24 z-30">
                <Sidebar currentView={currentView} onNavigate={handleNavigate} />
            </div>

            {/* Main Content Area - Pushed right by sidebar width */}
            {/* Added pb-safe to handle iOS Home Indicator */}
            <div className="ml-20 lg:ml-24 flex flex-col min-h-[100dvh] pb-8" style={{ paddingBottom: 'env(safe-area-inset-bottom, 2rem)' }}>
                
                {/* GOD MODE / IMPERSONATION BANNER */}
                {(viewingPresidentId || viewingDirectorId || viewingBranchId || viewingMaklerId) && (
                    <div className="bg-amber-100 border-b border-amber-200 px-6 py-3 flex items-center justify-between shadow-sm sticky top-0 z-40">
                         <div className="flex items-center gap-3 text-amber-900">
                             <span className="text-xl">👁️</span>
                              <div className="flex flex-col md:flex-row md:items-center md:gap-2">
                                 <span className="font-bold uppercase tracking-wider text-xs md:text-sm text-amber-700">Impersonation Mode</span>
                                 <span className="font-bold">
                                     {viewingPresidentId ? 'Pohled Prezidenta' :
                                      viewingDirectorId ? 'Pohled Ředitele' : 
                                      viewingBranchId ? 'Pohled VP / Pobočky' : 
                                      'Detail Makléře'}
                                 </span>
                             </div>
                         </div>
                         <button 
                            onClick={handleBackToMyDashboard}
                            className="bg-white hover:bg-amber-50 text-amber-900 pl-3 pr-4 py-1.5 rounded-full text-sm font-bold transition-all border border-amber-200 shadow-sm hover:shadow flex items-center gap-2"
                         >
                            <span>❌</span>
                            <span>Ukončit pohled</span>
                         </button>
                    </div>
                )}
                
                {/* Top Header */}
                <Header 
                    user={{...appUser!, role: forcedRole || appUser?.role || 'makler'}} // Fake user role for display
                    isRealAdmin={userRole === 'admin'}
                    onRoleChange={(role: string | null) => {
                        setForcedRole(role as UserRole);
                        // Reset views when switching
                        setViewingDirectorId(null);
                        setViewingBranchId(null);
                        setViewingMaklerId(null);
                        setCurrentView(AppView.Dashboard);
                    }}
                    title={
                    currentView === AppView.Dashboard ? 'Tréninkové centrum' :
                    currentView === AppView.Simulator ? '1. Trénink' :
                    currentView === AppView.InCall ? 'Probíhá Hovor' :
                    currentView === AppView.Analysis ? '2. Analýza' :
                    currentView === AppView.Knowledge ? '3. Znalostní Báze' :
                    currentView === AppView.ObjectionGauntlet ? '4. Námitková Palba' : 'Aplikace'
                } />

                {/* Scrollable Page Content */}
                <main className="flex-1 p-4 lg:p-8 max-w-7xl mx-auto w-full">
                    {renderContent()}
                </main>
            </div>

            <WarningBanner />
            
            {/* Settings Modal */}
            {showSettings && (
                <SettingsView user={appUser} onClose={() => setShowSettings(false)} />
            )}
            
            {/* Settings FAB */}
            <button
                onClick={() => setShowSettings(true)}
                className="fixed bottom-6 right-6 w-14 h-14 bg-slate-800 hover:bg-slate-700 text-white rounded-full shadow-lg flex items-center justify-center text-xl transition-all hover:scale-105 z-40"
                title="Nastavení"
            >
                ⚙️
            </button>
        </div>
    </ErrorBoundary>
  );
};

export default App;
