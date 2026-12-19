import { useEffect } from 'react';
import { loadYouTubeKey } from './app/youtubeKey';
import { loadMusicFrom } from './app/musicFrom';
import { syncThemeSetting } from './app/themes';
import { loadExtras } from './app/extrasStore';
import { loadCleanSetting } from './app/cleanStore';
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useSpotify } from './app/spotifyStore';
import { driveService, preloadGoogle, refreshGoogleClientId } from './drive/service';
import { installPendingRetry, loadAutoBackupSetting } from './drive/backup';
import { googleConnected } from './drive/google';
import { Nav } from './ui/components/Nav';
import Home from './ui/pages/Home';
import Pools from './ui/pages/Pools';
import PoolEditor from './ui/pages/PoolEditor';
import Designer from './ui/pages/Designer';
import Print from './ui/pages/Print';
import Console from './ui/pages/Console';
import Audience from './ui/pages/Audience';
import Check from './ui/pages/Check';
import History from './ui/pages/History';
import Settings from './ui/pages/Settings';
import Phone from './ui/pages/Phone';
import Join from './ui/pages/Join';
import Library from './ui/pages/Library';
import SetEditor from './ui/pages/SetEditor';
import Help from './ui/pages/Help';
import Tutorial from './ui/pages/Tutorial';
import Remote from './ui/pages/Remote';

const BARE = ['/audience', '/phone', '/print', '/join', '/remote'];

function Shell() {
  const loc = useLocation();
  const bare = BARE.some((p) => loc.pathname.startsWith(p));
  return (
    <>
      {!bare && <Nav />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/pools" element={<Pools />} />
        <Route path="/pools/:id" element={<PoolEditor />} />
        <Route path="/library" element={<Library />} />
        <Route path="/designer" element={<Designer />} />
        <Route path="/print/:setId" element={<Print />} />
        <Route path="/sets/:id" element={<SetEditor />} />
        <Route path="/console/:gameId" element={<Console />} />
        <Route path="/audience" element={<Audience />} />
        <Route path="/check" element={<Check />} />
        <Route path="/history" element={<History />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/help" element={<Help />} />
        <Route path="/tutorial" element={<Tutorial />} />
        <Route path="/phone" element={<Phone />} />
        <Route path="/join" element={<Join />} />
        <Route path="/join/:code" element={<Join />} />
        <Route path="/remote/:secret" element={<Remote />} />
      </Routes>
    </>
  );
}

export default function App() {
  useEffect(() => {
    void useSpotify.getState().init();
    void loadCleanSetting();
    void loadExtras();
    void loadYouTubeKey();
    void loadMusicFrom();
    void syncThemeSetting();
    // Google Drive backup: know the settings up front and load Google's sign-in early, so End game can sign in instantly.
    void Promise.all([refreshGoogleClientId(), loadAutoBackupSetting()]).then(([, on]) => { if (on && googleConnected()) preloadGoogle(); });
    return installPendingRetry(driveService);
  }, []);
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  );
}
