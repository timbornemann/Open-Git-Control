import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { randomBytes } from 'crypto';
import { createServer, type Server } from 'http';
import * as fs from 'fs';
import * as path from 'path';
import { createPrivateTempDir, cleanupPrivateTempDir } from '../git/PrivateTempFiles';
import { gitHelperEnvironment, gitNodeHelperCommand } from '../git/GitNodeHelper';

export type GitCredentialEnvironment = { envOverrides: NodeJS.ProcessEnv; signal?: AbortSignal; dispose: () => void };
export type GitCredentialRequest = {
  connectionId: string;
  urls: string[];
  lfsUrls?: string[];
  signal?: AbortSignal;
  envOverrides?: NodeJS.ProcessEnv;
  expectedGeneration?: number;
};
export type GitCredentialIdentity = { username: string; password: string; isCurrent: () => boolean };

function destination(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.password || url.search || url.hash)
    throw new NativeMessageError('backend.hostingCredentialBridge.accountCredentialsCanOnlySuppliedExactHTTPSGit');
  url.username = '';
  return url.href.replace(/\/+$/, '').replace(/\.git$/, '');
}

function configEnvironment(base: NodeJS.ProcessEnv, helper: string, urls: string[]): NodeJS.ProcessEnv {
  const result = { ...base };
  let count = Number(result.GIT_CONFIG_COUNT || process.env.GIT_CONFIG_COUNT || 0);
  if (!Number.isSafeInteger(count) || count < 0 || count > 1000)
    throw new NativeMessageError('backend.hostingCredentialBridge.invalidInheritedGitConfiguration');
  const endpointUrls = new Set(
    urls.flatMap((value) => {
      const url = new URL(value);
      const configured = url.href;
      url.username = '';
      return [configured, url.href];
    }),
  );
  for (const [key, value] of [
    ['credential.helper', ''],
    ['credential.helper', helper],
    ['credential.useHttpPath', 'true'],
    ['http.followRedirects', 'false'],
    ['http.extraHeader', ''],
    ...[...endpointUrls].map((url) => [`http.${url}.extraHeader`, '']),
  ]) {
    result[`GIT_CONFIG_KEY_${count}`] = key;
    result[`GIT_CONFIG_VALUE_${count}`] = value;
    count++;
  }
  result.GIT_CONFIG_COUNT = String(count);
  return result;
}

const HELPER_SOURCE = `const http = require('http');
if(process.argv[2] !== 'get') process.exit(0);
const {port,key} = JSON.parse(require('fs').readFileSync(require('path').join(__dirname,'broker.json'),'utf8'));
let input=''; process.stdin.setEncoding('utf8');
process.stdin.on('data',chunk=>{input+=chunk;if(input.length>16384)process.exit(1);});
process.stdin.on('end',()=>{
  const fields={};for(const line of input.split(/\\r?\\n/)){const index=line.indexOf('=');if(index>0)fields[line.slice(0,index)]=line.slice(index+1);}
  const request = http.request({hostname:'127.0.0.1',port,path:'/',method:'POST',headers:{'Authorization':'Bearer '+key,'Content-Type':'application/json'},timeout:10000},response=>{
    let data=''; response.on('data',chunk=>{data+=chunk; if(data.length>65536) request.destroy();});
    response.on('end',()=>{if(response.statusCode===200) process.stdout.write(data); else process.exitCode=1;});
  });
  request.on('error',()=>{process.exitCode=1;});request.on('timeout',()=>request.destroy());request.end(JSON.stringify(fields));
});
`;

/** A short-lived loopback broker. Private helper data holds only its scoped capability, never account credentials. */
export class HostingCredentialBridge {
  constructor(private readonly credentialFor: (connectionId: string, urls: string[]) => Promise<GitCredentialIdentity>) {}

  async createGitCredentialEnvironment(request: GitCredentialRequest): Promise<GitCredentialEnvironment> {
    const urls = new Set(request.urls.map(destination));
    if (!urls.size) throw new NativeMessageError('backend.hostingCredentialBridge.exactHTTPSDestinationRequiredAccountAuthentication');
    request.signal?.throwIfAborted();
    const identity = await this.credentialFor(request.connectionId, [...urls]);
    const gitUrls = [...urls];
    const defaultLfsUrls = gitUrls.map((value) => `${value}.git/info/lfs`);
    for (const value of [...defaultLfsUrls, ...(request.lfsUrls ?? [])]) {
      let endpoint: URL;
      try {
        endpoint = new URL(value);
      } catch {
        throw new NativeMessageError('backend.hostingCredentialBridge.lfsEndpointRequiresSystemCredentials');
      }
      const related = gitUrls.some((gitUrl) => {
        const git = new URL(gitUrl);
        return (
          endpoint.origin === git.origin &&
          [git.pathname, `${git.pathname}.git`].some((prefix) => endpoint.pathname.replace(/\/+$/, '') === `${prefix}/info/lfs`)
        );
      });
      if (!related) throw new NativeMessageError('backend.hostingCredentialBridge.lfsEndpointRequiresSystemCredentialsHostingAccountCredentials');
      urls.add(destination(value));
    }
    request.signal?.throwIfAborted();
    const key = randomBytes(32).toString('hex');
    const directory = createPrivateTempDir('ogc-git-auth-');
    const helperPath = path.join(directory, 'credential-helper.cjs');
    const helper = `!${gitNodeHelperCommand(helperPath)}`;
    let disposed = false;
    let server: Server | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      if (timer) clearTimeout(timer);
      request.signal?.removeEventListener('abort', dispose);
      server?.closeAllConnections();
      server?.close();
      cleanupPrivateTempDir(directory);
    };
    try {
      fs.writeFileSync(helperPath, HELPER_SOURCE, { mode: 0o600, flag: 'wx' });
      server = createServer((incoming, outgoing) => {
        if (disposed || !identity.isCurrent() || incoming.method !== 'POST' || incoming.headers.authorization !== `Bearer ${key}`) {
          outgoing.writeHead(403);
          outgoing.end();
          return;
        }
        let body = '';
        incoming.on('data', (chunk: Buffer) => {
          body += chunk.toString();
          if (body.length > 8192) incoming.destroy();
        });
        incoming.on('end', () => {
          try {
            const fields = JSON.parse(body) as { protocol?: unknown; host?: unknown; path?: unknown };
            if (
              fields.protocol !== 'https' ||
              typeof fields.host !== 'string' ||
              typeof fields.path !== 'string' ||
              !urls.has(destination(`https://${fields.host}/${fields.path}`)) ||
              !identity.isCurrent()
            )
              throw new NativeMessageError('backend.hostingCredentialBridge.unboundCredentialRequest');
            if (/\r|\n/.test(identity.username) || /\r|\n/.test(identity.password))
              throw new NativeMessageError('backend.hostingCredentialBridge.invalidCredentialResponse');
            outgoing.setHeader('Cache-Control', 'no-store');
            outgoing.end(`username=${identity.username}\npassword=${identity.password}\n\n`);
          } catch {
            outgoing.writeHead(403);
            outgoing.end();
          }
        });
      });
      const port = await new Promise<number>((resolve, reject) => {
        server!.once('error', reject);
        server!.listen(0, '127.0.0.1', () => {
          const address = server!.address();
          if (address && typeof address === 'object') resolve(address.port);
          else reject(new NativeMessageError('backend.hostingCredentialBridge.credentialBrokerCouldNotListen'));
        });
      });
      fs.writeFileSync(path.join(directory, 'broker.json'), JSON.stringify({ port, key }), { mode: 0o600, flag: 'wx' });
      if (request.signal?.aborted) {
        dispose();
        request.signal.throwIfAborted();
      }
      request.signal?.addEventListener('abort', dispose, { once: true });
      timer = setTimeout(dispose, 10 * 60_000);
      return {
        envOverrides: gitHelperEnvironment({
          ...configEnvironment(request.envOverrides || {}, helper, [...request.urls, ...defaultLfsUrls, ...(request.lfsUrls ?? [])]),
          GIT_ASKPASS: '',
          GIT_TERMINAL_PROMPT: '0',
          GCM_INTERACTIVE: 'never',
          GIT_TRACE: '0',
          // Git enables cURL tracing whenever this variable exists, even for "0".
          GIT_CURL_VERBOSE: undefined,
          GIT_TRACE_CURL: '0',
          GIT_TRACE2: '0',
          GIT_TRACE2_EVENT: '0',
        }),
        signal: request.signal,
        dispose,
      };
    } catch (error) {
      dispose();
      throw error;
    }
  }
}
