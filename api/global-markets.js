
const MARKET_INSTRUMENTS = [
  { id: "sp500", symbol: "SPX", currency: "USD" },
  { id: "nasdaq", symbol: "IXIC", currency: "USD" },
  { id: "nifty", symbol: "NIFTY:NSE", currency: "INR" },
  { id: "sensex", symbol: "SENSEX:BSE", currency: "INR" },
  { id: "usdinr", symbol: "USD/INR", currency: "INR" },
  { id: "eurusd", symbol: "EUR/USD", currency: "USD" },
  { id: "gold", symbol: "XAU/USD", currency: "USD" },
  { id: "crude", symbol: "WTI/USD", currency: "USD" }
];

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.TWELVE_DATA_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "API key not configured"
    });
  }

  try {
    const results = [];

    // Only six instruments per refresh.
    for (const instrument of MARKET_INSTRUMENTS.slice(0, 6)) {
      try {
        const url = new URL(
          "https://api.twelvedata.com/quote"
        );

        url.searchParams.set("symbol", instrument.symbol);
        url.searchParams.set("apikey", apiKey);

        const response = await fetch(url);
        const data = await response.json();

        if (
          !response.ok ||
          data.status === "error" ||
          data.code
        ) {
          results.push({
            ...instrument,
            status: "unavailable",
            message: data.message || "Quote unavailable"
          });
          continue;
        }

        const price = Number(data.close);

        if (!Number.isFinite(price)) {
          results.push({
            ...instrument,
            status: "unavailable",
            message: "No valid price returned"
          });
          continue;
        }

        results.push({
          id: instrument.id,
          symbol: data.symbol || instrument.symbol,
          status: "ok",
          close: price,
          change: data.change,
          percent_change: data.percent_change,
          currency: data.currency || instrument.currency,
          datetime: data.datetime || null
        });

      } catch (error) {
        results.push({
          ...instrument,
          status: "unavailable",
          message: "Request failed"
        });
      }
    }

    res.setHeader(
      "Cache-Control",
      "s-maxage=60, stale-while-revalidate=120"
    );

    return res.status(200).json({
      source: "Twelve Data",
      checked_at: new Date().toISOString(),
      results
    });

  } catch (error) {
    return res.status(500).json({
      error: "Unable to retrieve market data"
    });
  }
}
