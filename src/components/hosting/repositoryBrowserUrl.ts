/** Prefer the provider's page, including any installation prefix and custom HTTPS port. */
export function repositoryBrowserUrl(remoteUrl: string, htmlUrl?: string): string | null {
  const source = (htmlUrl || remoteUrl).trim();
  if (!source) return null;
  try {
    const scp = !htmlUrl && source.match(/^[^/@:\s]+@([^/:\s]+):(.+)$/);
    let url = new URL(scp ? `ssh://${scp[1]}/${scp[2]}` : source);
    if (!htmlUrl && url.protocol === 'ssh:') {
      // An SSH alias or a custom SSH port doesn't identify the web server.
      if (!url.hostname.includes('.') || (url.port && url.port !== '22')) return null;
      url = new URL(`https://${url.hostname}${url.pathname}`);
    }
    if (url.protocol !== 'https:') return null;
    url.username = '';
    url.password = '';
    url.search = '';
    url.hash = '';
    if (!htmlUrl) {
      url.pathname = url.pathname.replace(/\/+$/, '').replace(/\.git$/i, '');
    }
    return url.pathname === '/' ? null : url.href;
  } catch {
    return null;
  }
}
