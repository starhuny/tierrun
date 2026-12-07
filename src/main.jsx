import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { useLang } from './i18n.js';
import './styles.css';

// 언어가 바뀌면 App을 다시 그림 (상태는 그대로)
function Root() {
  const lang = useLang();
  return <App lang={lang} />;
}

createRoot(document.getElementById('root')).render(<Root />);
