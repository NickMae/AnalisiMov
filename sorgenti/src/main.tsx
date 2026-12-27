import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './ui/style.css';
// Dentro la cornice di un altro sito non si mostra nulla: eviterebbe trucchi con pulsanti sovrapposti.
if (window.top !== window.self) document.body.textContent = 'Apri AnalisiMov direttamente.'; else createRoot(document.getElementById('root')!).render(<App />);
