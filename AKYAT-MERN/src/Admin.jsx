import React, { useEffect, useState } from "react";
import { BadgeCheck, CalendarCheck, LayoutGrid, LogOut, Map as MapIcon, Mountain, Pencil, Plus, ShieldCheck, Star, Trash2 } from "lucide-react";
import { TRAIL_PHOTOS } from "../server/validation.js";
import { currency, dateLabel, initials, manilaDay, plural, trailPhoto } from "./data";
import { Dialog, Difficulty, EmptyState, Field, Masl, PageHeader, Pill, trailName } from "./Operator";
import { ReviewCard } from "./Reviews";
import "./operator.css";

// The admin pages, like the capstone's /admin: verify operators, manage the trail
// catalog, oversee every booking, and moderate reviews.

const NAV = [
  { page: "overview", label: "Overview", icon: LayoutGrid },
  { page: "operators", label: "Operators", icon: BadgeCheck },
  { page: "trails", label: "Trails", icon: MapIcon },
  { page: "bookings", label: "Bookings", icon: CalendarCheck },
  { page: "reviews", label: "Reviews", icon: Star },
];
export const ADMIN_PAGES = NAV.map((n) => n.page);
const TITLES = { overview: "Admin overview", operators: "Operators", trails: "Trail catalog", bookings: "All bookings", reviews: "Reviews" };
export const adminTitle = (page) => TITLES[page] ?? "Admin";

/** Loads one API path; data is undefined while loading and null if it failed. */
function useApi(request, path, onError) {
  const [data, setData] = useState(undefined);
  const reload = () =>
    request(path).then(setData, (e) => {
      setData(null);
      onError(e);
    });
  useEffect(() => {
    reload();
  }, [path]);
  return [data, setData, reload];
}

function Shell({ user, page, navigate, onLogout, onDiscover, children }) {
  return (
    <div className="op-shell">
      <a className="op-skip" href="#op-main">
        Skip to content
      </a>
      <aside className="op-sidebar">
        <div className="op-sidebar-top">
          <button type="button" className="op-brand" onClick={onDiscover} aria-label="AkyatPH Discover">
            <span className="op-brand-mark">
              <Mountain size={20} aria-hidden="true" />
            </span>
            <span>
              <span className="op-brand-name">AkyatPH</span>
              <span className="op-brand-label">Admin</span>
            </span>
          </button>
        </div>
        <div className="op-account">
          <div className="op-account-card">
            <span className="op-avatar">{initials(user.name)}</span>
            <div style={{ minWidth: 0 }}>
              <p className="op-account-name">{user.name}</p>
              <span className="op-badge">
                <ShieldCheck size={14} aria-hidden="true" />
                Administrator
              </span>
            </div>
          </div>
        </div>
        <nav className="op-nav" aria-label="Admin">
          {NAV.map(({ page: p, label, icon: Icon }) => (
            <button
              key={p}
              type="button"
              className="op-nav-link"
              aria-current={page === p ? "page" : undefined}
              onClick={() => navigate({ page: p })}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
          <button type="button" className="op-nav-link op-nav-signout" onClick={onLogout}>
            <LogOut size={20} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </nav>
      </aside>
      <div className="op-main">{children}</div>
    </div>
  );
}

const crumbs = (label) => [{ label: "Admin", route: { page: "overview" } }, { label }];
const Loading = ({ data, children }) =>
  data === undefined ? (
    <p className="op-small">Loading…</p>
  ) : data === null ? (
    <EmptyState title="This couldn't load">Check that the API server is running, then reload.</EmptyState>
  ) : (
    children
  );

// ── Overview ──

function Overview({ request, onError, navigate }) {
  const [stats] = useApi(request, "/api/admin/overview", onError);
  const cards = stats && [
    ["Operators", stats.operators, stats.pending ? `${stats.pending} waiting for verification` : "All verified", "operators"],
    ["Hikers", stats.hikers, "Accounts that book climbs", null],
    ["Expeditions", stats.trips, `${stats.openTrips} open and upcoming`, null],
    ["Bookings", stats.bookings, `${stats.confirmed} confirmed · ${currency(stats.bookingsValue)}`, "bookings"],
    ["Trails", stats.trails, "In the catalog", "trails"],
    ["Reviews", stats.reviews, "From hikers after their trips", "reviews"],
  ];
  return (
    <>
      <PageHeader title="Admin overview" description="Everything on AkyatPH at a glance." />
      <main id="op-main" className="op-body">
        <Loading data={stats}>
          {stats?.pending > 0 && (
            <p className="op-notice">
              {plural(stats.pending, "operator")} {stats.pending === 1 ? "is" : "are"} waiting for verification.
              <button type="button" className="op-btn secondary sm" onClick={() => navigate({ page: "operators" })}>
                Review operators
              </button>
            </p>
          )}
          <div className="op-stats" style={{ marginTop: 16 }}>
            {cards?.map(([label, value, note, page], i) => (
              <section key={label} className="op-card pad op-stat op-enter" style={{ "--i": i }}>
                <p className="op-eyebrow">{label}</p>
                <p className="op-stat-num">{value}</p>
                <p className="op-stat-note">
                  {page ? (
                    <button type="button" className="op-link" onClick={() => navigate({ page })}>
                      {note}
                    </button>
                  ) : (
                    note
                  )}
                </p>
              </section>
            ))}
          </div>
        </Loading>
      </main>
    </>
  );
}

// ── Operators ──

function Operators({ request, navigate, onError, onToast }) {
  const [operators, setOperators] = useApi(request, "/api/admin/operators", onError);
  const [busy, setBusy] = useState(null);
  async function setVerified(op, verified) {
    setBusy(op.id);
    try {
      const updated = await request(`/api/admin/operators/${op.id}`, { method: "PUT", body: { verified } });
      setOperators((list) => list.map((o) => (o.id === op.id ? { ...o, ...updated } : o)));
      onToast(verified ? `${op.name} is verified and can publish.` : `${op.name} can no longer publish.`);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(null);
    }
  }
  return (
    <>
      <PageHeader
        crumbs={crumbs("Operators")}
        navigate={navigate}
        title="Operators"
        description="New operators can only save drafts until you verify them. Verified operators can publish expeditions."
      />
      <main id="op-main" className="op-body">
        <section className="op-card">
          <Loading data={operators}>
            {operators?.length ? (
              <div className="op-table-wrap">
                <table className="op-table ad-table">
                  <thead>
                    <tr>
                      <th>Operator</th>
                      <th>Joined</th>
                      <th>Expeditions</th>
                      <th>Status</th>
                      <th>
                        <span className="rv-sr">Action</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {operators.map((op) => (
                      <tr key={op.id}>
                        <td data-label="Operator">
                          <p className="op-cell-strong">{op.name}</p>
                          <p className="op-cell-sub">{op.email}</p>
                        </td>
                        <td className="op-cell-sub" data-label="Joined">{dateLabel(manilaDay(op.createdAt))}</td>
                        <td data-label="Expeditions">{op.trips}</td>
                        <td data-label="Status">{op.verified ? <Pill tone="success">Verified</Pill> : <Pill tone="warning">Pending</Pill>}</td>
                        <td>
                          <button
                            type="button"
                            className={`op-btn sm ${op.verified ? "secondary" : "primary"}`}
                            disabled={busy === op.id}
                            onClick={() => setVerified(op, !op.verified)}
                          >
                            {op.verified ? "Revoke" : "Verify"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="No operators yet">Operators appear here when they sign up with “Run tours”.</EmptyState>
            )}
          </Loading>
        </section>
      </main>
    </>
  );
}

// ── Trails ──

const BLANK_TRAIL = { name: "", route: "", location: "", province: "", masl: "", level: "", typicalDays: 1, image: "", description: "" };

function TrailForm({ trail, busy, error, onSave, onClose }) {
  const [form, setForm] = useState(trail ? { ...trail, image: trail.image ?? "" } : BLANK_TRAIL);
  const set = (key, number = false) => (event) =>
    setForm((f) => ({ ...f, [key]: number && event.target.value !== "" ? Number(event.target.value) : event.target.value }));
  const text = (key, label, max) => (
    <Field label={label} id={`trail-${key}`}>
      <input id={`trail-${key}`} className="op-input" required maxLength={max} value={form[key]} onChange={set(key)} />
    </Field>
  );
  return (
    <Dialog
      title={trail ? `Edit ${trailName(trail)}` : "Add a trail"}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="op-btn secondary" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button className="op-btn primary" form="trail-form" disabled={busy}>
            {busy ? "Saving…" : trail ? "Save trail" : "Add trail"}
          </button>
        </>
      }
    >
      <form
        id="trail-form"
        className="op-form-main"
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault();
          const { code, rating, reviews, ...fields } = form;
          onSave(fields);
        }}
      >
        {text("name", "Mountain", 60)}
        {text("route", "Route", 60)}
        {text("location", "Town and province", 80)}
        {text("province", "Province (for the Discover filter)", 40)}
        <Field label="Summit height (MASL)" id="trail-masl">
          <input id="trail-masl" className="op-input" type="number" min={1} max={9000} required value={form.masl} onChange={set("masl", true)} />
        </Field>
        <Field label="Difficulty (1–9)" id="trail-level">
          <input id="trail-level" className="op-input" type="number" min={1} max={9} required value={form.level} onChange={set("level", true)} />
        </Field>
        <Field label="Usual length" id="trail-days">
          <select id="trail-days" className="op-input" value={form.typicalDays} onChange={set("typicalDays", true)}>
            <option value={1}>Day hike</option>
            <option value={2}>2 days</option>
            <option value={3}>3 days</option>
          </select>
        </Field>
        <Field label="Photo" id="trail-image" hint="Photos bundled with the app. Without one, the trail shows a green placeholder.">
          <select id="trail-image" className="op-input" value={form.image} onChange={set("image")}>
            <option value="">No photo</option>
            {TRAIL_PHOTOS.map((p) => (
              <option key={p} value={p}>
                {p.replace(/\.jpg$/, "").replaceAll("-", " ")}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Description" id="trail-description">
          <textarea id="trail-description" className="op-input" rows={3} required maxLength={400} value={form.description} onChange={set("description")} />
        </Field>
        {error && (
          <p className="op-form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}

function Trails({ request, navigate, onError, onToast, onTrailsChanged }) {
  const [list, setList] = useApi(request, "/api/trails", onError);
  const [editing, setEditing] = useState(null); // a trail, "new", or null
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(action) {
    setBusy(true);
    setError("");
    try {
      await action();
      onTrailsChanged();
      return true;
    } catch (e) {
      if (e.status === 401) onError(e);
      else setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const save = (fields) =>
    run(async () => {
      const isNew = editing === "new";
      const saved = await request(isNew ? "/api/admin/trails" : `/api/admin/trails/${editing.code}`, {
        method: isNew ? "POST" : "PUT",
        body: fields,
      });
      setList((l) => (isNew ? [...l, saved] : l.map((t) => (t.code === saved.code ? saved : t))));
      setEditing(null);
      onToast(isNew ? "Trail added. Operators can plan it now." : "Trail saved.");
    });
  const remove = () =>
    run(async () => {
      await request(`/api/admin/trails/${removing.code}`, { method: "DELETE" });
      setList((l) => l.filter((t) => t.code !== removing.code));
      setRemoving(null);
      onToast("Trail deleted.");
    });

  return (
    <>
      <PageHeader
        crumbs={crumbs("Trails")}
        navigate={navigate}
        title="Trail catalog"
        description="The trails hikers see on Discover and operators can plan. A trail with expeditions can't be deleted."
        actions={
          <button
            type="button"
            className="op-btn primary"
            onClick={() => {
              setError("");
              setEditing("new");
            }}
          >
            <Plus size={16} aria-hidden="true" />
            Add trail
          </button>
        }
      />
      <main id="op-main" className="op-body">
        <Loading data={list}>
          <div className="op-trail-grid">
            {list?.map((trail, i) => (
              <article key={trail.code} className="op-card op-enter" style={{ "--i": i }}>
                <img className="op-trail-photo" src={trailPhoto(trail)} alt={trailName(trail)} loading="lazy" />
                <div className="op-trail-body">
                  <h3>{trailName(trail)}</h3>
                  <div className="op-chips">
                    <Masl masl={trail.masl} variant="lg" />
                    <Difficulty level={trail.level} />
                    {trail.reviews > 0 && (
                      <span className="op-chip">
                        ★ {trail.rating} · {plural(trail.reviews, "review")}
                      </span>
                    )}
                  </div>
                  <p className="op-cell-sub">{trail.location}</p>
                  <p>{trail.description}</p>
                  <div className="rv-actions" style={{ justifyContent: "flex-start" }}>
                    <button
                      type="button"
                      className="op-btn secondary sm"
                      onClick={() => {
                        setError("");
                        setEditing(trail);
                      }}
                    >
                      <Pencil size={14} aria-hidden="true" />
                      Edit
                    </button>
                    <button
                      type="button"
                      className="op-btn danger sm"
                      onClick={() => {
                        setError("");
                        setRemoving(trail);
                      }}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </Loading>
      </main>
      {editing && (
        <TrailForm
          trail={editing === "new" ? null : editing}
          busy={busy}
          error={error}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}
      {removing && (
        <Dialog
          title="Delete this trail?"
          busy={busy}
          onClose={() => setRemoving(null)}
          footer={
            <>
              <button type="button" className="op-btn secondary" disabled={busy} onClick={() => setRemoving(null)}>
                Keep it
              </button>
              <button type="button" className="op-btn danger-solid" disabled={busy} onClick={remove}>
                {busy ? "Deleting…" : "Delete trail"}
              </button>
            </>
          }
        >
          <p>
            <strong>{trailName(removing)}</strong> will disappear from Discover and the operators' trail library. This
            can&apos;t be undone.
          </p>
          {error && (
            <p className="op-form-error" role="alert" style={{ marginTop: 0 }}>
              {error}
            </p>
          )}
        </Dialog>
      )}
    </>
  );
}

// ── Bookings ──

function Bookings({ request, navigate, onError, onToast }) {
  const [bookings, setBookings] = useApi(request, "/api/admin/bookings", onError);
  const [cancelling, setCancelling] = useState(null);
  const [busy, setBusy] = useState(false);
  async function cancel() {
    setBusy(true);
    try {
      await request(`/api/admin/bookings/${cancelling.id}/cancel`, { method: "POST", body: {} });
      setBookings((list) => list.map((b) => (b.id === cancelling.id ? { ...b, status: "Cancelled", cancelledBy: "admin" } : b)));
      onToast(`Booking ${cancelling.reference} cancelled. Its seats were released.`);
      setCancelling(null);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeader
        crumbs={crumbs("Bookings")}
        navigate={navigate}
        title="All bookings"
        description="The newest 200 bookings across every operator. Cancelling one releases its seats."
      />
      <main id="op-main" className="op-body">
        <section className="op-card">
          <Loading data={bookings}>
            {bookings?.length ? (
              <div className="op-table-wrap">
                <table className="op-table op-manifest ad-table">
                  <thead>
                    <tr>
                      <th>Booked by</th>
                      <th>Expedition</th>
                      <th>Hikers</th>
                      <th>Total</th>
                      <th>Status</th>
                      <th>
                        <span className="rv-sr">Action</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {bookings.map((b) => (
                      <tr key={b.id} className={b.status === "Cancelled" ? "muted" : ""}>
                        <td data-label="Booked by">
                          <p className="op-cell-strong">{b.bookedBy?.name ?? "Deleted account"}</p>
                          <p className="op-cell-sub">{b.reference}</p>
                        </td>
                        <td data-label="Expedition">
                          <p className="op-cell-strong">{b.trip?.title ?? "Deleted expedition"}</p>
                          <p className="op-cell-sub">
                            {b.trip ? dateLabel(b.trip.date) : ""} · {b.operator ?? "Unknown operator"}
                          </p>
                        </td>
                        <td data-label="Hikers">
                          <p className="op-cell-strong">{plural(b.seats, "seat")}</p>
                          <p className="op-cell-sub op-wrap">{b.hikers.join(", ")}</p>
                        </td>
                        <td data-label="Total">{currency(b.total)}</td>
                        <td data-label="Status">
                          {b.status === "Confirmed" ? (
                            <Pill tone="success">Confirmed</Pill>
                          ) : (
                            <Pill tone={b.cancelledBy === "hiker" ? "neutral" : "danger"}>
                              Cancelled{b.cancelledBy ? ` by ${b.cancelledBy === "admin" ? "AkyatPH" : b.cancelledBy}` : ""}
                            </Pill>
                          )}
                        </td>
                        <td>
                          {b.status === "Confirmed" && (
                            <button type="button" className="op-btn danger sm" onClick={() => setCancelling(b)}>
                              Cancel
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="No bookings yet">Bookings appear here as hikers book trips.</EmptyState>
            )}
          </Loading>
        </section>
      </main>
      {cancelling && (
        <Dialog
          title="Cancel this booking?"
          busy={busy}
          onClose={() => setCancelling(null)}
          footer={
            <>
              <button type="button" className="op-btn secondary" disabled={busy} onClick={() => setCancelling(null)}>
                Keep it
              </button>
              <button type="button" className="op-btn danger-solid" disabled={busy} onClick={cancel}>
                {busy ? "Cancelling…" : "Cancel booking"}
              </button>
            </>
          }
        >
          <p>
            {cancelling.bookedBy?.name ?? "This hiker"}&apos;s {plural(cancelling.seats, "seat")} on{" "}
            <strong>{cancelling.trip?.title}</strong> will be released. The hiker sees it as cancelled by AkyatPH.
          </p>
        </Dialog>
      )}
    </>
  );
}

// ── Reviews ──

function Reviews({ request, navigate, onError, onToast }) {
  const [reviews, setReviews] = useApi(request, "/api/admin/reviews", onError);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  async function remove() {
    setBusy(true);
    try {
      await request(`/api/reviews/${removing.id}`, { method: "DELETE" });
      setReviews((list) => list.filter((r) => r.id !== removing.id));
      onToast("Review removed.");
      setRemoving(null);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeader
        crumbs={crumbs("Reviews")}
        navigate={navigate}
        title="Reviews"
        description="Every hiker review, newest first. Remove one that breaks the rules; it disappears from the trail page."
      />
      <main id="op-main" className="op-body">
        <section className="op-card pad">
          <Loading data={reviews}>
            {reviews?.length ? (
              reviews.map((r) => (
                <ReviewCard key={r.id} review={r} showTrip>
                  <div className="rv-actions">
                    <button type="button" className="op-btn danger sm" onClick={() => setRemoving(r)}>
                      <Trash2 size={14} aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                </ReviewCard>
              ))
            ) : (
              <EmptyState title="No reviews yet">Hikers can review a trip after it ends.</EmptyState>
            )}
          </Loading>
        </section>
      </main>
      {removing && (
        <Dialog
          title="Remove this review?"
          busy={busy}
          onClose={() => setRemoving(null)}
          footer={
            <>
              <button type="button" className="op-btn secondary" disabled={busy} onClick={() => setRemoving(null)}>
                Keep it
              </button>
              <button type="button" className="op-btn danger-solid" disabled={busy} onClick={remove}>
                {busy ? "Removing…" : "Remove review"}
              </button>
            </>
          }
        >
          <p>
            {removing.hiker ?? "This hiker"}&apos;s {removing.rating}-star review disappears from the trail page and the
            operator&apos;s reviews. This can&apos;t be undone.
          </p>
        </Dialog>
      )}
    </>
  );
}

export function AdminPortal(props) {
  const { route } = props;
  const pages = { overview: Overview, operators: Operators, trails: Trails, bookings: Bookings, reviews: Reviews };
  const Page = pages[route.page] ?? Overview;
  return (
    <Shell user={props.user} page={route.page} navigate={props.navigate} onLogout={props.onLogout} onDiscover={props.onDiscover}>
      {props.error && (
        <p className="op-notice op-verify" role="alert">
          {props.error}
          <button type="button" className="op-btn secondary sm" onClick={props.clearError}>
            Dismiss
          </button>
        </p>
      )}
      <Page key={route.page} {...props} />
    </Shell>
  );
}
