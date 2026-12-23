import App from './App';
import { useRuht } from './ui/fenster';

/** Die App, solange dieses Fenster benutzt wird (siehe ui/fenster.ts) */
export function Fenster() {
  return useRuht() ? null : <App />;
}
