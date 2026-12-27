import Link from 'next/link';

export default function NotFound() {
  return (
    <div>
      <p className="breadcrumb">
        <Link href="/">Home</Link>
      </p>
      <h1>That page is not here</h1>
      <p className="lede">
        The link may be old, or the audit id may not exist. Start a new audit or open the run list.
      </p>
      <p>
        <Link className="btn" href="/">
          Run a new audit
        </Link>{' '}
        <Link className="btn btn-secondary" href="/runs">
          See every run
        </Link>
      </p>
    </div>
  );
}
