
const MARKET_INSTRUMENTS = [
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
      error: "API key not configured"
    });
  }

  try {
    const symbols = MARKET_INSTRUMENTS
      .map(item => item.symbol)
      .join(",");

    const url = new URL(
      "https://api.twelvedata.com/quote"
    );

    url.searchParams.set("symbol", symbols);
    url.searchParams.set("apikey", apiKey);

    const response = await fetch(url);
    const data = await response.json();

    if (!response.ok) {
      return res.status(502).json({
        error: "Market data request failed"
      });
    }

    const results = MARKET_INSTRUMENTS.map(item => {
      const quote = data[item.symbol];

      if (
        !quote ||
        quote.status === "error" ||
        !Number.isFinite(Number(quote.close))
      ) {
        return {
          ...item,
          status: "unavailable",
          message: quote?.message || "Quote unavailable"
        };
      }

      return {
        id: item.id,
        symbol: item.symbol,
        status: "ok",
        close: Number(quote.close),
        change: quote.change,
        percent_change: quote.percent_change,
        currency: quote.currency || item.currency,
        datetime: quote.datetime || null
      };
    });

    res.setHeader(
      "Cache-Control",
      "s-maxage=300, stale-while-revalidate=600"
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
