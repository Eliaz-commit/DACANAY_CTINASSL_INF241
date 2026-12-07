import React, { useState } from "react";
import { Star } from "lucide-react";
import { dateLabel, manilaDay } from "./data";
import "./reviews.css";

// Reviews, as the capstone shows them: stars, the hiker's words, and the operator's reply.

const dateOf = (timestamp) => dateLabel(manilaDay(timestamp));

export function Stars({ rating, size = 16 }) {
  return (
    <span className="rv-stars" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} aria-hidden="true" className={n <= Math.round(rating) ? "on" : ""} />
      ))}
    </span>
  );
}

/** One review. `children` holds the actions the viewer may take (edit, reply, remove). */
export function ReviewCard({ review, showTrip = false, children }) {
  return (
    <article className="rv-card">
      <div className="rv-head">
        <Stars rating={review.rating} />
        <span className="rv-meta">
          {review.hiker !== undefined && <strong>{review.hiker ?? "Deleted account"}</strong>}
          {dateOf(review.createdAt)}
          {showTrip && review.trip && <> · {review.trip.title}</>}
          {review.operator && <> · {review.operator}</>}
        </span>
      </div>
      <p className="rv-body">{review.body}</p>
      {review.reply && (
        <div className="rv-reply">
          <p className="op-eyebrow">Reply from the operator</p>
          <p>{review.reply}</p>
        </div>
      )}
      {children}
    </article>
  );
}

/** Star picker and text box for writing or editing a review. */
export function ReviewForm({ initial, busy, error, onSubmit, onCancel }) {
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [body, setBody] = useState(initial?.body ?? "");
  return (
    <form
      className="rv-form"
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({ rating, body });
      }}
    >
      <fieldset className="rv-picker">
        <legend>Your rating</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={n <= rating ? "on" : ""}>
            <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} required />
            <Star size={26} aria-hidden="true" />
            <span className="rv-sr">
              {n} {n === 1 ? "star" : "stars"}
            </span>
          </label>
        ))}
      </fieldset>
      <label className="rv-label" htmlFor="review-body">
        Your review
      </label>
      <textarea
        id="review-body"
        className="op-input"
        rows={4}
        maxLength={1000}
        required
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder="The guides, the trail, the view at the top…"
      />
      {error && (
        <p className="op-form-error" role="alert">
          {error}
        </p>
      )}
      <div className="rv-actions">
        {onCancel && (
          <button type="button" className="op-btn secondary sm" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
        )}
        <button className="op-btn primary sm" disabled={busy}>
          {busy ? "Saving…" : initial ? "Save review" : "Post review"}
        </button>
      </div>
    </form>
  );
}

/** Average and count, e.g. "★ 4.5 · 3 reviews". */
export function RatingSummary({ rating, count }) {
  if (!count) return <p className="hk-muted">No reviews yet.</p>;
  return (
    <p className="rv-summary">
      <Stars rating={rating} size={18} />
      <strong>{rating}</strong> · {count} {count === 1 ? "review" : "reviews"}
    </p>
  );
}
