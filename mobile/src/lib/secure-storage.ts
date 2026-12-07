import * as SecureStore from 'expo-secure-store';

export const SESSION_TOKEN_KEY = 'resqmap_session_token_v1';

export interface SecureStorageAdapter {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  deleteItem: (key: string) => Promise<void>;
}

const expoSecureStoreAdapter: SecureStorageAdapter = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
  deleteItem: (key) => SecureStore.deleteItemAsync(key),
};

let activeAdapter: SecureStorageAdapter = expoSecureStoreAdapter;

export function setSecureStorageAdapterForTests(adapter: SecureStorageAdapter): void {
  activeAdapter = adapter;
}

export async function getStoredSessionToken(): Promise<string | null> {
  try {
    return await activeAdapter.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function saveStoredSessionToken(token: string): Promise<void> {
  await activeAdapter.setItem(SESSION_TOKEN_KEY, token);
}

export async function clearStoredSessionToken(): Promise<void> {
  try {
    await activeAdapter.deleteItem(SESSION_TOKEN_KEY);
  } catch {
    // Non-fatal cleanup
  }
}
