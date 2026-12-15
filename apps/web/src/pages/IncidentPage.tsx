import { Link, useParams } from 'react-router';

export function IncidentPage() {
  const { id } = useParams();
  return (
    <>
      <h1>Incident {id}</h1>
      <p>
        Placeholder for the incident detail view. If this rendered after loading or reloading the URL directly, the
        SPA fallback works.
      </p>
      <p>
        <Link to="/">Back to the spike checks</Link>
      </p>
    </>
  );
}
