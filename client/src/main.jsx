import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ClerkProvider } from '@clerk/react';
import { ClerkAvailableContext } from './context/ClerkBridgeContext.jsx';
import App from './App.jsx';
import './index.css';

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {PUBLISHABLE_KEY ? (
      <ClerkProvider
        publishableKey={PUBLISHABLE_KEY}
        signInUrl="/login"
        signUpUrl="/register"
        afterSignOutUrl="/"
      >
        <ClerkAvailableContext.Provider value={true}>
          <App />
        </ClerkAvailableContext.Provider>
      </ClerkProvider>
    ) : (
      <App />
    )}
  </StrictMode>
);
