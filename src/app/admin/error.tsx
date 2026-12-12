'use client';
export default function AdminError({ retry }: { retry: () => void }) {
  return (
    <main className="error-page" role="alert">
      <h1>The studio could not load.</h1>
      <p>Please retry. If the problem continues, check your connection.</p>
      <button className="admin-btn" onClick={retry}>
        Try again
      </button>
    </main>
  );
}
