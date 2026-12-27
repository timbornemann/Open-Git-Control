// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HostingConnection } from '@/types/hostingDtos';
import { HostingConnections } from './HostingConnections';
import { useHostingState } from './hostingState';

const mocks = vi.hoisted(() => ({ request: vi.fn<(operation: string, input?: unknown) => Promise<unknown>>(), openBrowser: vi.fn(), toast: vi.fn() }));
vi.mock('@/services/hostingClient', () => ({ hostingClient: { request: mocks.request } }));
vi.mock('@/services/appClient', () => ({ appClient: { openExternalUrl: mocks.openBrowser } }));
vi.mock('@/hooks/useAppToast', () => ({ useAppToast: () => mocks.toast }));

const account: HostingConnection = {
  id: 'enterprise-account',
  provider: 'github',
  label: 'Corporate GitHub',
  baseUrl: 'https://github.corp.example',
  apiBaseUrl: 'https://github.corp.example/api/v3',
  username: null,
  userId: null,
  authenticated: false,
  hasCredentials: false,
};
const identity = { username: 'actual-cli-user', host: 'github.corp.example' };
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('GitHub CLI account preview', () => {
  let host: HTMLDivElement;
  let root: Root;
  let accounts: HostingConnection[];
  const button = (label: string) => [...document.body.querySelectorAll<HTMLButtonElement>('button')].find((element) => element.textContent?.trim() === label);
  const click = async (element: Element | undefined) => {
    expect(element).toBeTruthy();
    await act(async () => (element as HTMLElement).click());
  };
  const enterClientId = (value: string) => {
    const input = [...document.body.querySelectorAll('label')].find((label) => label.textContent?.startsWith('OAuth Client ID'))?.querySelector('input');
    expect(input).toBeTruthy();
    act(() => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(input, value);
      input!.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const openCli = async () => {
    await click(button('Edit'));
    await click(button('Browser (OAuth)'));
    await click(button('GitHub CLI'));
  };
  const render = () => act(async () => root.render(createElement(HostingConnections)));

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    accounts = [{ ...account }];
    mocks.openBrowser.mockReset().mockResolvedValue({ success: true });
    mocks.toast.mockReset();
    useHostingState.setState({ connections: [], selected: null, section: 'connections', connectionFilter: '', revision: 0 });
    mocks.request.mockReset().mockImplementation(async (operation, input) => {
      if (operation === 'connections') return accounts;
      if (operation === 'saveConnection') return { ...account, ...(input as Record<string, unknown>) };
      if (operation === 'startDeviceLogin')
        return { deviceCode: 'temporary-device-code', userCode: 'ABCD-1234', verificationUri: account.baseUrl + '/login/device', interval: 5, expiresIn: 600 };
      if (operation === 'inspectCliLogin') return identity;
      if (operation === 'cancelAuth') return true;
      if (operation === 'loginWithCli') {
        accounts = [{ ...account, username: identity.username, userId: 'verified-user-id', authenticated: true, hasCredentials: true }];
        return accounts[0];
      }
      throw new Error(`The UI must not read CLI tokens or invoke unexpected operations: ${operation}`);
    });
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('shows only host and identity, and adopts the account only after explicit confirmation', async () => {
    await render();
    await openCli();
    expect(document.body.textContent).toContain('Use this GitHub CLI account:');
    expect(document.body.textContent).toContain('gh auth refresh');
    expect(document.body.textContent).toContain(identity.username);
    expect(document.body.textContent).toContain(identity.host);
    expect(mocks.request).toHaveBeenCalledWith('inspectCliLogin', { connectionId: account.id });
    expect(mocks.request.mock.calls.some(([operation]) => operation === 'loginWithCli')).toBe(false);
    expect([...document.body.querySelectorAll<HTMLInputElement>('input[type="password"]')].every((input) => input.value === '')).toBe(true);
    expect(mocks.request.mock.calls.map(([operation]) => operation)).toEqual(['connections', 'saveConnection', 'inspectCliLogin', 'connections']);
    await click(button('Connect this account'));
    expect(mocks.request).toHaveBeenCalledWith('loginWithCli', { connectionId: account.id, expectedUsername: identity.username });
    expect(mocks.request.mock.calls.filter(([operation]) => operation === 'saveConnection')).toHaveLength(1);
    expect(button('Connect this account')).toBeUndefined();
    expect(useHostingState.getState().connections[0]).toMatchObject({ username: identity.username, authenticated: true });
  });

  it('opens a new account dialog only when requested and cancels without saving a connection', async () => {
    await render();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await click(button('Add connection'));
    expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('Add connection');
    expect(document.body.textContent).toContain('“Contents” and “Workflows”');
    expect(document.querySelector<HTMLInputElement>('input[type="password"]')?.value).toBe('');
    await click(button('Cancel'));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(mocks.request.mock.calls.map(([operation]) => operation)).toEqual(['connections']);
  });

  it.each([undefined, 'previous-client'])('saves the entered client ID before device login (previous ID %s)', async (previous) => {
    const redirectUri = 'http://127.0.0.1:42873/oauth/callback';
    if (previous) accounts = [{ ...account, oauth: { clientId: previous, redirectUri } }];
    await render();
    await click(button('Edit'));
    if (!previous) await click(button('Browser (OAuth)'));
    expect(document.body.textContent).toContain('“workflow” scope');
    enterClientId('new-client');
    await click(button('Sign in in browser'));
    expect(mocks.request).toHaveBeenNthCalledWith(
      2,
      'saveConnection',
      expect.objectContaining({ oauth: expect.objectContaining({ clientId: 'new-client', redirectUri }) }),
    );
    expect(mocks.request).toHaveBeenNthCalledWith(3, 'startDeviceLogin', { connectionId: account.id });
    expect(document.body.textContent).toContain('ABCD-1234');
  });

  it('keeps the saved OAuth options when previewing a CLI account with a different client ID in the form', async () => {
    const oauth = { clientId: 'saved-client', redirectUri: 'http://127.0.0.1:42873/oauth/callback' };
    accounts = [{ ...account, oauth }];
    await render();
    await click(button('Edit'));
    enterClientId('unused-client');
    await click(button('GitHub CLI'));
    expect(mocks.request).toHaveBeenCalledWith('saveConnection', expect.objectContaining({ oauth }));
    expect(mocks.request).toHaveBeenCalledWith('inspectCliLogin', { connectionId: account.id });
    expect(mocks.request.mock.calls.some(([operation]) => operation === 'loginWithCli')).toBe(false);
  });

  it.each([null, 'response', 'rejection'])('completes device login even with a browser failure (%s)', async (failure) => {
    vi.useFakeTimers();
    const url = account.baseUrl + '/login/device';
    if (failure === 'response') mocks.openBrowser.mockResolvedValueOnce({ success: false, error: 'Could not start the browser.' });
    if (failure === 'rejection') mocks.openBrowser.mockRejectedValueOnce(new Error('Could not start the browser.'));
    accounts = [{ ...account, oauth: { clientId: 'desktop-client', redirectUri: 'http://127.0.0.1:42873/oauth/callback' } }];
    const normal = mocks.request.getMockImplementation()!;
    mocks.request.mockImplementation(async (operation, input) => {
      if (operation === 'pollDeviceLogin') {
        accounts = [{ ...accounts[0], username: identity.username, authenticated: true, hasCredentials: true }];
        return { status: 'success' };
      }
      return normal(operation, input);
    });
    await render();
    await click(button('Edit'));
    await click(button('Sign in in browser'));
    expect(document.body.textContent).toContain('ABCD-1234');
    expect(mocks.openBrowser).toHaveBeenCalledExactlyOnceWith(url);
    if (failure) expect(mocks.toast).toHaveBeenCalledExactlyOnceWith('Could not start the browser.', true);
    expect(document.querySelector<HTMLInputElement>('input[type="url"][readonly]')?.value).toBe(url);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(mocks.request).toHaveBeenCalledWith('pollDeviceLogin', { connectionId: account.id, deviceCode: 'temporary-device-code' });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(useHostingState.getState().connections[0]).toMatchObject({ username: identity.username, authenticated: true });
    expect(mocks.request.mock.calls.some(([operation]) => operation === 'cancelAuth')).toBe(false);
  });

  it('keeps device login when its method is reselected and stops polling when switching to token', async () => {
    vi.useFakeTimers();
    accounts = [{ ...account, oauth: { clientId: 'desktop-client', redirectUri: '' } }];
    await render();
    await click(button('Edit'));
    await click(button('Sign in in browser'));
    await click(button('Browser (OAuth)'));
    expect(document.body.textContent).toContain('ABCD-1234');
    expect(mocks.request.mock.calls.some(([operation]) => operation === 'cancelAuth')).toBe(false);
    await click(button('Token'));
    expect(mocks.request).toHaveBeenCalledWith('cancelAuth', { connectionId: account.id });
    expect(document.body.textContent).not.toContain('ABCD-1234');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(mocks.request.mock.calls.some(([operation]) => operation === 'pollDeviceLogin')).toBe(false);
  });

  it('cancels a displayed preview and invalidates its main-process authorization', async () => {
    await render();
    await openCli();
    await click(button('Cancel'));
    expect(mocks.request).toHaveBeenCalledWith('cancelAuth', { connectionId: account.id });
    expect(document.body.textContent).not.toContain('Use this GitHub CLI account:');
    expect(button('Connect this account')).toBeUndefined();
    expect(mocks.request.mock.calls.some(([operation]) => operation === 'loginWithCli')).toBe(false);
  });

  it('does not revive a cancelled preview when CLI inspection completes late', async () => {
    const pending = deferred<typeof identity>();
    const normal = mocks.request.getMockImplementation()!;
    mocks.request.mockImplementation((operation, input) => (operation === 'inspectCliLogin' ? pending.promise : normal(operation, input)));
    await render();
    await openCli();
    expect(document.body.textContent).toContain('Preparing connection');
    await click(button('Cancel'));
    await act(async () => pending.resolve(identity));
    expect(button('Connect this account')).toBeUndefined();
    expect(document.body.textContent).not.toContain('Use this GitHub CLI account:');
    expect(document.body.textContent).not.toContain('Preparing connection');
    expect(mocks.request.mock.calls.some(([operation]) => operation === 'loginWithCli')).toBe(false);
  });

  it('ignores a late adoption result after cancellation instead of restoring the old account view', async () => {
    const adoption = deferred<HostingConnection>();
    const normal = mocks.request.getMockImplementation()!;
    mocks.request.mockImplementation((operation, input) => (operation === 'loginWithCli' ? adoption.promise : normal(operation, input)));
    await render();
    await openCli();
    await click(button('Connect this account'));
    const connectionsReads = mocks.request.mock.calls.filter(([operation]) => operation === 'connections').length;
    await click(button('Cancel'));
    await act(async () => adoption.resolve({ ...account, username: identity.username, authenticated: true, hasCredentials: true }));
    expect(mocks.request.mock.calls.filter(([operation]) => operation === 'connections')).toHaveLength(connectionsReads);
    expect(useHostingState.getState().connections[0].authenticated).toBe(false);
    expect(button('Connect this account')).toBeUndefined();
  });
});
