import { afterEach, expect, it, vi } from 'vitest';
import { GitHubAuthService } from '../GitHubAuthService';

vi.mock('../../main-process/nativeMessage', () => ({ nativeMessage: (key: string) => key }));

afterEach(() => {
  vi.restoreAllMocks();
});

it('requests workflow access in the GitHub device authorization form', async () => {
  const request = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    Response.json({
      device_code: 'device-code',
      user_code: 'ABCD-1234',
      verification_uri: 'https://github.example.test/login/device',
    }),
  );

  await new GitHubAuthService().startDeviceFlow('desktop-client', 'github.example.test');

  expect(request).toHaveBeenCalledOnce();
  const [url, options] = request.mock.calls[0];
  expect(url).toBe('https://github.example.test/login/device/code');
  expect(options?.method).toBe('POST');
  expect(Object.fromEntries(new URLSearchParams(String(options?.body)))).toEqual({
    client_id: 'desktop-client',
    scope: 'repo read:user workflow',
  });
});
