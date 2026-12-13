// The app keeps the API key in sessionStorage only. Never in localStorage.

/** The sessionStorage key for the Admin API key. */
export const API_KEY_STORAGE_KEY = 'oathid.admin.apiKey';
const MESSAGE_STORAGE_KEY = 'oathid.admin.signInMessage';

/** The prefix of an Admin API key. */
export const API_KEY_PREFIX = 'oak_';

export function getApiKey(): string | null {
  try {
    return sessionStorage.getItem(API_KEY_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setApiKey(key: string): void {
  sessionStorage.setItem(API_KEY_STORAGE_KEY, key);
  sessionStorage.removeItem(MESSAGE_STORAGE_KEY);
}

/** Remove the key and keep a message for the sign-in page. */
export function clearApiKey(message?: string): void {
  sessionStorage.removeItem(API_KEY_STORAGE_KEY);
  if (message) {
    sessionStorage.setItem(MESSAGE_STORAGE_KEY, message);
  } else {
    sessionStorage.removeItem(MESSAGE_STORAGE_KEY);
  }
}

/** Read the message for the sign-in page. A successful sign-in removes it. */
export function getSignInMessage(): string | null {
  try {
    return sessionStorage.getItem(MESSAGE_STORAGE_KEY);
  } catch {
    return null;
  }
}
