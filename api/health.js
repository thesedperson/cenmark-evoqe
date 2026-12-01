export default async function handler(req, res) {
  res.status(200).json({
    ok: true,
    configured: {
      GEMINI_API_KEY: Boolean(process.env.GEMINI_API_KEY),
      DATA_GOV_IN_API_KEY: Boolean(process.env.DATA_GOV_IN_API_KEY),
      COPERNICUS_CLIENT_ID: Boolean(process.env.COPERNICUS_CLIENT_ID),
      COPERNICUS_CLIENT_SECRET: Boolean(process.env.COPERNICUS_CLIENT_SECRET),
    },
  });
}
