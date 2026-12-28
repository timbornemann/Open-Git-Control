import { describe, expect, it } from 'vitest';
import { repositoryBrowserUrl } from './repositoryBrowserUrl';

describe('repository browser URL', () => {
  it('keeps credentials and query parameters out of the browser and tooltip', () => {
    expect(repositoryBrowserUrl('git@host:team/project.git', 'https://user:secret@forge.host/team/project?token=secret#secret')).toBe(
      'https://forge.host/team/project',
    );
  });

  it('prefers the provider page, keeping the web server and repository name intact', () => {
    expect(repositoryBrowserUrl('ssh://git@code.host:2222/team/project.git.git', 'https://forge.host:3443/git/team/project.git')).toBe(
      'https://forge.host:3443/git/team/project.git',
    );
  });

  it.each([
    'https://user:secret@forge.host/group/team/Project.git/?token=secret#more',
    'git@forge.host:group/team/Project.git',
    'ssh://git@forge.host:22/group/team/Project.git',
  ])('converts %s to a clean HTTPS page', (remoteUrl) => {
    expect(repositoryBrowserUrl(remoteUrl)).toBe('https://forge.host/group/team/Project');
  });

  it.each([
    '',
    'D:/project',
    'file:///path/repo.git',
    'javascript:alert(1)',
    'http://host/repo',
    'https://host/',
    'git@alias:repo.git',
    'ssh://git@host.example:2222/team/repo.git',
  ])('does not open %s', (remoteUrl) => {
    expect(repositoryBrowserUrl(remoteUrl)).toBeNull();
  });
});
