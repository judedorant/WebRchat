import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { errorMessage, mutate } from "../../lib/auth";

type Overview = Record<"members" | "suspended_members" | "conversations" | "messages" | "open_reports", number> & { registration_open: boolean };
type Report = {
  id: number;
  reporter_id: number;
  reported_user_id: number;
  status: "pending" | "reviewing" | "resolved" | "dismissed";
  reason?: string;
  evidence?: { body: string | null; type: string; message_id: number; captured_at: string } | null;
};
type Member = { id: number; name: string; suspended_at: string | null };
type Audit = { id: number; actor_id: number; action: string; subject_id: number | null; created_at: string; metadata: { reason?: string; registration_open?: boolean } | null };
type Page<T> = { data: T[]; next_cursor: string | null };
type Tab = "reports" | "members" | "audit";
type Selection = { kind: "report"; report: Report } | { kind: "member"; member: Member };

export function AdminDashboard() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [tab, setTab] = useState<Tab>("reports");
  const [page, setPage] = useState<Page<Report | Member | Audit> | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [opening, setOpening] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void api.get<{ data: Overview }>("/admin/access", { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setOverview(data.data);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(errorMessage(failure));
    });
    return () => controller.abort();
  }, [version]);

  useEffect(() => {
    const controller = new AbortController();
    void api.get<Page<Report | Member | Audit>>("/admin/" + tab, {
      signal: controller.signal,
      params: { cursor, status: tab === "reports" ? filter : undefined, search: tab === "members" ? filter : undefined },
    }).then(({ data }) => {
      if (!controller.signal.aborted) setPage(data);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(errorMessage(failure));
    });
    return () => controller.abort();
  }, [tab, cursor, filter, version]);

  function changeView(next: Tab, value = "") {
    setTab(next);
    setFilter(value);
    if (next !== "members") setSearch("");
    setCursor(null);
    setPage(null);
    setSelection(null);
    setError("");
  }

  async function openReport(id: number) {
    setOpening(true);
    setError("");
    setSelection(null);
    try {
      const { data } = await api.get<{ data: Report }>("/admin/reports/" + id);
      setSelection({ kind: "report", report: data.data });
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setOpening(false);
    }
  }

  async function update(method: "patch" | "put", url: string, payload: unknown) {
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await mutate(method, url, payload);
      setSelection(null);
      setNotice("Change saved.");
      setVersion((value) => value + 1);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  function submitReview(event: FormEvent<HTMLFormElement>, selected: Selection) {
    event.preventDefault();
    const inputs = new FormData(event.currentTarget);
    const reason = String(inputs.get("reason") ?? "").trim();
    if (selected.kind === "report") {
      void update("patch", "/admin/reports/" + selected.report.id, { status: inputs.get("status"), reason });
    } else {
      void update("patch", "/admin/members/" + selected.member.id, { suspended: !selected.member.suspended_at, reason });
    }
  }

  const locked = opening || saving;
  return (
    <section className="account-page">
      <h1>Administration</h1>
      {error && <div role="alert">{error} <button className="outline-button" onClick={() => { setError(""); setVersion((value) => value + 1); }}>Retry loading</button></div>}
      {notice && <p role="status">{notice}</p>}
      {overview && (
        <section className="card admin-overview">
          <h2>Platform overview</h2>
          <dl>
            {(["members", "suspended_members", "conversations", "messages", "open_reports"] as const).map((key) => (
              <div key={key}><dt>{key.replaceAll("_", " ")}</dt><dd>{overview[key].toLocaleString()}</dd></div>
            ))}
          </dl>
          <button className="outline-button" disabled={locked} onClick={() => void update("put", "/admin/settings", { registration_open: !overview.registration_open })}>
            {overview.registration_open ? "Close registration" : "Open registration"}
          </button>
          <p>Registration is {overview.registration_open ? "open" : "closed"}.</p>
        </section>
      )}
      <section className="card admin-console">
        <nav aria-label="Administration views">
          {(["reports", "members", "audit"] as const).map((item) => (
            <button key={item} className="outline-button" disabled={locked} aria-pressed={tab === item} onClick={() => { if (tab !== item) changeView(item); }}>{item}</button>
          ))}
        </nav>
        {tab === "reports" && <label>Report status<select value={filter} disabled={locked} onChange={(event) => changeView(tab, event.target.value)}>
          <option value="">All reports</option>
          {["pending", "reviewing", "resolved", "dismissed"].map((status) => <option key={status}>{status}</option>)}
        </select></label>}
        {tab === "members" && <form onSubmit={(event) => { event.preventDefault(); if (filter !== search.trim() || cursor !== null) changeView(tab, search.trim()); }}>
          <label>Member name<input value={search} maxLength={100} onChange={(event) => setSearch(event.target.value)} /></label>
          <button className="outline-button" disabled={locked}>Search</button>
        </form>}
        {!page && !error && <p role="status">Loading records...</p>}
        {page?.data.length === 0 && <p>No records found.</p>}
        <ul>
          {page?.data.map((row) => (
            <li key={row.id}>
              {"reporter_id" in row ? (
                <><span>Report #{row.id} / {row.status} / Member #{row.reported_user_id}</span><button className="outline-button" disabled={locked} onClick={() => void openReport(row.id)}>Review report #{row.id}</button></>
              ) : "suspended_at" in row ? (
                <><span>{row.name} / {row.suspended_at ? "Suspended" : "Active"}</span><button className="outline-button" disabled={locked} onClick={() => setSelection({ kind: "member", member: row })}>Manage {row.name}</button></>
              ) : (
                <div><strong>{row.action}</strong><p>Actor #{row.actor_id} / Record {row.subject_id ?? "-"} / {new Date(row.created_at).toLocaleString()}</p>{row.metadata?.reason && <p>{row.metadata.reason}</p>}</div>
              )}
            </li>
          ))}
        </ul>
        {cursor && <button className="outline-button" disabled={locked} onClick={() => { setPage(null); setCursor(null); }}>First page</button>}
        {page?.next_cursor && <button className="outline-button" disabled={locked} onClick={() => { setCursor(page.next_cursor); setPage(null); }}>Next page</button>}
      </section>
      {selection && (
        <section className="card admin-console" aria-label="Moderation decision">
          <h2>{selection.kind === "report" ? "Report #" + selection.report.id : selection.member.name}</h2>
          {selection.kind === "report" && <>
            <p>Reported reason: {selection.report.reason}</p>
            {selection.report.evidence ? <blockquote>{selection.report.evidence.body || "Evidence contains a non-text " + selection.report.evidence.type + " message."}</blockquote> : <p>No message snapshot is available.</p>}
          </>}
          {(selection.kind === "member" || ["pending", "reviewing"].includes(selection.report.status)) && (
            <form onSubmit={(event) => submitReview(event, selection)}>
              {selection.kind === "report" && <label>Decision<select name="status">
                {selection.report.status === "pending" && <option value="reviewing">Start review</option>}
                <option value="resolved">Resolve</option><option value="dismissed">Dismiss</option>
              </select></label>}
              <label>Moderator reason<textarea name="reason" required maxLength={500} /></label>
              <button className="primary" disabled={locked}>{selection.kind === "report" ? "Save decision" : selection.member.suspended_at ? "Reactivate account" : "Suspend account"}</button>
            </form>
          )}
          <button className="outline-button" disabled={locked} onClick={() => setSelection(null)}>Close details</button>
        </section>
      )}
    </section>
  );
}
