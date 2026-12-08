import React, { useEffect, useState } from 'react';
import SetupScreen from './screens/SetupScreen.jsx';
import SessionFlow from './SessionFlow.jsx';
import { SessionProvider } from './state/SessionContext.jsx';

export default function App() {
  const [config, setConfig] = useState(null);
  if (!config) {
    return <SetupScreen onStart={setConfig} />;
  }
  return (
    <SessionProvider key={config.startedAt} config={config}>
      <SessionFlow config={config} onExit={() => setConfig(null)} />
    </SessionProvider>
  );
}
