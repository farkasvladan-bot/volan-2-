import React, { useState } from 'react';
import { signInWithRedirect, signInWithPopup, GoogleAuthProvider, getRedirectResult } from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../firebaseConfig';

// Ikony
const LockClosedIcon = ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
        <path fillRule="evenodd" d="M12 1.5a5.25 5.25 0 0 0-5.25 5.25v3a3 3 0 0 0-3 3v6.75a3 3 0 0 0 3 3h10.5a3 3 0 0 0 3-3v-6.75a3 3 0 0 0-3-3v-3A5.25 5.25 0 0 0 12 1.5Zm-3.75 5.25a3.75 3.75 0 1 0 7.5 0v3h-7.5v-3Z" clipRule="evenodd" />
    </svg>
);

const ShieldCheckIcon = ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
        <path fillRule="evenodd" d="M12.516 2.17a.75.75 0 0 0-1.032 0 11.209 11.209 0 0 1-7.877 3.08.75.75 0 0 0-.722.515A12.74 12.74 0 0 0 2.25 9.75c0 5.942 4.064 10.933 9.563 12.348a.749.749 0 0 0 .374 0c5.499-1.415 9.563-6.406 9.563-12.348 0-1.39-.223-2.73-.635-3.985a.75.75 0 0 0-.722-.516l-.143.001c-2.996 0-5.717-1.17-7.734-3.08Zm3.094 8.016a.75.75 0 1 0-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.14-.094l3.75-5.25Z" clipRule="evenodd" />
    </svg>
);

interface LoginScreenProps {
    onLoginSuccess: () => void;
}

const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
    const [status, setStatus] = useState<'idle' | 'checking' | 'error'>('idle');
    const [statusMessage, setStatusMessage] = useState('');
    const [redirectStatus, setRedirectStatus] = useState('Checking...');

    // SAFARI FIX: Handle Redirect Result
    // This is critical for mobile browsers and Safari where popup might be blocked or session handling differs
    React.useEffect(() => {
        const checkRedirect = async () => {
            try {
                // Check if we are returning from a redirect flow
                // Use static import instead of dynamic to ensure same instance
                const result = await getRedirectResult(auth!);
                if (result) {
                    console.log("Redirect Login Successful:", result.user.email);
                    setRedirectStatus('Found User: ' + result.user.email);
                    setStatus('idle');
                    onLoginSuccess();
                } else {
                    setRedirectStatus('No redirect result found (NULL)');
                }
            } catch (err: any) {
                console.error("Redirect Login Error:", err);
                setStatus('error');
                setStatusMessage(`Chyba přihlášení (Redirect): ${err.message}`);
                setRedirectStatus('Error: ' + err.message);
            }
        };
        
        if (isFirebaseConfigured() && auth) {
            checkRedirect();
        } else {
            setRedirectStatus('Ignored (No Auth/Config)');
        }
    }, [onLoginSuccess]);

    // Google OAuth login (REDIRECT)
    const handleGoogleLogin = async () => {
        if (!validateAuth()) return;

        setStatus('checking');
        setStatusMessage('');
        try {
            const provider = new GoogleAuthProvider();
            provider.addScope('email');
            provider.addScope('profile');
            await signInWithRedirect(auth!, provider);
        } catch (err: any) {
            console.error("Google login failed:", err);
            setStatus('error');
            setStatusMessage(`Chyba při přihlášení: ${err.message || 'Neznámá chyba'}.`);
        }
    };

    // Google OAuth login (POPUP - Fallback)
    const handlePopupLogin = async () => {
        if (!validateAuth()) return;

        setStatus('checking');
        setStatusMessage('');
        try {
            const provider = new GoogleAuthProvider();
            provider.addScope('email');
            provider.addScope('profile');
            await signInWithPopup(auth!, provider);
            // Popup waits for result, so we success here immediately
            onLoginSuccess();
        } catch (err: any) {
            console.error("Popup login failed:", err);
            setStatus('error');
            setStatusMessage(`Popup chyba: ${err.message}`);
        }
    };

    const validateAuth = () => {
        if (!isFirebaseConfigured()) {
            setStatus('error');
            setStatusMessage('Firebase není nakonfigurovaný.');
            return false;
        }
        if (!auth) {
            setStatus('error');
            setStatusMessage('Firebase Auth není dostupný.');
            return false;
        }
        return true;
    };

    return (
        // SAFARI/CHROME FIX: Removed complex blurs and absolute positioning effects
        <div className="fixed inset-0 z-50 bg-slate-50 flex items-center justify-center p-4 overflow-hidden">
            <div className="bg-white p-8 rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full relative z-10">
                <div className="text-center mb-8">
                    <div className="w-16 h-16 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-500/20 mx-auto mb-4 transform rotate-3">
                        <span className="text-white font-black text-2xl tracking-tighter">MM</span>
                    </div>
                    <h1 className="text-2xl font-black text-slate-900 tracking-tight">Volan Robotič</h1>
                    <p className="text-slate-500 font-medium text-sm">Enterprise Training System</p>
                </div>

                {/* Google OAuth Login */}
                <div className="space-y-4">
                    {/* Error message pro Google login */}
                    {status === 'error' && (
                        <div className="bg-rose-50 text-rose-600 text-sm px-4 py-2 rounded-lg border border-rose-100 flex items-center gap-2">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                            </svg>
                            {statusMessage}
                        </div>
                    )}

                    <button
                        type="button"
                        onClick={handleGoogleLogin}
                        disabled={status === 'checking'}
                        className="w-full bg-white hover:bg-slate-50 text-slate-900 font-bold py-3.5 rounded-xl shadow-lg border-2 border-slate-200 transition-all transform hover:scale-[1.02] disabled:opacity-70 disabled:cursor-wait disabled:scale-100 flex items-center justify-center gap-3"
                    >
                        {status === 'checking' ? (
                            <>
                                <div className="w-4 h-4 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin"></div>
                                Přihlašuji...
                            </>
                        ) : (
                            <>
                                <svg className="w-5 h-5" viewBox="0 0 24 24">
                                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                                </svg>
                                Přihlásit se přes Google
                            </>
                        )}
                    </button>

                     {/* FALLBACK: Popup Login */}
                     <button
                        type="button"
                        onClick={handlePopupLogin}
                        disabled={status === 'checking'}
                        className="w-full mt-2 bg-slate-50 hover:bg-slate-100 text-slate-600 font-medium py-3 rounded-xl border border-slate-200 transition-all text-sm flex items-center justify-center gap-2"
                    >
                        <span>Alternativní přihlášení (Popup)</span>
                    </button>
                </div>

                <div className="mt-8 pt-6 border-t border-slate-100 text-center">
                    <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
                        <ShieldCheckIcon className="w-4 h-4 text-emerald-500" />
                        <span>Farky System pro MM reality pilot verze</span>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default LoginScreen;