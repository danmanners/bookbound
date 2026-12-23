import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import UpdatePrompt from './components/UpdatePrompt';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/inter';

const target = document.getElementById('root');
if (!target) throw new Error('Root element #root not found');

createRoot(target).render(
  <StrictMode>
    <App />
    <UpdatePrompt />
  </StrictMode>
);
