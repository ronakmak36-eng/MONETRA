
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
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const apiKey = process.env.TWELVE_DATA_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "Market data API key is not configured"
    });
  }

  try {
    const results = await Promise.all(
      MARKET_INSTRUMENTS.map(async instrument => {
        try {
          const url = new URL(
            "https://api.twelvedata.com/quote"
          );

          url.searchParams.set("symbol", instrument.symbol);
          url.searchParams.set("apikey", apiKey);

          const response = await fetch(url, {
            signal: AbortSignal.timeout(12000)
          });

          const data = await response.json();

          if (
            !response.ok ||
            data.status === "error" ||
            data.code
          ) {
            return {
              id: instrument.id,
              symbol: instrument.symbol,
              status: "unavailable",
              message: data.message || "Quote unavailable"
            };
          }

          const close = Number(data.close);

          if (!Number.isFinite(close)) {
            return {
              id: instrument.id,
              symbol: instrument.symbol,
              status: "unavailable",
              message: "No valid price returned"
            };
          }

          return {
            id: instrument.id,
            symbol: data.symbol || instrument.symbol,
            status: "ok",
            close,
            change: data.change,
            percent_change: data.percent_change,
            currency: data.currency || instrument.currency,
            datetime: data.datetime || null
          };

        } catch (error) {
          return {
            id: instrument.id,
            symbol: instrument.symbol,
            status: "unavailable",
            message: "Provider request failed"
          };
        }
      })
    );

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
      error: "Unable to retrieve global market data"
    });
  }
}
