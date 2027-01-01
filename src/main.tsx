import { render } from 'preact';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/app.css';
import './render/document.css';
import { installPrinting } from './export/print';
import { startApp } from './state/app';
import { editor, installSaveGuards } from './state/editor';
import { App } from './ui/App';
import { installOffline } from './ui/offline';

installSaveGuards();
installPrinting(() => editor.get().doc);
render(<App />, document.getElementById('app')!);
void startApp();
installOffline().catch((e: unknown) => console.warn('Offline use is not available.', e));
