/* Censor by Mimi source guide: Dashboard page for the Intelligence feature area; routed through the protected application shell. */
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useToast } from '../../app/providers/ToastProvider';
import { DataTable } from '../../components/ui/DataTable';
import { PageHeader } from '../../components/ui/PageHeader';
import { PreviewNotice } from '../../components/ui/PreviewNotice';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/PageStates';
import { SectionCard } from '../../components/ui/SectionCard';
import { useResource } from '../../hooks/useResource';
import { fetchCategories, fetchWebsites, importClassificationFeed, reviewClassification, setManualClassification } from '../../services/api/admin';
import { lookupDomain, type LookupResult } from '../../services/classification/client';
import { parseClassificationFeed, type ClassificationFeedRecord } from '../../services/classification/feed';
import { isSupabaseConfigured } from '../../services/supabase/client';

/** Route page component IntelligencePage; composes shared state/services with the dashboard UI for its feature area. */
export default function IntelligencePage() {
  const records = useResource(() => fetchWebsites(''), 'intelligence-history');
  const categories = useResource(fetchCategories, 'intelligence-categories');
  const [domain, setDomain] = useState('');
  const [result, setResult] = useState<LookupResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manualDomain, setManualDomain] = useState('');
  const [manualCategory, setManualCategory] = useState('');
  const [manualConfidence, setManualConfidence] = useState('90');
  const [savingManual, setSavingManual] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);
  const [feedSource, setFeedSource] = useState('');
  const [feedRecords, setFeedRecords] = useState<ClassificationFeedRecord[]>([]);
  const [feedFileName, setFeedFileName] = useState('');
  const [feedTrusted, setFeedTrusted] = useState(false);
  const [feedBusy, setFeedBusy] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedMessage, setFeedMessage] = useState<string | null>(null);
  const [feedInputKey, setFeedInputKey] = useState(0);
  const { showToast } = useToast();

  async function investigate(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(null); setResult(null);
    try {
      const answer = await lookupDomain(domain);
      setResult(answer);
      showToast('Domain investigation completed from configured sources.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Classification unavailable.');
    } finally { setBusy(false); }
  }

  async function saveManual(event: FormEvent) {
    event.preventDefault();
    setSavingManual(true); setManualError(null);
    try {
      await setManualClassification(manualDomain, manualCategory, Number(manualConfidence) / 100);
      setManualDomain('');
      records.reload();
      showToast('Administrator classification saved for review.');
    } catch (reason) {
      setManualError(reason instanceof Error ? reason.message : 'Classification could not be saved.');
    } finally { setSavingManual(false); }
  }

  async function review(id: string, status: 'verified' | 'rejected') {
    setReviewing(id);
    try {
      await reviewClassification(id, status);
      records.reload();
      showToast(`Classification ${status}.`);
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : 'Review action failed.', 'error');
    } finally { setReviewing(null); }
  }

  async function loadFeed(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setFeedError(null); setFeedMessage(null); setFeedRecords([]); setFeedFileName('');
    if (!file) return;
    try {
      const parsed = parseClassificationFeed(await file.text());
      setFeedRecords(parsed); setFeedFileName(file.name);
    } catch (reason) {
      setFeedInputKey(value => value + 1);
      setFeedError(reason instanceof Error ? reason.message : 'Catalog file could not be read.');
    }
  }

  async function importFeed(event: FormEvent) {
    event.preventDefault(); setFeedBusy(true); setFeedError(null); setFeedMessage(null);
    try {
      const outcome = await importClassificationFeed(feedSource, feedTrusted, feedRecords);
      const message = `${outcome.imported} records imported${outcome.verifiedPreserved ? `; ${outcome.verifiedPreserved} existing verified records preserved` : ''}.`;
      setFeedMessage(message); setFeedRecords([]); setFeedFileName(''); setFeedInputKey(value => value + 1);
      records.reload(); showToast(message);
    } catch (reason) {
      setFeedError(reason instanceof Error ? reason.message : 'Catalog import failed.');
    } finally { setFeedBusy(false); }
  }

  return <div className="section-page">
    <PageHeader title="Website intelligence" description="Investigate domains, record administrator classifications, and review domain intelligence." />
    <PreviewNotice>Unreviewed classifications do not count as trusted policy input. This page never infers a result from a domain name alone.</PreviewNotice>

    <SectionCard title="Domain investigation" description="The server normalizes the domain, checks overrides and stored intelligence, then queries configured providers.">
      <form className="domain-form investigation-form" onSubmit={investigate}>
        <label>Domain to investigate<input value={domain} onChange={event => setDomain(event.target.value)} placeholder="example.org" required maxLength={253} /></label>
        <button className="button button-primary" disabled={busy}>{busy ? 'Investigating…' : 'Look up domain'}</button>
      </form>
      {busy && <LoadingState label="Checking classification sources" />}
      {error && <div className="inline-error" role="alert">{error}</div>}
      {result && <div className="investigation-result">
        <div className="section-heading"><div><h2>{result.domain}</h2><p>{result.reason.replaceAll('_', ' ')}</p></div><span className={`pill ${result.decision === 'block' ? 'pill-red' : result.decision === 'allow' ? 'pill-green' : 'pill-orange'}`}><i />{result.decision}</span></div>
        <div className="detail-stats"><div><small>Classification</small><strong>{result.category ?? 'Unknown'}</strong></div><div><small>Confidence</small><strong>{result.confidence === null ? '—' : `${Math.round(result.confidence * 100)}%`}</strong></div><div><small>Source / status</small><strong>{result.source ?? 'No source'}{result.verified ? ' · verified' : ' · unverified'}</strong></div></div>
      </div>}
    </SectionCard>

    <SectionCard title="Record an administrator classification" description="Enter known domain intelligence. New or changed records remain pending until an administrator verifies them." className="section-gap">
      <form className="domain-form manual-classification-form" onSubmit={event => void saveManual(event)}>
        <label>Domain<input value={manualDomain} onChange={event => setManualDomain(event.target.value)} placeholder="example.org" required maxLength={253} /></label>
        <label>Category<select value={manualCategory} onChange={event => setManualCategory(event.target.value)} required disabled={categories.loading || !categories.data?.length}>
          <option value="">{categories.loading ? 'Loading categories…' : 'Select a category'}</option>
          {categories.data?.map(category => <option key={category.id} value={category.name}>{category.name}</option>)}
        </select></label>
        <label>Confidence (%)<input type="number" min="0" max="100" step="1" value={manualConfidence} onChange={event => setManualConfidence(event.target.value)} required /></label>
        <button className="button button-primary" disabled={savingManual || !categories.data?.length}>{savingManual ? 'Saving…' : 'Save for review'}</button>
      </form>
      {categories.error && <ErrorState message={categories.error} onRetry={categories.reload} />}
      {!categories.loading && !categories.error && !categories.data?.length && <div className="inline-note">Add a category before recording domain intelligence.</div>}
      {manualError && <div className="inline-error" role="alert">{manualError}</div>}
    </SectionCard>

    <SectionCard title="Import self-hosted catalog" description="Load an administrator-selected JSON Lines feed. Untrusted entries stay pending for manual review." className="section-gap">
      <form className="catalog-feed-form" onSubmit={event => void importFeed(event)}>
        <label>Feed source<input value={feedSource} onChange={event => setFeedSource(event.target.value)} placeholder="Organization catalog · 2026-12" maxLength={120} required /></label>
        <label>JSON Lines catalog<input key={feedInputKey} type="file" accept=".jsonl,.ndjson,application/x-ndjson" onChange={event => void loadFeed(event)} required /></label>
        <label className="trusted-feed-choice"><input type="checkbox" checked={feedTrusted} onChange={event => setFeedTrusted(event.target.checked)} /><span><strong>Trust this feed for policy decisions</strong><small>Trusted rows are marked verified. Only select this for a catalog whose source and category mapping you have validated.</small></span></label>
        <button className="button button-primary" disabled={feedBusy || !isSupabaseConfigured || !feedRecords.length || !feedSource.trim()}>{feedBusy ? 'Importing…' : 'Import catalog'}</button>
      </form>
      {!isSupabaseConfigured && <p className="inline-note">Connect Supabase before importing this catalog. Feed contents stay in this browser until you choose to import.</p>}
      {feedFileName && <p className="inline-note">{feedFileName} · {feedRecords.length} valid domain records ready.</p>}
      <p className="inline-note">Each non-comment line must be JSON: <code>{'{"domain":"example.org","category":"Malware","confidence":0.98}'}</code>. Up to 500 entries per import; existing verified records are preserved.</p>
      {feedError && <div className="inline-error" role="alert">{feedError}</div>}
      {feedMessage && <div className="inline-success" role="status">{feedMessage}</div>}
    </SectionCard>

    <SectionCard title="Classification history" description="Recent stored domain records and their provenance." className="section-gap">
      {records.loading ? <LoadingState label="Loading classification history" /> : records.error ? <ErrorState message={records.error} onRetry={records.reload} /> : !records.data?.length ? <EmptyState title="No classification history" description="Provider results, manual classifications and reviews will appear here." /> :
        <DataTable headers={['Domain', 'Category', 'Confidence', 'Source', 'Review', 'Checked', 'Review action']}>
          {records.data.map(site => <tr key={site.id}>
            <td><strong>{site.domain}</strong></td><td>{site.classification ?? 'Unknown'}</td><td>{site.confidence === null ? '—' : `${Math.round(site.confidence * 100)}%`}</td><td>{site.source ?? '—'}</td><td>{site.review_status}</td><td>{site.verified_at ? new Date(site.verified_at).toLocaleString() : '—'}</td>
            <td>{site.review_status === 'pending' && site.classification ? <div className="row-actions"><button className="text-link" disabled={reviewing === site.id} onClick={() => void review(site.id, 'verified')}>Verify</button><button className="text-link danger-link" disabled={reviewing === site.id} onClick={() => void review(site.id, 'rejected')}>Reject</button></div> : <span>—</span>}</td>
          </tr>)}
        </DataTable>}
    </SectionCard>

    <SectionCard title="Provider pipeline" description="Providers are queried server-side; credentials never reach the browser." className="section-gap">
      <div className="provider-pipeline"><span>Administrator overrides</span><b>1st</b><i>→</i><span>Classification database</span><b>2nd</b><i>→</i><span>Configured providers</span><b>3rd</b><i>→</i><span>Policy evaluation</span></div>
      <p className="inline-note">No provider result is fabricated. Until providers are configured, missing domains follow the administrator's policy.</p>
    </SectionCard>
  </div>;
}
