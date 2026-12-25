import {
  buildResolutionCandidates,
  deriveSocketServerUrl,
  extractHostname,
  isHttpsUrl,
  isNetworkOrTimeoutError,
  isUsableLanHost,
  normalizeApiUrl,
} from '../src/api/urlResolver';

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

// 1. Production HTTPS API configuration is strictly preserved without LAN IP injection
assertEqual(
  buildResolutionCandidates({
    configuredApiUrl: 'https://vitlojas.com/api/v1',
    savedUrl: 'http://192.168.1.99:5000',
    detectedHost: '192.168.1.23',
    fallbackHost: '192.168.29.14',
    cloudTunnelUrl: 'https://old-tunnel.loca.lt',
    apiPort: '5000',
    isWeb: false,
  }),
  ['https://vitlojas.com/api/v1'],
  'Production HTTPS API config must exclude LAN/tunnel candidates'
);
assertEqual(isHttpsUrl('https://vitlojas.com/api/v1'), true, 'HTTPS URL detected');
assertEqual(isHttpsUrl('http://192.168.1.23:5000/api/v1'), false, 'HTTP LAN URL detected as non-HTTPS');

// 2. Physical Android host filtering rejects loopback & Expo tunnel domains
assertEqual(isUsableLanHost('192.168.1.23'), true, 'Valid LAN IPv4 accepted');
assertEqual(isUsableLanHost('localhost'), false, 'localhost rejected for physical device');
assertEqual(isUsableLanHost('127.0.0.1'), false, '127.0.0.1 rejected for physical device');
assertEqual(isUsableLanHost('0.0.0.0'), false, '0.0.0.0 rejected for physical device');
assertEqual(isUsableLanHost('abc-xyz.exp.direct'), false, 'Expo tunnel host rejected for API port');

// 3. Host extraction & URL normalization
assertEqual(extractHostname('exp://192.168.1.23:8081'), '192.168.1.23', 'Extract Metro host IP from exp URI');
assertEqual(extractHostname('192.168.1.23:8081'), '192.168.1.23', 'Extract Metro host IP from hostUri');
assertEqual(
  normalizeApiUrl('192.168.1.23', { isWeb: false, detectedHost: '192.168.1.23', apiPort: '5000' }),
  'http://192.168.1.23:5000/api/v1',
  'Bare LAN IP normalized with default API port & /api/v1'
);
assertEqual(
  normalizeApiUrl('https://vitlojas.com/', { isWeb: false, detectedHost: '192.168.1.23', apiPort: '5000' }),
  'https://vitlojas.com/api/v1',
  'HTTPS domain normalized cleanly without port 5000'
);

// 4. Local development candidate ordering & deduplication
assertEqual(
  buildResolutionCandidates({
    configuredApiUrl: 'http://192.168.1.23:5000/api/v1',
    savedUrl: 'http://192.168.1.50:5000',
    detectedHost: '192.168.1.23',
    fallbackHost: '192.168.1.23',
    cloudTunnelUrl: '',
    apiPort: '5000',
    isWeb: false,
  }),
  ['http://192.168.1.50:5000/api/v1', 'http://192.168.1.23:5000/api/v1'],
  'Candidates ordered & deduplicated'
);

// 5. Socket.IO server URL derivation matches both LAN and HTTPS API URLs
assertEqual(
  deriveSocketServerUrl('http://192.168.1.23:5000/api/v1'),
  'http://192.168.1.23:5000',
  'Socket URL strips /api/v1 for LAN Gateway'
);
assertEqual(
  deriveSocketServerUrl('https://vitlojas.com/api/v1'),
  'https://vitlojas.com',
  'Socket URL strips /api/v1 for production domain'
);

// 6. Network/timeout detection helper
assertEqual(isNetworkOrTimeoutError({ code: 'ERR_NETWORK' }), true, 'Detects ERR_NETWORK');
assertEqual(isNetworkOrTimeoutError({ message: 'Network Error' }), true, 'Detects Axios Network Error');
assertEqual(isNetworkOrTimeoutError({ response: { status: 401 } }), false, 'HTTP 401 is not a network error');

console.log('✓ PASS: mobile apiConnectivity unit tests');
