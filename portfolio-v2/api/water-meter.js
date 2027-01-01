// Shared record for water-meter.html
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const PIN = process.env.WATER_PIN;
const KEY = "water-meter";

async function redis(command) {
  const r = await fetch(URL_, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify(command),
  });
  const data = await r.json();
  if (!r.ok || data.error) throw new Error(data.error || "Database error");
  return data.result;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  if (!URL_ || !TOKEN || !PIN) {
    return res.status(500).json({ error: "Setup is not finished" });
  }
  if (req.headers["x-pin"] !== encodeURIComponent(PIN)) {
    return res.status(401).json({ error: "Wrong passcode" });
  }

  try {
    const saved = await redis(["GET", KEY]);
    const state = saved ? JSON.parse(saved) : { on: false, lastOn: null, lastOff: null, history: [] };

    if (req.method === "POST") {
      const { on, clear } = req.body || {};
      if (clear === true) {
        state.history = [];
      } else if (typeof on !== "boolean") {
        return res.status(400).json({ error: "Bad request" });
      } else if (on !== state.on) {
        const now = Date.now();
        state.on = on;
        state[on ? "lastOn" : "lastOff"] = now;
        state.history = [{ on, at: now }, ...state.history].slice(0, 30);
      }
      await redis(["SET", KEY, JSON.stringify(state)]);
    }

    return res.status(200).json(state);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Could not reach the database" });
  }
};
