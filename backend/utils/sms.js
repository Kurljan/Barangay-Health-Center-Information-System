'use strict';
require('dotenv').config();
const https = require('https');
const { getActiveConfig } = require('./configHelper');

/**
 * Normalizes Philippine mobile numbers to E.164 (+639XXXXXXXXX) for TextBee / Smart / Globe / DITO
 */
function normalizePhNumber(raw) {
  if (!raw) return '';
  const cleaned = String(raw).replace(/[\s\-()]/g, '').trim();
  if (cleaned.startsWith('09') && cleaned.length === 11) {
    return '+63' + cleaned.slice(1);
  }
  if (cleaned.startsWith('9') && cleaned.length === 10) {
    return '+63' + cleaned;
  }
  if (cleaned.startsWith('639') && cleaned.length === 12) {
    return '+' + cleaned;
  }
  return cleaned;
}

/**
 * Helper to make HTTPS POST JSON requests
 */
function httpsPostJson(urlStr, headers, payload) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const bodyData = JSON.stringify(payload);
    const req = https.request({
      hostname: url.hostname,
      port: url.port || 443,
      path: url.pathname + url.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(bodyData),
        ...headers,
      },
    }, (res) => {
      let rawData = '';
      res.on('data', (chunk) => { rawData += chunk; });
      res.on('end', () => {
        let parsed = rawData;
        try { parsed = JSON.parse(rawData); } catch (e) {}
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ statusCode: res.statusCode, data: parsed });
        } else {
          const errMsg = (parsed && (parsed.message || parsed.error))
            ? (Array.isArray(parsed.message) ? parsed.message.join(', ') : (parsed.message || parsed.error))
            : `HTTP ${res.statusCode}: ${rawData}`;
          reject(new Error(errMsg));
        }
      });
    });
    req.on('error', (err) => reject(err));
    req.write(bodyData);
    req.end();
  });
}

/**
 * Send an SMS message via TextBee (or Semaphore fallback)
 */
async function sendSms({ to, message, customConfig }) {
  const active = customConfig || (await getActiveConfig()).sms;
  if (!customConfig && !active.enabled) {
    return { disabled: true, message: 'SMS Gateway is disabled in settings.' };
  }

  const apiKey = (active.apiKey || process.env.TEXTBEE_API_KEY || process.env.SEMAPHORE_API_KEY || '').trim();
  const deviceId = (active.deviceId || active.senderName || process.env.TEXTBEE_DEVICE_ID || process.env.SEMAPHORE_SENDER_NAME || '').trim();

  if (!apiKey) {
    throw new Error('SMS API Key is not configured.');
  }

  const recipient = normalizePhNumber(to);
  if (!recipient || recipient.length < 10) {
    throw new Error('Please provide a valid Philippine mobile number (e.g. 09171234567 or +639171234567).');
  }

  // Detect TextBee (API key starts with txb_ or 24-hex deviceId is provided)
  const isTextBee = apiKey.startsWith('txb_') || /^[a-f0-9]{24}$/i.test(deviceId);

  if (isTextBee) {
    if (!deviceId || deviceId === 'BHIS') {
      throw new Error('TextBee Device ID is required in the Device ID / Sender Name field.');
    }
    const simSubscriptionId = Number(active.simSubscriptionId || process.env.TEXTBEE_SIM_SUBSCRIPTION_ID || 2);
    const endpoint = `https://api.textbee.dev/api/v1/gateway/devices/${encodeURIComponent(deviceId)}/send-sms`;
    const payload = {
      recipients: [recipient],
      message: String(message || '').trim(),
      simSubscriptionId,
    };
    const response = await httpsPostJson(
      endpoint,
      { 'x-api-key': apiKey },
      payload
    );
    return {
      success: true,
      provider: 'TextBee',
      recipient,
      message: `SMS successfully sent via TextBee (Smart) to ${recipient}!`,
      response: response.data,
    };
  }

  // Fallback: Semaphore PH API
  const endpoint = 'https://api.semaphore.co/api/v4/messages';
  const payload = {
    apikey: apiKey,
    number: recipient,
    message: String(message || '').trim(),
  };
  if (deviceId && deviceId !== 'SEMAPHORE') {
    payload.sendername = deviceId;
  }
  const response = await httpsPostJson(endpoint, {}, payload);
  return {
    success: true,
    provider: 'Semaphore',
    recipient,
    message: `SMS successfully sent via Semaphore to ${recipient}!`,
    response: response.data,
  };
}

module.exports = {
  sendSms,
  normalizePhNumber,
};

