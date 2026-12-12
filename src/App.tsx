import { useEffect, useState } from 'react';
import { EditorScreen } from './components/EditorScreen';
import { SharedScreen } from './components/SharedScreen';
import { readShareToken } from './utils/sharing';

/** A "#sheet=…" hash means someone opened a share link: show the read-only view. */
export default function App() {
  const [hash, setHash] = useState(() => window.location.hash);

  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const shareToken = readShareToken(hash);
  return shareToken === null ? <EditorScreen /> : <SharedScreen token={shareToken} />;
}
