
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

  const symbol = String(req.query.symbol || "AAPL");

  if (!/^[A-Za-z0-9.-]{1,20}$/.test(symbol)) {
    return res.status(400).json({
      error: "Invalid stock symbol"
    });
  }

  try {
    const url = new URL(
      "https://api.twelvedata.com/quote"
    );

    url.searchParams.set("symbol", symbol);
    url.searchParams.set("apikey", apiKey);

    const response = await fetch(url);
    const data = await response.json();

    if (!response.ok || data.status === "error") {
      return res.status(502).json({
        error: data.message || "Market data request failed"
      });
    }

    res.setHeader(
      "Cache-Control",
      "s-maxage=30, stale-while-revalidate=30"
    );

    return res.status(200).json(data);

  } catch (error) {
    return res.status(500).json({
      error: "Unable to retrieve market data"
    });
  }
}
