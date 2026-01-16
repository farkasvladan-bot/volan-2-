import { db } from '../firebaseConfig';
import { doc, getDoc, setDoc, deleteDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { StoredPrompt, PromptTemplate } from '../types';
import { DEFAULT_CORE_PROMPT, DEFAULT_SCENARIO_PROMPTS } from '../tips';

const COLLECTION_NAME = 'call_prompts';

// Helper: Get Default Prompt by ID
export const getDefaultPrompt = (id: string): PromptTemplate | undefined => {
    if (id === DEFAULT_CORE_PROMPT.id) return DEFAULT_CORE_PROMPT;
    return DEFAULT_SCENARIO_PROMPTS.find(p => p.id === id);
};

// 1. Get Effective Prompt (Logic for Call Session)
export const getEffectivePrompt = async (id: string): Promise<string> => {
    // A. Get Default
    const defaultPrompt = getDefaultPrompt(id);
    const defaultContent = defaultPrompt ? defaultPrompt.content : "";

    // B. Check Firestore for overrides
    try {
        if (!db) return defaultContent; // Safety for unconfigured firebase

        const docRef = doc(db, COLLECTION_NAME, id);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
            const data = docSnap.data() as StoredPrompt;
            
            if (data.isActive) {
                if (data.type === 'override') {
                    // CASE 1: Full Override
                    return data.text;
                } else if (data.type === 'append') {
                    // CASE 2: Append (Overlay)
                    return `${defaultContent}\n\n*** DŮLEŽITÁ INSTRUKCE OD ADMINA (VŽDY DODRŽ) ***\n${data.text}`;
                }
            }
        }
    } catch (error) {
        console.error("Error fetching prompt override:", error);
    }

    // Fallback: Return Default
    return defaultContent;
};

// 2. Get Raw Stored Prompt (For Admin UI)
export const getStoredPrompt = async (id: string): Promise<StoredPrompt | null> => {
    try {
        if (!db) return null;
        const docRef = doc(db, COLLECTION_NAME, id);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            return { id: docSnap.id, ...docSnap.data() } as StoredPrompt;
        }
        return null;
    } catch (error) {
        console.error("Error fetching stored prompt:", error);
        return null;
    }
};

// 3. Save Prompt (Admin Action)
export const savePromptOverride = async (id: string, text: string, type: 'override' | 'append', adminId: string) => {
    if (!db) throw new Error("Firebase not initialized");

    const docRef = doc(db, COLLECTION_NAME, id);
    const data: StoredPrompt = {
        id,
        text,
        type,
        isActive: true,
        updatedAt: serverTimestamp(),
        updatedBy: adminId
    };

    await setDoc(docRef, data);
};

// 4. Reset Prompt (Delete Override)
export const resetPromptToDefault = async (id: string) => {
    if (!db) throw new Error("Firebase not initialized");
    const docRef = doc(db, COLLECTION_NAME, id);
    await deleteDoc(docRef);
};
