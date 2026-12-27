import { AdminConsole } from './admin-console';

export const metadata = { title: 'Operator console: UX Audit Tool', robots: { index: false } };

export default function AdminPage() {
  return (
    <div>
      <h1>Operator console</h1>
      <p className="lede">
        Metrics, the error tracker and the audit log in one place. The token is checked on the server
        with a timing-safe comparison, and the console shows nothing until it is accepted.
      </p>
      <AdminConsole />
    </div>
  );
}
