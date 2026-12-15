import { Link, Route, Routes } from 'react-router';
import { HomePage } from './pages/HomePage';
import { IncidentPage } from './pages/IncidentPage';
import { NotFoundPage } from './pages/NotFoundPage';

export function App() {
  return (
    <div className="shell">
      <header>
        <Link to="/">Incident Review</Link>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/incidents/:id" element={<IncidentPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
    </div>
  );
}
