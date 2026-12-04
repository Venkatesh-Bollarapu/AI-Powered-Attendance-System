import { lazy, Suspense, useEffect, useState } from 'react'
import Landing from './pages/Landing.jsx'

// The app (camera + face models) loads only when someone opens it.
const Console = lazy(() => import('./pages/Console.jsx'))
const routeFromHash = () => (window.location.hash.startsWith('#/app') ? 'app' : 'home')

export default function App() {
  const [route, setRoute] = useState(routeFromHash)
  useEffect(() => {
    const onHash = () => { setRoute(routeFromHash()); if (routeFromHash() === 'app') window.scrollTo(0, 0) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  if (route === 'app') {
    return (
      <Suspense fallback={<div className="grid min-h-screen place-items-center text-mute">Opening Rollcall…</div>}>
        <Console />
      </Suspense>
    )
  }
  return <Landing />
}
