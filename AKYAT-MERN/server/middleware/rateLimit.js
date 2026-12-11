/** Allows `max` requests per IP in each `windowMs`, then answers 429 until the window ends. */
// shortcut: counts in this process's memory and resets on restart; use a shared store (e.g. Redis) when running more than one server.
// Behind a reverse proxy, set app.set("trust proxy", ...) so req.ip is the client, not the proxy.
export function rateLimit({ max, windowMs }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    if (hits.size > 10000) for (const [ip, h] of hits) if (h.resetAt <= now) hits.delete(ip);
    let h = hits.get(req.ip);
    if (!h || h.resetAt <= now) hits.set(req.ip, (h = { count: 0, resetAt: now + windowMs }));
    if (++h.count > max) {
      res.set("Retry-After", String(Math.ceil((h.resetAt - now) / 1000)));
      return res.status(429).json({ error: "Too many attempts. Wait a few minutes and try again." });
    }
    next();
  };
}
