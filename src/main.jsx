import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';

// Note: StrictMode is intentionally not used — it double-mounts effects in dev,
// which would start the webcam, MediaRecorder and mic analyser twice.
createRoot(document.getElementById('root')).render(<App />);
