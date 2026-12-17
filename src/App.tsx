import { useEffect } from 'react'
import { BrowserRouter, Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Compass, Home } from 'lucide-react'
import { DataProvider } from './data/DataContext'
import { AppStoreProvider, useApp } from './store/AppStore'
import { OnlineProvider, useOnline } from './online/OnlineProvider'
import { Layout } from './components/Layout'
import { FocusShield } from './components/GameShell'
import HomePage from './pages/HomePage'
import GamesPage from './pages/GamesPage'
import DexPage from './pages/DexPage'
import PokemonDetailPage from './pages/PokemonDetailPage'
import StudyPage from './pages/StudyPage'
import ProfilePage from './pages/ProfilePage'
import SettingsPage from './pages/SettingsPage'
import OnlinePage from './online/OnlinePage'
import { OnlinePlay } from './online/OnlinePlay'
import WhosThatPage from './games/WhosThat'
import WheelGamePage from './games/WheelGame'
import TriviaGamePage from './games/TriviaGame'
import DexlePage from './games/WordleGame'
import HigherLowerPage from './games/HigherLower'
import TypeTrainerPage from './games/TypeTrainer'
import SprintGamePage from './games/SprintGame'

function NotFound() {
  return (
    <div className="page">
      <div className="card card-pad empty-state" style={{ marginTop: 40 }}>
        <div className="empty-icon"><Compass /></div>
        <h1 className="page-title" style={{ fontSize: 30 }}>This route wandered off the map</h1>
        <p className="muted">The page you’re looking for doesn’t exist — maybe a wild MissingNo. ate it. Let’s get you back to safety.</p>
        <Link to="/" className="btn btn-primary"><Home /> Back to home</Link>
      </div>
    </div>
  )
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pathname])
  return null
}

function AppRoutes() {
  const { lock, isLockOwner, profile } = useApp()
  const online = useOnline()
  const location = useLocation()
  const navigate = useNavigate()
  const onlinePlaying = !!(online.role && online.room?.phase === 'playing')

  // If a game starts while a player is browsing another app tab in the lobby, bring them back to /online
  // (after the game ends, the lobby will be waiting there).
  useEffect(() => {
    if (onlinePlaying && location.pathname !== '/online') navigate('/online', { replace: true })
  }, [onlinePlaying, location.pathname, navigate])

  // A game is running in another tab: every route in this tab is sealed behind the Focus Shield.
  if (lock && !isLockOwner) {
    return <FocusShield title={lock.title} expiresAt={lock.expiresAt} />
  }

  // An online game is live in this tab: render the game as a global overlay above the router.
  // Browser back/forward or sidebar clicks can never unmount the session or drop Focus Shield.
  // While in the lobby, browsing other app tabs is completely free and the room stays alive.
  if (onlinePlaying && online.room) {
    return <OnlinePlay api={online} profile={profile} />
  }

  return (
    <>
      <ScrollToTop />
      <Layout key={location.pathname.startsWith('/play/') || location.pathname.startsWith('/online') ? location.pathname : 'main'}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/games" element={<GamesPage />} />
          <Route path="/online" element={<OnlinePage />} />
          <Route path="/dex" element={<DexPage />} />
          <Route path="/dex/:id" element={<PokemonDetailPage />} />
          <Route path="/study" element={<StudyPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/play/whos-that" element={<WhosThatPage />} />
          <Route path="/play/wheel" element={<WheelGamePage />} />
          <Route path="/play/trivia" element={<TriviaGamePage />} />
          <Route path="/play/dexle" element={<DexlePage />} />
          <Route path="/play/higher-lower" element={<HigherLowerPage />} />
          <Route path="/play/type-trainer" element={<TypeTrainerPage />} />
          <Route path="/play/sprint" element={<SprintGamePage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Layout>
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <DataProvider>
        <AppStoreProvider>
          <OnlineProvider>
            <AppRoutes />
          </OnlineProvider>
        </AppStoreProvider>
      </DataProvider>
    </BrowserRouter>
  )
}
