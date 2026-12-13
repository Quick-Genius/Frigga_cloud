import { createContext, useContext } from 'react';

export const ClerkAvailableContext = createContext(false);

export function useClerkAvailable() {
  return useContext(ClerkAvailableContext);
}
