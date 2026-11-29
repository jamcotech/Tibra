export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const couriers = [
      {
        providerId: 'tcs',
        displayName: 'TCS Express Pakistan',
        isConfigured: Boolean(process.env.TCS_API_KEY && process.env.TCS_CLIENT_ID),
        webhookUrl: 'https://www.tibranaturals.com/api/webhooks/courier?provider=tcs',
        requiredEnv: 'TCS_API_KEY, TCS_CLIENT_ID, TCS_COST_CENTER',
        mode: (process.env.TCS_API_KEY && process.env.TCS_CLIENT_ID) ? 'Live API Connected' : 'Manual / Fallback Dispatch Mode'
      },
      {
        providerId: 'postex',
        displayName: 'PostEx Logistics',
        isConfigured: Boolean(process.env.POSTEX_API_TOKEN),
        webhookUrl: 'https://www.tibranaturals.com/api/webhooks/courier?provider=postex',
        requiredEnv: 'POSTEX_API_TOKEN, POSTEX_PICKUP_CODE',
        mode: process.env.POSTEX_API_TOKEN ? 'Live API Connected' : 'Manual / Fallback Dispatch Mode'
      },
      {
        providerId: 'leopards',
        displayName: 'Leopards Courier Service',
        isConfigured: Boolean(process.env.LEOPARDS_API_KEY),
        webhookUrl: 'https://www.tibranaturals.com/api/webhooks/courier?provider=leopards',
        requiredEnv: 'LEOPARDS_API_KEY, LEOPARDS_PASSWORD',
        mode: process.env.LEOPARDS_API_KEY ? 'Live API Connected' : 'Manual / Fallback Dispatch Mode'
      },
      {
        providerId: 'manual',
        displayName: 'Manual Dispatch / Own Rider',
        isConfigured: true,
        webhookUrl: 'https://www.tibranaturals.com/api/webhooks/courier?provider=manual',
        requiredEnv: 'None (Standard direct entry mode)',
        mode: 'Standard Direct Dispatch Mode'
      }
    ];

    return res.status(200).json({
      success: true,
      couriers
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Server error'
    });
  }
}
