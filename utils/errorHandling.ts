/**
 * Utility functions for error handling and user-friendly error messages
 */

export interface AppError {
  code: string;
  message: string;
  userMessage: string;
  retryable: boolean;
}

/**
 * Convert Firebase Functions error to user-friendly error
 */
export const handleFirebaseError = (error: any): AppError => {
  // Firebase Functions HttpsError
  if (error.code && error.message) {
    const code = error.code;
    let userMessage = '';
    let retryable = false;

    switch (code) {
      case 'unauthenticated':
        userMessage = 'Musíte být přihlášení. Prosím, přihlaste se znovu.';
        retryable = false;
        break;
      case 'permission-denied':
        userMessage = 'Nemáte oprávnění k této akci.';
        retryable = false;
        break;
      case 'not-found':
        userMessage = 'Požadovaný zdroj nebyl nalezen.';
        retryable = false;
        break;
      case 'already-exists':
        userMessage = 'Tento záznam již existuje.';
        retryable = false;
        break;
      case 'resource-exhausted':
        userMessage = error.message || 'Týdenní limit dosažen. Nový týden začíná v pondělí.';
        retryable = false;
        break;
      case 'failed-precondition':
        userMessage = 'Předpoklad nebyl splněn. Zkontrolujte svá data.';
        retryable = false;
        break;
      case 'invalid-argument':
        userMessage = 'Neplatné vstupní údaje. Zkontrolujte formulář.';
        retryable = false;
        break;
      case 'deadline-exceeded':
        userMessage = 'Operace trvala příliš dlouho. Zkuste to znovu.';
        retryable = true;
        break;
      case 'internal':
        userMessage = 'Došlo k vnitřní chybě serveru. Zkuste to znovu později.';
        retryable = true;
        break;
      case 'unavailable':
        userMessage = 'Služba je dočasně nedostupná. Zkuste to znovu za chvíli.';
        retryable = true;
        break;
      default:
        userMessage = error.message || 'Došlo k neočekávané chybě.';
        retryable = true;
    }

    return {
      code,
      message: error.message,
      userMessage,
      retryable,
    };
  }

  // Network error
  if (error.name === 'NetworkError' || error.message?.includes('network') || error.message?.includes('fetch')) {
    return {
      code: 'network-error',
      message: error.message || 'Network error',
      userMessage: 'Problém s připojením k internetu. Zkontrolujte připojení a zkuste to znovu.',
      retryable: true,
    };
  }

  // Generic error
  return {
    code: 'unknown-error',
    message: error.message || 'Unknown error',
    userMessage: 'Došlo k neočekávané chybě. Zkuste to znovu.',
    retryable: true,
  };
};

/**
 * Check if device is online
 */
export const isOnline = (): boolean => {
  if (typeof navigator !== 'undefined' && 'onLine' in navigator) {
    return navigator.onLine;
  }
  return true; // Assume online if can't detect
};

/**
 * Wait for online status with timeout
 */
export const waitForOnline = (timeout: number = 10000): Promise<boolean> => {
  return new Promise((resolve) => {
    if (isOnline()) {
      resolve(true);
      return;
    }

    const timeoutId = setTimeout(() => {
      window.removeEventListener('online', onlineHandler);
      resolve(false);
    }, timeout);

    const onlineHandler = () => {
      clearTimeout(timeoutId);
      window.removeEventListener('online', onlineHandler);
      resolve(true);
    };

    window.addEventListener('online', onlineHandler);
  });
};

/**
 * Retry function with exponential backoff
 */
export const retryWithBackoff = async <T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  initialDelay: number = 1000
): Promise<T> => {
  let lastError: any;
  
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      
      if (attempt < maxRetries - 1) {
        const delay = initialDelay * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }
  
  throw lastError;
};
