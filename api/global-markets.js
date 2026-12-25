
const INDEX_INSTRUMENTS = [
  {
    id: "sp500",
    symbol: "SPX",
    eulerpoolId: "sp500",
    currency: "USD"
  },
  {
    id: "nasdaq",
    symbol: "IXIC",
    eulerpoolId: "^IXIC",
    currency: "USD"
  },
  {
    id: "nifty",
    symbol: "NIFTY",
    eulerpoolId: "nifty50",
    currency: "INR"
  },
  {
    id: "sensex",
    symbol: "SENSEX",
    eulerpoolId: "sensex",
    currency: "INR"
  }
];

const MARKET_INSTRUMENTS = [
  { id: "usdinr", symbol: "USD/INR", currency: "INR" },
  { id: "eurusd", symbol: "EUR/USD", currency: "USD" },
  { id: "gold", symbol: "XAU/USD", currency: "USD" }
];

function unavailable(item, message) {
  return {
    id: item.id,
    symbol: item.symbol,
    currency: item.currency,
    status: "unavailable",
    message: message || "Quote unavailable"
  };
}

async function getEulerpoolIndex(item, apiKey) {
  if (!apiKey) {
    return unavailable(item, "Eulerpool key not configured");
  }

  try {
    const url =
      "https://api.eulerpool.com/api/1/index/quotes/" +
      encodeURIComponent(item.eulerpoolId);

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json"
      }
    });

    const data = await response.json();

    if (!response.ok || data.error) {
      return unavailable(
        item,
        data.message || `Eulerpool error (${response.status})`
      );
    }

    const latest = data.latest || data.quotes || {};
    const price = Number(latest.price);

    if (!Number.isFinite(price)) {
      return unavailable(item, "Index price unavailable");
    }

    return {
      id: item.id,
      symbol: item.symbol,
      status: "ok",
      close: price,
      currency: data.currency || item.currency,
      datetime: latest.timestamp
        ? new Date(latest.timestamp).toISOString()
        : null,
      source: "Eulerpool",
      data_type: "daily_index_level"
    };

  } catch (error) {
    return unavailable(item, "Eulerpool connection failed");
  }
}

async function getTwelveDataMarkets(apiKey) {
  if (!apiKey) {
    return MARKET_INSTRUMENTS.map(item =>
      unavailable(item, "Twelve Data key not configured")
    );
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

    const response = await fetch(url.toString());

    const data = await response.json();

    if (response.status === 429) {
      return MARKET_INSTRUMENTS.map(item =>
        unavailable(
          item,
          "Twelve Data rate limit reached. Try again later."
        )
      );
    }

    if (!response.ok) {
      return MARKET_INSTRUMENTS.map(item =>
        unavailable(
          item,
          `Twelve Data error (${response.status})`
        )
      );
    }

    return MARKET_INSTRUMENTS.map(item => {
      const quote = data[item.symbol];

      if (
        !quote ||
        quote.status === "error" ||
        quote.code ||
        quote.close == null ||
        !Number.isFinite(Number(quote.close))
      ) {
        return unavailable(
          item,
          quote?.message || data.message || "Quote unavailable"
        );
      }

      return {
        id: item.id,
        symbol: item.symbol,
        status: "ok",
        close: Number(quote.close),
        change: quote.change ?? null,
        percent_change: quote.percent_change ?? null,
        currency: quote.currency || item.currency,
        datetime: quote.datetime || null,
        source: "Twelve Data"
      };
    });

  } catch (error) {
    return MARKET_INSTRUMENTS.map(item =>
      unavailable(item, "Twelve Data connection failed")
    );
  }
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const eulerpoolKey = process.env.EULERPOOL_API_KEY;
  const twelveDataKey = process.env.TWELVE_DATA_API_KEY;

  try {
    const [indexResults, marketResults] = await Promise.all([
      Promise.all(
        INDEX_INSTRUMENTS.map(item =>
          getEulerpoolIndex(item, eulerpoolKey)
        )
      ),
      getTwelveDataMarkets(twelveDataKey)
    ]);

    const results = [
      ...indexResults,
      ...marketResults
    ];

    // Cache successful responses briefly.
    // Avoid caching a response containing provider failures.
    const allAvailable = results.every(
      item => item.status === "ok"
    );

    res.setHeader(
      "Cache-Control",
      allAvailable
        ? "s-maxage=120, stale-while-revalidate=300"
        : "no-store"
    );

    return res.status(200).json({
      source: "MONETRA Market Intelligence",
      checked_at: new Date().toISOString(),
      results
    });

  } catch (error) {
    return res.status(500).json({
      error: "Unable to retrieve global market data"
    });
  }
}
